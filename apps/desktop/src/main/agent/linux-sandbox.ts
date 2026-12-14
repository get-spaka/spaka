// Spaka's sandbox on Linux (ADR 0025): a bubblewrap of Spaka's own
// (scripts/build-linux-sandbox.mjs) runs a program in namespaces where the
// system is read-only, the maker's folders are empty but for those given, and
// a seccomp filter refuses the sockets through which the desktop would run a
// command outside. Nothing runs unconfined where it does not start (Q816): a
// real confined program is tried before the first one.
import { spawn } from "node:child_process";
import {
  chmodSync,
  closeSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import type { Grants } from "./windows-sandbox";

export type LinuxSandbox = {
  /** What starts bubblewrap (native/linux-sandbox/launch.c). */
  launcher: string;
  /** Spaka's bubblewrap. */
  bwrap: string;
  /** The seccomp filter it is given. */
  filter: string;
};

/** The sandbox in a folder: the app's resources/sandbox, or out/sandbox in a checkout. */
export function linuxSandbox(dir: string): LinuxSandbox {
  return { launcher: join(dir, "spaka-sandbox"), bwrap: join(dir, "bwrap"), filter: join(dir, "filter.bpf") };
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

const isFolder = (path: string) => !!statSync(path, { throwIfNoEntry: false })?.isDirectory();

/**
 * bubblewrap's arguments, up to the program's own. `hidden` are the places
 * emptied besides HIDDEN: the maker's home, wherever it is, Spaka's data and
 * the projects. Mounts go from the outermost folder in, so that each shows
 * over those that hold it.
 */
export function bwrapArgs(needs: LinuxNeeds, hidden: string[] = []): string[] {
  const readable = (needs.read ?? []).filter((dir) => existsSync(dir));
  // One inside another too: a folder given to read may hold it.
  const empty = [...HIDDEN, ...hidden].filter(isFolder).map((dir) => realpathSync(dir));
  const write = (needs.write ?? []).map((dir) => realpathSync(dir));
  const tmp = needs.tmp ? realpathSync(needs.tmp) : undefined;
  const read = [...readable.map((dir) => realpathSync(dir)), ...resolver()];
  // One mount a place: the last said here wins.
  const mounts = new Map<string, string[]>();
  for (const dir of empty) mounts.set(dir, ["--tmpfs", dir]);
  for (const dir of read) mounts.set(dir, ["--ro-bind", dir, dir]);
  if (tmp) mounts.set("/tmp", ["--bind", tmp, "/tmp"]);
  for (const dir of [...write, ...(tmp ? [tmp] : [])]) mounts.set(dir, ["--bind", dir, dir]);
  for (const dir of (needs.readOnly ?? []).map(fixedFolder)) mounts.set(dir, ["--ro-bind", dir, dir]);
  const ordered = [...mounts].sort(([a], [b]) => depth(a) - depth(b));
  // The links in an emptied place, which went with the rest.
  const links = new Map<string, string>();
  for (const path of [...hidden, ...readable, ...(needs.write ?? []), ...(needs.tmp ? [needs.tmp] : [])])
    linksTo(path, links);
  const shown = (path: string) => ordered.findLast(([dir]) => inside(path, dir))?.[1][0];
  const lost = [...links].filter(([link]) => shown(link) === "--tmpfs");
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
 * The folders a program keeps the maker's files and settings in, when the
 * desktop has them elsewhere than in the home: those its environment names, and
 * `named` (Documents and the like). Never one that holds the system.
 */
export function makersFolders(env: NodeJS.ProcessEnv, named: string[] = []): string[] {
  const kept = ["CONFIG", "DATA", "CACHE", "STATE", "RUNTIME"].map(
    (kind) => env[`XDG_${kind}_${kind === "RUNTIME" ? "DIR" : "HOME"}`],
  );
  return [...kept, ...named].filter((dir): dir is string => {
    if (!dir || !isAbsolute(dir) || !isFolder(dir)) return false;
    const at = realpathSync(dir);
    return !["/usr", "/etc", "/opt", "/var/lib"].map(real).some((system) => inside(system, at) || inside(at, system));
  });
}

/**
 * Empties a folder of Spaka's that confined programs wrote in, or makes it.
 * They may have left folders nobody may write in, which rmSync refuses to
 * empty: their rights are given back first. Never throws; what could not be
 * done is returned, to be logged.
 */
export function emptied(dir: string): string | undefined {
  const open = (at: string) => {
    if (!lstatSync(at, { throwIfNoEntry: false })?.isDirectory()) return;
    chmodSync(at, 0o700);
    for (const name of readdirSync(at)) open(join(at, name));
  };
  let failed: string | undefined;
  try {
    open(dir);
    rmSync(dir, { recursive: true, force: true });
  } catch (error) {
    failed = (error as Error).message;
  }
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  } catch (error) {
    failed ??= (error as Error).message;
  }
  return failed;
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
  if (![sandbox.launcher, sandbox.bwrap, sandbox.filter].every((file) => existsSync(file)))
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
  },
): LinuxConfine & { check: () => Promise<void> } {
  let held: Promise<void> | undefined;
  const check = () => {
    const mine = checkLinuxSandbox(sandbox, options.checkDir, options.node, options.hidden());
    held = mine;
    mine.catch(() => {
      if (held === mine) held = undefined;
    });
    return mine;
  };
  const confine: LinuxConfine = async (file, args, needs = {}) => {
    await (held ?? check());
    return confinedOnLinux(sandbox, file, args, needs, options.hidden());
  };
  return Object.assign(confine, { check });
}
