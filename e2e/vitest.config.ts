import { availableParallelism } from "node:os";
import { defineConfig } from "vitest/config";
import { slow } from "../apps/desktop/src/main/test-wait.ts";
import DurationSequencer from "./sequencer.ts";

// Checks that drive the whole app, launched in the background (see app.ts).
// On CI's runners, much slower than a maker's computer, a check has four
// minutes rather than one, an expect.poll a minute rather than
// vitest's one. The limits end what is stuck, never what is slow (Q818); a file
// that fails there is run once more, from its beginning, by scripts/checks.ts.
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
    testTimeout: slow(60_000),
    hookTimeout: slow(60_000),
    expect: { poll: { timeout: slow(1_000) } },
    fileParallelism: workers > 1,
    maxWorkers: workers,
    sequence: { sequencer: DurationSequencer },
    // The run's temporary files, the app's among them, go in a folder of its own, removed at its end (Q563).
    globalSetup: ["../scripts/test-temp.ts", "./shared-packages.ts"],
    // A check that fails keeps the logs of the apps it launched (Q778).
    setupFiles: ["./keep-logs.ts"],
  },
});
