// Spaka's .deb as apt installs it (docs/plans/linux.md, slices 4 and 5): the
// name the interface gives it, its AppArmor profiles, Chromium's sandbox and
// Spaka's own under them, its apt repository, an update from there with the app
// open, "Update ready" and its Restart, then its removal. The repository is
// served from a folder, signed by a key made here that a copy of the .deb carries. Run by CI on
// Ubuntu's versions, or by hand on a machine to spare, since it installs and
// removes Spaka there, with sudo:
//   SPAKA_DEB=$PWD/apps/desktop/dist/Spaka-….deb pnpm exec vitest run --config e2e/vitest.config.ts deb.e2e
import { execFile, execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { folderBucket } from "../apps/desktop/src/main/templates/publish.ts";
import { slow, until } from "../apps/desktop/src/main/test-wait.ts";
import { publishDeb, signer } from "../scripts/apt-repository.ts";
import { testKey } from "../scripts/apt-test-key.ts";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";

const deb = process.env.SPAKA_DEB;
const PROFILE = "/etc/apparmor.d/spaka";
const KEY = "/usr/share/keyrings/spaka.asc";
const SOURCE = "/etc/apt/sources.list.d/spaka.sources";
const run = (file: string, ...args: string[]) => execFileSync(file, args, { encoding: "utf8", stdio: "pipe" });
const install = (file: string) =>
  run("sudo", "apt-get", "install", "-y", "-q", "--reinstall", "--allow-downgrades", file);
/** AppArmor's profiles of Spaka's that the kernel holds; undefined where it has no AppArmor. */
const loaded = () =>
  existsSync("/sys/kernel/security/apparmor")
    ? run("sudo", "cat", "/sys/kernel/security/apparmor/profiles")
        .split("\n")
        .filter((line) => line.startsWith("spaka"))
        .sort()
    : undefined;
const BOTH = ["spaka (unconfined)", "spaka-sandbox (unconfined)"];
const version = () => /^Version: (.*)$/m.exec(run("dpkg", "-s", "spaka"))![1]!;

describe.runIf(process.platform === "linux" && deb)("the installed .deb", () => {
  let launched: LaunchedApp | undefined;
  let scratch: string;
  const key = process.platform === "linux" && deb ? testKey() : undefined;

  beforeAll(() => {
    scratch = mkdtempSync(join(tmpdir(), "spaka-deb-"));
    install(deb!);
  }, 120_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
    rmSync(scratch, { recursive: true, force: true });
  });

  /** The .deb with the test's key in it, as the release's has Spaka's, and this version. */
  function withKey(debVersion: string): string {
    const tree = join(scratch, "tree");
    run("dpkg-deb", "-R", deb!, tree);
    const control = join(tree, "DEBIAN/control");
    writeFileSync(control, readFileSync(control, "utf8").replace(/^Version: .*$/m, `Version: ${debVersion}`));
    writeFileSync(join(tree, "opt/Spaka/resources/apt-key.asc"), key!.publicKey);
    const file = join(scratch, `${debVersion}.deb`);
    run("dpkg-deb", "--root-owner-group", "-Znone", "-b", tree, file);
    rmSync(tree, { recursive: true });
    return file;
  }
  /** Spaka's own processes, without their children's: started by its program, with no --type. */
  const mains = () =>
    readdirSync("/proc")
      .filter((pid) => /^\d+$/.test(pid))
      .map(Number)
      .filter((pid) => {
        try {
          return (
            /^\/opt\/Spaka\/spaka( \(deleted\))?$/.test(readlinkSync(`/proc/${pid}/exe`)) &&
            !readFileSync(`/proc/${pid}/cmdline`, "utf8").includes("--type=")
          );
        } catch {
          // Ended meanwhile, or another user's.
          return false;
        }
      });

  /** Runs a confined program from the app, now: Spaka's own check of its sandbox (Q816). */
  const confined = () =>
    // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
    launched!.window.evaluate(() => (window as any).spaka.invoke("sandbox:check"));
  /** The AppArmor profile the running app is under. */
  const label = () =>
    readFileSync(`/proc/${launched!.app.process().pid}/attr/current`, "utf8").replace(/\0/g, "").trim();
  /** A page opened now: whether its process is in a process space of its own, and its filter (2: a seccomp program). */
  const chromium = () =>
    launched!.app.evaluate(async ({ BrowserWindow }) => {
      const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, partition: `deb-${Date.now()}` } });
      await win.loadURL("data:text/html,<p>page</p>");
      const pid = win.webContents.getOSProcessId();
      const status: string = process.getBuiltinModule("node:fs").readFileSync(`/proc/${pid}/status`, "utf8");
      win.destroy();
      return {
        ownSpace: /^NSpid:(.*)$/m.exec(status)![1]!.trim().split(/\s+/).length > 1,
        filter: /^Seccomp:\s*(\d)/m.exec(status)![1],
      };
    });

  test("is known by the name the interface tells makers to install again", () => {
    const panel = join(import.meta.dirname, "../apps/desktop/src/renderer/components/SandboxPanel.tsx");
    const name = /REINSTALL = "sudo apt install --reinstall ([^"]+)"/.exec(readFileSync(panel, "utf8"))![1]!;
    expect(run("dpkg", "-S", "/opt/Spaka/spaka").trim()).toBe(`${name}: /opt/Spaka/spaka`);
    expect(existsSync("/usr/bin/spaka")).toBe(true);
  });

  test("registers its apt repository, and only with the key that signs it", { timeout: 180_000 * SLOW }, () => {
    // Spaka's own, until the release's key is in the repository: a source nobody signed would fail each apt update.
    const has = existsSync("/opt/Spaka/resources/apt-key.asc");
    expect([existsSync(KEY), existsSync(SOURCE)]).toEqual([has, has]);
    if (has) run("sudo", "rm", SOURCE);

    const file = withKey(version());
    install(file);
    rmSync(file);
    expect(readFileSync(KEY, "utf8")).toBe(key!.publicKey);
    expect(readFileSync(SOURCE, "utf8").replace(/^#.*\n/, "")).toBe(
      `Types: deb
URIs: https://apt.spaka.app
Suites: ${version().includes("~") ? "candidate" : "stable"}
Components: main
Architectures: amd64
Signed-By: ${KEY}
`,
    );
  });

  test("starts with Chromium's sandbox and Spaka's, Ubuntu's restriction on", async () => {
    const restriction = "/proc/sys/kernel/apparmor_restrict_unprivileged_userns";
    if (existsSync(restriction)) expect(readFileSync(restriction, "utf8").trim()).toBe("1");
    if (loaded()) expect(loaded()).toEqual(BOTH);
    launched = await launchApp({ packaged: true });
    await launched.window.getByTestId("sidebar").waitFor();
    if (loaded()) expect(label()).toBe("spaka (unconfined)");
    expect(await chromium()).toEqual({ ownSpace: true, filter: "2" });
    expect(await confined()).toEqual({ state: "ready" });
    // The built app alone, without the checkout it was built from (its templates' pictures weigh 500 MB).
    const inside = await launched.app.evaluate(({ app }) =>
      process.getBuiltinModule("node:fs").readdirSync(app.getAppPath()),
    );
    expect(inside.sort()).toEqual(["node_modules", "out", "package.json"]);
  });

  test("updated by apt from its repository while it is open, still starts confined programs and pages", {
    timeout: 300_000 * SLOW,
  }, async () => {
    const next = `${version()}+next`;
    const repository = join(scratch, "repository");
    mkdirSync(repository);
    const { sign, close } = signer(key!.privateKey, key!.publicKey);
    try {
      const file = withKey(next);
      await publishDeb(folderBucket(repository), file, sign);
      rmSync(file);
    } finally {
      close();
    }
    const server = createServer((request, response) => {
      const path = join(repository, decodeURIComponent(request.url!));
      if (!existsSync(path)) return response.writeHead(404).end();
      response.end(readFileSync(path));
    });
    await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
    const { port } = server.address() as AddressInfo;
    run("sudo", "sed", "-i", `s|^URIs: .*|URIs: http://127.0.0.1:${port}|`, SOURCE);
    const source = readFileSync(SOURCE, "utf8");
    // Spaka's source alone: the runner's others may be out of reach.
    const only = [
      "-o",
      `Dir::Etc::sourcelist=${SOURCE}`,
      "-o",
      "Dir::Etc::sourceparts=/dev/null",
      "-o",
      "Acquire::http::Proxy::127.0.0.1=DIRECT",
    ];
    const apt = (...args: string[]) => promisify(execFile)("sudo", ["apt-get", "-q", ...only, ...args]);
    try {
      await apt("update", "-o", "APT::Update::Error-Mode=any");
      await apt("install", "-y", "--only-upgrade", "spaka");
    } finally {
      server.close();
    }
    expect(version()).toBe(next);
    // What the maker changed there stays.
    expect(readFileSync(SOURCE, "utf8")).toBe(source);
    if (loaded()) expect(loaded()).toEqual(BOTH);
    // Never unloaded meanwhile: an app whose profile was does not get it back when it is loaded again.
    if (loaded()) expect(label()).toBe("spaka (unconfined)");
    expect(existsSync("/usr/bin/spaka")).toBe(true);
    expect(await confined()).toEqual({ state: "ready" });
    expect(await chromium()).toEqual({ ownSpace: true, filter: "2" });
  });

  test("says that the update is ready, and Restart opens the new version", { timeout: 180_000 * SLOW }, async () => {
    // Spaka looks once a minute.
    const restart = launched!.window.getByTestId("update-restart");
    await restart.waitFor({ timeout: slow(90_000) });
    const old = launched!.app.process().pid!;
    expect(mains()).toEqual([old]);
    await restart.click();
    let opened: number[] = [];
    await until(() => {
      opened = mains();
      return opened.length === 1 && opened[0] !== old;
    });
    // The new version's program, not the one apt replaced.
    expect(readlinkSync(`/proc/${opened[0]}/exe`)).toBe("/opt/Spaka/spaka");
    process.kill(opened[0]!);
    await until(() => mains().length === 0);
  });

  test("removed, leaves nothing of its own on the system", async () => {
    await launched?.close();
    launched = undefined;
    run("sudo", "apt-get", "purge", "-y", "-q", "spaka");
    for (const path of ["/opt/Spaka", "/usr/bin/spaka", "/usr/share/applications/spaka.desktop", PROFILE, KEY, SOURCE])
      expect(existsSync(path), path).toBe(false);
    if (loaded()) expect(loaded()).toEqual([]);
    if (existsSync("/var/cache/apparmor"))
      expect(run("sudo", "find", "/var/cache/apparmor", "-name", "spaka")).toBe("");
  });
});
