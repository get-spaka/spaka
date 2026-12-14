import { mkdirSync, mkdtempSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { packageImports } from "@spaka/runtime";
import { diskSource } from "@spaka/runtime/node";
import { expect, test } from "vitest";
import { slow } from "../test-wait";
import { PackageModules } from "./modules";

// The build host run with the repository's own Rolldown, outside Node's
// permissions (it is native): rules.real.test.ts and the e2e check Spaka's
// own Rolldown, confined, as WebAssembly.
const DESKTOP = join(import.meta.dirname, "../../..");
const tools = {
  dir: DESKTOP,
  host: join(import.meta.dirname, "build-host.mjs"),
  preload: join(import.meta.dirname, "wasi-drives.mjs"),
};

function write(root: string, files: Record<string, string>) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}

/** A website with two packages installed: one with a default export and a path inside it, one CommonJS. */
function site() {
  const root = mkdtempSync(join(tmpdir(), "spaka-modules-"));
  write(root, {
    "node_modules/slides/package.json": JSON.stringify({
      name: "slides",
      version: "2.1.0",
      license: "MIT",
      type: "module",
      exports: { ".": "./dist/index.js", "./autoplay": "./dist/autoplay.js" },
    }),
    // Windows line endings and a blank line holding a space, as some licences have.
    "node_modules/slides/LICENSE": "MIT License\r\n \r\nCopyright (c) Someone */ of slides",
    "node_modules/slides/dist/package.json": JSON.stringify({ type: "module" }),
    "node_modules/slides/dist/index.js":
      'import { clamp } from "./util.js";\nexport default function Slides(root) { return { root, at: clamp(0) }; }\nexport const version = "2.1.0";\n',
    "node_modules/slides/dist/util.js": "export const clamp = (n) => Math.max(0, n);\n",
    "node_modules/slides/dist/autoplay.js":
      'import Slides from "slides";\nexport default function Autoplay(root) { return Slides(root); }\n',
    "node_modules/old/package.json": JSON.stringify({
      name: "old",
      version: "1.0.0",
      license: "ISC",
      main: "index.js",
    }),
    "node_modules/old/index.js": "module.exports = function old() { return 1; };\n",
    "scripts/carousel.js":
      'import Slides, { version } from "slides";\nimport Autoplay from "slides/autoplay";\nimport old from "old";\nexport function start(root) { Slides(root); Autoplay(root); old(); }\n',
  });
  return root;
}

test(
  "one module per specifier, its licence notice at its head, what the import map shares left to it",
  async () => {
    const root = site();
    const { packages, notes } = packageImports(diskSource(root), ["scripts/carousel.js"]);
    expect(notes).toEqual([]);
    expect(packages.map((p) => [p.specifier, p.url])).toEqual([
      ["old", "/assets/packages/old@1.0.0.js"],
      ["slides", "/assets/packages/slides@2.1.0.js"],
      ["slides/autoplay", "/assets/packages/slides@2.1.0/autoplay.js"],
    ]);
    let installs = 0;
    const cacheDir = join(root, "..", `${basename(root)}-cache`);
    const modules = new PackageModules({
      cacheDir,
      tools: async () => {
        installs++;
        return tools;
      },
      confined: false,
    });
    const made = await modules.modules(root, packages);
    const code = (specifier: string) => {
      const result = made.get(specifier);
      if (!result || "error" in result) throw new Error(`${specifier}: ${JSON.stringify(result)}`);
      return result.module.code;
    };
    // The notice, its text kept, a closing mark in it broken.
    expect(code("slides")).toMatch(
      /^\/\*!\n \* slides 2\.1\.0 · MIT\n \*\n \* MIT License\n \*\n \* Copyright \(c\) Someone \* \/ of slides\n \*\/\n/,
    );
    // Its exports, the default one included, its own files bundled.
    expect(code("slides")).toMatch(/export\s*\{.*as default.*\}|export default/);
    expect(code("slides")).toContain("version");
    expect(code("slides")).toContain("Math.max(0");
    // The path inside it imports the page's slides, not a second copy.
    expect(code("slides/autoplay")).toMatch(/from\s*["']slides["']/);
    expect(code("slides/autoplay")).not.toContain("Math.max(0");
    // CommonJS: its export is the default one.
    expect(code("old")).toMatch(/^\/\*!\n \* old 1\.0\.0 · ISC\n \*\/\n/);
    expect(code("old")).toMatch(/export default|as default/);
    expect(installs).toBe(1);
    expect(readdirSync(cacheDir)).toHaveLength(3);

    // Kept: asked again, nothing is made.
    const again = await modules.served(root, packages, "/assets/packages/slides@2.1.0.js");
    expect(again && "module" in again && again.module.code).toBe(code("slides"));
    expect(installs).toBe(1);
    expect(await modules.served(root, packages, "/assets/packages/slides@9.9.9.js")).toBeUndefined();
    // What visitors download of each package, compressed.
    const weights = modules.weights(root, packages);
    expect([...weights.keys()].sort()).toEqual(["old", "slides"]);
    expect(weights.get("slides")).toBeGreaterThan(100);
  },
  slow(30_000),
);

test(
  "a specifier Rolldown cannot make is an error, said in one line, and never kept",
  async () => {
    const root = site();
    const modules = new PackageModules({ cacheDir: join(root, ".cache"), tools: async () => tools, confined: false });
    const missing = { specifier: "slides/nothing", name: "slides", version: "2.1.0", url: "/x.js" };
    const made = await modules.modules(root, [missing]);
    expect(made.get("slides/nothing")).toEqual({
      error: expect.stringContaining("Package subpath './nothing' is not defined by \"exports\""),
    });
    const unresolved = await modules.modules(root, [{ ...missing, specifier: "nowhere", name: "nowhere" }]);
    expect(unresolved.get("nowhere")).toEqual({ error: "Cannot resolve entry module nowhere." });
    expect(() => readdirSync(join(root, ".cache"))).not.toThrow();
    expect(readdirSync(join(root, ".cache"))).toEqual([]);
    // Spaka's Rolldown not installed: every module says why.
    const offline = new PackageModules({
      cacheDir: join(root, ".cache2"),
      tools: async () => {
        throw new Error("Spaka could not install its Rolldown 1.2.19: no network.");
      },
    });
    expect((await offline.modules(root, [missing])).get("slides/nothing")).toEqual({
      error: "Spaka could not install its Rolldown 1.2.19: no network.",
    });
  },
  slow(30_000),
);

test(
  "a website's server modules bundled for an export: modules.mjs importing each, their packages inside (ADR 0014)",
  async () => {
    const root = mkdtempSync(join(tmpdir(), "spaka-server-bundle-"));
    write(root, {
      "node_modules/greet/package.json": JSON.stringify({
        name: "greet",
        version: "1.0.0",
        main: "index.js",
        exports: { ".": { workerd: "./worker.js", node: "./node.js", default: "./index.js" } },
      }),
      "node_modules/greet/index.js": "module.exports = (n) => 'hello ' + n;\n",
      "node_modules/greet/node.js": 'const { hostname } = require("node:os");\nmodule.exports = (n) => "node " + n;\n',
      "node_modules/greet/worker.js": "export default (n) => 'worker ' + n;\n",
      "server/types.ts": "export type Who = { name: string };\n",
      "server/hello.ts":
        'import type { Who } from "./types.ts";\nimport greet from "greet";\nimport { randomUUID } from "node:crypto";\nexport function load(args: Who) { return { text: greet(args.name), id: randomUUID().length }; }\n',
      "server/book.js": 'export const answer = "booked";\nexport async function action() { return "ok"; }\n',
    });
    const modules = new PackageModules({ cacheDir: join(root, ".cache"), tools: async () => tools, confined: false });
    const entries = { book: "server/book.js", hello: "server/hello.ts" };
    for (const target of ["node", "worker"] as const) {
      const bundle = await modules.server(root, entries, target);
      if ("error" in bundle) throw new Error(bundle.error);
      const out = join(root, `out-${target}`);
      for (const file of bundle.files) write(out, { [file.path]: file.code });
      expect(bundle.files.map((f) => f.path)[0]).toBe("modules.mjs");
      expect(bundle.files.every((f) => f.path === "modules.mjs" || /^server\/[\w-]+\.mjs$/.test(f.path))).toBe(true);
      const all = bundle.files.map((f) => f.code).join("\n");
      // Each file named by its path in the project, and nothing of the machine's folders.
      expect(all).toContain("// server/hello.ts");
      expect(all).not.toContain(basename(root));
      expect(all).not.toMatch(/from ["']greet["']/);
      if (target === "worker") {
        expect(all).toMatch(/from ["']node:crypto["']/);
        expect(all).toMatch(/["']worker ["'] \+ n/);
        continue;
      }
      const loaded = (await import(join(out, "modules.mjs"))) as {
        modules: Record<string, () => Promise<{ load?: (args: object) => unknown; answer?: string }>>;
      };
      expect(Object.keys(loaded.modules)).toEqual(["book", "hello"]);
      expect(await (await loaded.modules.hello!()).load?.({ name: "Ana" })).toEqual({ text: "node Ana", id: 36 });
      expect((await loaded.modules.book!()).answer).toBe("booked");
    }
    expect(await modules.server(root, { broken: "server/missing.ts" }, "node")).toEqual({
      error: expect.stringMatching(/missing\.ts/),
    });
  },
  slow(60_000),
);

test(
  "a website's scripts bundled for an export: each entry with what it imports, the shared code in a chunk (Q745)",
  async () => {
    const root = mkdtempSync(join(tmpdir(), "spaka-scripts-bundle-"));
    write(root, {
      "node_modules/motionish/package.json": JSON.stringify({
        name: "motionish",
        version: "2.0.0",
        license: "MIT",
        type: "module",
        exports: { ".": "./index.js" },
        sideEffects: false,
      }),
      "node_modules/motionish/LICENSE": "MIT License\n\nCopyright (c) Motionish",
      "node_modules/motionish/index.js":
        'export const fade = (el) => { el.dataset.faded = "yes"; };\nexport const spinTheWholeWorldAroundUnused = () => "never shipped";\n',
      "scripts/lib/split.js": "export const words = (text) => text.split(' ');\n",
      "scripts/reveal.js":
        'import { fade } from "motionish";\nimport { words } from "./lib/split.js";\nexport function start(root) { fade(root); return words("a b").length; }\n',
      "scripts/count.js":
        'import { words } from "./lib/split.js";\nexport function start() { return words("a b c").length; }\nexport function stop() {}\n',
    });
    const modules = new PackageModules({ cacheDir: join(root, ".cache"), tools: async () => tools, confined: false });
    const bundle = await modules.scripts(root, ["scripts/count.js", "scripts/reveal.js"]);
    if ("error" in bundle) throw new Error(bundle.error);
    const paths = bundle.files.map((f) => f.path).sort();
    expect(paths.filter((p) => !p.startsWith("scripts/chunks/"))).toEqual(["scripts/count.js", "scripts/reveal.js"]);
    expect(
      paths.filter((p) => p.startsWith("scripts/chunks/")).every((p) => /^scripts\/chunks\/[\w-]+\.js$/.test(p)),
    ).toBe(true);
    const all = bundle.files.map((f) => f.code).join("\n");
    // The package's code that is used, and only it, its notice above it; nothing left to an import map.
    expect(all).toContain("faded");
    expect(all).not.toContain("never shipped");
    expect(all).not.toMatch(/from ["']motionish["']/);
    const reveal = bundle.files.find((f) => f.path === "scripts/reveal.js")!.code;
    expect(reveal).toMatch(/^\/\*!\n \* motionish 2\.0\.0 · MIT/);
    expect(bundle.files.find((f) => f.path === "scripts/count.js")!.code).not.toContain("motionish");
    // Each entry keeps its exports, and runs.
    const out = join(root, "out");
    for (const file of bundle.files) write(out, { [file.path]: file.code });
    const revealed = (await import(join(out, "scripts/reveal.js"))) as { start: (root: { dataset: object }) => number };
    const node = { dataset: {} as Record<string, string> };
    expect(revealed.start(node)).toBe(2);
    expect(node.dataset.faded).toBe("yes");
    const counted = (await import(join(out, "scripts/count.js"))) as { start: () => number; stop: () => void };
    expect(counted.start()).toBe(3);
    expect(typeof counted.stop).toBe("function");
    expect(await modules.scripts(root, ["scripts/missing.js"])).toEqual({
      error: expect.stringMatching(/missing\.js/),
    });
  },
  slow(60_000),
);

test(
  "a package's file a script asks import.meta.resolve for becomes a file of the bundle, and the call its address (Q745)",
  async () => {
    // Fingerpost hands MapLibre its worker this way; with no import map, a bare name resolves to nothing.
    const root = mkdtempSync(join(tmpdir(), "spaka-scripts-resolve-"));
    write(root, {
      "node_modules/mapish/package.json": JSON.stringify({ name: "mapish", version: "1.0.0", type: "module" }),
      "node_modules/mapish/dist/worker.mjs":
        'self.onmessage = () => self.postMessage("tiles");\nexport const kind = "worker";\n',
      "scripts/map.js":
        'export function start() { return import.meta.resolve("mapish/dist/worker.mjs"); }\nexport function stop() {}\n',
    });
    const modules = new PackageModules({ cacheDir: join(root, ".cache"), tools: async () => tools, confined: false });
    const bundle = await modules.scripts(root, ["scripts/map.js"]);
    if ("error" in bundle) throw new Error(bundle.error);
    const map = bundle.files.find((f) => f.path === "scripts/map.js")!.code;
    expect(map).not.toContain("import.meta.resolve");
    const worker = bundle.files.find((f) => f.code.includes("tiles"));
    expect(worker?.path).toMatch(/^scripts\/chunks\/[\w-]+\.js$/);
    const out = join(root, "out");
    for (const file of bundle.files) write(out, { [file.path]: file.code });
    const started = (await import(join(out, "scripts/map.js"))) as { start: () => string };
    // Compared as paths: Windows' temporary folder has a short name (RUNNER~1), whose "~" an
    // address can write as it is or as %7E.
    expect(fileURLToPath(started.start())).toBe(realpathSync(join(out, worker!.path)));
  },
  slow(60_000),
);

test(
  "a script whose package isn't installed is not bundled: the export keeps the import map (Q745)",
  async () => {
    const root = mkdtempSync(join(tmpdir(), "spaka-scripts-unresolved-"));
    write(root, { "scripts/reveal.js": 'import { animate } from "motion";\nexport function start() { animate(); }\n' });
    const modules = new PackageModules({ cacheDir: join(root, ".cache"), tools: async () => tools, confined: false });
    expect(await modules.scripts(root, ["scripts/reveal.js"])).toEqual({
      error: "Could not resolve 'motion' in scripts/reveal.js",
    });
  },
  slow(60_000),
);
