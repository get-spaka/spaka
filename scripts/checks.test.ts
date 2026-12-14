import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { slow } from "../apps/desktop/src/main/test-wait.ts";
import { again, MOST, secondArgs, unproved, warning } from "./checks.ts";
import type { Failed } from "./failed-files.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "spaka-checks-test-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** The checks run on a folder of test files of this test's own. */
function checks(files: Record<string, string>) {
  writeFileSync(join(dir, "vitest.config.mjs"), "export default { test: { include: ['**/*.test.mjs'] } };\n");
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  const summary = join(dir, "summary.md");
  writeFileSync(summary, "");
  const env = { ...process.env, GITHUB_ACTIONS: "true", GITHUB_STEP_SUMMARY: summary, NO_COLOR: "1" };
  for (const name of Object.keys(env)) if (name.startsWith("VITEST")) delete (env as NodeJS.ProcessEnv)[name];
  const root = `--root=${dir}`;
  const config = join(dir, "vitest.config.mjs");
  const run = spawnSync(process.execPath, [join(import.meta.dirname, "checks.ts"), "--config", config, root], {
    encoding: "utf8",
    env,
  });
  return { status: run.status, out: run.stdout + run.stderr, summary: readFileSync(summary, "utf8") };
}

/** A test that passes only in a new process: what its first try left in the file's memory makes it fail. */
const ONCE = (marker: string) => `import { existsSync, writeFileSync } from "node:fs";
import { expect, test } from "vitest";
test("made once", () => {
  const before = existsSync(${JSON.stringify(marker)});
  writeFileSync(${JSON.stringify(marker)}, "");
  expect(before).toBe(true);
});
`;

test(
  "a file that fails is run again in a new process; passed then, it is told as flaky (Q818)",
  () => {
    const { status, out, summary } = checks({ "once.test.mjs": ONCE(join(dir, "marker")) });
    expect(status, out).toBe(0);
    expect(out).toMatch(/::warning title=Flaky%3A .*once\.test\.mjs::It passed at its second try\..*made once/);
    expect(summary).toContain("made once");
  },
  slow(60_000),
);

test(
  "a file that fails twice fails the run",
  () => {
    const { status, out, summary } = checks({
      "broken.test.mjs": `import { expect, test } from "vitest";\ntest("broken", () => expect(1).toBe(2));\n`,
    });
    expect(status).toBe(1);
    expect(out).toContain("Run once more");
    expect(out).not.toContain("::warning title=Flaky");
    expect(summary).toBe("");
  },
  slow(60_000),
);

test(
  "a test that failed, then skipped at the second try, fails the run",
  () => {
    const marker = JSON.stringify(join(dir, "marker"));
    const { status, out } = checks({
      "offline.test.mjs": `import { existsSync, writeFileSync } from "node:fs";
import { expect, test } from "vitest";
const online = !existsSync(${marker});
writeFileSync(${marker}, "");
test("fine", () => {});
test.skipIf(!online)("broken", () => expect(1).toBe(2));
`,
    });
    expect(status, out).toBe(1);
    expect(out).toContain("not run at the second: broken");
    expect(out).not.toContain("::warning title=Flaky");
  },
  slow(60_000),
);

test(
  "a suite that could not start, then skipped at the second try, fails the run; started then, it passes",
  () => {
    const marker = JSON.stringify(join(dir, "marker"));
    const suite = (skip: string) => `import { existsSync, writeFileSync } from "node:fs";
import { beforeAll, describe, test } from "vitest";
const again = existsSync(${marker});
writeFileSync(${marker}, "");
test("fine", () => {});
describe.skipIf(${skip})("suite", () => {
  beforeAll(() => { if (!again) throw new Error("not started"); });
  test("inner", () => {});
  test.skip("never", () => {});
});
`;
    const skipped = checks({ "suite.test.mjs": suite("again") });
    expect(skipped.status, skipped.out).toBe(1);
    expect(skipped.out).toContain("not run at the second: suite > inner");
    rmSync(join(dir, "marker"));
    const started = checks({ "suite.test.mjs": suite("false") });
    expect(started.status, started.out).toBe(0);
    expect(started.out).toContain("::warning title=Flaky");
  },
  slow(60_000),
);

test(
  "an error outside of any test fails the run, whatever else is run again",
  () => {
    const { status, out } = checks({
      "once.test.mjs": ONCE(join(dir, "marker")),
      "outside.test.mjs": `import { test } from "vitest";
test("fine", async () => { void Promise.reject(new Error("nobody waited")); await new Promise((r) => setTimeout(r, 20)); });
`,
    });
    expect(status, out).not.toBe(0);
    expect(out).not.toContain("Run once more");
  },
  slow(60_000),
);

test(
  "a file that could not start, and a test with another's name, are owed their own pass",
  () => {
    const marker = JSON.stringify(join(dir, "marker"));
    const before = `import { existsSync, writeFileSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";
const again = existsSync(${marker});
writeFileSync(${marker}, "");
`;
    const file = checks({
      "file.test.mjs": `${before}beforeAll(() => { if (!again) throw new Error("not started"); });
test("fine", () => {});
test.skipIf(again)("inner", () => {});
`,
    });
    expect(file.status, file.out).toBe(1);
    expect(file.out).toContain("not run at the second: inner");
    rmSync(join(dir, "file.test.mjs"));
    rmSync(join(dir, "marker"));
    const twins = checks({
      "twins.test.mjs": `${before}test("twin", () => {});
test.skipIf(again)("twin", () => expect(1).toBe(2));
`,
    });
    expect(twins.status, twins.out).toBe(1);
    expect(twins.out).toContain("not run at the second: twin");
  },
  slow(60_000),
);

test("a pass is a test's own: not another file's, nor that of the test come to its place", () => {
  const first = (file: Partial<Failed["files"][number]>): Failed => ({
    complete: true,
    outside: 0,
    files: [{ file: "/r/a.test.ts", tests: [], kept: [], ...file }],
    passed: {},
  });
  const second = (passed: Failed["passed"]): Failed => ({ complete: true, outside: 0, files: [], passed });
  const fine = { id: "a_0", name: "fine" };
  expect(unproved(first({}), second({ "/r/a.test.ts": [], "/r/b.test.ts": [fine] }))).toEqual(["/r/a.test.ts"]);
  expect(unproved(first({}), second({ "/r/a.test.ts": [fine] }))).toEqual([]);
  const broken = first({ tests: [{ id: "a_0", name: "broken" }] });
  expect(unproved(broken, second({ "/r/a.test.ts": [fine] }))).toEqual(["broken"]);
  expect(unproved(broken, second({ "/r/a.test.ts": [{ id: "a_0", name: "broken" }] }))).toEqual([]);
  expect(unproved(broken, undefined)).toEqual(["broken"]);
});

test("a run cut short, or many files failing at once, stands", () => {
  const files = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ file: `/r/${i}.test.ts`, tests: [{ id: "1", name: "t" }], kept: [] }));
  const failed = (more: Partial<Failed>): Failed => ({
    complete: true,
    outside: 0,
    files: files(1),
    passed: {},
    ...more,
  });
  expect(again(failed({}))).toEqual(["/r/0.test.ts"]);
  expect(again(failed({ files: files(MOST) }))).toHaveLength(MOST);
  expect(again(failed({ files: files(MOST + 1) }))).toBeUndefined();
  expect(again(failed({ complete: false }))).toBeUndefined();
  expect(again(failed({ files: [] }))).toBeUndefined();
  expect(again(undefined)).toBeUndefined();
});

test("the second run takes the failed files alone, and leaves the first one's report", () => {
  const first = [
    "--config",
    "e2e/vitest.config.ts",
    "--exclude",
    "**/packaged.e2e.ts",
    "--shard",
    "3/8",
    "--reporter=json",
  ];
  expect(secondArgs([...first, "--outputFile.json=r.json", "e2e/a.e2e.ts"], ["e2e/b.e2e.ts"])).toEqual([
    "--config",
    "e2e/vitest.config.ts",
    "--exclude",
    "**/packaged.e2e.ts",
    "e2e/b.e2e.ts",
  ]);
});

test("a warning keeps GitHub's own characters apart", () => {
  expect(warning("Flaky: a, b", "one\ntwo 5%")).toBe("::warning title=Flaky%3A a%2C b::one%0Atwo 5%25");
});
