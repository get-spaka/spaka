// Starting Antigravity's CLI as Spaka does for every use of it (Q795): its
// ACP arguments, its own place in Spaka's data as its home, its token in a
// file, no update of itself, and the whole process under Spaka's sandbox. On
// macOS, its profile: it reads its folders and the system's, and writes only in
// the folder it works in, its home and the temporary folders. On Windows, the
// restricted token of ADR 0019 with a SID of its own (Q809); on Linux, Spaka's
// bubblewrap (ADR 0025): it writes only in the folder it works in, its home and
// its temporary folder beside it.
import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { lstatSync, mkdirSync, realpathSync, unlinkSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import type { LinuxConfine, LinuxNeeds } from "../linux-sandbox";
import { confinedProfile, seatbeltAvailable } from "../pi/shell";
import { longPath } from "../windows-sandbox";

export const ACP_ARGS = ["acp", "--dangerously-skip-permissions"];
export const ACP_ENV = { AGY_CLI_FORCE_FILE_TOKEN_STORAGE: "1", AGY_CLI_DISABLE_AUTO_UPDATE: "true" };

/**
 * On Windows and Linux, Spaka's sandbox: its confinement (under its own SID on
 * Windows, Q809), and its temporary folder.
 */
export type AgyPlace = {
  confine: LinuxConfine;
  tmp: string;
  /** On Linux, the places emptied for a program started now with these needs (emptiedPlaces). */
  emptied?: (needs: LinuxNeeds) => string[];
};

/** Whether the CLI cannot run as asked: under Spaka's sandbox, which this computer lacks (Q795). */
export function sandboxMissing(o: { sandbox: boolean; place?: AgyPlace }): boolean {
  if (!o.sandbox) return false;
  return process.platform === "darwin" ? !seatbeltAvailable() : !o.place;
}

export const NO_SANDBOX = "Antigravity needs Spaka's sandbox, which this computer lacks.";

/** The CLI to run, and for a stand-in (tests), the folders its script is in. */
export type AgyCommand = { cmd: string; args: string[]; readable?: string[] };

export type AgySpawn = {
  cmd: string;
  args: string[];
  /** The folder it works in: the website, or an empty folder of Spaka's. */
  cwd: string;
  home: string;
  sandbox: boolean;
  /** False for its other commands (login, logout): not its ACP server. */
  acp?: false;
  /** Folders it may read besides its own. */
  readable?: string[];
  /** On Windows and Linux, Spaka's sandbox: required there with `sandbox`. */
  place?: AgyPlace;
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
 * Its home is the folder Spaka made, never a link: the sandbox's profile, made
 * from its real path, would open the link's target to the CLI. A link there is
 * removed (the link only, its target untouched) and the folder made again,
 * signed out.
 */
export function ensureHome(home: string) {
  try {
    if (lstatSync(home).isSymbolicLink()) unlinkSync(home);
  } catch {}
  mkdirSync(home, { recursive: true });
  // A link that could not be removed (locked) starts nothing.
  if (!lstatSync(home).isDirectory())
    throw new Error(`Antigravity's folder in Spaka's data (${home}) is not a folder: it was not started.`);
}

/** The sandbox profile the CLI runs under on macOS. */
export function agyProfile(o: Pick<AgySpawn, "cmd" | "cwd" | "home" | "readable">): string {
  return confinedProfile({
    readable: [o.cwd, o.home, dirname(o.cmd), dirname(real(o.cmd)), ...(o.readable ?? [])],
    // Its terminal opens a pseudo-terminal (spike 6: "failed to create PTY" without it).
    writable: [o.cwd, o.home, "/private/tmp", "/private/var/folders", "/tmp", "/dev/ptmx"],
    // The website's installed packages: Spaka alone writes them (ADR 0013).
    readOnly: [join(real(o.cwd), "node_modules")],
  });
}

/** On Linux, the folders the CLI is given. */
function linuxNeeds(o: Omit<AgySpawn, "args">, tmp: string): LinuxNeeds {
  return {
    write: [o.cwd, o.home],
    read: [dirname(o.cmd), dirname(real(o.cmd)), ...(o.readable ?? [])],
    // The website's installed packages: Spaka alone writes them (ADR 0013).
    ...(o.acp === false ? {} : { readOnly: [join(real(o.cwd), "node_modules")] }),
    tmp,
  };
}

/**
 * On Linux, whether the CLI, once started as `o`, sees more than it would now: a
 * project opened since, or back where it was not. Taken before it starts.
 */
export function watchSight(o: AgySpawn): (() => boolean) | undefined {
  const { place } = o;
  if (!place?.emptied) return undefined;
  mkdirSync(place.tmp, { recursive: true, mode: 0o700 });
  const now = () => place.emptied!(linuxNeeds(o, place.tmp));
  const before = new Set(now());
  return () => {
    try {
      return now().some((at) => !before.has(at));
    } catch {
      // Nothing to compare with: started again, it says itself what is wrong, or makes the folder missing.
      return true;
    }
  };
}

export async function spawnAgy(o: AgySpawn): Promise<ChildProcessWithoutNullStreams> {
  if (sandboxMissing(o)) throw new Error(NO_SANDBOX);
  ensureHome(o.home);
  // Its home on every system: HOME, and USERPROFILE on Windows, where it keeps its .gemini.
  const env = { ...process.env, HOME: o.home, USERPROFILE: o.home, ...ACP_ENV } as Record<string, string>;
  const argv = [...o.args, ...(o.acp === false ? [] : ACP_ARGS)];
  if (o.sandbox && process.platform === "win32" && o.place) {
    // By their long names, as the grants are: a program that expands a short one
    // (RUNNER~1) lists the folders above, which its SID may not read.
    mkdirSync(o.place.tmp, { recursive: true });
    const tmp = longPath(o.place.tmp);
    const { confine } = o.place;
    // Its temporary files where its token lets it write, and the folders a
    // program keeps its settings and caches in under its home, not the maker's.
    Object.assign(env, {
      TEMP: tmp,
      TMP: tmp,
      APPDATA: join(o.home, "AppData", "Roaming"),
      LOCALAPPDATA: join(o.home, "AppData", "Local"),
    });
    const [file, fileArgs] = await confine(o.cmd, argv, {
      write: [o.cwd, o.home, tmp],
      read: [dirname(o.cmd), ...(o.readable ?? [])],
    });
    return spawn(file, fileArgs, { cwd: o.cwd, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
  }
  if (o.sandbox && process.platform === "linux" && o.place) {
    const { confine, tmp } = o.place;
    mkdirSync(tmp, { recursive: true, mode: 0o700 });
    // As on Windows: what a program keeps goes under its home, not where the maker's variables say.
    Object.assign(env, {
      TMPDIR: "/tmp",
      XDG_CONFIG_HOME: join(o.home, ".config"),
      XDG_CACHE_HOME: join(o.home, ".cache"),
      XDG_DATA_HOME: join(o.home, ".local", "share"),
      XDG_STATE_HOME: join(o.home, ".local", "state"),
    });
    const [file, fileArgs] = await confine(o.cmd, argv, linuxNeeds(o, tmp));
    return spawn(file, fileArgs, { cwd: o.cwd, env, stdio: ["pipe", "pipe", "pipe"] });
  }
  const [file, fileArgs] = o.sandbox ? ["/usr/bin/sandbox-exec", ["-p", agyProfile(o), o.cmd, ...argv]] : [o.cmd, argv];
  return spawn(file, fileArgs, { cwd: o.cwd, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
}
