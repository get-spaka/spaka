// Vitest's global setup for every run of the tests (Q563). The run gets a
// temporary folder of its own, `spaka-tests-<pid>-…` in the system's, and
// TMPDIR, TEMP and TMP name it for the run. os.tmpdir() reads them, in the
// tests and in the app they launch, so every folder they make goes inside it.
// It is removed when the run ends, and the folder of a run that was stopped
// before its end is removed by the next run. A test still removes what it
// makes when it can, so that a long run does not fill the disk.
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const NAMES = ["TMPDIR", "TEMP", "TMP"] as const;
const RUN = /^spaka-tests-(\d+)-/;

function running(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function remove(dir: string): void {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch (error) {
    console.warn(`The tests' temporary folder ${dir} could not be removed: ${(error as Error).message}`);
  }
}

export default function setup(): (() => void) | undefined {
  // A config that a run already set up (the root's projects, or tests run from within a test) keeps that run's folder.
  if (process.env.SPAKA_TESTS_TMP) return undefined;
  const system = tmpdir();
  for (const name of readdirSync(system)) {
    const pid = RUN.exec(name)?.[1];
    if (pid && !running(Number(pid))) remove(join(system, name));
  }
  const before = Object.fromEntries(NAMES.map((name) => [name, process.env[name]]));
  const dir = mkdtempSync(join(system, `spaka-tests-${process.pid}-`));
  for (const name of NAMES) process.env[name] = dir;
  process.env.SPAKA_TESTS_TMP = dir;
  return () => {
    for (const name of NAMES) {
      if (before[name] === undefined) delete process.env[name];
      else process.env[name] = before[name];
    }
    delete process.env.SPAKA_TESTS_TMP;
    remove(dir);
  };
}
