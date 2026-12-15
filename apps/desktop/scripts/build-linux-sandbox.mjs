// Builds Spaka's sandbox for Linux (ADR 0025) into out/sandbox: bwrap, from
// bubblewrap's pinned source, and spaka-sandbox, which starts it
// (native/linux-sandbox/launch.c), also as shell/bash, linked statically with
// zig cc; filter.bpf,
// the seccomp filter it is given; and the licences of what they hold. Run by
// build-sandbox.mjs on Linux, or from any system with --arch x64 or arm64.
// Without zig it says so and stops without failing, unless --required: Spaka
// then starts without its sandbox, and refuses what needs it (Q816).
// What was already built from the same source and this script is kept.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The bubblewrap Spaka ships: changed by hand, with its sha256, to follow its security releases. */
const VERSION = "0.13.1";
const SHA256 = "0e85c8702248b8dd64144f594147553650cdd0e4c951690345faace79c217c4d";
const SOURCES = ["bubblewrap.c", "bind-mount.c", "network.c", "utils.c", "chroot_realpath.c", "safe_openat.c"];

/** Each architecture's zig target, and the numbers of its system calls in the filter. */
const TARGETS = {
  x64: { zig: "x86_64-linux-musl", audit: 0xc000003e, socket: 41, socketpair: 53, keys: [248, 249, 250] },
  arm64: { zig: "aarch64-linux-musl", audit: 0xc00000b7, socket: 198, socketpair: 199, keys: [217, 218, 219] },
};

/**
 * The seccomp filter, as the kernel reads it. It refuses what would let a
 * confined program ask another one to act outside:
 * - Unix sockets, which lead to D-Bus, systemd, X11 or Docker, by a path or an
 *   abstract name. Only connected pairs are left, Node's IPC channel among
 *   them: a pair of datagram sockets (raw ones are made datagram) writes to
 *   any listener;
 * - io_uring, which opens sockets no filter sees;
 * - the kernel's keyring;
 * - calls made as another architecture's, or as x32's, numbered otherwise.
 */
function filter({ audit, socket, socketpair, keys }) {
  const LOAD = 0x20;
  const EQUALS = 0x15;
  const AT_LEAST = 0x35;
  const AND = 0x54;
  const RETURN = 0x06;
  const ALLOW = 0x7fff0000;
  const KILL = 0x80000000;
  const errno = (n) => 0x00050000 | n;
  const EPERM = 1;
  const ENOSYS = 38;
  /** Where seccomp gives the call's number, its architecture, and its first two arguments' low halves. */
  const [NR, ARCH, FIRST, SECOND] = [0, 4, 16, 24];
  // [code, how many to skip when true, when false, value]
  const program = [
    [LOAD, 0, 0, ARCH],
    [EQUALS, 1, 0, audit],
    [RETURN, 0, 0, KILL],
    [LOAD, 0, 0, NR],
    [AT_LEAST, 0, 1, 0x40000000],
    [RETURN, 0, 0, errno(ENOSYS)],
    // socket(AF_UNIX, …)
    [EQUALS, 0, 4, socket],
    [LOAD, 0, 0, FIRST],
    [EQUALS, 0, 1, 1],
    [RETURN, 0, 0, errno(EPERM)],
    [LOAD, 0, 0, NR],
    // socketpair(…, SOCK_DGRAM or SOCK_RAW, …), the type without its flags
    [EQUALS, 0, 6, socketpair],
    [LOAD, 0, 0, SECOND],
    [AND, 0, 0, 0xf],
    [EQUALS, 1, 0, 2],
    [EQUALS, 0, 1, 3],
    [RETURN, 0, 0, errno(EPERM)],
    [LOAD, 0, 0, NR],
    // io_uring_setup, io_uring_enter, io_uring_register: the same numbers everywhere
    ...[425, 426, 427].flatMap((nr) => [
      [EQUALS, 0, 1, nr],
      [RETURN, 0, 0, errno(ENOSYS)],
    ]),
    // add_key, request_key, keyctl
    ...keys.flatMap((nr) => [
      [EQUALS, 0, 1, nr],
      [RETURN, 0, 0, errno(EPERM)],
    ]),
    [RETURN, 0, 0, ALLOW],
  ];
  const bytes = Buffer.alloc(program.length * 8);
  program.forEach(([code, yes, no, value], i) => {
    bytes.writeUInt16LE(code, i * 8);
    bytes.writeUInt8(yes, i * 8 + 2);
    bytes.writeUInt8(no, i * 8 + 3);
    bytes.writeUInt32LE(value >>> 0, i * 8 + 4);
  });
  return bytes;
}

/** What ships beside bwrap: whose it is, where its source is, and how to build it again. */
const notice = (
  url,
) => `bwrap is bubblewrap ${VERSION}, unmodified, under the GNU Lesser General Public License, version 2.1 or
later (COPYING.bubblewrap). Its source: ${url}
(sha256 ${SHA256}).
Spaka builds it with apps/desktop/scripts/build-linux-sandbox.mjs and apps/desktop/native/linux-sandbox/, at
https://github.com/get-spaka/spaka, where a changed bubblewrap can be built the same way.

bwrap and spaka-sandbox are linked with musl, under the MIT licence (COPYRIGHT.musl).
`;

export async function buildLinuxSandbox({ arch = process.arch, required = false } = {}) {
  const here = dirname(fileURLToPath(import.meta.url));
  const native = join(here, "../native/linux-sandbox");
  const out = join(here, "../out/sandbox");
  const target = TARGETS[arch];
  if (!target) throw new Error(`build-linux-sandbox: no sandbox for ${arch}.`);
  const files = [
    "bwrap",
    "spaka-sandbox",
    "shell/bash",
    "filter.bpf",
    "NOTICE",
    "COPYING.bubblewrap",
    "COPYRIGHT.musl",
  ].map((name) => join(out, name));
  // Beside the folder, which the app ships whole.
  const stamp = `${out}.sha256`;
  const hash = createHash("sha256").update(arch);
  const own = ["config.h", "sys/capability.h", "launch.c"].map((name) => join(native, name));
  for (const file of [...own, fileURLToPath(import.meta.url)]) hash.update(readFileSync(file));
  const source = hash.digest("hex");
  if (files.every((file) => existsSync(file)) && existsSync(stamp) && readFileSync(stamp, "utf8") === source)
    return console.log("build-linux-sandbox: already built from this source.");
  /** zig's own files, musl's notice among them. */
  let zigLib = "";
  try {
    zigLib = /\.?"?lib_dir"?\s*[=:]\s*"([^"]+)"/.exec(execFileSync("zig", ["env"], { encoding: "utf8" }))?.[1] ?? "";
  } catch {
    const message =
      "build-linux-sandbox: zig is not installed (https://ziglang.org/download/), so Spaka's sandbox is not built";
    if (required) throw new Error(message);
    return console.log(`${message}: the agent's shell and the server modules will not run.`);
  }

  const work = mkdtempSync(join(tmpdir(), "spaka-bwrap-"));
  try {
    const url = `https://github.com/containers/bubblewrap/releases/download/v${VERSION}/bubblewrap-${VERSION}.tar.xz`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`build-linux-sandbox: ${url} answered ${response.status}`);
    const archive = Buffer.from(await response.arrayBuffer());
    if (createHash("sha256").update(archive).digest("hex") !== SHA256)
      throw new Error("build-linux-sandbox: bubblewrap's source is not the pinned one");
    writeFileSync(join(work, "source.tar.xz"), archive);
    execFileSync("tar", ["-xJf", "source.tar.xz", "--strip-components=1"], { cwd: work });
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    const flags = ["-D_GNU_SOURCE", "-O2", "-s", "-static", `-I${native}`, "-I."];
    execFileSync("zig", ["cc", "-target", target.zig, ...flags, "-o", join(out, "bwrap"), ...SOURCES], {
      cwd: work,
      stdio: "inherit",
    });
    execFileSync(
      "zig",
      ["cc", "-target", target.zig, "-D_GNU_SOURCE", "-O2", "-s", "-static", "-Wall", "-Werror"].concat([
        "-o",
        join(out, "spaka-sandbox"),
        join(native, "launch.c"),
      ]),
      { cwd: work, stdio: "inherit" },
    );
    // Claude's shell (launch.c): Claude takes a file whose path says bash.
    mkdirSync(join(out, "shell"));
    copyFileSync(join(out, "spaka-sandbox"), join(out, "shell", "bash"));
    writeFileSync(join(out, "filter.bpf"), filter(target));
    copyFileSync(join(zigLib, "libc/musl/COPYRIGHT"), join(out, "COPYRIGHT.musl"));
    writeFileSync(join(out, "NOTICE"), notice(url));
    copyFileSync(join(work, "COPYING"), join(out, "COPYING.bubblewrap"));
    writeFileSync(stamp, source);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf("--arch");
  await buildLinuxSandbox({
    ...(at > 0 ? { arch: process.argv[at + 1] } : {}),
    required: process.argv.includes("--required"),
  });
}
