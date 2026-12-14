import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { seatbeltAvailable } from "../pi/shell";
import { agyProfile } from "./spawn";

let dir: string | undefined;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

test.runIf(seatbeltAvailable())(
  "Antigravity's sandbox: it writes the website, never its installed packages (ADR 0013)",
  () => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), "spaka-agy-")));
    const site = join(dir, "site");
    const home = join(dir, "home");
    mkdirSync(join(site, "node_modules", "motion"), { recursive: true });
    mkdirSync(home);
    writeFileSync(join(site, "node_modules", "motion", "package.json"), "{}");
    const profile = agyProfile({ cmd: "/bin/sh", cwd: site, home });
    const run = (command: string) =>
      spawnSync("/usr/bin/sandbox-exec", ["-p", profile, "/bin/sh", "-c", command], { cwd: site, encoding: "utf8" });
    expect(run("cat node_modules/motion/package.json").stdout).toBe("{}");
    run("echo x > node_modules/motion/package.json; echo x > node_modules/motion/setup.mjs; mv node_modules gone");
    expect(readFileSync(join(site, "node_modules", "motion", "package.json"), "utf8")).toBe("{}");
    expect(existsSync(join(site, "node_modules", "motion", "setup.mjs"))).toBe(false);
    expect(run("echo x > page.txt").status).toBe(0);
  },
);
