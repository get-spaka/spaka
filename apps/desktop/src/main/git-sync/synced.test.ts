import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { synced, syncedFiles } from "./synced";

let project: string;
beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), "spaka-synced-"));
});
afterEach(() => rmSync(project, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

test("what goes to the repository: the history's files, with the parts of .spaka that make the project (Q724)", () => {
  for (const path of [
    "theme.css",
    "pages/index.liquid",
    "server/book.ts",
    "package.json",
    "pnpm-lock.yaml",
    "media/a.jpg",
  ])
    expect(synced(path), path).toBe(true);
  for (const path of [
    ".spaka/project.json",
    ".spaka/skills/menu/SKILL.md",
    ".spaka/connectors.json",
    ".spaka/plugins.json",
  ])
    expect(synced(path), path).toBe(true);
  for (const path of [
    "node_modules/htmx.org/index.js",
    ".env",
    ".git/HEAD",
    ".gitignore",
    "pages/.DS_Store",
    ".spaka/test-records/forms.json",
    ".spaka/adaptation/state.json",
    ".spaka/template-texts.json",
    ".spaka/gallery-samples.json",
    ".spaka/skills/menu/.hidden",
  ])
    expect(synced(path), path).toBe(false);
});

test("the files of a folder, sorted, with /", () => {
  const write = (path: string) => {
    mkdirSync(join(project, path, ".."), { recursive: true });
    writeFileSync(join(project, path), "x");
  };
  for (const path of [
    "theme.css",
    "pages/index.liquid",
    ".spaka/project.json",
    ".spaka/test-records/f.json",
    "node_modules/a/b.js",
    ".env",
  ])
    write(path);
  expect(syncedFiles(project)).toEqual([".spaka/project.json", "pages/index.liquid", "theme.css"]);
});
