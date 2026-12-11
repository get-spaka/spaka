// Starting Antigravity's CLI as Spaka does for every use of it (Q795): its
// ACP arguments, its own place in Spaka's data as its home, its token in a
// file, no update of itself, and on macOS the whole process under Spaka's
// sandbox profile: it reads its folders and the system's, and writes only in
// the folder it works in, its home and the temporary folders.
import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { lstatSync, realpathSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { confinedProfile } from "../pi/shell";

export const ACP_ARGS = ["acp", "--dangerously-skip-permissions"];
export const ACP_ENV = { AGY_CLI_FORCE_FILE_TOKEN_STORAGE: "1", AGY_CLI_DISABLE_AUTO_UPDATE: "true" };

export type AgySpawn = {
  cmd: string;
  args: string[];
  /** The folder it works in: the website, or an empty folder of Spaka's. */
  cwd: string;
  home: string;
  sandbox: boolean;
  /** Folders it may read besides its own. */
  readable?: string[];
};

/** A path as it really is, its missing end kept: the CLI names /var/folders as /private/var/folders. */
export function real(x: string): string {
  try {
    return realpathSync(x);
  } catch {
    const up = dirname(x);
    return up === x ? x : join(real(up), basename(x));
  }
}

/**
 * Its home must be the folder Spaka made, never a link: the sandbox's profile,
 * made from its real path, would open the link's target to the CLI.
 */
export function checkHome(home: string) {
  let link = false;
  try {
    link = lstatSync(home).isSymbolicLink();
  } catch {}
  if (link)
    throw new Error(`Antigravity's folder in Spaka's data (${home}) is a link, not a folder: it was not started.`);
}

export function spawnAgy(o: AgySpawn): ChildProcessWithoutNullStreams {
  checkHome(o.home);
  // Its home on every system: HOME, and USERPROFILE on Windows, where it keeps its .gemini.
  const env = { ...process.env, HOME: o.home, USERPROFILE: o.home, ...ACP_ENV } as Record<string, string>;
  const argv = [...o.args, ...ACP_ARGS];
  const [file, fileArgs] = o.sandbox
    ? [
        "/usr/bin/sandbox-exec",
        [
          "-p",
          confinedProfile({
            readable: [o.cwd, o.home, dirname(o.cmd), dirname(real(o.cmd)), ...(o.readable ?? [])],
            // Its terminal opens a pseudo-terminal (spike 6: "failed to create PTY" without it).
            writable: [o.cwd, o.home, "/private/tmp", "/private/var/folders", "/tmp", "/dev/ptmx"],
          }),
          o.cmd,
          ...argv,
        ],
      ]
    : [o.cmd, argv];
  return spawn(file, fileArgs, { cwd: o.cwd, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
}
