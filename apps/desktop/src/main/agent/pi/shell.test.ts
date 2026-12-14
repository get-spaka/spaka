import { spawnSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";
import { slow } from "../../test-wait";
import { nodeLauncher, withPathFirst } from "../confinement";
import { builtSandbox, linuxConfineForTests } from "../sandbox-for-tests";
import { windowsConfine, windowsPowerShell } from "../windows-sandbox";
import {
  confinedProfile,
  type LinuxShell,
  runShell,
  sandboxProfile,
  seatbeltAvailable,
  type WindowsShell,
} from "./shell";

let dir: string | undefined;
let data: string | undefined;
afterEach(() => {
  for (const d of [dir, data]) if (d) rmSync(d, { recursive: true, force: true });
  dir = undefined;
  data = undefined;
});

const env = { PATH: "/usr/bin:/bin" };
/** A folder under the maker's home that the shell is let read: this app's own sources. */
const appDir = resolve(__dirname, "../../../..");

test("the profile lets the shell write the project and the temporary folders, and read the project and the folders given", () => {
  const profile = sandboxProfile({
    projectDir: "/tmp",
    readable: ["/Applications/Spaka.app"],
    skillsDir: "/nonexistent/skills",
  });
  expect(profile).toContain('(deny file-read* (subpath "/Users") (subpath "/Volumes"))');
  expect(profile).toContain('(subpath "/Applications/Spaka.app")');
  expect(profile).toContain('(deny file-write* (subpath "/nonexistent/skills"))');
});

test.runIf(seatbeltAvailable())(
  "in the sandbox, the project folder itself can't be removed or moved, nor made a link: only what it holds",
  async () => {
    dir = mkdtempSync(join(tmpdir(), "spaka-shell-"));
    const place = { projectDir: dir, readable: [appDir] };
    const name = JSON.stringify(dir);
    const moved = JSON.stringify(`${dir}-moved`);
    // Moved away while it is whole.
    await runShell(`mkdir pages && echo x > pages/a.txt && cd .. && mv ${name} ${moved}`, place, env);
    expect(existsSync(`${dir}-moved`)).toBe(false);
    expect(readdirSync(dir)).toEqual(["pages"]);
    // Emptied, then removed and made a link.
    await runShell(`cd .. && rm -r ${name}; ln -s / ${name}`, place, env);
    expect(lstatSync(dir).isDirectory()).toBe(true);
    expect(readdirSync(dir)).toEqual([]);
  },
);

test.runIf(seatbeltAvailable())(
  "in the sandbox, a writable folder not made yet can't be made a link or a folder, nor another renamed onto one",
  () => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), "spaka-shell-")));
    const missing = join(dir, "home");
    const empty = join(dir, "empty");
    mkdirSync(empty);
    const profile = confinedProfile({ readable: [dir], writable: [missing, empty] });
    const run = (command: string) => spawnSync("/usr/bin/sandbox-exec", ["-p", profile, "/bin/sh", "-c", command]);
    run(`ln -s / ${JSON.stringify(missing)}`);
    expect(existsSync(missing)).toBe(false);
    run(`mkdir ${JSON.stringify(missing)}`);
    expect(existsSync(missing)).toBe(false);
    // An empty folder replaced by another renamed onto it.
    mkdirSync(join(dir, "other"));
    run(`mv ${JSON.stringify(join(dir, "other"))} ${JSON.stringify(empty)}`);
    expect(existsSync(join(dir, "other"))).toBe(true);
  },
);

test("with only devices to write in, no rule about the writable folders themselves is written", () => {
  expect(confinedProfile({ readable: [], writable: ["/dev/ptmx"] })).not.toContain("file-write-unlink");
});

test.runIf(seatbeltAvailable())(
  "in the sandbox, copying into the project folder keeps its times and attributes: cp -R, rsync -a, touch",
  async () => {
    dir = mkdtempSync(join(tmpdir(), "spaka-shell-"));
    const place = { projectDir: dir, readable: [appDir] };
    const ran = await runShell(
      "mkdir -p tpl/a && echo x > tpl/a/b.txt && cp -R tpl/. . && rsync -a tpl/ ./ && touch . && chmod 755 .",
      place,
      env,
    );
    expect(ran).toMatchObject({ code: 0 });
    expect(readFileSync(join(dir, "a", "b.txt"), "utf8")).toBe("x\n");
  },
);

test.runIf(seatbeltAvailable())(
  "in the sandbox, a command writes in the project only, and reads none of the maker's other files",
  async () => {
    dir = mkdtempSync(join(tmpdir(), "spaka-shell-"));
    const place = { projectDir: dir, readable: [appDir] };
    const ok = await runShell("echo bonjour > note.txt && cat note.txt", place, env);
    expect(ok).toMatchObject({ code: 0, output: "bonjour\n" });
    const probe = join(homedir(), `spaka-sandbox-probe-${Date.now()}`);
    const write = await runShell(`echo x > ${JSON.stringify(probe)}`, place, env);
    expect(write.code).not.toBe(0);
    expect(existsSync(probe)).toBe(false);
    const home = await runShell(`ls ${JSON.stringify(homedir())}`, place, env);
    expect(home.output).toMatch(/Operation not permitted/);
    const allowed = await runShell(`head -c 1 ${JSON.stringify(join(appDir, "package.json"))}`, place, env);
    expect(allowed).toMatchObject({ code: 0, output: "{" });
    expect(readFileSync(join(dir, "note.txt"), "utf8")).toBe("bonjour\n");
  },
);

test("the profile lets programs read the metadata of the folders above a readable folder in a denied place, and nothing more", () => {
  const profile = sandboxProfile({ projectDir: "/tmp", readable: ["/Users/maker/Applications/Spaka.app"] });
  expect(profile).toContain(
    '(allow file-read-metadata (literal "/Users/maker/Applications") (literal "/Users/maker"))',
  );
  expect(sandboxProfile({ projectDir: "/tmp", readable: ["/Applications/Spaka.app"] })).not.toContain(
    "file-read-metadata",
  );
});

test.runIf(seatbeltAvailable())(
  "in the sandbox, the app's node runs when the app sits under /Users, as a checkout or an app in ~/Applications does",
  async () => {
    dir = mkdtempSync(join(tmpdir(), "spaka-shell-"));
    data = mkdtempSync(join(tmpdir(), "spaka-data-"));
    // This repository's Electron, under the maker's home in a checkout (and on CI's runners).
    const electron = createRequire(import.meta.url)("electron") as unknown as string;
    const launcher = nodeLauncher(data, "darwin", electron);
    const place = { projectDir: dir, readable: launcher.readable };
    const ran = await runShell(
      "node -e 'console.log(process.versions.node)'",
      place,
      withPathFirst(env, launcher.binDir, "darwin"),
    );
    // What the shell said, when it fails: on CI's macOS runner it was killed with nothing shown.
    expect(ran, ran.output).toMatchObject({ code: 0 });
    expect(ran.output).toMatch(/^\d+\.\d+\.\d+\n$/);
    const home = await runShell(`ls ${JSON.stringify(homedir())}`, place, env);
    expect(home.output).toMatch(/Operation not permitted/);
  },
);

test.runIf(seatbeltAvailable())("a command that runs too long is stopped", async () => {
  dir = mkdtempSync(join(tmpdir(), "spaka-shell-"));
  const result = await runShell("sleep 5", { projectDir: dir, readable: [] }, env, { timeoutMs: 200 });
  expect(result.timedOut).toBe(true);
});

describe.runIf(process.platform === "win32")("on Windows, PowerShell under Spaka's sandbox (Q606)", () => {
  let windows: WindowsShell;
  let base: string;
  beforeAll(async () => {
    base = mkdtempSync(join(tmpdir(), "spaka-shell-win-"));
    const tmp = join(base, "agent-tmp");
    mkdirSync(tmp);
    const confine = windowsConfine(builtSandbox(), homedir(), { write: [tmp] });
    await confine.ready;
    windows = { confine, powershell: windowsPowerShell(), tmp };
  }, slow(120_000));
  afterAll(() => {
    if (base) rmSync(base, { recursive: true, force: true });
  });
  const winEnv = () => ({ ...process.env }) as Record<string, string>;
  const project = () => mkdtempSync(join(base, "site-"));

  test(
    "runs a command in the project folder, its output in UTF-8, and node",
    async () => {
      const projectDir = project();
      const ran = await runShell(
        "Set-Content -Path note.txt -Value 'bonjour café'; Get-Content note.txt; node -e \"console.log(1 + 1)\"",
        { projectDir, readable: [], windows },
        winEnv(),
      );
      expect(ran.output.replaceAll("\r\n", "\n")).toBe("bonjour café\n2\n");
      expect(ran.code).toBe(0);
      expect(readFileSync(join(projectDir, "note.txt"), "utf8").trim()).toBe("bonjour café");
    },
    slow(60_000),
  );

  test(
    "writes nowhere but the project and the agent's temporary folder",
    async () => {
      const projectDir = project();
      const ran = await runShell(
        [
          `Set-Content -Path '${join(base, "outside.txt")}' -Value x`,
          "Set-Content -Path (Join-Path $env:TEMP 'kept.txt') -Value kept",
        ].join("; "),
        { projectDir, readable: [], windows },
        winEnv(),
      );
      expect(ran.output).toMatch(/denied/i);
      expect(ran.output).not.toContain("CLIXML");
      expect(existsSync(join(base, "outside.txt"))).toBe(false);
      expect(readFileSync(join(windows.tmp, "kept.txt"), "utf8").trim()).toBe("kept");
    },
    slow(60_000),
  );

  test(
    "ends with the code of its last command, and leaves no script behind",
    async () => {
      const place = { projectDir: project(), readable: [], windows };
      expect((await runShell('node -e "process.exit(3)"', place, winEnv())).code).toBe(3);
      expect((await runShell("Get-Item -Path nothing-here", place, winEnv())).code).toBe(1);
      expect((await runShell("Get-Item -Path nothing-here; 'then'", place, winEnv())).code).toBe(0);
      expect(readdirSync(windows.tmp).filter((f) => f.endsWith(".ps1"))).toEqual([]);
    },
    slow(60_000),
  );

  test(
    "stops a command that takes too long, with what it started",
    async () => {
      const ran = await runShell(
        "Start-Sleep -Seconds 20",
        { projectDir: project(), readable: [], windows },
        winEnv(),
        {
          timeoutMs: 2000,
        },
      );
      expect(ran.timedOut).toBe(true);
    },
    slow(60_000),
  );
});

describe.runIf(process.platform === "linux")("on Linux, bash under Spaka's sandbox (ADR 0025)", () => {
  let base: string;
  let linux: LinuxShell;
  beforeAll(() => {
    base = mkdtempSync(join(tmpdir(), "spaka-shell-linux-"));
    const tmp = join(base, "agent-tmp");
    mkdirSync(tmp);
    linux = { confine: linuxConfineForTests(base), tmp };
  }, slow(120_000));
  afterAll(() => {
    if (base) rmSync(base, { recursive: true, force: true });
  });
  const place = () => ({ projectDir: mkdtempSync(join(base, "site-")), readable: [appDir], linux });

  test(
    "writes in the project and its temporary folder only, and reads none of the maker's other files",
    async () => {
      const at = place();
      const ok = await runShell(
        'echo bonjour > note.txt && cat note.txt && echo kept > "$TMPDIR/kept.txt" && pwd',
        at,
        env,
      );
      expect(ok).toMatchObject({ code: 0, output: `bonjour\n${realpathSync(at.projectDir)}\n` });
      expect(readFileSync(join(at.projectDir, "note.txt"), "utf8")).toBe("bonjour\n");
      // Its next command finds it again.
      expect((await runShell("cat /tmp/kept.txt", at, env)).output).toBe("kept\n");
      const probe = join(homedir(), `spaka-sandbox-probe-${Date.now()}`);
      expect((await runShell(`echo x > ${JSON.stringify(probe)}`, at, env)).code).not.toBe(0);
      expect(existsSync(probe)).toBe(false);
      const allowed = await runShell(`head -c 1 ${JSON.stringify(join(appDir, "package.json"))}`, at, env);
      expect(allowed).toMatchObject({ code: 0, output: "{" });
    },
    slow(60_000),
  );

  test(
    "runs the app's node",
    async () => {
      data = mkdtempSync(join(tmpdir(), "spaka-data-"));
      const launcher = nodeLauncher(data, "linux", createRequire(import.meta.url)("electron") as unknown as string);
      const ran = await runShell(
        "node -e 'console.log(process.versions.node)'",
        { ...place(), readable: launcher.readable },
        withPathFirst(env, launcher.binDir, "linux"),
      );
      expect(ran, ran.output).toMatchObject({ code: 0 });
      expect(ran.output).toMatch(/^\d+\.\d+\.\d+\n$/);
    },
    slow(60_000),
  );

  test(
    "leaves the installed packages as they are, and stops a command that runs too long",
    async () => {
      const at = place();
      await runShell("echo x > node_modules/x; rmdir node_modules; ln -s /tmp node_modules", at, env);
      expect(readdirSync(join(at.projectDir, "node_modules"))).toEqual([]);
      expect((await runShell("sleep 20", at, env, { timeoutMs: 500 })).timedOut).toBe(true);
    },
    slow(60_000),
  );

  test("says why when the sandbox does not start, and runs nothing", async () => {
    const at = place();
    const refused = { ...linux, confine: async () => Promise.reject(new Error("no namespaces")) };
    const ran = await runShell("echo x > ran.txt", { ...at, linux: refused }, env);
    expect(ran).toMatchObject({ code: null, output: "Spaka's sandbox could not start: no namespaces" });
    expect(readdirSync(at.projectDir)).toEqual([]);
  });
});

test.runIf(seatbeltAvailable())(
  "in the sandbox, the website's installed packages are read, never written: Spaka alone installs them (ADR 0013)",
  async () => {
    dir = mkdtempSync(join(tmpdir(), "spaka-shell-"));
    mkdirSync(join(dir, "node_modules", "motion"), { recursive: true });
    writeFileSync(join(dir, "node_modules", "motion", "package.json"), "{}");
    const place = { projectDir: dir, readable: [appDir] };
    const read = await runShell("cat node_modules/motion/package.json", place, env);
    expect(read).toMatchObject({ code: 0, output: "{}" });
    for (const command of [
      "echo x > node_modules/motion/package.json",
      "echo x > node_modules/motion/setup.mjs",
      "mv node_modules gone",
      "rm -r node_modules",
    ])
      await runShell(command, place, env);
    expect(readFileSync(join(dir, "node_modules", "motion", "package.json"), "utf8")).toBe("{}");
    expect(existsSync(join(dir, "node_modules", "motion", "setup.mjs"))).toBe(false);
    expect(await runShell("echo x > pages.txt", place, env)).toMatchObject({ code: 0 });
  },
);

test.runIf(seatbeltAvailable())(
  "in the sandbox, a project without packages yet can't be given a node_modules by the shell",
  async () => {
    dir = mkdtempSync(join(tmpdir(), "spaka-shell-"));
    const place = { projectDir: dir, readable: [appDir] };
    await runShell("mkdir -p node_modules/motion; ln -s /tmp node_modules", place, env);
    expect(existsSync(join(dir, "node_modules"))).toBe(false);
  },
);
