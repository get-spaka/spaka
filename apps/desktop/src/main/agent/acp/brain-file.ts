// Reading, from Spaka's main process, a file Antigravity wrote in its own
// place (`.gemini/antigravity-cli/brain/`): its images (keep_image) and its
// plan. The CLI may write there, links included, while Spaka reads outside
// its sandbox: a link to elsewhere, at any step of the path, would hand the
// maker's own files to the website. So the place is built from Spaka's own
// folder for the CLI, never by following a link, and the file is opened with
// no link on its path: on macOS with O_NOFOLLOW_ANY, which refuses one at any
// step, at once. On Windows, where the CLI may make a junction with no right
// needed, the file is read under the CLI's own SID (Q809) by PowerShell: a
// junction to a file of the maker's leads to a file that SID cannot read.

import { execFile } from "node:child_process";
import { constants, mkdirSync } from "node:fs";
import { open } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { longPath, windowsPowerShell } from "../windows-sandbox";
import { type AgyWindows, real } from "./spawn";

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
export async function readBrainFile(
  home: string,
  path: string,
  maxBytes: number,
  windows?: AgyWindows,
): Promise<BrainRead> {
  const file = inBrain(home, path);
  if (!file) return { problem: "outside" };
  // On Windows under Spaka's sandbox, read under the CLI's SID; a CLI run without
  // it (checks only: Spaka never runs it so) is read as on Linux.
  if (process.platform === "win32" && windows) return readConfined(windows, file, maxBytes);
  const handle = await openNoLinks(file).catch((e: NodeJS.ErrnoException) => e);
  if (handle instanceof Error) return { problem: handle.code === "ELOOP" ? "outside" : "missing" };
  try {
    const info = await handle.stat();
    if (!info.isFile()) return { problem: "not-a-file" };
    // A hard link to a file elsewhere is no file the CLI made.
    if (info.nlink > 1) return { problem: "outside" };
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

// What PowerShell answers: the bytes in base64, a space, the time of its last change.
const READ = [
  "$ErrorActionPreference = 'Stop'",
  "if (-not (Test-Path -LiteralPath $env:SPAKA_BRAIN_FILE)) { exit 3 }",
  "$f = Get-Item -LiteralPath $env:SPAKA_BRAIN_FILE -Force",
  "if ($f.PSIsContainer) { exit 4 }",
  "if ($f.Length -gt [long]$env:SPAKA_BRAIN_MAX) { exit 5 }",
  "$t = ([DateTimeOffset]$f.LastWriteTimeUtc).ToUnixTimeMilliseconds()",
  "[Console]::Out.Write([Convert]::ToBase64String([IO.File]::ReadAllBytes($f.FullName)) + ' ' + $t)",
].join("; ");

/** On Windows, the file read under the CLI's own SID (Q809): refused, wherever a junction leads, unless it may read it. */
export async function readConfined(windows: AgyWindows, named: string, maxBytes: number): Promise<BrainRead> {
  mkdirSync(windows.tmp, { recursive: true });
  // By their long names: PowerShell expands a short one (RUNNER~1) by listing
  // the folders above, which the CLI's SID may not read.
  const tmp = longPath(windows.tmp);
  const file = longPath(named);
  const [program, args] = await windows.confine(
    windowsPowerShell(),
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", READ],
    { write: [tmp] },
  );
  const env = {
    ...process.env,
    SPAKA_BRAIN_FILE: file,
    SPAKA_BRAIN_MAX: String(maxBytes),
    TEMP: tmp,
    TMP: tmp,
  };
  return new Promise((done) =>
    execFile(
      program,
      args,
      { cwd: tmp, env, windowsHide: true, timeout: 60_000, maxBuffer: Math.ceil(maxBytes * 1.4) + 1024 },
      (error, out, err) => {
        const code = (error as { code?: unknown } | null)?.code;
        if (code === 3) return done({ problem: "missing" });
        if (code === 4) return done({ problem: "not-a-file" });
        if (code === 5) return done({ problem: "too-large" });
        // Refused under its SID (a junction to the maker's files), or anything else gone wrong.
        if (error) {
          console.warn(`Antigravity's file ${file} was not read: ${String(err).trim() || error.message}`);
          return done({ problem: "outside" });
        }
        // The bytes, empty for an empty file, then the time after the last space.
        const text = String(out).trimEnd();
        const space = text.lastIndexOf(" ");
        done({
          bytes: Buffer.from(text.slice(0, Math.max(0, space)), "base64"),
          mtimeMs: Number(text.slice(space + 1)) || 0,
        });
      },
    ),
  );
}
