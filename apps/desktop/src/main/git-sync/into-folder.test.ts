import {
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { writablePath, writeIntoFolder } from "./into-folder";

let dir: string;
let root: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "spaka-into-folder-"));
  root = join(dir, "site");
  mkdirSync(join(root, "pages"), { recursive: true });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

test("a commit's path is written only when it stays in the folder", () => {
  for (const path of ["pages/index.liquid", ".spaka/project.json", ".github/workflows/deploy.yml", "a/.gitkeep"])
    expect(writablePath(path), path).toBe(true);
  for (const path of ["", "../x", "a/../../x", "./x", "a//b", "/etc/x", "C:/x", ".git/config", "a/.GIT/x", ".git./x"])
    expect(writablePath(path), path).toBe(false);
  // A backslash is a separator to Windows and to Spaka's walks of the folder; a colon names a stream on Windows.
  for (const path of ["a\\..\\x", "pages/a\\b.liquid"]) expect(writablePath(path, false), path).toBe(false);
  for (const path of ["GIT~1/config", ".git /x", ".git::$INDEX_ALLOCATION/hooks/x", "a:b"])
    expect(writablePath(path, true), path).toBe(false);
  expect(writablePath("notes/a:b", false)).toBe(true);
  expect(writeIntoFolder(root, "media/new/photo.txt", Buffer.from("x"))).toBe(true);
  expect(readFileSync(join(root, "media/new/photo.txt"), "utf8")).toBe("x");
  expect(writeIntoFolder(root, "a/../../escaped.txt", Buffer.from("x"))).toBe(false);
  expect(existsSync(join(dir, "escaped.txt"))).toBe(false);
});

test("never through a link: one on the way leading out is refused, one at the path itself is replaced", () => {
  mkdirSync(join(dir, "outside"));
  symlinkSync(join(dir, "outside"), join(root, "linked"));
  expect(writeIntoFolder(root, "linked/x.txt", Buffer.from("x"))).toBe(false);
  expect(writeIntoFolder(root, "linked/deeper/x.txt", Buffer.from("x"))).toBe(false);
  expect(existsSync(join(dir, "outside/x.txt"))).toBe(false);
  expect(existsSync(join(dir, "outside/deeper"))).toBe(false);
  writeFileSync(join(dir, "theirs.txt"), "keep");
  symlinkSync(join(dir, "theirs.txt"), join(root, "pages/index.liquid"));
  symlinkSync(join(dir, "nowhere.txt"), join(root, "pages/about.liquid"));
  expect(writeIntoFolder(root, "pages/index.liquid", Buffer.from("<h1>Hi</h1>"))).toBe(true);
  expect(writeIntoFolder(root, "pages/about.liquid", Buffer.from("<h1>About</h1>"))).toBe(true);
  expect(readFileSync(join(dir, "theirs.txt"), "utf8")).toBe("keep");
  expect(existsSync(join(dir, "nowhere.txt"))).toBe(false);
  expect(lstatSync(join(root, "pages/index.liquid")).isSymbolicLink()).toBe(false);
  expect(readFileSync(join(root, "pages/index.liquid"), "utf8")).toBe("<h1>Hi</h1>");
  // Nor through a second name of a file elsewhere: the file at the path is replaced.
  writeFileSync(join(dir, "shared.txt"), "keep");
  linkSync(join(dir, "shared.txt"), join(root, "pages/shared.liquid"));
  expect(writeIntoFolder(root, "pages/shared.liquid", Buffer.from("new"))).toBe(true);
  expect(readFileSync(join(dir, "shared.txt"), "utf8")).toBe("keep");
  expect(readFileSync(join(root, "pages/shared.liquid"), "utf8")).toBe("new");
  // A file replaced keeps its mode.
  if (process.platform !== "win32") {
    writeFileSync(join(root, "run.sh"), "old", { mode: 0o755 });
    writeIntoFolder(root, "run.sh", Buffer.from("new"));
    expect(statSync(join(root, "run.sh")).mode & 0o777).toBe(0o755);
  }
  // A link that stays in the folder leads where it says.
  symlinkSync(join(root, "pages"), join(root, "inside"));
  expect(writeIntoFolder(root, "inside/contact.liquid", Buffer.from("c"))).toBe(true);
  expect(readFileSync(join(root, "pages/contact.liquid"), "utf8")).toBe("c");
});
