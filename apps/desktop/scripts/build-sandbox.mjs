// Builds Spaka's sandbox launcher for Windows (ADR 0019) into out/sandbox,
// shipped with the Windows app (extraResources): spaka-sandbox.exe, and its
// copies in shell/ that stand in for PowerShell first on Claude's PATH. Built
// with zig cc from any system. Where zig is missing, it says so and stops
// without failing, unless the build is for Windows (--required, or on Windows).
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "../native/windows-sandbox/sandbox.c");
const out = join(here, "../out/sandbox");
const required = process.argv.includes("--required") || process.platform === "win32";

try {
  execFileSync("zig", ["version"], { stdio: "ignore" });
} catch {
  const message =
    "build-sandbox: zig is not installed (https://ziglang.org/download/), so the Windows sandbox launcher is not built";
  if (required) throw new Error(message);
  console.log(`${message}; only the Windows app needs it.`);
  process.exit(0);
}

mkdirSync(join(out, "shell"), { recursive: true });
const exe = join(out, "spaka-sandbox.exe");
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
for (const name of ["powershell.exe", "pwsh.exe"]) copyFileSync(exe, join(out, "shell", name));
