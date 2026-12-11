// Reading, from Spaka's main process, a file Antigravity wrote in its own
// place (`.gemini/antigravity-cli/brain/`): its images (keep_image) and its
// plan. The CLI may write there, links included, while Spaka reads outside
// its sandbox: a link to elsewhere, at any step of the path, would hand the
// maker's own files to the website. So the place is built from Spaka's own
// folder for the CLI, never by following a link, and the file is opened with
// no link on its path: on macOS with O_NOFOLLOW_ANY, which refuses one at any
// step, at once. Elsewhere (on Windows, a junction the CLI made), the file
// opened is checked afterward to be the one its real path names, inside the place.
import { constants } from "node:fs";
import { open, stat } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { real } from "./spawn";

/** macOS 11's O_NOFOLLOW_ANY, which Node does not name. */
const O_NOFOLLOW_ANY = 0x20000000;

export type BrainRead =
  | { bytes: Buffer; mtimeMs: number }
  | { problem: "outside" | "missing" | "not-a-file" | "too-large" };

/**
 * The CLI's home as Spaka made it: its parent as it really is (Spaka's data,
 * which the CLI cannot change), then its name, never followed: a home the CLI
 * made a link is opened by no read.
 */
export function homeOf(home: string): string {
  const named = resolve(home);
  return join(real(dirname(named)), basename(named));
}

/** Whether `path` is the home's own, no link on its way leading elsewhere: the CLI's token. */
export function ownFile(home: string, path: string): boolean {
  return real(path).startsWith(homeOf(home) + sep);
}

/** The CLI's place under its home, its names never followed. */
export function brainOf(home: string): string {
  return join(homeOf(home), ".gemini", "antigravity-cli", "brain");
}

/** `path` as a path under the CLI's place, its home named as Spaka names it or as it really is; none elsewhere. */
export function inBrain(home: string, path: string): string | undefined {
  const named = resolve(home);
  let file = resolve(path);
  if (file.startsWith(named + sep)) file = homeOf(home) + file.slice(named.length);
  const brain = brainOf(home);
  return file.startsWith(brain + sep) && real(file).startsWith(brain + sep) ? file : undefined;
}

/**
 * Opens a file for reading with no link at any step of its path on macOS, none
 * at its end elsewhere; without waiting, so that a pipe there blocks nothing.
 */
export function openNoLinks(file: string) {
  const flags =
    constants.O_RDONLY |
    (constants.O_NONBLOCK ?? 0) |
    (process.platform === "darwin" ? O_NOFOLLOW_ANY : (constants.O_NOFOLLOW ?? 0));
  return open(file, flags);
}

/** The file's bytes, at most `maxBytes`, read from the file opened with no link on its path. */
export async function readBrainFile(home: string, path: string, maxBytes: number): Promise<BrainRead> {
  const file = inBrain(home, path);
  if (!file) return { problem: "outside" };
  const handle = await openNoLinks(file).catch((e: NodeJS.ErrnoException) => e);
  if (handle instanceof Error) return { problem: handle.code === "ELOOP" ? "outside" : "missing" };
  try {
    const info = await handle.stat();
    if (!info.isFile()) return { problem: "not-a-file" };
    // A hard link to a file elsewhere is no file the CLI made.
    if (info.nlink > 1) return { problem: "outside" };
    // Without O_NOFOLLOW_ANY, a link swapped in on the way: the file opened must be
    // the one the place's real path names now, which no link can make both.
    if (process.platform !== "darwin" && !(await sameAsInBrain(home, path, info))) return { problem: "outside" };
    if (info.size > maxBytes) return { problem: "too-large" };
    const bytes = Buffer.alloc(info.size);
    let read = 0;
    while (read < info.size) {
      const { bytesRead } = await handle.read(bytes, read, info.size - read, read);
      if (!bytesRead) break;
      read += bytesRead;
    }
    return { bytes: bytes.subarray(0, read), mtimeMs: info.mtimeMs };
  } finally {
    await handle.close();
  }
}

/** Whether the file opened (`opened`) is the file at `path`'s real path, inside the place. */
async function sameAsInBrain(home: string, path: string, opened: { dev: number; ino: number }): Promise<boolean> {
  const file = inBrain(home, path);
  if (!file) return false;
  const now = await stat(real(file)).catch(() => undefined);
  return !!now && now.dev === opened.dev && now.ino === opened.ino;
}
