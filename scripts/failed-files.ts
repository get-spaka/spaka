// A Vitest reporter for scripts/checks.ts: writes, in the file
// SPAKA_FAILED_FILES names, the test files that failed, the tests that failed
// in each, and whether something failed outside of any test.
import { writeFileSync } from "node:fs";
import type { Reporter } from "vitest/node";

export type Failed = {
  /** The run went to its end: not stopped, nor cut short. */
  complete: boolean;
  /** Errors that belong to no test: a promise nobody waited for, a worker that stopped. */
  outside: number;
  files: { file: string; tests: string[] }[];
};

export default class FailedFiles implements Reporter {
  onTestRunEnd(...[modules, errors, reason]: Parameters<NonNullable<Reporter["onTestRunEnd"]>>) {
    const out = process.env.SPAKA_FAILED_FILES;
    if (!out) return;
    const failed: Failed = {
      complete: reason !== "interrupted",
      outside: errors.length,
      files: modules
        .filter((module) => !module.ok())
        .map((module) => ({
          file: module.moduleId,
          // None when the file itself failed: it did not load, or what comes before its tests did.
          tests: [...module.children.allTests("failed")].map((test) => test.fullName),
        })),
    };
    writeFileSync(out, JSON.stringify(failed));
  }
}
