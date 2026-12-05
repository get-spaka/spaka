// Spaka's build host (ADR 0013, packages plan, slice 3; Q557): Spaka's
// Rolldown makes one ES module for each package a website's scripts import.
// Spaka runs it with its own Node, under Node's permissions: it reads, but
// writes nothing, starts no program and loads no native code, so Rolldown runs
// as WebAssembly, the same on every system and in the signed app. On Windows
// it sees each drive as a folder of its own, /c for C:\ (wasi-drives.mjs). The
// request comes on stdin, the modules go out on stdout, as JSON:
//   in:  { root, modules: [{ specifier, external: [specifier…] }] }
//   out: [{ specifier, code, moduleIds, exports, warnings } | { specifier, error }]
// It also bundles a website's server modules for an export (ADR 0014,
// packages plan, slice 7): modules.mjs, which imports each one when first
// called, and their chunks, the packages they import included.
//   in:  { root, server: { target: "node" | "worker", modules: { name: "server/name.ts" } } }
//   out: { files: [{ path, code }], warnings } | { error }
// And a website's own scripts for an export (Q745): each entry with what it
// imports, the packages' code it uses and no more, their shared code in chunks.
//   in:  { root, scripts: { entries: ["scripts/name.js"] } }
//   out: { files: [{ path, code, moduleIds }], warnings } | { error }
import { realpathSync } from "node:fs";
import { builtinModules, createRequire } from "node:module";
import { join, posix } from "node:path";
import { pathToFileURL } from "node:url";

const require = createRequire(join(process.env.SPAKA_ROLLDOWN_DIR ?? process.cwd(), "package.json"));
const { rolldown } = await import(pathToFileURL(require.resolve("rolldown")).href);

/**
 * A Windows path as Rolldown's WebAssembly reads it, D:\a\b as /d/a/b, and back:
 * when it runs as WebAssembly, as Spaka always runs it (the unit tests run the
 * repository's native Rolldown, which reads Windows paths).
 */
const windows = process.platform === "win32" && process.env.NAPI_RS_FORCE_WASI === "error";
const toGuest = (path) =>
  windows
    ? path
        .replace(/^(\\\\\?\\)?([A-Za-z]):[\\/]?/, (_, _long, drive) => `/${drive.toLowerCase()}/`)
        .replaceAll("\\", "/")
    : path;
const toHost = (path) =>
  windows && /^\/[a-z](\/|$)/.test(path) ? `${path[1].toUpperCase()}:\\${path.slice(3).replaceAll("/", "\\")}` : path;

let input = "";
for await (const chunk of process.stdin) input += chunk;
const { root, modules = [], server, scripts } = JSON.parse(input);
const cwd = toGuest(root);

/** As Vite resolves for a browser in production. */
const BROWSER_RESOLVE = {
  conditionNames: ["module", "browser", "production"],
  mainFields: ["browser", "module", "jsnext:main", "jsnext", "main"],
};

/**
 * A website's scripts bundled for its visitors (Q745): each entry keeps its
 * path and its exports (start, stop), and holds what it imports; the code
 * two entries share goes into a chunk. A package's stylesheet is left out.
 */
async function bundleScripts({ entries }, cwd) {
  const warnings = [];
  // An import Rolldown can't resolve stays a bare one, which no import map answers once bundled: an error.
  const unresolved = [];
  let styles = false;
  // import.meta.resolve("<package>/<file>"), how a script hands a library its worker, asks the
  // import map, which a bundle has none of: the file becomes a chunk, the call its address.
  const resolved = [];
  const placeholder = (index) => `__spaka_resolve_${index}__`;
  try {
    const bundle = await rolldown({
      cwd,
      input: Object.fromEntries(entries.map((path) => [path.replace(/\.m?js$/, ""), `${cwd}/${path}`])),
      platform: "browser",
      preserveEntrySignatures: "strict",
      resolve: BROWSER_RESOLVE,
      transform: { target: "es2022", define: { "process.env.NODE_ENV": '"production"' } },
      plugins: [
        {
          name: "spaka:stylesheets",
          load(id) {
            if (!/\.css($|\?)/.test(id)) return null;
            styles = true;
            return { code: "", moduleType: "js", moduleSideEffects: false };
          },
        },
        {
          name: "spaka:import-meta-resolve",
          async transform(code, id) {
            if (!code.includes("import.meta.resolve(")) return null;
            const calls = [...code.matchAll(/import\.meta\.resolve\(\s*(["'])([^"'\n]+)\1\s*\)/g)];
            let out = code;
            for (const call of calls.reverse()) {
              const target = await this.resolve(call[2], id);
              if (!target || target.external) continue;
              const name = target.id
                .split(/[\\/]/)
                .pop()
                .replace(/\.m?js$/, "");
              resolved.push(this.emitFile({ type: "chunk", id: target.id, name }));
              const address = `((file) => new URL(file, import.meta.url).href)("${placeholder(resolved.length - 1)}")`;
              out = out.slice(0, call.index) + address + out.slice(call.index + call[0].length);
            }
            return out === code ? null : { code: out, map: null };
          },
          generateBundle(_, output) {
            for (const chunk of Object.values(output)) {
              if (chunk.type !== "chunk") continue;
              chunk.code = chunk.code.replace(/__spaka_resolve_(\d+)__/g, (_, index) => {
                const path = posix.relative(posix.dirname(chunk.fileName), this.getFileName(resolved[Number(index)]));
                return path.startsWith(".") ? path : `./${path}`;
              });
            }
          },
        },
      ],
      onwarn: (warning) =>
        (warning.code === "UNRESOLVED_IMPORT" || /UNRESOLVED_IMPORT/.test(warning.message)
          ? unresolved
          : warnings
        ).push(plainText(warning.message, cwd)),
    });
    const { output } = await bundle.generate({
      format: "es",
      entryFileNames: "[name].js",
      chunkFileNames: "scripts/chunks/[name]-[hash].js",
      minify: true,
      comments: { legal: true },
    });
    await bundle.close();
    // Said while the bundle is made or written.
    if (unresolved.length) return { error: unresolved[0].split(" ╭─")[0] };
    return {
      files: output
        .filter((o) => o.type === "chunk")
        .map((chunk) => ({ path: chunk.fileName, code: chunk.code, moduleIds: chunk.moduleIds.map(toHost) })),
      warnings: styles ? [...warnings, "a script imports a stylesheet, which the bundle leaves out"] : warnings,
    };
  } catch (error) {
    return { error: reason(error, cwd) };
  }
}

/** The entry of the server's bundle: each module imported when first called. */
const ENTRY = "\0spaka:server-modules";

/**
 * The server modules bundled for Node (its own modules left to it) or for a
 * Cloudflare Worker (as workerd resolves packages; Node's modules left to its
 * Node.js compatibility, which wrangler resolves).
 */
async function bundleServer({ target, modules: files }, cwd) {
  const warnings = [];
  const node = target === "node";
  try {
    const bundle = await rolldown({
      cwd,
      input: { modules: ENTRY },
      platform: node ? "node" : "neutral",
      external: node ? [] : [/^node:/, ...builtinModules],
      resolve: node
        ? { conditionNames: ["node", "import", "module", "production", "default"] }
        : {
            conditionNames: ["workerd", "worker", "browser", "import", "module", "production", "default"],
            mainFields: ["browser", "module", "main"],
          },
      transform: { target: "es2022", define: { "process.env.NODE_ENV": '"production"' } },
      plugins: [
        {
          name: "spaka:server-modules",
          resolveId: (id) => (id === ENTRY ? ENTRY : null),
          load(id) {
            if (id !== ENTRY) return null;
            const imports = Object.entries(files).map(
              ([name, file]) => `  ${JSON.stringify(name)}: () => import(${JSON.stringify(`${cwd}/${file}`)}),`,
            );
            return `export const modules = {\n${imports.join("\n")}\n};\n`;
          },
        },
      ],
      onwarn: (warning) => warnings.push(warning.message.replaceAll(`${cwd}/`, "")),
    });
    const { output } = await bundle.generate({
      format: "es",
      entryFileNames: "[name].mjs",
      chunkFileNames: "server/[name]-[hash].mjs",
      comments: { legal: true },
    });
    await bundle.close();
    return {
      files: output.filter((o) => o.type === "chunk").map((chunk) => ({ path: chunk.fileName, code: chunk.code })),
      warnings,
    };
  } catch (error) {
    return { error: reason(error, cwd) };
  }
}

if (server || scripts) {
  // From the project's folder, by its real path (macOS's /var is /private/var, Windows' short
  // names are long ones): the bundle names each file by its path there, server/book.ts, and no other.
  const real = realpathSync.native(root);
  process.chdir(real);
  const answer = server ? await bundleServer(server, toGuest(real)) : await bundleScripts(scripts, toGuest(real));
  process.stdout.write(JSON.stringify(answer), () => process.exit(0));
  await new Promise(() => {});
}

const results = [];
for (const { specifier, external } of modules) {
  const warnings = [];
  let styles = false;
  try {
    const bundle = await rolldown({
      cwd,
      // The specifier itself is the entry, resolved as a browser resolves it, so
      // that the module exports what the package does, its default export included.
      input: { module: specifier },
      platform: "browser",
      preserveEntrySignatures: "strict",
      // What the import map holds besides: shared, never bundled twice.
      external,
      resolve: BROWSER_RESOLVE,
      transform: { target: "es2022", define: { "process.env.NODE_ENV": '"production"' } },
      plugins: [
        {
          // A package's stylesheet is left out of its module, and said.
          name: "spaka:stylesheets",
          load(id) {
            if (!/\.css($|\?)/.test(id)) return null;
            styles = true;
            return { code: "", moduleType: "js", moduleSideEffects: false };
          },
        },
      ],
      onwarn: (warning) => warnings.push(warning.message),
    });
    const { output } = await bundle.generate({
      format: "es",
      entryFileNames: "[name].js",
      codeSplitting: false,
      minify: true,
      comments: { legal: true },
    });
    await bundle.close();
    const chunk = output.find((o) => o.type === "chunk");
    if (styles && /\.css($|\?)/.test(chunk?.facadeModuleId ?? ""))
      results.push({ specifier, error: "it is a stylesheet, not a module" });
    else if (!chunk) results.push({ specifier, error: "Rolldown made no module of it" });
    else
      results.push({
        specifier,
        code: chunk.code,
        moduleIds: chunk.moduleIds.map(toHost),
        exports: chunk.exports,
        warnings: styles ? [...warnings, "it imports a stylesheet, which its module leaves out"] : warnings,
      });
  } catch (error) {
    results.push({ specifier, error: reason(error, cwd) });
  }
}

/** A message of Rolldown's in one line: without the terminal's colours, its code, or the project's folder. */
function plainText(message, root) {
  return String(message)
    .replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g"), "")
    .replaceAll(`${root}/`, "")
    .replace(/^\s*\[[A-Z_]+\]\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Rolldown's first error, in one line: its cause when it has one, the project's folder left out. */
function reason(error, root) {
  const text = String(error?.errors?.[0]?.message ?? error?.message ?? error)
    // Without the terminal's colours.
    .replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g"), "")
    .replace(/^Build failed with \d+ errors?:/, "");
  const cause = text.split("Caused by:")[1] ?? text;
  return cause
    .replaceAll(`${root}/`, "")
    .replace(/^\s*\[[A-Z_]+\]\s*/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 400);
}
// Out at once: Rolldown's WebAssembly threads would keep the process alive.
process.stdout.write(JSON.stringify(results), () => process.exit(0));
