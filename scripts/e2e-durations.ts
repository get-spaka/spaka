// Writes e2e/durations.json, the seconds each whole-app check file takes,
// which e2e/sequencer.ts reads to start the longest files first and to split
// CI's shards by time (Q704). Its input is one or more of Vitest's JSON
// reports: CI keeps one per shard with the checks' pictures (e2e-<os>-<shard>),
// and a local run writes one with
//   pnpm exec vitest run --config e2e/vitest.config.ts --reporter=default --reporter=json --outputFile.json=report.json
// A file measured in several reports gets their mean; a file in none keeps its
// time; a file no longer in e2e/ is dropped.
//   node scripts/e2e-durations.ts <report.json>…
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

type Report = { testResults: { name: string; startTime: number; endTime: number; status: string }[] };

const e2e = join(import.meta.dirname, "../e2e");
const out = join(e2e, "durations.json");
const reports = process.argv.slice(2);
if (!reports.length) {
  console.error("node scripts/e2e-durations.ts <report.json>…: Vitest's JSON reports of the whole-app checks");
  process.exit(1);
}

const before: Record<string, number> = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")).seconds : {};
const measured = new Map<string, number[]>();
for (const path of reports) {
  const report = JSON.parse(readFileSync(path, "utf8")) as Report;
  for (const file of report.testResults) {
    const name = basename(file.name);
    measured.set(name, [...(measured.get(name) ?? []), (file.endTime - file.startTime) / 1000]);
  }
}
const seconds: Record<string, number> = {};
for (const name of [...new Set([...Object.keys(before), ...measured.keys()])].sort()) {
  if (!existsSync(join(e2e, name))) continue;
  const times = measured.get(name);
  seconds[name] = times ? Math.round((times.reduce((a, b) => a + b, 0) / times.length) * 10) / 10 : before[name]!;
}
writeFileSync(
  out,
  `${JSON.stringify({ about: "Seconds per whole-app check file: node scripts/e2e-durations.ts <Vitest JSON reports>", seconds }, null, 2)}\n`,
);
console.log(`${Object.keys(seconds).length} files in e2e/durations.json, ${measured.size} measured now.`);
