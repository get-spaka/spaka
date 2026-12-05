// Writes e2e/durations.json, the seconds each whole-app check file takes on
// each system, which e2e/sequencer.ts reads to start the longest files first
// and to split CI's shards by time (Q704, Q752). Its input is one or more of
// Vitest's JSON reports: CI keeps one per shard with the checks' pictures, in
// the artifacts e2e-<os>-<n> (gh run download <run> --dir <folder>), and a
// local run writes one with
//   pnpm exec vitest run --config e2e/vitest.config.ts --reporter=default --reporter=json --outputFile.json=report.json
// A report's system is named by its path (e2e-macos-latest-1/report.json,
// e2e-windows-latest-2/report.json, e2e-linux-3/report.json), else it is this
// computer's. A file
// measured in several reports of a system gets their mean; a file in none
// keeps its time; a file no longer in e2e/ is dropped.
//   node scripts/e2e-durations.ts <report.json or a folder of them>…
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { type Durations, type System, systemOf } from "../e2e/sequencer.ts";

type Report = { testResults: { name: string; startTime: number; endTime: number; status: string }[] };

const e2e = join(import.meta.dirname, "../e2e");
const out = join(e2e, "durations.json");
const about = "Seconds per whole-app check file, on each system: node scripts/e2e-durations.ts <Vitest JSON reports>";
const args = process.argv.slice(2);
if (!args.length) {
  console.error(
    "node scripts/e2e-durations.ts <report.json or a folder of them>…: Vitest's JSON reports of the whole-app checks",
  );
  process.exit(1);
}

/** The reports among the paths given, a folder giving every report.json under it. */
function reportsIn(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path, { recursive: true, encoding: "utf8" })
    .filter((p) => basename(p) === "report.json")
    .map((p) => join(path, p));
}

const systems: System[] = ["macos", "windows", "linux"];
const before: Partial<Record<System, Durations>> = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")).seconds : {};
const measured = new Map<System, Map<string, number[]>>(systems.map((s) => [s, new Map()]));
for (const path of args.flatMap(reportsIn)) {
  const system: System = /e2e-windows-/.test(path)
    ? "windows"
    : /e2e-macos-/.test(path)
      ? "macos"
      : /e2e-linux-/.test(path)
        ? "linux"
        : systemOf();
  const report = JSON.parse(readFileSync(path, "utf8")) as Report;
  const times = measured.get(system)!;
  for (const file of report.testResults) {
    const name = basename(file.name);
    times.set(name, [...(times.get(name) ?? []), (file.endTime - file.startTime) / 1000]);
  }
}
const seconds: Partial<Record<System, Durations>> = {};
for (const system of systems) {
  const was = before[system] ?? {};
  const now = measured.get(system)!;
  const kept: Durations = {};
  for (const name of [...new Set([...Object.keys(was), ...now.keys()])].sort()) {
    if (!existsSync(join(e2e, name))) continue;
    const times = now.get(name);
    const time = times ? Math.round((times.reduce((a, b) => a + b, 0) / times.length) * 10) / 10 : was[name];
    if (time !== undefined) kept[name] = time;
  }
  if (Object.keys(kept).length) seconds[system] = kept;
}
writeFileSync(out, `${JSON.stringify({ about, seconds }, null, 2)}\n`);
for (const system of systems)
  console.log(
    `${system}: ${Object.keys(seconds[system] ?? {}).length} files, ${measured.get(system)!.size} measured now.`,
  );
