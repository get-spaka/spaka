// Spaka's sandbox on Linux (ADR 0025): a bubblewrap of Spaka's own
// (scripts/build-linux-sandbox.mjs) runs a program in namespaces where the
// system is read-only, the maker's folders are empty but for those given, and
// a seccomp filter refuses the sockets through which the desktop would run a
// command outside. Nothing runs unconfined where it does not start (Q816): a
// real confined program is tried before the first one.
import { execFile } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import type { Grants } from "./windows-sandbox";

export type LinuxSandbox = {
  /** Spaka's bubblewrap. */
  bwrap: string;
  /** The seccomp filter it is given. */
  filter: string;
};

/** The sandbox in a folder: the app's resources/sandbox, or out/sandbox in a checkout. */
export function linuxSandbox(dir: string): LinuxSandbox {
  return { bwrap: join(dir, "bwrap"), filter: join(dir, "filter.bpf") };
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
 * bubblewrap's arguments, up to the program's own. `hidden` are the places
 * emptied besides HIDDEN: the maker's home, wherever it is, Spaka's data and
 * the projects. Mounts go from the outermost folder in, so that each shows
 * over those that hold it.
 */
export function bwrapArgs(needs: LinuxNeeds, hidden: string[] = []): string[] {
  // One inside another too: a folder given to read may hold it.
  const emptied = [...HIDDEN, ...hidden].filter((dir) => existsSync(dir)).map((dir) => realpathSync(dir));
  const write = (needs.write ?? []).map((dir) => realpathSync(dir));
  const tmp = needs.tmp ? realpathSync(needs.tmp) : undefined;
  const read = [...(needs.read ?? []).filter((dir) => existsSync(dir)).map((dir) => realpathSync(dir)), ...resolver()];
  // One mount a place: the last said here wins.
  const mounts = new Map<string, string[]>();
  for (const dir of emptied) mounts.set(dir, ["--tmpfs", dir]);
  for (const dir of read) mounts.set(dir, ["--ro-bind", dir, dir]);
  if (tmp) mounts.set("/tmp", ["--bind", tmp, "/tmp"]);
  for (const dir of [...write, ...(tmp ? [tmp] : [])]) mounts.set(dir, ["--bind", dir, dir]);
  for (const dir of (needs.readOnly ?? []).map(fixedFolder)) mounts.set(dir, ["--ro-bind", dir, dir]);
  const ordered = [...mounts].sort(([a], [b]) => depth(a) - depth(b));
  return [
    ...["--ro-bind", "/", "/", "--dev", "/dev", "--proc", "/proc"],
    ...ordered.flatMap(([, mount]) => mount),
    // An empty folder takes no file either: it would vanish with the program, without a word.
    ...ordered.flatMap(([dir, [kind]]) => (kind === "--tmpfs" ? ["--remount-ro", dir] : [])),
    ...["--unshare-user", "--unshare-pid", "--unshare-ipc", "--unshare-cgroup-try", "--disable-userns"],
    ...["--cap-drop", "ALL", "--new-session", "--die-with-parent"],
  ];
}

/**
 * Opens the filter on a descriptor bubblewrap inherits, then becomes
 * bubblewrap: the command is then a program and its arguments, as on the other
 * systems, whoever starts it. Without the filter, it stops there.
 */
const WITH_FILTER = 'exec 9<"$1" || exit 1; shift; exec "$@"';

/** The program and arguments that run `file` confined. */
export function confinedOnLinux(
  { bwrap, filter }: LinuxSandbox,
  file: string,
  args: string[],
  needs: LinuxNeeds,
  hidden: string[] = [],
): [string, string[]] {
  const command = [bwrap, ...bwrapArgs(needs, hidden), "--seccomp", "9", "--", file, ...args];
  return ["/bin/sh", ["-c", WITH_FILTER, "spaka-sandbox", filter, ...command]];
}

/** Spaka's Node, which the check runs: the app's executable, and the folder it loads its libraries from. */
export type CheckNode = { executable: string; readable: string[] };

/** Run confined by the check: it tries what the sandbox allows and what it refuses, and says what happened. */
const TRY = `
const fs = require("node:fs");
const can = (f) => { try { f(); return true; } catch { return false; } };
const [inside, outside] = process.argv.slice(1);
const said = {
  write: can(() => fs.writeFileSync(inside + "/written", "x")),
  read: can(() => fs.readFileSync(outside + "/kept")),
  escape: can(() => fs.writeFileSync(outside + "/written", "x")),
};
require("node:net").connect("/nowhere").on("error", (error) => console.log(JSON.stringify({ ...said, socket: error.code })));
`;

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
  if (!existsSync(sandbox.bwrap) || !existsSync(sandbox.filter))
    throw new Error("Spaka's sandbox is missing from the app");
  const place = mkdtempSync(join(realpathSync(dir), "sandbox-check-"));
  try {
    const [open, closed] = [join(place, "inside"), join(place, "outside")];
    for (const at of [open, closed]) mkdirSync(at);
    writeFileSync(join(closed, "kept"), "kept");
    const [file, args] = confinedOnLinux(
      sandbox,
      realpathSync(node.executable),
      ["-e", TRY, open, closed],
      { write: [open], read: node.readable },
      hidden,
    );
    const out = await new Promise<string>((done, failed) =>
      execFile(
        file,
        args,
        { cwd: open, env: { ELECTRON_RUN_AS_NODE: "1" }, timeout: 30_000, killSignal: "SIGKILL" },
        (error, stdout, stderr) =>
          error ? failed(new Error(String(stderr).trim().split("\n").at(-1) || error.message)) : done(String(stdout)),
      ),
    );
    const said = JSON.parse(out) as { write: boolean; read: boolean; escape: boolean; socket: string };
    const kept = readFileSync(join(closed, "kept"), "utf8") === "kept" && !existsSync(join(closed, "written"));
    if (!said.write || !existsSync(join(open, "written")))
      throw new Error("a confined program cannot write its folder");
    if (said.read || said.escape || !kept) throw new Error("a confined program reaches the other folders");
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
    /** Places emptied besides the system's own: the maker's home, Spaka's data, the projects. */
    hidden: string[];
    /** A folder of Spaka's, in one of those, where the check makes its own. */
    checkDir: string;
    node: CheckNode;
  },
): LinuxConfine & { check: () => Promise<void> } {
  let held: Promise<void> | undefined;
  const check = () => {
    const mine = checkLinuxSandbox(sandbox, options.checkDir, options.node, options.hidden);
    held = mine;
    mine.catch(() => {
      if (held === mine) held = undefined;
    });
    return mine;
  };
  const confine: LinuxConfine = async (file, args, needs = {}) => {
    await (held ?? check());
    return confinedOnLinux(sandbox, file, args, needs, options.hidden);
  };
  return Object.assign(confine, { check });
}
