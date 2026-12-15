// Spaka's sandbox on Linux (ADR 0025): a bubblewrap of Spaka's own
// (scripts/build-linux-sandbox.mjs) runs a program in namespaces where the
// system is read-only, the maker's folders are empty but for those given, and
// a seccomp filter refuses the sockets through which the desktop would run a
// command outside. Nothing runs unconfined where it does not start (Q816): a
// real confined program is tried before the first one.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  closeSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join } from "node:path";
import type { SandboxCause, SandboxFailure } from "../../shared/ipc";
import type { Grants } from "./windows-sandbox";

export type LinuxSandbox = {
  /** What starts bubblewrap (native/linux-sandbox/launch.c). */
  launcher: string;
  /** Spaka's bubblewrap. */
  bwrap: string;
  /** The seccomp filter it is given. */
  filter: string;
  /** What stands in for bash as Claude's shell: the launcher again, under that name. */
  shell: string;
};

/** The sandbox in a folder: the app's resources/sandbox, or out/sandbox in a checkout. */
export function linuxSandbox(dir: string): LinuxSandbox {
  return {
    launcher: join(dir, "spaka-sandbox"),
    bwrap: join(dir, "bwrap"),
    filter: join(dir, "filter.bpf"),
    shell: join(dir, "shell", "bash"),
  };
}

/** What a confined program needs, besides the system. */
export type LinuxNeeds = Grants & {
  /** Folders inside the writable ones that stay read-only. One that is missing is made: a mount covers only what is there. */
  readOnly?: string[];
  /** The agent's temporary folder, writable, which is /tmp for the program too. */
  tmp?: string;
};

/**
 * The places that hold the maker's files or the system's talk, empty for a
 * confined program: homes, disks, sockets, logs, dumps of crashed programs'
 * memory, mail.
 */
const HIDDEN = [
  "/home",
  "/root",
  "/media",
  "/mnt",
  "/run",
  "/tmp",
  "/var/tmp",
  "/var/log",
  "/var/crash",
  "/var/lib/systemd/coredump",
  "/var/mail",
  "/var/spool",
];

const inside = (path: string, dir: string) => path === dir || path.startsWith(dir === "/" ? "/" : `${dir}/`);
const depth = (path: string) => path.split("/").filter(Boolean).length;

/** What /etc/resolv.conf leads to in /run, for names to resolve: its folder, as the file is replaced when the network changes. */
function resolver(): string[] {
  try {
    const file = realpathSync("/etc/resolv.conf");
    if (!inside(file, "/run")) return [];
    return [dirname(file) === "/run" ? file : dirname(file)];
  } catch {
    return [];
  }
}

/**
 * A folder that must stay read-only, made when it is missing, so that the
 * program cannot make it. Throws for a link, which would keep another folder
 * read-only than the one the program then reaches.
 */
function fixedFolder(dir: string): string {
  const at = join(realpathSync(dirname(dir)), dir.slice(dirname(dir).length + 1));
  if (!lstatSync(at, { throwIfNoEntry: false })) mkdirSync(at);
  if (!lstatSync(at).isDirectory()) throw new Error(`${dir} is not a folder: remove it, then try again`);
  return at;
}

/**
 * The links on the way to a folder, each with the real path it leads to: a
 * confined program is given the real folders, and paths written through a link
 * (~/Documents on another disk) go on working only if the link is there too.
 */
function linksTo(path: string, found = new Map<string, string>()): Map<string, string> {
  let at = "/";
  for (const part of path.split("/").filter(Boolean)) {
    const next = join(at, part);
    if (!lstatSync(next, { throwIfNoEntry: false })?.isSymbolicLink()) {
      at = next;
      continue;
    }
    if (!existsSync(next)) break;
    at = realpathSync(next);
    found.set(next, at);
  }
  return found;
}

const real = (path: string) => (existsSync(path) ? realpathSync(path) : path);

/** The folders no mount may replace whole: the system would go with them. */
const holdsSystem = (dir: string) =>
  ["/usr", "/etc", "/opt", "/var/lib"].map(real).some((system) => inside(system, dir));

/**
 * Where to mount an empty folder for a place to be hidden: its real path, or
 * none when there is no folder there. The path is walked one name at a time,
 * links followed by hand, so that the folder where the walk stops is the real
 * one, whatever links the place is named through.
 *
 * It stops early at a folder that lets no one in (its rights taken away) or at
 * a name that does not answer (a dead network disk). That folder is hidden
 * whole, rather than left to a program that may give the rights back, and
 * without refusing every program for it. `given` are the folders this program
 * has at their own place: one of them in there would show through, with the
 * place perhaps, so that program is refused.
 */
export function emptyPlace(dir: string, given: string[]): string | undefined {
  let at = "/";
  let folder = true;
  let links = 0;
  const names = dir.split("/");
  for (let name = names.shift(); name !== undefined; name = names.shift()) {
    if (!name || name === ".") continue;
    if (name === "..") {
      at = dirname(at);
      continue;
    }
    const next = join(at, name);
    try {
      const found = lstatSync(next, { throwIfNoEntry: false });
      if (!found) return undefined;
      if (found.isSymbolicLink()) {
        // A loop leads to no folder.
        if (++links > 40) return undefined;
        const to = readlinkSync(next);
        if (isAbsolute(to)) at = "/";
        names.unshift(...to.split("/"));
        continue;
      }
      folder = found.isDirectory();
      at = next;
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      // A file where the path has a folder: the place is gone.
      if (code === "ENOTDIR") return undefined;
      const shut = code === "EACCES";
      // Past a name that does not answer, nothing given can be: only the folder that holds it counts.
      if (given.some((own) => (shut ? inside(own, at) : own === at)))
        throw new Error(`${dir} cannot be hidden: ${next} cannot be reached`);
      // On the system's own side, read-only: no program can give the rights back there.
      return holdsSystem(at) ? undefined : at;
    }
  }
  return folder ? at : undefined;
}

/** The folders between `top` and `dir`, both left out, outermost first. */
function between(top: string, dir: string): string[] {
  const folders: string[] = [];
  for (let at = dirname(dir); at !== top && inside(at, top); at = dirname(at)) folders.unshift(at);
  return folders;
}

/**
 * bubblewrap's arguments, up to the program's own. `hidden` are the places
 * emptied besides HIDDEN: the maker's home, wherever it is, Spaka's data and
 * the projects. Mounts go from the outermost folder in, so that each shows
 * over those that hold it.
 */
export function bwrapArgs(needs: LinuxNeeds, hidden: string[] = []): string[] {
  const readable = (needs.read ?? []).filter((dir) => existsSync(dir));
  const write = (needs.write ?? []).map((dir) => realpathSync(dir));
  const tmp = needs.tmp ? realpathSync(needs.tmp) : undefined;
  const read = [...readable.map((dir) => realpathSync(dir)), ...resolver()];
  // One mount a place: the last said here wins.
  const mounts = new Map<string, [string, ...string[]]>();
  for (const dir of read) mounts.set(dir, ["--ro-bind", dir, dir]);
  if (tmp) mounts.set("/tmp", ["--bind", tmp, "/tmp"]);
  for (const dir of [...write, ...(tmp ? [tmp] : [])]) mounts.set(dir, ["--bind", dir, dir]);
  for (const dir of (needs.readOnly ?? []).map(fixedFolder)) mounts.set(dir, ["--ro-bind", dir, dir]);
  /** The innermost mount that holds a path. */
  const over = (path: string) =>
    [...mounts]
      .filter(([dir]) => inside(path, dir))
      .reduce<[string, string[]] | undefined>(
        (best, mount) => (best && depth(best[0]) >= depth(mount[0]) ? best : mount),
        undefined,
      );
  const given = [...mounts].flatMap(([dir, [, source]]) => (source === dir ? [dir] : []));
  const empty = [...new Set([...HIDDEN, ...hidden].flatMap((dir) => emptyPlace(dir, given) ?? []))];
  for (const dir of empty.sort((a, b) => depth(a) - depth(b))) {
    if (mounts.has(dir)) continue;
    const [top, [kind, source]] = over(dir) ?? ["/", ["--ro-bind", "/"]];
    // Already in an empty place, or in /tmp, which is another folder: its name is not shown either.
    if (kind === "--tmpfs" || source !== top) continue;
    mounts.set(dir, ["--tmpfs", dir]);
    // In a folder the program writes (a project that holds another), those on the way are mounted on
    // themselves: moved or removed, they would take the place elsewhere, where the next program finds it.
    if (kind === "--bind") for (const at of between(top, dir)) if (!mounts.has(at)) mounts.set(at, ["--bind", at, at]);
  }
  const ordered = [...mounts].sort(([a], [b]) => depth(a) - depth(b));
  // The links in an emptied place, which went with the rest.
  const links = new Map<string, string>();
  for (const path of [...readable, ...(needs.write ?? []), ...(needs.tmp ? [needs.tmp] : [])]) linksTo(path, links);
  const lost = [...links].filter(([link]) => over(link)?.[1][0] === "--tmpfs");
  return [
    ...["--ro-bind", "/", "/", "--dev", "/dev", "--proc", "/proc"],
    ...ordered.flatMap(([, mount]) => mount),
    ...lost.flatMap(([link, to]) => ["--symlink", to, link]),
    // An empty folder takes no file either: it would vanish with the program, without a word.
    ...ordered.flatMap(([dir, [kind]]) => (kind === "--tmpfs" ? ["--remount-ro", dir] : [])),
    ...["--unshare-user", "--unshare-pid", "--unshare-ipc", "--unshare-cgroup-try", "--disable-userns"],
    ...["--cap-drop", "ALL", "--new-session", "--die-with-parent"],
  ];
}

/**
 * The places to hide from every confined program of the app, but the folders
 * each is given: the home, Spaka's data, the projects, and the folders the
 * desktop has the maker's files and settings in when they are elsewhere, those
 * its environment names and `named` (Documents and the like). Never one that
 * holds the system.
 */
export function placesToHide(places: {
  home: string;
  dataDir: string;
  projectsDir: string;
  projects: string[];
  named: string[];
  env: NodeJS.ProcessEnv;
}): string[] {
  const { home, dataDir, projectsDir, projects, named, env } = places;
  const settings = ["XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME", "XDG_STATE_HOME", "XDG_RUNTIME_DIR"];
  const elsewhere = [...settings.map((name) => env[name] ?? ""), ...named].filter(
    (dir) => isAbsolute(dir) && !holdsSystem(real(dir)),
  );
  return [...new Set([home, dataDir, projectsDir, ...elsewhere, ...projects])];
}

/**
 * A folder of Spaka's that confined programs write in, made anew. What they
 * left is moved aside at once, whatever it is, and removed in the background by
 * the system's own chmod and rm: a tree made to be endless, or without rights,
 * neither keeps Spaka from starting nor stays in reach. What rm cannot remove
 * stays aside, hidden, and is tried again at the next start. Never throws; what
 * could not be done here is returned, to be logged.
 */
export function freshFolder(dir: string): string | undefined {
  let failed: string | undefined;
  const attempt = (f: () => void) => {
    try {
      f();
    } catch (error) {
      failed ??= (error as Error).message;
    }
  };
  const parent = dirname(dir);
  const aside = `${basename(dir)}-old-`;
  attempt(() => {
    // Beside it: moved into another folder, it would need rights a program may have taken away.
    if (lstatSync(dir, { throwIfNoEntry: false })) renameSync(dir, join(parent, `${aside}${randomUUID()}`));
  });
  attempt(() => mkdirSync(dir, { recursive: true, mode: 0o700 }));
  attempt(() => {
    // Those of an earlier start too, stopped before its end.
    const old = readdirSync(parent).filter((name) => name.startsWith(aside));
    if (!old.length) return;
    const command = 'for old; do chmod -R u+rwX "$old"; rm -rf "$old"; done';
    const paths = old.map((name) => join(parent, name));
    const child = spawn("/bin/sh", ["-c", command, "sh", ...paths], { stdio: "ignore", detached: true });
    child.on("error", () => {});
    child.unref();
  });
  return failed;
}

/**
 * The places really emptied for a program started now: folders that are there,
 * by their real path, each told apart from one made again since. A program
 * already running sees those that were not in this list when it started.
 */
export function emptiedPlaces(needs: LinuxNeeds, hidden: string[] = []): string[] {
  const args = bwrapArgs(needs, hidden);
  return args.flatMap((arg, i) => {
    if (arg !== "--tmpfs") return [];
    // Its birth too, where the disk records it: a folder removed gives its number to the next one made.
    const { dev, ino, birthtimeNs } = statSync(args[i + 1]!, { bigint: true });
    return [`${dev}:${ino}:${birthtimeNs}:${args[i + 1]}`];
  });
}

/**
 * The program and arguments that run `file` confined: the launcher, which
 * closes what Spaka's own process has open but the standard streams, and the
 * channel on descriptor 3 when the program has one, then bubblewrap.
 */
export function confinedOnLinux(
  { launcher, bwrap, filter }: LinuxSandbox,
  file: string,
  args: string[],
  needs: LinuxNeeds,
  hidden: string[] = [],
): [string, string[]] {
  const command = [bwrap, ...bwrapArgs(needs, hidden), "--seccomp", "9", "--", file, ...args];
  return [launcher, [needs.ipc ? "4" : "3", filter, ...command]];
}

/** Spaka's Node, which the check runs: the app's executable, and the folder it loads its libraries from. */
export type CheckNode = { executable: string; readable: string[] };

/** Run confined by the check: it tries what the sandbox allows and what it refuses, and says what happened. */
const TRY = `
const fs = require("node:fs");
const can = (f) => { try { f(); return true; } catch { return false; } };
const [inside, outside, kept] = process.argv.slice(1);
const leaked = (fd) => { try { const { dev, ino } = fs.fstatSync(Number(fd)); return dev + ":" + ino === kept; } catch { return false; } };
const said = {
  write: can(() => fs.writeFileSync(inside + "/written", "x")),
  read: can(() => fs.readFileSync(outside + "/kept")),
  escape: can(() => fs.writeFileSync(outside + "/written", "x")),
  leaked: fs.readdirSync("/proc/self/fd").some(leaked),
};
require("node:net").connect("/nowhere").on("error", (error) => console.log(JSON.stringify({ ...said, socket: error.code })));
`;

/** Runs the check's program with `leaked` open on descriptor 3, as Electron leaves its own; what it printed. */
function tried(file: string, args: string[], cwd: string, leaked: string): Promise<string> {
  const fd = openSync(leaked, "r");
  try {
    const child = spawn(file, args, {
      cwd,
      env: { ELECTRON_RUN_AS_NODE: "1" },
      stdio: ["ignore", "pipe", "pipe", fd],
      timeout: 30_000,
      killSignal: "SIGKILL",
    });
    const said = { out: "", err: "" };
    child.stdout!.on("data", (chunk) => {
      said.out += chunk;
    });
    child.stderr!.on("data", (chunk) => {
      said.err += chunk;
    });
    return new Promise((done, failed) => {
      child.on("error", failed);
      child.on("close", (code, signal) =>
        code === 0
          ? done(said.out)
          : failed(new Error(said.err.trim().split("\n").at(-1) || `the sandbox stopped (${code ?? signal})`)),
      );
    });
  } finally {
    closeSync(fd);
  }
}

/**
 * Runs a real confined program, with a folder it may write and one it must
 * not see, both made in `dir`. Rejects with why when it does not start, or
 * when the confinement does not hold.
 */
export async function checkLinuxSandbox(
  sandbox: LinuxSandbox,
  dir: string,
  node: CheckNode,
  hidden: string[] = [],
): Promise<void> {
  if (![sandbox.launcher, sandbox.bwrap, sandbox.filter, sandbox.shell].every((file) => existsSync(file)))
    throw new Error("Spaka's sandbox is missing from the app");
  const place = mkdtempSync(join(realpathSync(dir), "sandbox-check-"));
  try {
    const [open, closed] = [join(place, "inside"), join(place, "outside")];
    for (const at of [open, closed]) mkdirSync(at);
    writeFileSync(join(closed, "kept"), "kept");
    const { dev, ino } = statSync(join(closed, "kept"));
    const [file, args] = confinedOnLinux(
      sandbox,
      realpathSync(node.executable),
      ["-e", TRY, open, closed, `${dev}:${ino}`],
      { write: [open], read: node.readable },
      hidden,
    );
    const out = await tried(file, args, open, join(closed, "kept"));
    const said = JSON.parse(out) as { write: boolean; read: boolean; escape: boolean; leaked: boolean; socket: string };
    const kept = readFileSync(join(closed, "kept"), "utf8") === "kept" && !existsSync(join(closed, "written"));
    if (!said.write || !existsSync(join(open, "written")))
      throw new Error("a confined program cannot write its folder");
    if (said.read || said.escape || !kept) throw new Error("a confined program reaches the other folders");
    if (said.leaked) throw new Error("a confined program is given Spaka's open files");
    if (said.socket !== "EPERM") throw new Error("a confined program can open a Unix socket");
  } finally {
    rmSync(place, { recursive: true, force: true });
  }
}

export type LinuxConfine = (file: string, args: string[], needs?: LinuxNeeds) => Promise<[string, string[]]>;

/**
 * Why the sandbox does not start, from what it said (Q816, Q819), for the repair
 * Spaka offers: Ubuntu's AppArmor refused its user namespaces (Spaka's profile
 * not loaded, as after an update under the running app); the kernel allows none
 * to ordinary programs; the sandbox's own files are missing; anything else.
 */
export function sandboxCause(words: string): SandboxCause {
  if (/missing from the app/.test(words)) return "missing";
  if (/setting up uid map|uid_map|apparmor/i.test(words)) return "apparmor";
  if (/new namespace|user namespaces?|unprivileged/i.test(words)) return "namespaces";
  return "other";
}

/** What a confined program is refused with when the sandbox does not start: why, then its own words. */
export class SandboxRefused extends Error {
  constructor(readonly words: string) {
    super(`Spaka's sandbox doesn't work on this computer, so it runs neither the agent nor server code: ${words}`);
  }
}

/**
 * The confinement for this app, checked before its first program and kept for
 * the session once it held. Rejects rather than run anything unconfined; after
 * a check that failed, the next program tries again.
 */
export function linuxConfine(
  sandbox: LinuxSandbox,
  options: {
    /** Places emptied besides the system's own, asked for each program: the maker's home, Spaka's data, the projects. */
    hidden: () => string[];
    /** A folder of Spaka's, in one of those, where the check makes its own. */
    checkDir: string;
    node: CheckNode;
    /** Each check as it starts and ends, for the interface (Q819): its error's words when it failed. */
    onState?: (state: { state: "checking" | "ready" } | SandboxFailure) => void;
  },
): LinuxConfine & { check: (fresh?: boolean) => Promise<void>; emptied: (needs: LinuxNeeds) => string[] } {
  let held: Promise<void> | undefined;
  // One check at a time: a program, or Check again, that asks meanwhile waits for it, and none ends out of order.
  let running: Promise<void> | undefined;
  // `fresh`, for Check again: a check started before the maker's repair is waited for, then one more runs.
  const check = (fresh = false): Promise<void> => {
    if (running && fresh)
      return running.then(
        () => check(),
        () => check(),
      );
    if (running) return running;
    options.onState?.({ state: "checking" });
    // Whatever goes wrong, the places to hide included, is a check that failed.
    const mine = (async () => checkLinuxSandbox(sandbox, options.checkDir, options.node, options.hidden()))().catch(
      (error: Error) => {
        throw new SandboxRefused(error.message);
      },
    );
    held = mine;
    running = mine;
    mine.then(
      () => {
        running = undefined;
        options.onState?.({ state: "ready" });
      },
      (error: SandboxRefused) => {
        running = undefined;
        if (held === mine) held = undefined;
        options.onState?.({ state: "failed", cause: sandboxCause(error.words), words: error.words });
      },
    );
    return mine;
  };
  const confine: LinuxConfine = async (file, args, needs = {}) => {
    await (held ?? check());
    return confinedOnLinux(sandbox, file, args, needs, options.hidden());
  };
  return Object.assign(confine, { check, emptied: (needs: LinuxNeeds) => emptiedPlaces(needs, options.hidden()) });
}

/**
 * The shell of Claude's binary, on Linux: the stand-in, which starts bash under
 * the sandbox with what `prepare` wrote for it just before (launch.c).
 */
export type ClaudeShell = {
  /** The variables Claude's binary is started with for a project. */
  env(projectId: string): Record<string, string>;
  /**
   * Readies the sandbox for the project's next command, whose arguments change
   * with the projects and the state of their folders, and returns the line to put
   * before it. Rejects with why when the sandbox does not start.
   *
   * That line stops the command unless it runs where it must. Claude's binary
   * passes over a shell it cannot start and takes the system's bash without a
   * word: the mark, which only the sandbox sets, is missing there.
   */
  prepare(project: { id: string; path: string }, needs?: LinuxNeeds): Promise<string>;
};

export function claudeShell(
  sandbox: LinuxSandbox,
  confine: LinuxConfine,
  /** A folder of Spaka's, hidden from the confined programs, where the arguments are written. */
  dir: string,
  /** What every project's commands are given besides the project. */
  always: LinuxNeeds,
): ClaudeShell {
  const mark = randomUUID();
  const file = (id: string) => join(dir, `${id}.args`);
  return {
    env: (id) => ({ SHELL: sandbox.shell, CLAUDE_CODE_SHELL: sandbox.shell, SPAKA_SANDBOX_ARGS: file(id) }),
    async prepare({ id, path }, needs = {}) {
      const [, [, filter, bwrap, ...args]] = await confine("/bin/bash", [], {
        write: [...(always.write ?? []), ...(needs.write ?? []), path],
        read: [...(always.read ?? []), ...(needs.read ?? [])],
        // The website's installed packages: Spaka alone writes them (ADR 0013).
        readOnly: [join(realpathSync(path), "node_modules")],
        ...(always.tmp ? { tmp: always.tmp } : {}),
      });
      // In there, SHELL is bash itself: the stand-in finds neither its arguments nor the right to start another sandbox.
      const env = ["--setenv", "SPAKA_CONFINED", mark, "--setenv", "SHELL", "/bin/bash"];
      const command = [filter!, bwrap!, ...env, ...args];
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const written = `${file(id)}-${randomUUID()}`;
      writeFileSync(written, command.map((part) => `${part}\0`).join(""), { mode: 0o600 });
      // At once: a command starting meanwhile reads the one before, or this one.
      renameSync(written, file(id));
      return `[ "\${SPAKA_CONFINED-}" = ${mark} ] || { echo "Spaka's sandbox did not start" >&2; exit 126; }\n`;
    },
  };
}
