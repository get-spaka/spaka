// Writing a file of a repository's commit into the project's folder, when it
// is opened from its repository or receives a commit: only at a path that
// stays in the folder, never through a link. Git's own checkout refuses these
// paths too; Spaka reads the commit's tree itself (ADR 0023).
import { randomBytes } from "node:crypto";
import { lstatSync, mkdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";

/** A step that names the folder's own `.git`, as Windows reads names too (trailing dots and spaces, its short name). */
const gitStep = (step: string) => {
  const name = step.toLowerCase().replace(/[. ]+$/, "");
  return name === ".git" || name === "git~1";
};

/** Whether a path a commit lists is one Spaka writes in the folder: relative, with `/`, and no step out of it. */
export function writablePath(path: string, windows = process.platform === "win32"): boolean {
  if (!path || path.startsWith("/") || /^[A-Za-z]:/.test(path)) return false;
  // A backslash is a name's own character elsewhere, a separator on Windows.
  if (windows && path.includes("\\")) return false;
  return path.split("/").every((step) => step !== "" && step !== "." && step !== ".." && !gitStep(step));
}

const present = (path: string) => {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
};

const within = (root: string, path: string) => {
  const rel = relative(root, path);
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !rel.startsWith(sep) && !/^[A-Za-z]:/.test(rel));
};

/**
 * Writes `content` at `path` in the folder `root`; false, with nothing written,
 * when the path leaves the folder, by its steps or a link on its way. What is
 * at the path itself, a link included, is replaced by the file, never written
 * through.
 */
export function writeIntoFolder(root: string, path: string, content: Buffer): boolean {
  if (!writablePath(path)) return false;
  const top = realpathSync(root);
  const file = join(root, path);
  let probe = dirname(file);
  while (!present(probe)) probe = dirname(probe);
  try {
    if (!within(top, realpathSync(probe))) return false;
  } catch {
    return false;
  }
  mkdirSync(dirname(file), { recursive: true });
  if (!within(top, realpathSync(dirname(file)))) return false;
  const next = join(dirname(file), `.spaka-sync-${randomBytes(6).toString("hex")}`);
  try {
    writeFileSync(next, content, { flag: "wx" });
    renameSync(next, file);
  } catch (e) {
    rmSync(next, { force: true });
    throw e;
  }
  return true;
}
