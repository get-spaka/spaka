// What a Git sync sends to the repository (Q724): the project's files as the
// history keeps them, without the preview's test records, with the parts of
// Spaka's folder that make the project, so that a clone opens in Spaka as it was.
import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { tracked } from "../history/history";

/** The parts of `.spaka` that go to the repository: the project's identity, its own skills, connectors and plugins. */
export const SPAKA_PARTS = [".spaka/project.json", ".spaka/skills", ".spaka/connectors.json", ".spaka/plugins.json"];

const TEST_RECORDS = ".spaka/test-records";

/** Whether a path of the project (with `/`, relative to its folder) goes to the repository. */
export function synced(path: string): boolean {
  if (path === TEST_RECORDS || path.startsWith(`${TEST_RECORDS}/`)) return false;
  if (path === ".spaka") return true;
  const part = SPAKA_PARTS.find((p) => path === p || path.startsWith(`${p}/`));
  if (part)
    return !path
      .split("/")
      .slice(1)
      .some((name) => name.startsWith("."));
  return tracked(path);
}

/** The files of a project that go to the repository, with `/`, sorted. */
export function syncedFiles(projectDir: string): string[] {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const abs = join(dir, entry.name);
      const rel = relative(projectDir, abs).split("\\").join("/");
      if (!synced(rel)) continue;
      if (entry.isDirectory()) walk(abs);
      else if (entry.isFile()) files.push(rel);
    }
  };
  if (existsSync(projectDir)) walk(projectDir);
  return files.sort();
}
