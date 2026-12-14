// A Vitest reporter for scripts/checks.ts: writes, in the file
// SPAKA_FAILED_FILES names, the test files that failed, the tests that failed
// in each, those that passed, and whether something failed outside of any test.
import { writeFileSync } from "node:fs";
import type { Reporter } from "vitest/node";

export type Failed = {
  /** The run went to its end: not stopped, nor cut short. */
  complete: boolean;
  /** Errors that belong to no test: a promise nobody waited for, a worker that stopped. */
  outside: number;
  files: { file: string; tests: string[] /** Not run, their suite having failed before them. */; kept: string[] }[];
  /** The tests that ran and passed, by file: one skipped is in neither list. */
  passed: Record<string, string[]>;
};

export default class FailedFiles implements Reporter {
  onTestRunEnd(...[modules, errors, reason]: Parameters<NonNullable<Reporter["onTestRunEnd"]>>) {
    const out = process.env.SPAKA_FAILED_FILES;
    if (!out) return;
    const failed: Failed = {
      // A file still waiting as the run ends failed nothing, and proved nothing either.
      complete: reason !== "interrupted" && modules.every((m) => !["pending", "queued"].includes(m.state())),
      outside: errors.length,
      files: modules
        .filter((module) => !module.ok())
        .map((module) => ({
          file: module.moduleId,
          // None when the file itself failed: it did not load, or what comes before its tests did.
          tests: [...module.children.allTests("failed")].map((test) => test.fullName),
          kept: [...module.children.allSuites()]
            .filter((suite) => suite.errors().length > 0)
            .flatMap((suite) => [...suite.children.allTests("skipped")])
            .filter((test) => !["skip", "todo"].includes(test.options.mode))
            .map((test) => test.fullName),
        })),
      passed: Object.fromEntries(
        modules.map((module) => [
          module.moduleId,
          [...module.children.allTests("passed")].map((test) => test.fullName),
        ]),
      ),
    };
    writeFileSync(out, JSON.stringify(failed));
  }
}
