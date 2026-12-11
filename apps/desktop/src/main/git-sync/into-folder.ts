// Writing a file of a repository's commit into the project's folder, when it
// is opened from its repository or receives a commit: only at a path that
// stays in the folder, never through a link. Git's own checkout refuses these
// paths too; Spaka reads the commit's tree itself (ADR 0023).
import { lstatSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";

/** Whether a path a commit lists is one Spaka writes in the folder: relative, with `/`, and no step out of it. */
export function writablePath(path: string): boolean {
  if (!path || path.includes("\\") || path.startsWith("/") || /^[A-Za-z]:/.test(path)) return false;
  return path.split("/").every((step) => step !== "" && step !== "." && step !== ".." && step.toLowerCase() !== ".git");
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
 * when the path leaves the folder, by its steps or a link on its way. A link at
 * the path itself is replaced by the file.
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
  try {
    if (lstatSync(file).isSymbolicLink()) rmSync(file);
  } catch {}
  writeFileSync(file, content);
  return true;
}
