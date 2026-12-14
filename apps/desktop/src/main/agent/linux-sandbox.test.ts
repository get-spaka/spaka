// Spaka's sandbox (ADR 0025), on Linux alone: a shell and Electron run as Node
// under it, writing only where given, seeing none of the maker's files, asking
// no other program to act outside. What it refuses by its filter is also tried
// unconfined, where it succeeds.
import { execFileSync, spawn, spawnSync } from "node:child_process";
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
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { createConnection, createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import {
  checkLinuxSandbox,
  confinedOnLinux,
  emptied,
  type LinuxNeeds,
  type LinuxSandbox,
  linuxConfine,
  makersFolders,
} from "./linux-sandbox";
import { builtLinuxSandbox } from "./sandbox-for-tests";

const electron = createRequire(import.meta.url)("electron") as unknown as string;

describe.skipIf(process.platform === "win32")("Spaka's own folders", () => {
  let dir: string;
  beforeEach(() => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), "spaka-linux-folders-")));
  });
  afterEach(() => {
    emptied(dir);
    rmSync(dir, { recursive: true, force: true });
  });

  test("the agent's temporary folder is emptied though a program left folders nobody may write in, and no link is followed", () => {
    const tmp = join(dir, "agent-tmp");
    const outside = join(dir, "outside");
    mkdirSync(join(tmp, "a", "b"), { recursive: true });
    mkdirSync(outside);
    writeFileSync(join(outside, "kept"), "kept");
    chmodSync(outside, 0o500);
    writeFileSync(join(tmp, "a", "b", "c"), "c");
    symlinkSync(outside, join(tmp, "a", "link"));
    chmodSync(join(tmp, "a", "b"), 0o555);
    chmodSync(join(tmp, "a"), 0);
    expect(emptied(tmp)).toBeUndefined();
    expect(readdirSync(tmp)).toEqual([]);
    expect(readdirSync(outside)).toEqual(["kept"]);
    expect(statSync(outside).mode & 0o777).toBe(0o500);
  });

  test("what could not be emptied is said, never thrown", () => {
    writeFileSync(join(dir, "file"), "");
    expect(emptied(join(dir, "file", "agent-tmp"))).toContain("ENOTDIR");
  });

  test("the maker's folders elsewhere than in the home are known, the system's left alone", () => {
    const env = { XDG_CONFIG_HOME: dir, XDG_DATA_HOME: "/usr", XDG_CACHE_HOME: "relative", XDG_STATE_HOME: "/" };
    expect(makersFolders(env, [join(dir, "none"), "/etc"])).toEqual([dir]);
  });
});

describe.runIf(process.platform === "linux")("a confined program", () => {
  let sandbox: LinuxSandbox;
  let base: string;
  let site: string;
  let tmp: string;
  const node = { executable: electron, readable: [dirname(electron)] };
  beforeAll(() => {
    sandbox = builtLinuxSandbox();
    base = realpathSync(mkdtempSync(join(tmpdir(), "spaka-linux-sandbox-")));
  }, 120_000);
  beforeEach(() => {
    site = mkdtempSync(join(base, "site-"));
    tmp = mkdtempSync(join(base, "tmp-"));
  });
  afterAll(() => {
    if (base) rmSync(base, { recursive: true, force: true });
  });

  type Ran = { code: number | null; out: string };
  const start = (file: string, args: string[], cwd: string, ipc = false) =>
    new Promise<Ran & { message?: unknown }>((done, failed) => {
      const child = spawn(file, args, {
        cwd,
        env: { PATH: "/usr/bin:/bin", ELECTRON_RUN_AS_NODE: "1" },
        stdio: ipc ? ["ignore", "pipe", "pipe", "ipc"] : ["ignore", "pipe", "pipe"],
      });
      let out = "";
      let message: unknown;
      child.stdout!.on("data", (d) => {
        out += d;
      });
      child.stderr!.on("data", (d) => {
        out += d;
      });
      child.on("message", (m) => {
        message = m;
      });
      child.on("error", failed);
      child.on("close", (code) => done({ code, out: out.trim(), message }));
    });
  /** Runs a program confined to the site, its temporary folder and Electron's. */
  const confined = (file: string, args: string[], needs: LinuxNeeds = {}, hidden = [homedir()], ipc = false) => {
    const all = { write: [site], read: [dirname(electron)], tmp, ...needs };
    return start(...confinedOnLinux(sandbox, file, args, all, hidden), all.write[0]!, ipc);
  };
  const bash = (command: string, needs?: LinuxNeeds, hidden?: string[]) =>
    confined("/bin/bash", ["-c", command], needs, hidden);
  const js = (script: string, needs?: LinuxNeeds) => confined(electron, ["-e", script], needs);

  test("writes the project and the temporary folder, which is /tmp too, and nowhere else", async () => {
    expect(await bash(`echo a > a.txt; echo b > /tmp/b.txt; cat ${tmp}/b.txt`)).toEqual({ code: 0, out: "b" });
    expect(readFileSync(join(site, "a.txt"), "utf8")).toBe("a\n");
    expect(readFileSync(join(tmp, "b.txt"), "utf8")).toBe("b\n");
    const kept = join(base, "kept.txt");
    writeFileSync(kept, "kept");
    const home = join(homedir(), `spaka-probe-${Date.now()}`);
    // Two places the maker may write in unconfined.
    for (const at of [home, "/var/tmp/spaka-probe"]) {
      expect((await start("/bin/bash", ["-c", `echo x > ${at}`], site)).code, at).toBe(0);
      rmSync(at);
      expect((await bash(`echo x > ${at}`)).code, at).not.toBe(0);
      expect(existsSync(at), at).toBe(false);
    }
    // /tmp is another folder: what the maker has there is neither seen nor changed.
    await bash(`echo x > ${kept}`);
    expect(readFileSync(kept, "utf8")).toBe("kept");
  }, 60_000);

  test("sees none of the maker's files, wherever the home is, but the folders given", async () => {
    const home = join(base, "elsewhere", "maker");
    const given = join(home, "given");
    mkdirSync(given, { recursive: true });
    writeFileSync(join(home, "secret.txt"), "secret");
    writeFileSync(join(given, "read.txt"), "read");
    // The home as a place /tmp does not already hide.
    const needs = { tmp: undefined, read: [given, base] };
    expect((await bash(`cat ${home}/secret.txt`, needs, [])).out).toBe("secret");
    expect((await bash(`cat ${home}/secret.txt`, needs, [home])).code).not.toBe(0);
    expect((await bash(`cat ${given}/read.txt`, needs, [home])).out).toBe("read");
    expect((await bash(`echo x > ${given}/read.txt`, needs, [home])).code).not.toBe(0);
    const mark = mkdtempSync(join(homedir(), ".spaka-secret-"));
    try {
      const seen = `ls -A ${homedir()}`;
      expect((await start("/bin/bash", ["-c", seen], site)).out).toContain(".spaka-secret-");
      expect((await bash(seen)).out).not.toContain(".spaka-secret-");
      expect((await start("/bin/bash", ["-c", "ls -A /var/log"], site)).out).not.toBe("");
      expect((await bash("ls -A /var/log /mnt /media")).out).toBe("/media:\n\n/mnt:\n\n/var/log:");
    } finally {
      rmSync(mark, { recursive: true });
    }
  }, 60_000);

  test("is given none of the files and sockets its parent has open, but its channel", async () => {
    const path = join(base, "open.txt");
    writeFileSync(path, "the maker's");
    const heard = createServer((s) => s.on("error", () => {})).listen(join(base, "open.sock"));
    await new Promise((r) => heard.once("listening", r));
    const socket = createConnection(join(base, "open.sock"));
    await new Promise((r) => socket.once("connect", r));
    // Closed at the end, whoever still holds its other end.
    socket.on("error", () => {});
    const fd = openSync(path, "r+");
    // As Electron leaves its own: open in the child, here on 3 to 5, with nothing said of it.
    const given = (file: string, args: string[]) =>
      new Promise<string>((done) => {
        const child = spawn(file, args, { cwd: site, stdio: ["ignore", "pipe", "ignore", fd, fd, socket] });
        let out = "";
        child.stdout!.on("data", (d) => {
          out += d;
        });
        child.on("close", () => done(out.trim()));
      });
    const command = ["-c", "cat <&4; echo; echo $(ls /proc/self/fd)"];
    try {
      expect(await given("/bin/bash", command)).toMatch(/^the maker's\n0 1 2 3 4 5\b/);
      const confine = (needs: LinuxNeeds) => confinedOnLinux(sandbox, "/bin/bash", command, needs, [homedir()]);
      // ls's own last one, the folder it lists.
      expect(await given(...confine({ write: [site] }))).toBe("0 1 2 3");
      expect(await given(...confine({ write: [site], ipc: true }))).toBe("0 1 2 3 4");
    } finally {
      closeSync(fd);
      socket.destroy();
      heard.close();
    }
  }, 60_000);

  test("is started by programs its environment cannot load code into", () => {
    const env = { LD_PRELOAD: "./theirs.so", LD_LIBRARY_PATH: "." };
    const run = (file: string, args: string[]) => {
      const { stdout, stderr } = spawnSync(file, args, { cwd: site, env, encoding: "utf8" });
      return stdout + stderr;
    };
    // What any ordinary program does of them: it looks for the library.
    expect(run("/bin/sh", ["-c", ":"])).toContain("theirs.so");
    // bubblewrap itself, confined: it obeys them no more than the two programs that start it.
    const needs = { write: [site], read: [dirname(sandbox.bwrap)] };
    const [file, args] = confinedOnLinux(sandbox, sandbox.bwrap, ["--version"], needs, [homedir()]);
    expect(run(file, args)).toMatch(/^bubblewrap [\d.]+\n$/);
  }, 60_000);

  test("finds its folders by a path through a link in an emptied place, and no other project", async () => {
    const place = mkdtempSync(join(base, "linked-"));
    const [home, disk] = [join(place, "home"), join(place, "disk")];
    mkdirSync(join(disk, "sites", "a"), { recursive: true });
    mkdirSync(join(disk, "sites", "b"));
    mkdirSync(home);
    symlinkSync("../disk", join(home, "Documents"));
    symlinkSync("Documents/sites", join(home, "sites"));
    const a = join(home, "sites", "a");
    const command = `cd ${a} && echo x > made.txt && cat ${home}/sites/a/made.txt; ls ${disk}/sites`;
    expect(await bash(command, { write: [a], tmp: undefined }, [home, disk])).toEqual({ code: 0, out: "x\na" });
    expect(existsSync(join(disk, "sites", "a", "made.txt"))).toBe(true);
    // By the name it was given, though ~/Documents was not asked for.
    expect(
      (
        await bash(`cat ${home}/Documents/sites/a/made.txt`, { write: [a, join(home, "Documents/sites/a")] }, [
          home,
          disk,
        ])
      ).out,
    ).toBe("x");
  }, 60_000);

  test("sees no other process, and leaves none behind", async () => {
    const { out } = await bash("ls /proc | grep -E '^[0-9]+$' | wc -l; sleep 300 & echo started");
    expect(Number(out.split("\n")[0])).toBeLessThan(8);
    expect(execFileSync("ps", ["-eo", "args"], { encoding: "utf8" })).not.toContain("sleep 300");
  }, 60_000);

  test("is stopped with all it started when its program is killed", async () => {
    const [file, args] = confinedOnLinux(sandbox, "/bin/bash", ["-c", "sleep 301 & sleep 302; true"], {
      write: [site],
    });
    const child = spawn(file, args, { cwd: site, stdio: "ignore" });
    const running = () => execFileSync("ps", ["-eo", "args"], { encoding: "utf8" });
    const asleep = () => /^sleep 30[12]$/m.test(running());
    await expect.poll(asleep, { timeout: 10_000 }).toBe(true);
    child.kill("SIGKILL");
    await expect.poll(asleep, { timeout: 10_000 }).toBe(false);
  }, 60_000);

  test("opens no Unix socket, by a path or an abstract name, stream or datagram, nor a pair of datagram ones", async () => {
    const name = `\0spaka-${process.pid}`;
    const path = join(site, "listening.sock");
    const servers = [name, path].map((at) => createServer((s) => s.end("heard")).listen(at));
    try {
      const connect = (at: string) =>
        `require("node:net").connect(${JSON.stringify(at)}).on("data", (d) => console.log(String(d))).on("error", (e) => console.log(e.code))`;
      for (const at of [name, path]) {
        expect((await start(electron, ["-e", connect(at)], site)).out).toBe("heard");
        expect((await js(connect(at))).out).toBe("EPERM");
      }
    } finally {
      for (const s of servers) s.close();
    }
  }, 60_000);

  const python = existsSync("/usr/bin/python3");
  test.runIf(python)(
    "refuses what would open a socket unseen, the kernel's keyring and new namespaces",
    async () => {
      writeFileSync(
        join(site, "calls.py"),
        `import ctypes, platform, socket
libc = ctypes.CDLL(None, use_errno=True)
arm = platform.machine() == "aarch64"
def call(name, *a):
    ctypes.set_errno(0)
    r = libc.syscall(*a)
    print(name, "yes" if r >= 0 else ctypes.get_errno())
def pair(name, kind):
    try:
        socket.socketpair(socket.AF_UNIX, kind); print(name, "yes")
    except OSError as e: print(name, e.errno)
pair("stream", socket.SOCK_STREAM)
pair("datagram", socket.SOCK_DGRAM)
pair("raw", socket.SOCK_RAW)
pair("datagram-cloexec", socket.SOCK_DGRAM | socket.SOCK_CLOEXEC)
call("io_uring", 425, 1, ctypes.create_string_buffer(256))
call("keyring", 219 if arm else 250, 0, -3, 1)
print("userns", "yes" if libc.unshare(0x10000000) == 0 else ctypes.get_errno())
`,
      );
      const said = (out: string) => Object.fromEntries(out.split("\n").map((l) => l.split(" ") as [string, string]));
      expect(said((await bash("python3 calls.py")).out)).toEqual({
        stream: "yes",
        datagram: "1",
        raw: "1",
        "datagram-cloexec": "1",
        io_uring: "38",
        keyring: "1",
        // ENOSPC: --disable-userns leaves room for none.
        userns: "28",
      });
      expect(said((await start("/usr/bin/python3", ["calls.py"], site)).out)).toMatchObject({
        stream: "yes",
        datagram: "yes",
      });
    },
    60_000,
  );

  test("keeps Node's IPC channel, and the network", async () => {
    const script = `process.send({ hello: 1 }, () => fetch("http://127.0.0.1:" + process.argv[1]).then((r) => r.text()).then((t) => { console.log(t); process.exit(); }))`;
    const { createServer: http } = await import("node:http");
    const server = http((_q, res) => res.end("answered")).listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    try {
      const port = String((server.address() as { port: number }).port);
      const ran = await confined(electron, ["-e", script, port], { ipc: true }, [homedir()], true);
      expect(ran).toEqual({ code: 0, out: "answered", message: { hello: 1 } });
    } finally {
      server.close();
    }
  }, 60_000);

  describe("the installed packages", () => {
    const packages = () => join(site, "node_modules");
    const needs = (): LinuxNeeds => ({ readOnly: [packages()] });

    test("are read, never written, moved or removed", async () => {
      mkdirSync(join(packages(), "motion"), { recursive: true });
      writeFileSync(join(packages(), "motion", "package.json"), "{}");
      expect(await bash("cat node_modules/motion/package.json", needs())).toEqual({ code: 0, out: "{}" });
      for (const command of [
        "echo x > node_modules/motion/package.json",
        "echo x > node_modules/motion/setup.mjs",
        "mv node_modules gone",
        "rm -rf node_modules",
      ])
        expect((await bash(command, needs())).code, command).not.toBe(0);
      expect(readdirSync(join(packages(), "motion"))).toEqual(["package.json"]);
      expect(readFileSync(join(packages(), "motion", "package.json"), "utf8")).toBe("{}");
    }, 60_000);

    test("cannot be made by it where there are none yet", async () => {
      await bash("mkdir -p node_modules/motion; rmdir node_modules; ln -s /tmp node_modules", needs());
      expect(lstatSync(packages()).isDirectory()).toBe(true);
      expect(readdirSync(packages())).toEqual([]);
    }, 60_000);

    test("once made again, are read-only to the next program", async () => {
      await bash("true", needs());
      renameSync(packages(), join(tmp, "old"));
      mkdirSync(packages());
      expect((await bash("echo x > node_modules/x", needs())).code).not.toBe(0);
    }, 60_000);

    test("behind a link, start nothing", () => {
      symlinkSync(tmp, packages());
      expect(() => confinedOnLinux(sandbox, "/bin/true", [], { write: [site], ...needs() })).toThrow("is not a folder");
    });
  });

  test("a project reached by a link is the folder it leads to", async () => {
    const link = join(tmp, "link");
    symlinkSync(site, link);
    expect((await bash("echo x > through.txt", { write: [link] })).code).toBe(0);
    expect(existsSync(join(site, "through.txt"))).toBe(true);
  }, 60_000);

  test("does not start without the filter", async () => {
    const [file, args] = confinedOnLinux({ ...sandbox, filter: join(base, "none") }, "/bin/echo", ["ran"], {});
    const ran = await start(file, args, site);
    expect(ran.code).not.toBe(0);
    expect(ran.out).not.toContain("ran");
  });

  describe("the check before the first program (Q816)", () => {
    const options = () => ({ hidden: () => [homedir()], checkDir: base, node });

    test("passes, and leaves nothing behind", async () => {
      await checkLinuxSandbox(sandbox, base, node, [homedir()]);
      expect(readdirSync(base).filter((f) => f.startsWith("sandbox-check-"))).toEqual([]);
    }, 60_000);

    test("says when the filter lets Unix sockets through, or a folder that must be hidden is seen", async () => {
      const open = join(base, "open.bpf");
      // One instruction: allow everything.
      writeFileSync(open, Buffer.from([0x06, 0, 0, 0, 0, 0, 0xff, 0x7f]));
      await expect(checkLinuxSandbox({ ...sandbox, filter: open }, base, node)).rejects.toThrow("Unix socket");
      const seen = { ...node, readable: [...node.readable, base] };
      await expect(checkLinuxSandbox(sandbox, base, seen)).rejects.toThrow("reaches the other folders");
    }, 60_000);

    test("refused, every program is refused with its reason, until a later check passes", async () => {
      // A folder for this try alone: written through a link an earlier one left, it would replace the real one.
      const bwrap = join(mkdtempSync(join(base, "fake-")), "bwrap");
      writeFileSync(bwrap, "#!/bin/sh\necho 'bwrap: setting up uid map: Permission denied' >&2; exit 1\n", {
        mode: 0o755,
      });
      const confine = linuxConfine({ ...sandbox, bwrap }, options());
      await expect(confine("/bin/true", [])).rejects.toThrow("setting up uid map: Permission denied");
      rmSync(bwrap);
      await expect(confine("/bin/true", [])).rejects.toThrow("missing from the app");
      symlinkSync(sandbox.bwrap, bwrap);
      expect((await confine("/bin/true", []))[0]).toBe(sandbox.launcher);
    }, 60_000);
  });
});
