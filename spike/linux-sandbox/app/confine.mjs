// The candidate confinement: bubblewrap's arguments, and the seccomp filter given to it on a descriptor.
import { existsSync, lstatSync, openSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

const SYSCALLS = {
  x64: { arch: 0xc000003e, socket: 41, pair: 53, keys: [248, 249, 250] },
  arm64: { arch: 0xc00000b7, socket: 198, pair: 199, keys: [217, 218, 219] },
};

/** No Unix socket (D-Bus, systemd, X11, Docker), no io_uring (it opens sockets unseen by seccomp), no kernel keyring. */
export function seccompFilter(cpu = process.arch) {
  const { arch, socket, pair, keys } = SYSCALLS[cpu];
  const LD = 0x20;
  const JEQ = 0x15;
  const JGE = 0x35;
  const RET = 0x06;
  const ALLOW = 0x7fff0000;
  const KILL = 0x80000000;
  const errno = (n) => 0x00050000 | n;
  const EPERM = 1;
  const ENOSYS = 38;
  const program = [
    [LD, 0, 0, 4],
    [JEQ, 1, 0, arch],
    [RET, 0, 0, KILL],
    [LD, 0, 0, 0],
    // x32's calls on x64, numbered apart.
    [JGE, 0, 1, 0x40000000],
    [RET, 0, 0, errno(ENOSYS)],
    [JEQ, 0, 3, socket],
    [LD, 0, 0, 16],
    [JEQ, 0, 1, 1],
    [RET, 0, 0, errno(EPERM)],
    [LD, 0, 0, 0],
  ];
  // A pair of datagram sockets (raw ones are made datagram) sends to any address: only connected pairs are left.
  const AND = 0x54;
  program.push(
    [JEQ, 0, 6, pair],
    [LD, 0, 0, 24],
    [AND, 0, 0, 0xf],
    [JEQ, 1, 0, 2],
    [JEQ, 0, 1, 3],
    [RET, 0, 0, errno(EPERM)],
    [LD, 0, 0, 0],
  );
  for (const nr of [425, 426, 427]) program.push([JEQ, 0, 1, nr], [RET, 0, 0, errno(ENOSYS)]);
  for (const nr of keys) program.push([JEQ, 0, 1, nr], [RET, 0, 0, errno(EPERM)]);
  program.push([RET, 0, 0, ALLOW]);
  const out = Buffer.alloc(program.length * 8);
  program.forEach(([code, jt, jf, k], i) => {
    out.writeUInt16LE(code, i * 8);
    out.writeUInt8(jt, i * 8 + 2);
    out.writeUInt8(jf, i * 8 + 3);
    out.writeUInt32LE(k >>> 0, i * 8 + 4);
  });
  return out;
}

export function filterFile(dir) {
  const file = join(dir, "filter.bpf");
  writeFileSync(file, seccompFilter());
  return file;
}

/** bubblewrap's arguments up to the program's own. `fd` is the filter's descriptor in the child. */
export function bwrapArgs({ write, read = [], readOnly = [], tmp, cwd, fd, userns = false }) {
  const hidden = [
    ...new Set(["/home", "/root", "/media", "/mnt", "/run", "/tmp", "/var/tmp", "/var/log", realpathSync(homedir())]),
  ];
  const args = ["--ro-bind", "/", "/", "--dev", "/dev", "--proc", "/proc"];
  for (const dir of hidden) if (existsSync(dir)) args.push("--tmpfs", dir);
  // DNS: /etc/resolv.conf leads into /run. Its folder, which is rewritten when the network changes.
  const resolv = existsSync("/etc/resolv.conf") ? realpathSync("/etc/resolv.conf") : "";
  if (resolv.startsWith("/run/") && dirname(resolv) !== "/run")
    args.push("--ro-bind", dirname(resolv), dirname(resolv));
  args.push("--bind", tmp, "/tmp");
  for (const dir of [tmp, ...write].map((d) => realpathSync(d))) args.push("--bind", dir, dir);
  for (const dir of read.map((d) => realpathSync(d))) args.push("--ro-bind", dir, dir);
  // Never through a link, which the agent could have made.
  for (const dir of readOnly) if (existsSync(dir) && !lstatSync(dir).isSymbolicLink()) args.push("--ro-bind", dir, dir);
  // The empty folders are read-only: a file written there would vanish without a word.
  for (const dir of hidden) if (dir !== "/tmp" && existsSync(dir)) args.push("--remount-ro", dir);
  args.push("--unshare-user", "--unshare-pid", "--unshare-ipc", "--unshare-cgroup-try", "--cap-drop", "ALL");
  if (!userns) args.push("--disable-userns");
  args.push("--new-session", "--die-with-parent", "--chdir", realpathSync(cwd));
  if (fd !== undefined) args.push("--seccomp", String(fd));
  return [...args, "--"];
}

export const openFilter = (file) => openSync(file, "r");
