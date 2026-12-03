// For the checks on Windows: Spaka's sandbox launcher, built once. CI builds
// it in a step of its own before the tests (zig's first build there takes a
// while); a check only builds it when it is missing.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { type WindowsSandbox, windowsSandbox } from "./windows-sandbox";

const desktop = join(import.meta.dirname, "../../..");

export function builtSandbox(): WindowsSandbox {
  const sandbox = windowsSandbox(join(desktop, "out/sandbox"));
  if (!existsSync(sandbox.launcher) || !existsSync(join(sandbox.shellDir, "pwsh.exe")))
    execFileSync(process.execPath, [join(desktop, "scripts/build-sandbox.mjs"), "--required"], { stdio: "inherit" });
  return sandbox;
}
