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
  readlinkSync,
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
import { slow } from "../test-wait";
import {
  checkLinuxSandbox,
  confinedOnLinux,
  emptyPlace,
  freshFolder,
  type LinuxNeeds,
  type LinuxSandbox,
  linuxConfine,
  placesToHide,
} from "./linux-sandbox";
import { builtLinuxSandbox } from "./sandbox-for-tests";

const electron = createRequire(import.meta.url)("electron") as unknown as string;

describe.skipIf(process.platform === "win32")("Spaka's own folders", () => {
  let dir: string;
  beforeEach(() => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), "spaka-linux-folders-")));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  test(
    "the agent's temporary folder is made anew whatever a program left in it, and no link is followed",
    async () => {
      const tmp = join(dir, "agent-tmp");
      const outside = join(dir, "outside");
      mkdirSync(join(tmp, "a", "b"), { recursive: true });
      mkdirSync(outside);
      writeFileSync(join(outside, "kept"), "kept");
      chmodSync(outside, 0o500);
      writeFileSync(join(tmp, "a", "b", "c"), "c");
      symlinkSync(outside, join(tmp, "a", "link"));
      // Deeper than a path can say.
      spawnSync(
        "/bin/sh",
        [
          "-c",
          `i=0; while [ $i -lt 30 ]; do mkdir ${"d".repeat(200)} && cd -P ${"d".repeat(200)} || exit; i=$((i+1)); done`,
        ],
        { cwd: tmp },
      );
      chmodSync(join(tmp, "a", "b"), 0o555);
      chmodSync(join(tmp, "a"), 0);
      chmodSync(tmp, 0o500);
      expect(freshFolder(tmp)).toBeUndefined();
      expect(readdirSync(tmp)).toEqual([]);
      expect(statSync(tmp).mode & 0o777).toBe(0o700);
      await expect.poll(() => readdirSync(dir).sort(), { timeout: slow(20_000) }).toEqual(["agent-tmp", "outside"]);
      expect(readdirSync(outside)).toEqual(["kept"]);
      expect(statSync(outside).mode & 0o777).toBe(0o500);
      chmodSync(outside, 0o700);
    },
    slow(30_000),
  );

  test("what could not be done is said, never thrown", () => {
    writeFileSync(join(dir, "file"), "");
    expect(freshFolder(join(dir, "file", "agent-tmp"))).toContain("ENOTDIR");
  });

  test("the maker's folders elsewhere than in the home are hidden, never one that holds the system", () => {
    const env = { XDG_CONFIG_HOME: dir, XDG_DATA_HOME: "/usr", XDG_CACHE_HOME: "relative", XDG_STATE_HOME: "/" };
    const places = { home: "/home/m", dataDir: "/home/m/.config/Spaka", projectsDir: "/home/m/Documents/Spaka" };
    expect(placesToHide({ ...places, projects: ["/data/site"], named: ["/opt/me/documents", "/etc"], env })).toEqual([
      "/home/m",
      "/home/m/.config/Spaka",
      "/home/m/Documents/Spaka",
      dir,
      "/opt/me/documents",
      "/data/site",
    ]);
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
  }, slow(120_000));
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

  test(
    "writes the project and the temporary folder, which is /tmp too, and nowhere else",
    async () => {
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
    },
    slow(60_000),
  );

  test(
    "sees none of the maker's files, wherever the home is, but the folders given",
    async () => {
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
    },
    slow(60_000),
  );

  test(
    "is given none of the files and sockets its parent has open, but its channel",
    async () => {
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
        // Among others the shell that started the tests may have left open.
        const [text, open] = (await given("/bin/bash", command)).split("\n");
        expect(text).toBe("the maker's");
        expect(open!.split(" ")).toEqual(expect.arrayContaining(["3", "4", "5"]));
        const confine = (needs: LinuxNeeds) => confinedOnLinux(sandbox, "/bin/bash", command, needs, [homedir()]);
        // ls's own last one, the folder it lists.
        expect(await given(...confine({ write: [site] }))).toBe("0 1 2 3");
        expect(await given(...confine({ write: [site], ipc: true }))).toBe("0 1 2 3 4");
      } finally {
        closeSync(fd);
        socket.destroy();
        heard.close();
      }
    },
    slow(60_000),
  );

  test(
    "is started by programs its environment cannot load code into",
    () => {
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
    },
    slow(60_000),
  );

  test(
    "finds its folders by a path through a link in an emptied place, and no other project",
    async () => {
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
          await bash(
            `cat ${home}/Documents/sites/a/made.txt`,
            { write: [a, join(home, "Documents/sites/a")], tmp: undefined },
            [home, disk],
          )
        ).out,
      ).toBe("x");
    },
    slow(60_000),
  );

  describe("a project that holds another", () => {
    // Where /tmp hides nothing: the checks' own folder is in there.
    let outer: string;
    let inner: string;
    beforeEach(() => {
      outer = join(site, "clients");
      inner = join(outer, "x", "deep", "site-b");
      mkdirSync(inner, { recursive: true });
      writeFileSync(join(inner, "secret"), "theirs");
      writeFileSync(join(outer, "x", "own.txt"), "own");
    });
    const run = (command: string) => bash(command, { write: [outer] }, [homedir(), outer, inner]);

    test(
      "works in its own folders, and neither sees the other nor takes it elsewhere",
      async () => {
        expect((await run("cat x/own.txt && echo y > x/deep/mine.txt && ls -A x/deep/site-b")).out).toBe("own");
        expect(readFileSync(join(outer, "x", "deep", "mine.txt"), "utf8")).toBe("y\n");
        for (const command of ["mv x y", "mv x/deep y", "mv x/deep/site-b y", "rm -rf x", "echo x > x/deep/site-b/a"])
          expect((await run(command)).code, command).not.toBe(0);
        expect(readdirSync(inner)).toEqual(["secret"]);
      },
      slow(60_000),
    );

    test(
      "starts nothing once it took the rights off its own folder, where the other could not be hidden",
      async () => {
        const hidden = [homedir(), outer, inner];
        chmodSync(outer, 0);
        try {
          // As a server module is started, then as the agent's shell is.
          for (const needs of [{ read: [outer] }, { write: [outer] }])
            expect(() => confinedOnLinux(sandbox, "/bin/true", [], needs, hidden)).toThrow("cannot be hidden");
          expect(await bash("echo started", {}, hidden)).toEqual({ code: 0, out: "started" });
        } finally {
          chmodSync(outer, 0o700);
        }
      },
      slow(60_000),
    );

    test(
      "does not see the other where it is known by a path through a link, its folders' rights taken away",
      async () => {
        const links = mkdtempSync(join(base, "links-"));
        const deep = join(outer, "x", "deep");
        symlinkSync(inner, join(links, "itself"));
        symlinkSync(deep, join(links, "its-folder"));
        symlinkSync("links-loop", join(links, "links-loop"));
        for (const [name, shut] of [
          ["itself", deep],
          ["itself", join(outer, "x")],
          ["its-folder/site-b", deep],
          ["its-folder/site-b", join(outer, "x")],
        ] as const) {
          const hidden = [homedir(), outer, join(links, name), join(links, "links-loop")];
          const read = `chmod 700 x x/deep; cat x/deep/site-b/secret`;
          chmodSync(shut, 0);
          try {
            // No other way in or out: as the agent's shell is started, then as a server module is.
            expect((await bash(read, { write: [outer] }, hidden)).out, `${name} ${shut}`).not.toContain("theirs");
            chmodSync(join(outer, "x"), 0o700);
            chmodSync(deep, 0o700);
            chmodSync(shut, 0);
            const [file, args] = confinedOnLinux(
              sandbox,
              "/bin/cat",
              [join(inner, "secret")],
              { read: [outer] },
              hidden,
            );
            chmodSync(shut, 0o700);
            expect((await start(file, args, site)).out, `${name} ${shut}`).not.toContain("theirs");
          } finally {
            chmodSync(join(outer, "x"), 0o700);
            chmodSync(deep, 0o700);
          }
          expect((await start("/bin/cat", [join(inner, "secret")], site)).out).toBe("theirs");
        }
      },
      slow(60_000),
    );

    test("is refused when a folder that holds them both lets no one in, its own given back a moment later", () => {
      // What a program of the project that holds these two can only do by a race.
      chmodSync(site, 0);
      try {
        expect(() => emptyPlace(inner, [outer])).toThrow("cannot be hidden");
        expect(emptyPlace(inner, [])).toBe(site);
      } finally {
        chmodSync(site, 0o700);
      }
      expect(emptyPlace(inner, [outer])).toBe(inner);
    });

    test(
      "a place whose folder became a file refuses nothing",
      async () => {
        const file = join(base, "became-a-file");
        writeFileSync(file, "");
        const hidden = [homedir(), join(file, "site"), join(outer, "x", "own.txt", "site")];
        expect(emptyPlace(join(file, "site"), [])).toBeUndefined();
        expect(await bash("echo started", { write: [outer], tmp: undefined }, hidden)).toEqual({
          code: 0,
          out: "started",
        });
      },
      slow(60_000),
    );

    test(
      "a link into a folder no one may enter, or a loop of links, refuses nothing",
      async () => {
        const shut = mkdtempSync(join(base, "shut-"));
        symlinkSync(join(shut, "music"), join(outer, "Music"));
        symlinkSync("loop", join(outer, "loop"));
        chmodSync(shut, 0);
        try {
          const hidden = [homedir(), join(outer, "Music"), join(outer, "loop")];
          expect(await bash("echo started", { write: [outer] }, hidden)).toEqual({ code: 0, out: "started" });
        } finally {
          chmodSync(shut, 0o700);
        }
      },
      slow(60_000),
    );

    test(
      "keeps no one from starting, and opens nothing, by taking rights away or leaving a loop of links",
      async () => {
        expect((await run("chmod 0 x/deep")).code).toBe(0);
        try {
          expect(await bash("echo started", {}, [homedir(), outer, inner])).toEqual({ code: 0, out: "started" });
          expect((await run("chmod 700 x/deep; cat x/deep/site-b/secret")).out).not.toContain("theirs");
        } finally {
          chmodSync(join(outer, "x", "deep"), 0o700);
        }
        rmSync(inner, { recursive: true });
        symlinkSync(inner, inner);
        expect(await bash("echo started", {}, [homedir(), outer, inner])).toEqual({ code: 0, out: "started" });
      },
      slow(60_000),
    );
  });

  test(
    "sees nothing of the system's /tmp, what is beside a place to hide there included",
    async () => {
      const beside = mkdtempSync(join(base, "beside-"));
      mkdirSync(join(beside, "project"));
      writeFileSync(join(beside, "secret"), "theirs");
      // In /tmp, or wherever the checks' folder is: with a folder of its own as /tmp.
      const ran = await bash(`cat ${beside}/secret`, {}, [homedir(), join(beside, "project")]);
      expect(ran.out).not.toContain("theirs");
    },
    slow(60_000),
  );

  test(
    "is not told the names of the other projects",
    async () => {
      const all = mkdtempSync(join(base, "projects-"));
      for (const name of ["mine", "the-secret-client"]) mkdirSync(join(all, name));
      const hidden = [homedir(), all, join(all, "mine"), join(all, "the-secret-client")];
      const ran = await bash(
        `ls -A ${all}; cat /proc/self/mountinfo`,
        { write: [join(all, "mine")], tmp: undefined },
        hidden,
      );
      expect(ran.out).toMatch(/^mine\n/);
      expect(ran.out).not.toContain("the-secret-client");
    },
    slow(60_000),
  );

  test(
    "resolves names as the system does",
    async () => {
      const outside = readFileSync("/etc/resolv.conf", "utf8").trim();
      expect(await bash("cat /etc/resolv.conf")).toEqual({ code: 0, out: outside });
    },
    slow(60_000),
  );

  test(
    "sees no crash dump, mail or spool, has no right of its own, nor the maker's terminal or shared memory",
    async () => {
      const places = ["/var/crash", "/var/lib/systemd/coredump", "/var/mail", "/var/spool"].filter((at) =>
        existsSync(at),
      );
      expect(places).toContain("/var/spool");
      expect((await start("/bin/bash", ["-c", "ls -A /var/spool"], site)).out).not.toBe("");
      for (const at of places) expect(await bash(`ls -A ${at}/`), at).toEqual({ code: 0, out: "" });
      const status = (await bash("cat /proc/self/status")).out;
      for (const kind of ["CapInh", "CapPrm", "CapEff", "CapBnd", "CapAmb"])
        expect(status).toMatch(new RegExp(`^${kind}:\\s+0+$`, "m"));
      expect(status).toMatch(/^NoNewPrivs:\s+1$/m);
      expect((await bash("readlink /proc/self/ns/ipc")).out).not.toBe(readlinkSync("/proc/self/ns/ipc"));
      // Its session: 0 would be one outside, the terminal Spaka was started from.
      expect(Number((await bash("cut -d' ' -f6 /proc/self/stat")).out)).toBeGreaterThan(0);
    },
    slow(60_000),
  );

  test(
    "sees no other process, and leaves none behind",
    async () => {
      const { out } = await bash("ls /proc | grep -E '^[0-9]+$' | wc -l; sleep 300 & echo started");
      expect(Number(out.split("\n")[0])).toBeLessThan(8);
      expect(execFileSync("ps", ["-eo", "args"], { encoding: "utf8" })).not.toContain("sleep 300");
    },
    slow(60_000),
  );

  test(
    "is stopped with all it started when its program is killed",
    async () => {
      const [file, args] = confinedOnLinux(sandbox, "/bin/bash", ["-c", "sleep 301 & sleep 302; true"], {
        write: [site],
      });
      const child = spawn(file, args, { cwd: site, stdio: "ignore" });
      const running = () => execFileSync("ps", ["-eo", "args"], { encoding: "utf8" });
      const asleep = () => /^sleep 30[12]$/m.test(running());
      await expect.poll(asleep, { timeout: slow(10_000) }).toBe(true);
      child.kill("SIGKILL");
      await expect.poll(asleep, { timeout: slow(10_000) }).toBe(false);
    },
    slow(60_000),
  );

  test(
    "opens no Unix socket, by a path or an abstract name, stream or datagram, nor a pair of datagram ones",
    async () => {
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
    },
    slow(60_000),
  );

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
    slow(60_000),
  );

  test(
    "keeps Node's IPC channel, and the network",
    async () => {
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
    },
    slow(60_000),
  );

  describe("the installed packages", () => {
    const packages = () => join(site, "node_modules");
    const needs = (): LinuxNeeds => ({ readOnly: [packages()] });

    test(
      "are read, never written, moved or removed",
      async () => {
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
      },
      slow(60_000),
    );

    test(
      "cannot be made by it where there are none yet",
      async () => {
        await bash("mkdir -p node_modules/motion; rmdir node_modules; ln -s /tmp node_modules", needs());
        expect(lstatSync(packages()).isDirectory()).toBe(true);
        expect(readdirSync(packages())).toEqual([]);
      },
      slow(60_000),
    );

    test(
      "once made again, are read-only to the next program",
      async () => {
        await bash("true", needs());
        renameSync(packages(), join(tmp, "old"));
        mkdirSync(packages());
        expect((await bash("echo x > node_modules/x", needs())).code).not.toBe(0);
      },
      slow(60_000),
    );

    test("behind a link, start nothing", () => {
      symlinkSync(tmp, packages());
      expect(() => confinedOnLinux(sandbox, "/bin/true", [], { write: [site], ...needs() })).toThrow("is not a folder");
    });
  });

  test(
    "a project reached by a link is the folder it leads to",
    async () => {
      const link = join(tmp, "link");
      symlinkSync(site, link);
      expect((await bash("echo x > through.txt", { write: [link] })).code).toBe(0);
      expect(existsSync(join(site, "through.txt"))).toBe(true);
    },
    slow(60_000),
  );

  test("does not start without the filter", async () => {
    const [file, args] = confinedOnLinux({ ...sandbox, filter: join(base, "none") }, "/bin/echo", ["ran"], {});
    const ran = await start(file, args, site);
    expect(ran.code).not.toBe(0);
    expect(ran.out).not.toContain("ran");
  });

  describe("the check before the first program (Q816)", () => {
    const options = () => ({ hidden: () => [homedir()], checkDir: base, node });

    test(
      "passes, and leaves nothing behind",
      async () => {
        await checkLinuxSandbox(sandbox, base, node, [homedir()]);
        expect(readdirSync(base).filter((f) => f.startsWith("sandbox-check-"))).toEqual([]);
      },
      slow(60_000),
    );

    test(
      "says when the filter lets Unix sockets through, or a folder that must be hidden is seen",
      async () => {
        const open = join(base, "open.bpf");
        // One instruction: allow everything.
        writeFileSync(open, Buffer.from([0x06, 0, 0, 0, 0, 0, 0xff, 0x7f]));
        await expect(checkLinuxSandbox({ ...sandbox, filter: open }, base, node)).rejects.toThrow("Unix socket");
        const seen = { ...node, readable: [...node.readable, base] };
        await expect(checkLinuxSandbox(sandbox, base, seen)).rejects.toThrow("reaches the other folders");
      },
      slow(60_000),
    );

    test(
      "says when the launcher leaves Spaka's open files to the program",
      async () => {
        const launcher = join(mkdtempSync(join(base, "launcher-")), "leaves-all");
        writeFileSync(launcher, '#!/bin/sh\nexec 9<"$2"; shift 2; exec "$@"\n', { mode: 0o755 });
        await expect(checkLinuxSandbox({ ...sandbox, launcher }, base, node, [homedir()])).rejects.toThrow(
          "open files",
        );
      },
      slow(60_000),
    );

    test("a place to hide that cannot be told is a check that failed, not an error of Spaka's", async () => {
      const hidden = () => {
        throw new Error("no list");
      };
      const confine = linuxConfine(sandbox, { ...options(), hidden });
      await expect(confine.check()).rejects.toThrow("no list");
      await expect(confine("/bin/true", [])).rejects.toThrow("no list");
    });

    test(
      "refused, every program is refused with its reason, until a later check passes",
      async () => {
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
      },
      slow(60_000),
    );
  });
});
