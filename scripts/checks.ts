// Runs Vitest as CI does (Q818): a file that fails is run once more, from its
// beginning, in a new process. Vitest's own `retry` runs the failed test again
// in the state the first try left: a website already made, a folder already
// there, an app still busy, where it can't pass. A file passed at its second
// try is told, on the run's page, as one to make sturdy: it's never silent.
//
//   node scripts/checks.ts                                   # the unit tests
//   node scripts/checks.ts --config e2e/vitest.config.ts …   # the whole-app checks
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import type { Failed } from "./failed-files.ts";

/** More files than this failing at once is no bad luck: they are not run again. */
export const MOST = 5;

/** The files to run again after a run, or undefined when its failure stands. */
export function again(failed: Failed | undefined): string[] | undefined {
  if (!failed?.complete || failed.outside || !failed.files.length || failed.files.length > MOST) return undefined;
  return failed.files.map((f) => f.file);
}

/**
 * What the second run did not prove: each test that failed at the first, or that its suite kept from running, must
 * have run and passed, where a file that did not load must have passed some. One skipped the second time (npm out of reach, say) leaves its failure standing.
 */
export function unproved(first: Failed, second: Failed | undefined): string[] {
  return first.files.flatMap(({ file, tests, kept }) => {
    const passed = second?.passed[file] ?? [];
    const owed = [...tests, ...kept];
    if (!owed.length) return passed.length ? [] : [file];
    return owed.filter(({ id, name }) => !passed.some((p) => p.id === id && p.name === name)).map((test) => test.name);
  });
}

/**
 * The second run's arguments: the first one's, without what chooses files (a
 * shard, names) or writes a report over the first one's.
 */
export function secondArgs(args: string[], files: string[]): string[] {
  const kept: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (/^--(shard|reporter|outputFile)\b/.test(arg)) {
      if (!arg.includes("=")) i++;
    } else if (arg === "--config" || arg === "--exclude") kept.push(arg, args[++i]!);
    else if (arg.startsWith("-")) kept.push(arg);
  }
  return [...kept, ...files];
}

/** The line GitHub shows on the run's page, its special characters written as it asks. */
export function warning(title: string, message: string): string {
  const clean = (text: string) => text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  return `::warning title=${clean(title).replace(/:/g, "%3A").replace(/,/g, "%2C")}::${clean(message)}`;
}

function run(args: string[], out: string, tried: number): { status: number; failed?: Failed } {
  rmSync(out, { force: true });
  const ours = join(import.meta.dirname, "failed-files.ts");
  // Vitest takes the reporters it is given in place of its own: the default one is named too.
  const reporters = args.some((a) => a.startsWith("--reporter")) ? [] : ["--reporter=default"];
  const vitest = join(import.meta.dirname, "../node_modules/vitest/vitest.mjs");
  const { status } = spawnSync(process.execPath, [vitest, "run", ...args, ...reporters, `--reporter=${ours}`], {
    cwd: join(import.meta.dirname, ".."),
    stdio: "inherit",
    env: { ...process.env, SPAKA_FAILED_FILES: out, SPAKA_CHECKS_TRY: String(tried) },
  });
  return { status: status ?? 1, ...(existsSync(out) ? { failed: JSON.parse(readFileSync(out, "utf8")) } : {}) };
}

function main(args: string[]): number {
  const dir = mkdtempSync(join(tmpdir(), "spaka-checks-"));
  try {
    const first = run(args, join(dir, "failed.json"), 1);
    if (first.status === 0) return 0;
    const files = again(first.failed);
    if (!files) return first.status;
    const root = join(import.meta.dirname, "..");
    const names = files.map((file) => relative(root, file).replaceAll("\\", "/"));
    console.log(`\nRun once more, from the beginning: ${names.join(", ")}\n`);
    const second = run(secondArgs(args, names), join(dir, "failed-again.json"), 2);
    if (second.status !== 0) return second.status;
    const still = unproved(first.failed!, second.failed);
    if (still.length) {
      console.error(`\nFailed at the first try and not run at the second: ${still.join("; ")}`);
      return first.status;
    }
    for (const [i, { tests, kept }] of first.failed!.files.entries()) {
      const namesOf = (list: { name: string }[]) => list.map((test) => test.name).join("; ");
      const what = [namesOf(tests), kept.length ? `what comes before ${namesOf(kept)}` : ""].filter(Boolean).join("; ");
      const text = `It passed at its second try. Failed at the first: ${what || "the file itself"}`;
      console.log(process.env.GITHUB_ACTIONS ? warning(`Flaky: ${names[i]}`, text) : `Flaky: ${names[i]}. ${text}`);
      if (process.env.GITHUB_STEP_SUMMARY)
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- **Flaky: \`${names[i]}\`.** ${text}\n`);
    }
    return 0;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exitCode = main(process.argv.slice(2));
