// Makes a copy of Electron that macOS treats as an agent app (LSUIElement):
// no Dock icon, never activated, never in front. Automated checks launch the
// app with it, so that a run never disturbs whoever is using the machine.
//
// Prints the path of the executable. Usable as a module too.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export function backgroundElectron(): string {
  const appRequire = createRequire(join(root, "apps/desktop/package.json"));
  const original = appRequire("electron") as unknown as string; // path of the executable
  if (process.platform !== "darwin") return original;
  const version = JSON.parse(readFileSync(appRequire.resolve("electron/package.json"), "utf8")).version;
  const bundle = original.replace(/\/Contents\/MacOS\/Electron$/, "");
  const target = join(root, ".cache/electron-background", version, "Electron.app");
  const executable = join(target, "Contents/MacOS/Electron");
  if (existsSync(executable)) return executable;
  // Made beside its place, then moved there whole: checks starting together never run a copy half made.
  const partial = `${dirname(target)}.partial-${process.pid}`;
  rmSync(partial, { recursive: true, force: true });
  mkdirSync(partial, { recursive: true });
  cpSync(bundle, join(partial, "Electron.app"), { recursive: true, verbatimSymlinks: true });
  execFileSync("/usr/libexec/PlistBuddy", [
    "-c",
    "Add :LSUIElement bool true",
    join(partial, "Electron.app/Contents/Info.plist"),
  ]);
  // A copy left half made by an older run is replaced.
  if (!existsSync(executable)) rmSync(dirname(target), { recursive: true, force: true });
  try {
    renameSync(partial, dirname(target));
  } catch (error) {
    // Another check made it first.
    rmSync(partial, { recursive: true, force: true });
    if (!existsSync(executable)) throw error;
  }
  return executable;
}

/**
 * The same for a packaged Spaka.app: a copy marked as an agent app, for a
 * check of the packaged build in the background. Returns its executable.
 */
export function backgroundPackagedApp(bundle = join(root, "apps/desktop/dist/mac-arm64/Spaka.app")): string {
  // Windows: the unpacked build, run as it is; a check keeps its window hidden by itself (SPAKA_BACKGROUND).
  if (process.platform === "win32") return join(root, "apps/desktop/dist/win-unpacked/Spaka.exe");
  // Linux: the app as its package installs it, whose AppArmor profile names that place.
  if (process.platform === "linux") return "/opt/Spaka/spaka";
  // A copy per test process: the files run in parallel each launch their own (Q704). Those of ended runs are removed.
  const copies = join(root, ".cache/packaged-background");
  for (const name of existsSync(copies) ? readdirSync(copies) : [])
    if (!running(Number(name))) rmSync(join(copies, name), { recursive: true, force: true });
  const target = join(copies, String(process.pid), "Spaka.app");
  rmSync(dirname(target), { recursive: true, force: true });
  mkdirSync(dirname(target), { recursive: true });
  cpSync(bundle, target, { recursive: true, verbatimSymlinks: true });
  execFileSync("/usr/libexec/PlistBuddy", ["-c", "Add :LSUIElement bool true", join(target, "Contents/Info.plist")]);
  return join(target, "Contents/MacOS/Spaka");
}

/** Whether a process runs, `pid` a number (not NaN, which is never one). */
function running(pid: number): boolean {
  if (!Number.isInteger(pid)) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(backgroundElectron());
