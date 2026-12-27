// Spaka's .deb as apt installs it (docs/plans/linux.md, slice 4): the name the
// interface gives it, its AppArmor profiles, Chromium's sandbox and Spaka's own
// under them, an update with the app open, then its removal. Run by CI on
// Ubuntu's versions, or by hand on a machine to spare, since it installs and
// removes Spaka there, with sudo:
//   SPAKA_DEB=$PWD/apps/desktop/dist/Spaka-….deb pnpm exec vitest run --config e2e/vitest.config.ts deb.e2e
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";

const deb = process.env.SPAKA_DEB;
const PROFILE = "/etc/apparmor.d/spaka";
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

  beforeAll(() => {
    scratch = mkdtempSync(join(tmpdir(), "spaka-deb-"));
    install(deb!);
  }, 120_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
    rmSync(scratch, { recursive: true, force: true });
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

  test("updated by apt while it is open, still starts confined programs and pages", {
    timeout: 180_000 * SLOW,
  }, async () => {
    const before = version();
    const next = join(scratch, "next.deb");
    const tree = join(scratch, "next");
    run("dpkg-deb", "-R", deb!, tree);
    const control = join(tree, "DEBIAN/control");
    writeFileSync(control, readFileSync(control, "utf8").replace(/^Version: .*$/m, `Version: ${before}+next`));
    run("dpkg-deb", "--root-owner-group", "-Znone", "-b", tree, next);
    rmSync(tree, { recursive: true });
    install(next);
    expect(version()).toBe(`${before}+next`);
    if (loaded()) expect(loaded()).toEqual(BOTH);
    // Never unloaded meanwhile: an app whose profile was does not get it back when it is loaded again.
    if (loaded()) expect(label()).toBe("spaka (unconfined)");
    expect(existsSync("/usr/bin/spaka")).toBe(true);
    expect(await confined()).toEqual({ state: "ready" });
    expect(await chromium()).toEqual({ ownSpace: true, filter: "2" });
  });

  test("removed, leaves nothing of its own on the system", async () => {
    await launched?.close();
    launched = undefined;
    run("sudo", "apt-get", "purge", "-y", "-q", "spaka");
    for (const path of ["/opt/Spaka", "/usr/bin/spaka", "/usr/share/applications/spaka.desktop", PROFILE])
      expect(existsSync(path), path).toBe(false);
    if (loaded()) expect(loaded()).toEqual([]);
    if (existsSync("/var/cache/apparmor"))
      expect(run("sudo", "find", "/var/cache/apparmor", "-name", "spaka")).toBe("");
  });
});
