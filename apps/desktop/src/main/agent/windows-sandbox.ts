// Spaka's sandbox on Windows (ADR 0019, Q606, Q610): the launcher
// spaka-sandbox.exe (native/windows-sandbox/sandbox.c) runs a program under
// a restricted token that lets it write only in the folders granted to
// Spaka's SID, and read neither the maker's files nor their folder. Spaka
// grants the SID its folders, then starts each confined program through it.
import { execFile, execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import nodePath, { win32 } from "node:path";

type PlatformPath = typeof nodePath;

/** Spaka's SID, as in sandbox.c (Q609: one for all of Spaka). */
export const SANDBOX_SID = "S-1-5-21-3141592653-589793238-462643383-2797";

/** Google's Antigravity CLI's own SID (Q809), as in sandbox.c: its folder, with its Google token, is no other's. */
export const ANTIGRAVITY_SID = "S-1-5-21-3141592653-589793238-462643383-2798";

/** Whose SID a confinement grants and runs with: Spaka's, or Antigravity's own (Q809). */
export type SandboxIdentity = "spaka" | "antigravity";

const asArgs = (as: SandboxIdentity = "spaka") => (as === "antigravity" ? ["--as", "antigravity"] : []);

export type WindowsSandbox = {
  /** The launcher, spaka-sandbox.exe. */
  launcher: string;
  /** The folder of its copies that stand in for powershell.exe and pwsh.exe, to put first on a PATH. */
  shellDir: string;
};

/** The launcher and its stand-ins in a folder: the app's resources/sandbox, or out/sandbox in a checkout. */
export function windowsSandbox(dir: string): WindowsSandbox {
  return { launcher: win32.join(dir, "spaka-sandbox.exe"), shellDir: win32.join(dir, "shell") };
}

/** Windows PowerShell, the one every Windows has, which the agent's shell is (Q606). */
export function windowsPowerShell(env: Record<string, string | undefined> = process.env): string {
  const root = env.SystemRoot ?? env.SYSTEMROOT ?? env.windir ?? "C:\\Windows";
  return win32.join(root, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
}

/** The program and arguments that run `file` confined: the launcher, then the command after `--`. */
export function confined(
  sandbox: WindowsSandbox,
  file: string,
  args: string[],
  as?: SandboxIdentity,
): [string, string[]] {
  return [sandbox.launcher, [...asArgs(as), "--", file, ...args]];
}

/**
 * The variables that make the stand-ins in `shellDir` run the real
 * PowerShell confined, whichever of the two names a program looks for.
 */
export function standInEnv(powershell = windowsPowerShell()): Record<string, string> {
  return { SPAKA_SANDBOX_FOR_POWERSHELL: `${powershell}|`, SPAKA_SANDBOX_FOR_PWSH: `${powershell}|` };
}

export type Grants = {
  /** Folders the confined programs may change, and all they hold. */
  write?: string[];
  /** Folders they may read and run. */
  read?: string[];
  /** Folders whose attributes alone they may read: those above the others, which Node reads each of. */
  attributes?: string[];
  /** The program talks to Spaka over Node's IPC: Linux's sandbox closes the channel otherwise (linux-sandbox.ts). */
  ipc?: boolean;
};

/** The launcher's arguments for some grants. */
export function grantArgs({ write = [], read = [], attributes = [] }: Grants): string[] {
  return [
    ...write.flatMap((dir) => ["--grant", dir]),
    ...read.flatMap((dir) => ["--grant-read", dir]),
    ...attributes.flatMap((dir) => ["--attributes", dir]),
  ];
}

/**
 * Grants Spaka's SID these folders, or with `as`, Antigravity's (Q809). A folder that has its entry already is left
 * as it is; a new one is written down to each file it holds, once (about 1.4 s
 * for 5,000 files). Rejects with what the launcher said when one failed.
 */
export function grant(sandbox: WindowsSandbox, grants: Grants, as?: SandboxIdentity): Promise<void> {
  const granted = grantArgs(grants);
  if (!granted.length) return Promise.resolve();
  const args = [...asArgs(as), ...granted];
  return new Promise((done, failed) =>
    execFile(sandbox.launcher, args, { windowsHide: true, timeout: 120_000 }, (error, _out, err) =>
      error ? failed(new Error(String(err).trim() || error.message)) : done(),
    ),
  );
}

/**
 * Closes an unconfined process of Spaka's to the confined programs (Q811):
 * its access list and its threads', and those of all it starts from then on,
 * let in the maker and the system alone. The maker's default access list lets
 * the logon session's SID read a process's memory, where Spaka's main process
 * keeps the providers' keys and the git tokens: since Q812 the confined token
 * no longer holds it, and this is a second lock. Throws with what the launcher
 * said when it failed.
 */
export function protectProcess(sandbox: WindowsSandbox, pid: number = process.pid): void {
  try {
    execFileSync(sandbox.launcher, ["--protect", String(pid)], {
      windowsHide: true,
      timeout: 30_000,
      stdio: ["ignore", "ignore", "pipe"],
    });
  } catch (error) {
    const said = String((error as { stderr?: Buffer }).stderr ?? "").trim();
    throw new Error(said || (error as Error).message);
  }
}

/**
 * A folder's long name, as Windows writes it in full: the temporary folder
 * often comes as a short one (`C:\\Users\\RUNNER~1\\AppData\\…`), which a
 * comparison with the maker's folder would not find inside it. The path as it
 * is when it does not exist.
 */
export function longPath(dir: string): string {
  try {
    return realpathSync.native(dir);
  } catch {
    return dir;
  }
}

/**
 * The folders above `dir` inside `home`, `home` itself included, nearest
 * last: the ones whose attributes Node reads to find a file in `dir`. None
 * when `dir` is not inside `home`, where the maker's own rights do not reach.
 */
export function foldersAbove(dir: string, home: string, path: PlatformPath = nodePath): string[] {
  const top = path.resolve(home);
  const at = path.resolve(dir);
  const rel = path.relative(top, at);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return [];
  const folders: string[] = [];
  for (let up = path.dirname(at); up.length >= top.length; up = path.dirname(up)) {
    folders.unshift(up);
    if (up === top || path.dirname(up) === up) break;
  }
  return folders;
}

/**
 * Runs `file` confined, once the folders it needs are granted: those given,
 * besides the ones granted to every confined program. Rejects, rather than
 * run it unconfined, when a grant failed.
 */
export type Confine = (file: string, args: string[], needs?: Grants) => Promise<[string, string[]]>;

/**
 * The confinement for this app, or with `as`, for Antigravity alone: `always` granted at once (the projects, the
 * agent's temporary folder, the app), and each folder a program needs granted
 * the first time, with the attributes of the folders above it inside `home`.
 */
/**
 * The grants under way, one at a time for a launcher whichever SID they are for:
 * two over the same folder at once would each write down an access list
 * without the other's entry.
 */
const queues = new Map<string, Promise<void>>();

export function windowsConfine(
  sandbox: WindowsSandbox,
  home: string,
  always: Grants,
  /** Antigravity's own SID (Q809) in place of Spaka's, for its grants and its programs. */
  as?: SandboxIdentity,
): Confine & { ready: Promise<void>; grant: (grants: Grants) => Promise<void> } {
  // Each folder asked of a grant, with that grant: once done, it is granted; a
  // failed one is forgotten, to be asked again.
  const granted = new Map<string, Promise<void>>();
  const top = longPath(home);
  const ensure = (grants: Grants): Promise<void> => {
    const dirs = (list: string[] = []) => [...new Set(list.map(longPath))];
    const asked = {
      write: dirs(grants.write),
      read: dirs(grants.read),
      attributes: [] as string[],
    };
    asked.attributes = dirs([
      ...(grants.attributes ?? []),
      ...[...asked.write, ...asked.read].flatMap((dir) => foldersAbove(dir, top)),
    ]);
    const key = (kind: string, dir: string) => `${kind}:${dir.toLowerCase()}`;
    const pending: Promise<void>[] = [];
    const fresh = { write: [] as string[], read: [] as string[], attributes: [] as string[] };
    for (const kind of ["write", "read", "attributes"] as const)
      for (const dir of asked[kind]) {
        const under = granted.get(key(kind, dir));
        if (under) pending.push(under);
        else fresh[kind].push(dir);
      }
    const keys = (["write", "read", "attributes"] as const).flatMap((kind) => fresh[kind].map((d) => key(kind, d)));
    if (keys.length) {
      // One grant at a time for the launcher, whichever SID it is for.
      const before = queues.get(sandbox.launcher) ?? Promise.resolve();
      const mine = before.catch(() => {}).then(() => grant(sandbox, fresh, as));
      queues.set(sandbox.launcher, mine);
      for (const k of keys) granted.set(k, mine);
      mine.catch(() => {
        for (const k of keys) if (granted.get(k) === mine) granted.delete(k);
      });
      pending.push(mine);
    }
    // A program starts only once every folder it asked for is granted.
    return Promise.all(pending).then(() => {});
  };
  const ready = ensure(always);
  const confine = async (file: string, args: string[], needs: Grants = {}) => {
    await ensure(needs);
    return confined(sandbox, file, args, as);
  };
  return Object.assign(confine, { ready, grant: ensure });
}
