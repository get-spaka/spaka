// The release notes of the next version of the app (Q757), docs/releases/X.Y.Z.md,
// assembled from the paragraph "Notes:" of each changeset it brings, by the
// version step of the pull request "chore: release" (`pnpm release:version`,
// before `changeset version` takes the changesets away). A change a maker sees
// has one, written in Spaka's voice (VOICE.md); a change they don't, none.
// The notes go under "New" (feat), "Improved" (perf, refactor, style and the
// others) and "Fixed" (fix), after what the file already holds: an introduction
// written ahead, on main. Matt reads them over before tagging the version. In
// pre-release mode (.changeset/pre.json), whose changesets stay from one
// pre-release to the next, the notes are written by hand.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const APP = "@spaka/desktop";

interface Changeset {
  id: string;
  summary: string;
  releases: { name: string; type: string }[];
}

interface Status {
  changesets: Changeset[];
  releases: { name: string; newVersion: string; changesets: string[] }[];
}

const SECTIONS = [
  ["New", (type: string) => type === "feat"],
  ["Improved", (type: string) => type !== "feat" && type !== "fix"],
  ["Fixed", (type: string) => type === "fix"],
] as const;

/** A changeset's "Notes:" paragraph, as one line, and the type of its Conventional Commits line. */
export function noteOf(summary: string): { type: string; note: string } | undefined {
  const paragraphs = summary.split(/\n\s*\n/).map((paragraph) => paragraph.trim());
  const note = paragraphs.find((paragraph) => paragraph.startsWith("Notes:"));
  if (!note) return undefined;
  const type = paragraphs[0]?.match(/^(\w+)(\([^)]*\))?!?:/)?.[1] ?? "";
  return { type, note: note.replace(/^Notes:\s*/, "").replace(/\s*\n\s*/g, " ") };
}

/** The notes of the version, after what the file held (`before`, empty for a new file). */
export function releaseNotes(changesets: Changeset[], before = ""): string {
  const notes = changesets
    .filter((changeset) => changeset.releases.some((release) => release.name === APP))
    .map((changeset) => noteOf(changeset.summary))
    .filter((note) => note !== undefined);
  const sections = SECTIONS.map(([title, holds]) => {
    const lines = notes.filter((note) => holds(note.type)).map((note) => `- ${note.note}`);
    return lines.length > 0 ? `## ${title}\n\n${lines.join("\n")}\n` : "";
  }).filter(Boolean);
  const body =
    sections.length > 0 ? sections.join("\n") : "Changes inside the app alone: nothing you see or do is different.\n";
  return before.trim() ? `${before.trimEnd()}\n\n${body}` : body;
}

function main(): void {
  const root = join(import.meta.dirname, "..");
  if (existsSync(join(root, ".changeset/pre.json"))) {
    console.log("Pre-release mode: the release notes are written by hand.");
    return;
  }
  const folder = mkdtempSync(join(tmpdir(), "spaka-release-notes-"));
  try {
    const output = join(folder, "status.json");
    execFileSync("pnpm", ["exec", "changeset", "status", `--output=${output}`], {
      cwd: root,
      stdio: "ignore",
      shell: process.platform === "win32",
    });
    const status = JSON.parse(readFileSync(output, "utf8")) as Status;
    const release = status.releases.find((r) => r.name === APP);
    if (!release) {
      console.log(`No changeset releases ${APP}: no release notes.`);
      return;
    }
    // A pre-release (0.3.0-rc.1) shares the notes of its version (release.yml).
    const version = release.newVersion.replace(/-.*$/, "");
    const file = join(root, "docs/releases", `${version}.md`);
    const before = existsSync(file) ? readFileSync(file, "utf8") : "";
    const brought = status.changesets.filter((changeset) => release.changesets.includes(changeset.id));
    writeFileSync(file, releaseNotes(brought, before));
    console.log(`Release notes of ${version}: docs/releases/${version}.md`);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

if (process.argv[1] === import.meta.filename) main();
