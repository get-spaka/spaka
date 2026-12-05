// The template commands (Q232): `pnpm template:check <folder or .zip>` runs a
// template's checks, online for its packages; `pnpm template:install <folder>`
// installs its packages with Spaka's pnpm and writes its lockfile; `pnpm template:shoot <folder>` photographs its pages in
// the app, offscreen, into its pictures/ and a review sheet, and renders each
// page again as after an edit, checking nothing is left hidden (with
// `--against <git ref>`, its pages at the ref and now compared instead); `pnpm
// template:image` finds images and adds them with their credits, or generates
// them with a key set in the terminal; `pnpm template:test <folder>` runs an app
// template's tests in Spaka's preview engine and its Node and Cloudflare
// exports (Q666); `pnpm lighthouse:templates` measures their home pages. The checks are
// the app's own code, bundled here on the fly so that Node runs them as they are.
// Spaka's own templates live in the public repository
// get-spaka/templates, a submodule at apps/desktop/templates (Q250,
// Q265, Q267), and are published from it one by one to templates.spaka.app
// (Q560): `pnpm template:publish --to <folder>` writes what would be sent,
// `pnpm template:changed [base]` checks the templates a change touches as a
// pull request's CI does, `pnpm template:publish-script` rebuilds the script
// that CI runs, and `pnpm template:snapshot` takes the published catalogue
// and pictures to ship with the app (Q247).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const desktop = join(here, "..");
const root = join(desktop, "../..");
const [command, ...args] = process.argv.slice(2);

/** A file imported with `?raw`, as electron-vite gives it: its text. */
const raw = {
  name: "raw",
  resolveId(source, importer) {
    if (source.endsWith("?raw") && importer) return `${resolve(dirname(importer), source.slice(0, -4))}?raw`;
  },
  load(id) {
    if (id.endsWith("?raw")) return `export default ${JSON.stringify(readFileSync(id.slice(0, -4), "utf8"))};`;
  },
};

/** The app's template code, bundled for Node. */
async function cli() {
  const { build } = await import("rolldown");
  const out = join(desktop, "out/template-check.mjs");
  mkdirSync(dirname(out), { recursive: true });
  await build({
    input: join(desktop, "src/main/templates/cli.ts"),
    platform: "node",
    logLevel: "warn",
    // Native modules, from node_modules: lightningcss minifies an export's stylesheet (Q744).
    external: ["electron", "sharp", "@google/genai", "lightningcss"],
    plugins: [raw],
    output: { file: out, format: "esm", codeSplitting: false },
  });
  return import(pathToFileURL(out).href);
}

/** A script for the public repository: the app's checks, bundled with all they need, for Node alone. */
async function repositoryScript(entry, command, out) {
  const { build } = await import("rolldown");
  await build({
    input: join(desktop, `src/main/templates/${entry}`),
    platform: "node",
    logLevel: "warn",
    // Native: the script runs without it, its exports' stylesheet left unminified (Q744).
    external: ["lightningcss"],
    output: {
      file: out,
      format: "esm",
      banner: `// Built by \`pnpm ${command}\` in Spaka's repository, from the app's own checks: do not edit.`,
    },
  });
}

const templates = join(desktop, "templates");

if (command === "check") {
  const { main } = await cli();
  process.exit(await main(args));
} else if (command === "install") {
  const { installMain } = await cli();
  process.exit(await installMain(args, join(root, "e2e/.runs/template-install")));
} else if (command === "test") {
  // An app template's tests (Q666), in Spaka's preview engine, the Node export and the Cloudflare export, in
  // Node alone: the servers the exports ship are built first, unless --no-build.
  if (!args.includes("--no-build")) {
    const built = spawnSync(process.execPath, [join(desktop, "scripts/bundle-hosts.mjs")], { stdio: "inherit" });
    if (built.status !== 0) process.exit(built.status ?? 1);
  }
  const { testMain } = await cli();
  process.exit(
    await testMain(
      args.filter((a) => a !== "--no-build"),
      { root, hostsDir: join(desktop, "out/hosts"), dataDir: join(root, "e2e/.runs/template-test-tools") },
    ),
  );
} else if (command === "lighthouse") {
  // Each template's home page measured by Lighthouse, as a Node export (lighthouse plan, slice 9).
  if (!args.includes("--no-build")) {
    const built = spawnSync(process.execPath, [join(desktop, "scripts/bundle-hosts.mjs")], { stdio: "inherit" });
    if (built.status !== 0) process.exit(built.status ?? 1);
  }
  const { lighthouseMain } = await cli();
  const all = readdirSync(templates)
    .filter((id) => existsSync(join(templates, id, "template.json")))
    .map((id) => join(templates, id));
  process.exit(
    await lighthouseMain(
      args.filter((a) => a !== "--no-build"),
      { root, hostsDir: join(desktop, "out/hosts"), dataDir: join(root, "e2e/.runs/template-test-tools") },
      all,
    ),
  );
} else if (command === "image") {
  const { imageMain } = await cli();
  process.exit(await imageMain(args, join(root, "e2e/.runs/template-images")));
} else if (command === "snapshot") {
  const { snapshotMain } = await cli();
  // The pictures of the versions this app opens (Q368): the version it is packaged at.
  const { version } = JSON.parse(readFileSync(join(desktop, "package.json"), "utf8"));
  process.exit(await snapshotMain(join(desktop, "templates-catalogue"), version, process.env.SPAKA_TEMPLATES_URL));
} else if (command === "publish") {
  // What publishing the submodule's templates would send (Q560), into a folder; R2 is the CI's alone.
  if (args.includes("--r2")) {
    console.error("pnpm template:publish writes into a folder: R2 is published by the templates' CI alone.");
    process.exit(2);
  }
  const { publishMain } = await cli();
  const at = args.indexOf("--to");
  const argv = at >= 0 ? args.map((a, i) => (i === at + 1 ? resolve(a) : a)) : args;
  process.exit(await publishMain([templates, ...argv]));
} else if (command === "changed") {
  // A pull request's check of the templates (Q560): those changed since a git ref of the submodule (origin/main).
  const flags = args.filter((a) => a.startsWith("--"));
  const [base = "origin/main"] = args.filter((a) => !a.startsWith("--"));
  const { publishMain } = await cli();
  process.exit(await publishMain([templates, "--changed-since", base, ...flags]));
} else if (command === "publish-script") {
  // The publish script of the templates' repository (Q560), rebuilt after the checks change here.
  await repositoryScript("publish-entry.ts", "template:publish-script", join(templates, "scripts/publish.mjs"));
  console.log("✓ apps/desktop/templates/scripts/publish.mjs: commit it in the templates' repository.");
} else if (command === "shoot") {
  // --clock <instant>: the time the pages are photographed at (else the template's own, or now).
  // --pages-only: the pages' pictures alone (no cover, hover or review sheet); --no-again: without
  // rendering each page again as after an edit; --width desktop|phone: one width alone;
  // --into <folder>: the pictures there, the template's own pictures/ untouched.
  // --against <git ref>: the template as it is at the ref and as it is now, photographed
  // (pages only, no rendering again) and compared page by page, its pictures/ untouched.
  const VALUED = ["--clock", "--width", "--into", "--against"];
  const value = (flag) => {
    const at = args.indexOf(flag);
    return at >= 0 ? (args[at + 1] ?? "") : undefined;
  };
  const target = args.find((a, i) => !a.startsWith("--") && !VALUED.includes(args[i - 1]));
  const [clock, width, into, against] = VALUED.map(value);
  const known = new Set([...VALUED, "--no-build", "--pages-only", "--no-again"]);
  if (
    !target ||
    args.some((a) => a.startsWith("--") && !known.has(a)) ||
    [clock, width, into, against].some((v) => v === "" || v?.startsWith("--")) ||
    (width && !["desktop", "phone"].includes(width)) ||
    (against && into)
  ) {
    console.error(
      "Usage: pnpm template:shoot <template folder> [--no-build] [--clock 2027-04-14T09:30:00-05:00] [--pages-only] [--no-again] [--width desktop|phone] [--into <folder> | --against <git ref>]",
    );
    process.exit(2);
  }
  if ((width || args.includes("--pages-only")) && !into && !against) {
    // pictures/ is the template's own, which the app and the publish read whole.
    console.error(
      "✗ --pages-only and --width take part of the pictures: give --into <folder>, or --against <git ref>.",
    );
    process.exit(2);
  }
  const run = (cmd, argv, env = {}) =>
    // On Windows pnpm and npx are .cmd scripts, which only a shell runs.
    spawnSync(cmd, argv, {
      cwd: root,
      stdio: ["ignore", "inherit", "inherit"],
      env: { ...process.env, ...env },
      shell: process.platform === "win32",
    }).status ?? 1;
  if (!args.includes("--no-build") && run("pnpm", ["--filter", "@spaka/desktop", "build"]) !== 0) process.exit(1);
  const shoot = (folder, { pictures, pagesOnly, again }) =>
    run(
      "npx",
      [
        "vitest",
        "run",
        "--config",
        "e2e/vitest.config.ts",
        "e2e/template-shoot.e2e.ts",
        ...(again ? ["e2e/templates-again.e2e.ts"] : []),
      ],
      {
        SPAKA_BACKGROUND: "1",
        SPAKA_TEMPLATE_SHOOT: folder,
        ...(clock ? { SPAKA_TEMPLATE_SHOOT_CLOCK: clock } : {}),
        ...(pictures ? { SPAKA_TEMPLATE_SHOOT_INTO: pictures } : {}),
        ...(pagesOnly ? { SPAKA_TEMPLATE_SHOOT_PAGES_ONLY: "1" } : {}),
        ...(width ? { SPAKA_TEMPLATE_SHOOT_WIDTH: width } : {}),
      },
    );
  const folder = resolve(target);
  if (!against) {
    process.exit(
      shoot(folder, {
        pictures: into && resolve(into),
        pagesOnly: args.includes("--pages-only"),
        again: !args.includes("--no-again"),
      }),
    );
  }
  // The template at the ref, out of its repository's history, beside its pictures now.
  const git = (...argv) => spawnSync("git", ["-C", folder, ...argv], { encoding: "utf8" });
  const top = git("rev-parse", "--show-toplevel");
  const prefix = git("rev-parse", "--show-prefix").stdout.trim().replace(/\/$/, "");
  if (top.status !== 0 || !prefix) {
    console.error(`✗ ${target} is not a template folder in a git repository.`);
    process.exit(2);
  }
  const out = mkdtempSync(join(tmpdir(), "spaka-shoot-against-"));
  const archive = spawnSync("git", ["-C", top.stdout.trim(), "archive", against, prefix], { maxBuffer: 2 ** 31 });
  if (archive.status !== 0) {
    console.error(`✗ git could not take ${prefix} at ${against}: ${archive.stderr}`);
    process.exit(2);
  }
  const old = join(out, "template");
  mkdirSync(old);
  spawnSync("tar", ["-x", "-C", old], { input: archive.stdout });
  const before = join(out, "before");
  const after = join(out, "after");
  console.log(`The pages of ${prefix} at ${against}, then now, into ${out}:`);
  if (shoot(join(old, prefix), { pictures: before, pagesOnly: true, again: false }) !== 0) process.exit(1);
  if (shoot(folder, { pictures: after, pagesOnly: true, again: false }) !== 0) process.exit(1);
  const { compareMain } = await cli();
  process.exit(await compareMain(before, after, join(out, "diffs"), against));
} else {
  console.error(
    "Usage: pnpm template:check <folder or .zip> | template:install <folder> | template:shoot <folder> [--pages-only] [--no-again] [--width desktop|phone] [--into <folder> | --against <git ref>] | template:image find|use|generate … | template:snapshot | template:publish --to <folder> [--catalogue <path or address> | --empty] [--offline] | template:changed [base, origin/main] [--offline] | template:publish-script",
  );
  process.exit(2);
}
