// A pull request that changes the app carries a changeset for it (Q757): the
// app's code, its scripts, skills, build files and dependencies, and the
// packages it holds (packages/builder, packages/runtime); its tests and its
// whole-app checks need none. A changeset names "@spaka/desktop", or none at
// all for a change no release brings (`pnpm changeset --empty`). Reads the
// pull request's files on its input, one "<status>\t<path>" a line, the status
// as Git's letter (A, M, D…) or GitHub's word (added, modified…), and the
// changesets it adds from the checkout. The pull request "chore: release"
// (changeset-release/main), which takes the changesets away, needs none.
// Each changeset it adds starts with a Conventional Commits line whose subject
// starts with a verb in the imperative (Q759): that line goes into CHANGELOG.md.
// While the app is in pre-release mode (.changeset/pre.json), no changeset
// added or changed may bring the candidates past the version they try, as a
// minor does from 0.2.1-rc.0 to 0.3.0-rc.1 (Q813).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { header } from "./imperative.mjs";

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

/** What is wrong with a changeset's first line, or nothing; an empty changeset has none. */
export function firstLine(text: string): string | undefined {
  const summary = text.replace(/^---\r?\n[\s\S]*?^---\r?\n?/m, "").trim();
  const line = summary.split(/\r?\n/)[0]?.trim();
  return line ? header(line) : undefined;
}

/** The version a package.json names, if it reads. */
function versionOf(text: string | undefined): string | undefined {
  try {
    return text ? (JSON.parse(text) as { version?: string }).version : undefined;
  } catch {
    return undefined;
  }
}

/** The bump a changeset gives the app, if it names it. */
export function appBump(text: string): string | undefined {
  const front = text.match(/^---\r?\n([\s\S]*?)^---/m)?.[1] ?? "";
  return front.match(/^\s*["']?@spaka\/desktop["']?\s*:\s*["']?(\w+)/m)?.[1];
}

/**
 * What a changeset's bump does to a release candidate (the app's version, 0.2.1-rc.0): a problem
 * when it brings the candidates past the version they try, as a minor does from 0.2.1-rc.0 to
 * 0.3.0-rc.1; from 0.3.0-rc.0, a minor stays on 0.3.0 (Q813).
 */
export function overshoot(bump: string | undefined, version: string | undefined): string | undefined {
  const parts = version?.match(/^(\d+)\.(\d+)\.(\d+)-/);
  if (!parts || (bump !== "minor" && bump !== "major")) return undefined;
  const [minor, patch] = [Number(parts[2]), Number(parts[3])];
  const passes = bump === "minor" ? patch > 0 : minor > 0 || patch > 0;
  const tried = `${parts[1]}.${parts[2]}.${parts[3]}`;
  return passes
    ? `a ${bump} changeset brings the candidates past ${tried}, the version they try; make it a patch (Q813).`
    : undefined;
}

const CHANGESET = (path: string) => /^\.changeset\/[^/]+\.md$/.test(path) && path !== ".changeset/README.md";

/** What is wrong with the change, or nothing. */
export function problem(lines: string[], read: (path: string) => string | undefined): string | undefined {
  const files = lines.map((line) => line.split("\t")).filter((parts) => parts.length >= 2);
  const changesets = (statuses: RegExp) =>
    files
      .filter(([status]) => statuses.test(status!))
      .map((parts) => parts.at(-1)!)
      .filter(CHANGESET);
  const added = changesets(/^a/i);
  // Added, modified, renamed or copied (Git's letters or GitHub's words, "removed" aside):
  // a changeset made a minor afterwards counts too.
  const kept = changesets(/^(a|m|r(?!emoved)|c)/i);
  const pre = read(".changeset/pre.json") !== undefined;
  const version = pre ? versionOf(read("apps/desktop/package.json")) : undefined;
  if (pre && !version)
    return "The app's version can't be read from apps/desktop/package.json, so the candidates' bumps can't be checked (Q813).";
  const wrong = kept.flatMap((path) => {
    const text = read(path) ?? "";
    const found = added.includes(path) ? firstLine(text) : undefined;
    const past = overshoot(appBump(text), version);
    return [found, past].filter((p) => p !== undefined).map((p) => `${path}: ${p}`);
  });
  if (wrong.length > 0) return wrong.join("\n");
  const changed = appFiles(files.map((parts) => parts.at(-1)!));
  if (changed.length === 0) return undefined;
  if (added.some((path) => coversApp(read(path) ?? ""))) return undefined;
  return [
    `This change to the app has no changeset (Q757): ${changed.slice(0, 5).join(", ")}${changed.length > 5 ? ", …" : ""}.`,
    'Run `pnpm changeset`, choose @spaka/desktop and the bump, then write the change as a Conventional Commits line whose subject starts with a verb in the imperative ("fix(preview): wait for the server process"),',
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
