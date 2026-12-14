// A Vitest reporter for scripts/checks.ts: writes, in the file
// SPAKA_FAILED_FILES names, the test files that failed, the tests that failed
// in each, those that passed, and whether something failed outside of any test.
import { writeFileSync } from "node:fs";
import type { Reporter, TestCase } from "vitest/node";

/** A test, by the place it has in its file: two may have the same name. */
type Named = { id: string; name: string };
export type Failed = {
  /** The run went to its end: not stopped, nor cut short. */
  complete: boolean;
  /** Errors that belong to no test: a promise nobody waited for, a worker that stopped. */
  outside: number;
  files: {
    file: string;
    /** None when the file itself failed: it did not load, or what comes before its tests did. */
    tests: Named[];
    /** Not run, what comes before them having failed, in their suite or in their file. */
    kept: Named[];
  }[];
  /** The tests that ran and passed, by their ids: one skipped is in neither list. */
  passed: string[];
};

const named = (tests: Iterable<TestCase>): Named[] => [...tests].map((test) => ({ id: test.id, name: test.fullName }));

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
        .map((module) => {
          const broken = [module, ...module.children.allSuites()].filter((part) => part.errors().length > 0);
          // One in two suites that failed is named once.
          const kept = new Set(broken.flatMap((part) => [...part.children.allTests("skipped")]));
          return {
            file: module.moduleId,
            tests: named(module.children.allTests("failed")),
            kept: named([...kept].filter((test) => !["skip", "todo"].includes(test.options.mode))),
          };
        }),
      passed: modules.flatMap((module) => named(module.children.allTests("passed")).map((test) => test.id)),
    };
    writeFileSync(out, JSON.stringify(failed));
  }
}
