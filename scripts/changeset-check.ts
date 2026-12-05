// A pull request that changes the app carries a changeset for it (Q757): the
// app's code, its scripts, skills, build files and dependencies, and the
// packages it holds (packages/builder, packages/runtime); its tests and its
// whole-app checks need none. A changeset names "@spaka/desktop", or none at
// all for a change no release brings (`pnpm changeset --empty`). Reads the
// pull request's files on its input, one "<status>\t<path>" a line, the status
// as Git's letter (A, M, D…) or GitHub's word (added, modified…), and the
// changesets it adds from the checkout. The pull request "chore: release"
// (changeset-release/main), which takes the changesets away, needs none.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const APP = [
  /^apps\/desktop\/(src|scripts|skills|build|native|fonts|gallery)\//,
  /^apps\/desktop\/(package\.json|electron\.vite\.config\.ts)$/,
  /^packages\/(builder|runtime)\/(src\/|package\.json$)/,
];
const NOT_APP = /(\.test\.tsx?|\/__fixtures__\/.*)$/;

/** The files of the change that a release of the app brings. */
export function appFiles(paths: string[]): string[] {
  return paths.filter((path) => APP.some((re) => re.test(path)) && !NOT_APP.test(path));
}

/** Whether a changeset's text names the app, or no package at all (an empty one). */
export function coversApp(text: string): boolean {
  const front = text.match(/^---\r?\n([\s\S]*?)^---/m)?.[1] ?? "";
  return front.trim() === "" || /^\s*["']?@spaka\/desktop["']?\s*:/m.test(front);
}

/** What is wrong with the change, or nothing. */
export function problem(lines: string[], read: (path: string) => string | undefined): string | undefined {
  const files = lines.map((line) => line.split("\t")).filter((parts) => parts.length >= 2);
  const changed = appFiles(files.map((parts) => parts.at(-1)!));
  if (changed.length === 0) return undefined;
  const added = files
    .filter(([status]) => status!.toUpperCase().startsWith("A"))
    .map((parts) => parts.at(-1)!)
    .filter((path) => /^\.changeset\/[^/]+\.md$/.test(path) && path !== ".changeset/README.md");
  if (added.some((path) => coversApp(read(path) ?? ""))) return undefined;
  return [
    `This change to the app has no changeset (Q757): ${changed.slice(0, 5).join(", ")}${changed.length > 5 ? ", …" : ""}.`,
    'Run `pnpm changeset`, choose @spaka/desktop and the bump, then write the change as a Conventional Commits line ("fix(preview): what changes"),',
    'followed, when a maker sees it, by a paragraph "Notes: …" in Spaka\'s voice (VOICE.md) for the release notes.',
    "A change no release brings takes an empty one: `pnpm changeset --empty`.",
  ].join("\n");
}

function main(): void {
  if (process.env.GITHUB_HEAD_REF === "changeset-release/main") return;
  const root = join(import.meta.dirname, "..");
  const lines = readFileSync(0, "utf8").split(/\r?\n/).filter(Boolean);
  const found = problem(lines, (path) => {
    const file = join(root, path);
    return existsSync(file) ? readFileSync(file, "utf8") : undefined;
  });
  if (found) {
    console.error(found);
    process.exitCode = 1;
  } else console.log("✓ Changesets: nothing missing.");
}

if (process.argv[1] === import.meta.filename) main();
