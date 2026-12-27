// For the checks on Windows and Linux: Spaka's sandbox, built once. CI builds
// it in a step of its own before the tests (zig's first build there takes a
// while); a check only builds it when it is missing.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { type LinuxSandbox, linuxConfine, linuxSandbox } from "./linux-sandbox";
import { type WindowsSandbox, windowsSandbox } from "./windows-sandbox";

const desktop = join(import.meta.dirname, "../../..");

export function builtSandbox(): WindowsSandbox {
  const sandbox = windowsSandbox(join(desktop, "out/sandbox"));
  if (!existsSync(sandbox.launcher) || !existsSync(join(sandbox.shellDir, "pwsh.exe")))
    execFileSync(process.execPath, [join(desktop, "scripts/build-sandbox.mjs"), "--required"], { stdio: "inherit" });
  return sandbox;
}

/** SPAKA_SANDBOX_DIR: the sandbox of an installed Spaka instead, under the AppArmor profile its package gives it. */
export function builtLinuxSandbox(): LinuxSandbox {
  if (process.env.SPAKA_SANDBOX_DIR) return linuxSandbox(process.env.SPAKA_SANDBOX_DIR);
  const sandbox = linuxSandbox(join(desktop, "out/sandbox"));
  if (![sandbox.launcher, sandbox.bwrap, sandbox.filter, sandbox.shell].every((file) => existsSync(file)))
    execFileSync(process.execPath, [join(desktop, "scripts/build-linux-sandbox.mjs"), "--required"], {
      stdio: "inherit",
    });
  return sandbox;
}

/** The confinement as the app makes it on Linux, with this checkout's Electron as Spaka's Node. */
export function linuxConfineForTests(checkDir: string) {
  const executable = createRequire(import.meta.url)("electron") as unknown as string;
  return linuxConfine(builtLinuxSandbox(), {
    hidden: () => [homedir()],
    checkDir,
    node: { executable, readable: [dirname(executable)] },
  });
}
