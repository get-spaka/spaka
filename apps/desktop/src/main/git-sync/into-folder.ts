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
  // A backslash is a separator to Spaka's own walks of the folder (and to Windows), so never a name's.
  if (!path || path.includes("\\") || path.startsWith("/") || /^[A-Za-z]:/.test(path)) return false;
  return path
    .split("/")
    .every(
      (step) => step !== "" && step !== "." && step !== ".." && !gitStep(step) && !(windows && step.includes(":")),
    );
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
    writeFileSync(next, content, { flag: "wx", mode: modeOf(file) });
    patiently(() => renameSync(next, file));
  } catch (e) {
    try {
      patiently(() => rmSync(next, { force: true }));
    } catch {}
    throw e;
  }
  return true;
}

/** The mode of the regular file at `path`, kept when it is replaced; the usual one for a new file. */
function modeOf(path: string): number {
  try {
    const stat = lstatSync(path);
    if (stat.isFile()) return stat.mode & 0o777;
  } catch {}
  return 0o666;
}

/** Windows holds a file a moment after it is written (its antivirus, its indexer): tried again a few times. */
function patiently(act: () => void) {
  for (let attempt = 0; ; attempt++) {
    try {
      act();
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (attempt >= 5 || !["EPERM", "EACCES", "EBUSY"].includes(code ?? "") || process.platform !== "win32") throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50 * (attempt + 1));
    }
  }
}
