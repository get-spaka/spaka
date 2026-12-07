import { availableParallelism } from "node:os";
import { defineConfig } from "vitest/config";
import DurationSequencer from "./sequencer.ts";

// Checks that drive the whole app, launched in the background (see app.ts).
// On CI's runners, much slower than a maker's computer, a check has a minute
// and a half rather than one, an expect.poll fifteen seconds rather than
// vitest's one, and a check that fails is run once more.
//
// Several files run at once, each with an app of its own: its own data and
// projects folders, its servers on ports the system gives, its temporary
// files in the run's folder (Q704). Four on a maker's computer (half its
// processors, at most), two on a CI runner; SPAKA_E2E_WORKERS says how many,
// 1 for one file at a time. The longest files start first, and a CI shard
// takes its share of the measured time (sequencer.ts, durations.json).
const workers =
  Number(process.env.SPAKA_E2E_WORKERS) ||
  (process.env.CI ? 2 : Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2))));

export default defineConfig({
  test: {
    name: "e2e",
    root: import.meta.dirname,
    include: ["**/*.e2e.ts"],
    testTimeout: process.env.CI ? 90_000 : 60_000,
    hookTimeout: process.env.CI ? 90_000 : 60_000,
    expect: { poll: { timeout: process.env.CI ? 15_000 : 1_000 } },
    retry: process.env.CI ? 1 : 0,
    fileParallelism: workers > 1,
    maxWorkers: workers,
    sequence: { sequencer: DurationSequencer },
    // The run's temporary files, the app's among them, go in a folder of its own, removed at its end (Q563).
    globalSetup: ["../scripts/test-temp.ts"],
    // A check that fails keeps the logs of the apps it launched (Q778).
    setupFiles: ["./keep-logs.ts"],
  },
});
