// The tests wait as test-wait.ts does (Q818): a wait of a test's own, with its
// own limit, is one that fails on a slow machine.
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const root = join(import.meta.dirname, "..");
const read = (patterns: string[]) =>
  patterns
    .flatMap((pattern) => globSync(pattern, { cwd: root, exclude: (name) => name === "node_modules" }))
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file !== "scripts/waits.test.ts")
    .map((file) => ({ file, text: readFileSync(join(root, file), "utf8") }));

/** The places a pattern is found at, as `file:line`. */
const found = (files: { file: string; text: string }[], pattern: RegExp) =>
  files.flatMap(({ file, text }) =>
    text.split("\n").flatMap((line, i) => (pattern.test(line) ? [`${file}:${i + 1}`] : [])),
  );

const unit = read(["apps/desktop/src/**/*.test.ts", "packages/*/src/**/*.test.ts", "scripts/*.test.ts"]);
const e2e = read(["e2e/*.ts"]);

test("there are tests to read", () => {
  expect(unit.length).toBeGreaterThan(100);
  expect(e2e.length).toBeGreaterThan(60);
});

test("no test has a waiting loop of its own: `until` of test-wait.ts is the one", () => {
  expect(found(unit, /for \(let i = 0; i < \d+ && .*(setTimeout|\)$)/)).toEqual([]);
  expect(found(e2e, /const until = async\b.*=>/)).toEqual([]);
});

test("no whole-app check gives a wait a limit of its own: `slow()` makes it long enough for CI", () => {
  const checks = e2e.filter(({ file }) => !["e2e/app.ts", "e2e/template-test.e2e.ts"].includes(file));
  expect(found(checks, /waitFor\(\{.*timeout: \d/)).toEqual([]);
  expect(found(checks, /\btimeout: \d[\d_]* \}/)).toEqual([]);
});

test("no unit test gives a limit CI cannot keep: `slow()` there too", () => {
  const tests = unit.filter(({ file }) => !/\.real\.|test-wait\.test/.test(file));
  expect(found(tests, /^\s*\}, \d[\d_]*\);$/)).toEqual([]);
  // The same, on a line of its own.
  expect(found(tests, /^ {2,4}\d[\d_]*,$/)).toEqual([]);
  expect(found(tests, /\.poll\(.*timeout: \d/)).toEqual([]);
});

test("no Vitest configuration tries a test again in the state its first try left: scripts/checks.ts runs its file", () => {
  const configs = read([
    "vitest.config.ts",
    "e2e/vitest.config.ts",
    "apps/*/vitest.config.ts",
    "packages/*/vitest.config.ts",
  ]);
  expect(configs.length).toBeGreaterThan(4);
  expect(found(configs, /\bretry:/)).toEqual([]);
});
