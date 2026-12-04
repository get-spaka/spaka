// The order and the shards of the whole-app checks, by how long each file
// takes (durations.json, written by scripts/e2e-durations.ts from Vitest's
// JSON reports). The longest files start first, so that the files running in
// parallel end together; a CI shard takes the files whose times add up to its
// share, rather than a quarter of the files by name, which left one shard
// twice as long as another. A file not measured yet counts as a median one.
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { TestSpecification } from "vitest/node";
import { BaseSequencer } from "vitest/node";

type Durations = Record<string, number>;

function durations(): Durations {
  try {
    return JSON.parse(readFileSync(join(import.meta.dirname, "durations.json"), "utf8")).seconds as Durations;
  } catch {
    return {};
  }
}

/** Each file's expected seconds; a file not measured yet, the median's. */
export function weigh(files: string[], known: Durations): Map<string, number> {
  const measured = Object.values(known).sort((a, b) => a - b);
  const median = measured.length ? measured[Math.floor(measured.length / 2)]! : 1;
  return new Map(files.map((file) => [file, known[basename(file)] ?? median]));
}

/**
 * The files of shard `index` (1-based) of `count`: the longest first, each
 * given to the shard with the least time so far, ties broken by name, so that
 * every shard computes the same split.
 */
export function shardOf(files: string[], index: number, count: number, known: Durations): string[] {
  const weights = weigh(files, known);
  const order = [...files].sort((a, b) => weights.get(b)! - weights.get(a)! || (a < b ? -1 : 1));
  const totals = Array.from({ length: count }, () => 0);
  const mine: string[] = [];
  for (const file of order) {
    const least = totals.indexOf(Math.min(...totals));
    totals[least]! += weights.get(file)!;
    if (least === index - 1) mine.push(file);
  }
  return mine;
}

export default class DurationSequencer extends BaseSequencer {
  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { index, count } = this.ctx.config.shard!;
    const chosen = new Set(
      shardOf(
        files.map((f) => f.moduleId),
        index,
        count,
        durations(),
      ),
    );
    return files.filter((f) => chosen.has(f.moduleId));
  }

  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    const weights = weigh(
      files.map((f) => f.moduleId),
      durations(),
    );
    return [...files].sort(
      (a, b) => weights.get(b.moduleId)! - weights.get(a.moduleId)! || (a.moduleId < b.moduleId ? -1 : 1),
    );
  }
}
