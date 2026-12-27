import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { installedVersion, openOnceEnded, systemUpdater } from "./system-updater";
import { until } from "./test-wait";
import { Updates } from "./update";

function onLinux(version = "0.3.0-rc.1") {
  const dpkg = { answer: "ok installed 0.3.0~rc.1", changed: 1, asked: 0, restarts: 0, logs: [] as string[] };
  let tick = () => {};
  const updates = new Updates({
    updater: systemUpdater({
      version,
      restart: () => dpkg.restarts++,
      ask: async () => {
        dpkg.asked++;
        if (!dpkg.answer) throw new Error("no package spaka");
        return dpkg.answer;
      },
      changed: () => dpkg.changed,
    }),
    enabled: true,
    emit: () => {},
    log: (line) => dpkg.logs.push(line),
    setInterval: (fn) => {
      tick = fn;
    },
  });
  const settled = () => new Promise((done) => setImmediate(done));
  return {
    dpkg,
    updates,
    look: async () => {
      tick();
      await settled();
    },
    start: async () => {
      updates.start();
      await settled();
    },
  };
}

test("reads the app's version in dpkg's answer, once the package is whole", () => {
  expect(installedVersion("ok installed 0.3.0~rc.1\n")).toBe("0.3.0-rc.1");
  expect(installedVersion("ok installed 0.3.0")).toBe("0.3.0");
  expect(installedVersion("ok half-configured 0.3.0")).toBeUndefined();
  expect(installedVersion("ok unpacked 0.3.0")).toBeUndefined();
  expect(installedVersion("")).toBeUndefined();
});

test("the version running is installed: nothing to say, and dpkg is asked again only when its list changed", async () => {
  const { dpkg, updates, start, look } = onLinux();
  await start();
  await look();
  expect(updates.state()).toEqual({ state: "idle" });
  expect(dpkg.asked).toBe(1);
  dpkg.changed++;
  await look();
  expect(dpkg.asked).toBe(2);
  expect(updates.state()).toEqual({ state: "idle" });
});

test("apt installed another version: ready once the package is whole, and Restart restarts", async () => {
  const { dpkg, updates, start, look } = onLinux();
  await start();
  Object.assign(dpkg, { answer: "ok half-configured 0.3.0", changed: 2 });
  await look();
  expect(updates.state()).toEqual({ state: "idle" });
  updates.restart();
  expect(dpkg.restarts).toBe(0);
  dpkg.answer = "ok installed 0.3.0";
  await look();
  expect(updates.state()).toEqual({ state: "ready", version: "0.3.0" });
  updates.restart();
  expect(dpkg.restarts).toBe(1);
});

test("dpkg that does not answer is told once, and asked again when its list changes", async () => {
  const { dpkg, updates, start, look } = onLinux();
  dpkg.answer = "";
  await start();
  await look();
  expect(dpkg.logs).toHaveLength(1);
  Object.assign(dpkg, { answer: "ok installed 0.3.0", changed: 2 });
  await look();
  expect(updates.state()).toEqual({ state: "ready", version: "0.3.0" });
});

test.runIf(process.platform !== "win32")("opens the installed app once this one has ended, not before", async () => {
  const dir = mkdtempSync(join(tmpdir(), "spaka-restart-"));
  const running = spawn("sleep", ["600"]);
  try {
    const opened = join(dir, "opened");
    const program = join(dir, "spaka");
    writeFileSync(program, `#!/bin/sh\ntouch '${opened}'\n`, { mode: 0o755 });
    openOnceEnded(program, running.pid);
    await new Promise((done) => setTimeout(done, 500));
    expect(existsSync(opened)).toBe(false);
    running.kill();
    await until(() => existsSync(opened));
  } finally {
    running.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
