# Much faster and safer e2e checks on macOS and Windows (#126)

## Status (2026-12-05): Done, a single PR (#131)

| Part | Done | Commits |
|---|---|---|
| 1. A failure no longer hides the others: on a PR, no `--bail`, no cancellation, no stopped matrix; main keeps the fast stop (Q751) | ✅ | `96575a2` |
| 2. Each system's times (`durations.json` per macOS, Windows and Linux), three shards on macOS, Vitest's reports kept again (Q752) | ✅ | `96575a2` |
| 2b. The e2e checks on Linux for every PR, in eight shards, under xvfb; macOS and Windows on main and with the box ticked (Q753). On Linux: software WebGL in background mode, the checks' window shown (its capture by CDP otherwise waits for nothing), `agent-pi-replay` skipped (no shell for the agent), and `scripts/linux-e2e.sh` to run them in a container | ✅ all green (run 47493175939) | `a76bcff`, `9e8aa42`, `0e73f5e`, `60d907d`, `138b49b`, `6d0c08e`, `e09277d`, `f310c9e` |
| 3. The flaky checks found and fixed, their `FLAKY_ON_*` removed: `content` ×2, `server-modules`, `plugin-email`, `media`, `plan`; and the export's two checks that #122 and #125 had left behind (Q744, Q745) | ✅ | `6e2a546`, `75ad0f6`, `21b0513`, `dda6828`, `8a00480`, `87b4859` |
| 4. The slowest checks shortened, without checking anything less: `gallery` (six windows at once), `templates-again` (two frames per step), `agent-pi-replay` (answers ten times faster), the preview's images by `capturePage`, `kindly-reply`, `github-pages` | ✅ | `89b067c`, `ad5c6be`, `37561c4`, `73041f2`, `890373b`, `aa25229` |
| 4b. What repeats prepared once per run: Spaka's pnpm, its store and its cache shared by a run's apps. The bakery conversation takes only 0.5 s: it is not shared | ✅ | `ea928fc` |
| 5. Measured on CI before and after; `durations.json` remade from the reports of run [47494196788](https://github.com/get-spaka/spaka/actions/runs/47494196788) | ✅ | `durations.json` |

## Measured

Main's run [47485165408](https://github.com/get-spaka/spaka/actions/runs/47485165408) before, the PR's [47494196788](https://github.com/get-spaka/spaka/actions/runs/47494196788) after, both green:

| | Before | After |
|---|---|---|
| Time of all checks, macOS | 924 s | 435 s |
| Time of all checks, Windows | 801 s | 464 s |
| Time of all checks, Linux | | 329 s |
| Longest macOS shard (whole job) | 392 s, out of two | 243 s, out of three |
| Longest Windows shard (whole job) | 249 s | 262 s |
| Longest Linux shard (whole job) | | 93 s, out of eight |
| `gallery` on macOS | 112.5 s | 49.3 s |
| `templates-again` on Windows | 85.9 s | 30.4 s |
| `start` on Windows | 71.5 s | 29.1 s |

A PR now waits for Linux's verdict in about 1.5 minutes of checks per shard; macOS and Windows run only on main and with the box ticked.

Still slow, for a reason a check does not settle:

- `templates-download`: zipping the templates' 534 MB at level 9 takes 13 of the 17 s, almost all on media already compressed. Storing them without compression would change what is published: that is a product decision.
- `template-test` (Rollcall): 7 of its 12 s are the startup of `wrangler dev`, which the check tests.
- `kindly-reply` on the exported website: 7 to 12 s for the export to Node, which the check tests.

## Context

Matt finds CI's e2e checks too long ([#126](https://github.com/get-spaka/spaka/issues/126)), and each failure costs a whole run. Measured on main's run [47485165408](https://github.com/get-spaka/spaka/actions/runs/47485165408) of 2026-12-05:

- **macOS sets the pace.**
  - Shard 1/2 took 551 of macOS's 923 s of checks, because the shards were split on a single set of times, common to both systems: 297 s of checks, plus about 1.5 min of setup and sometimes 4 min of waiting for a runner.
  - Windows takes 780 s of checks in four shards, of about 90 to 140 s each.
- **A few tests take most of the time.** In milliseconds, on macOS and Windows:

  | Test | macOS | Windows |
  |---|---|---|
  | `gallery`, the palettes | 93 944 | 60 774 |
  | `templates-again`, pocket | 33 193 | 81 060 |
  | `agent-pi-replay` | 29 777 | 34 032 |
  | `kindly-reply`, two tests | 22 113 and 18 925 | |
  | `template-test`, Rollcall | 21 724 | |

- **The first failure stops the whole run** (`--bail 1`, then `gh run cancel`). Repairing main (#110) therefore took six runs to find six unrelated failures.
- **Six flaky checks** were skipped on CI or broke runs at random. They are listed in #126.
- **Vitest's JSON reports were no longer kept.** `e2e/.runs` is a hidden folder, which `upload-artifact` leaves aside since its version 4.4. `durations.json` therefore could no longer be remade from CI.

## What changes

1. **Q751: a failure no longer hides the others.**
   - On main, the first failure still stops the run.
   - Everywhere else, each job and each check goes to the end: `fail-fast` depends on main, `--bail 1` is passed only on main, and the step "Stop the whole run on a failure" runs only on main.
2. **Q752: each system's times.**
   - `durations.json` becomes `{ seconds: { macos, windows, linux } }`. A system without its times takes macOS's.
   - The sequencer reads its system's, and `scripts/e2e-durations.ts` reads a folder of reports downloaded with `gh run download`: it files each report under its system, from the artifact's name.
   - macOS goes to three shards. With the unit tests' job, that makes four of the organization's five macOS runners.
   - Simulated on main's times: the longest macOS shard goes from 551 to 309 s of work, that is about 155 s at two files at a time instead of 297.
3. **The flaky checks.** Each has its cause named and fixed, in the app when the app was wrong, in the check otherwise. No fixed wait is added, and each `skipIf` is removed.
4. **The slow checks.** We look at where their time goes, then run in parallel what is independent, remove waits longer than needed, and prepare once what repeats. The assertions stay the same.

## Checking

- The sequencer's tests (`e2e/sequencer.e2e.ts`), including the one for times per system.
- Each flaky check passes ten times in a row locally under `CI=1`.
- Each shortened check is measured before and after.
- The PR runs with the box ticked, and its times per shard are compared with those of main's run above.
