// Builds Spaka's sandbox launcher for Windows (ADR 0019) into out/sandbox,
// shipped with the Windows app (extraResources): spaka-sandbox.exe, and its
// copies in shell/ that stand in for PowerShell first on Claude's PATH. Built
// with zig cc from any system. Where zig is missing, it says so and stops
// without failing, unless the build is for Windows (--required, or on Windows).
// A launcher already built from the same source and the same script is kept:
// CI keeps out/sandbox (and out/sandbox.sha256) between runs, and zig's first build there takes one
// to two minutes (Q704).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildLinuxSandbox } from "./build-linux-sandbox.mjs";

// On Linux, Linux's sandbox instead (ADR 0025), unless the build is for Windows (--required).
if (process.platform === "linux" && !process.argv.includes("--required")) {
  await buildLinuxSandbox();
  process.exit(0);
}

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "../native/windows-sandbox/sandbox.c");
const out = join(here, "../out/sandbox");
const required = process.argv.includes("--required") || process.platform === "win32";
const exe = join(out, "spaka-sandbox.exe");
const shells = ["powershell.exe", "pwsh.exe"].map((name) => join(out, "shell", name));
// Beside the folder, which the Windows app ships whole.
const stamp = `${out}.sha256`;
const sourceHash = createHash("sha256")
  .update(readFileSync(source))
  .update(readFileSync(fileURLToPath(import.meta.url)))
  .digest("hex");

if (
  [exe, ...shells].every((file) => existsSync(file)) &&
  existsSync(stamp) &&
  readFileSync(stamp, "utf8") === sourceHash
) {
  console.log("build-sandbox: the launcher is already built from this source.");
  process.exit(0);
}

try {
  execFileSync("zig", ["version"], { stdio: "ignore" });
} catch {
  const message =
    "build-sandbox: zig is not installed (https://ziglang.org/download/), so the Windows sandbox launcher is not built";
  if (required) throw new Error(message);
  console.log(`${message}; only the Windows app needs it.`);
  process.exit(0);
}

// Nothing of Linux's sandbox, built here before, ships with the Windows app.
if (existsSync(join(out, "bwrap"))) rmSync(out, { recursive: true });
mkdirSync(join(out, "shell"), { recursive: true });
execFileSync(
  "zig",
  [
    "cc",
    "-target",
    "x86_64-windows-gnu",
    "-municode",
    "-O2",
    "-s",
    "-Wall",
    "-Werror",
    "-o",
    exe,
    source,
    "-ladvapi32",
  ],
  { stdio: "inherit" },
);
for (const shell of shells) copyFileSync(exe, shell);
writeFileSync(stamp, sourceHash);
