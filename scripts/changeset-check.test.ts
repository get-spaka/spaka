import { expect, test } from "vitest";
import { appBump, appFiles, coversApp, firstLine, problem } from "./changeset-check.ts";

test("the app's files are its code, scripts, dependencies and packages, not its tests (Q757)", () => {
  expect(
    appFiles([
      "apps/desktop/src/main/preview/server-process.ts",
      "apps/desktop/src/main/preview/server-process.test.ts",
      "apps/desktop/package.json",
      "packages/runtime/src/index.ts",
      "apps/desktop/templates",
      "e2e/app.ts",
      "docs/plans/changesets.md",
      "apps/site/src/pages/index.astro",
    ]),
  ).toEqual([
    "apps/desktop/src/main/preview/server-process.ts",
    "apps/desktop/package.json",
    "packages/runtime/src/index.ts",
  ]);
});

test("a changeset covers the app when it names it, or nothing at all", () => {
  expect(coversApp('---\n"@spaka/desktop": patch\n---\n\nfix: x\n')).toBe(true);
  expect(coversApp("---\n---\n")).toBe(true);
  expect(coversApp('---\n"@spaka/site": patch\n---\n\nfix: x\n')).toBe(false);
});

test("a change to the app without a changeset is told what to do; with one, or without app files, it passes", () => {
  const read = (path: string) =>
    path === ".changeset/kind-owls.md" ? '---\n"@spaka/desktop": minor\n---\n\nfeat: x\n' : undefined;
  expect(problem(["M\tapps/desktop/src/main/index.ts"], read)).toMatch(/has no changeset[\s\S]*pnpm changeset --empty/);
  expect(problem(["modified\tapps/desktop/src/main/index.ts", "added\t.changeset/kind-owls.md"], read)).toBeUndefined();
  expect(problem(["M\tapps/desktop/src/main/index.ts", "M\t.changeset/kind-owls.md"], read)).toMatch(/no changeset/);
  expect(problem(["M\tdocs/plans/changesets.md"], read)).toBeUndefined();
});

test("a changeset's first line starts with a verb in the imperative; an empty one has none (Q759)", () => {
  expect(
    firstLine('---\n"@spaka/desktop": patch\n---\n\nfix(preview): wait for the server\n\nNotes: x\n'),
  ).toBeUndefined();
  expect(firstLine("---\n---\n")).toBeUndefined();
  expect(firstLine('---\n"@spaka/desktop": patch\n---\n\nfeat(templates): a template\'s check takes x\n')).toMatch(
    /"a" is no verb/,
  );
});

test("every changeset a pull request adds is checked, even with no app files", () => {
  const read = () => '---\n"@spaka/desktop": patch\n---\n\nfix: the reset waits\n';
  expect(problem(["M\tdocs/plans/changesets.md", "A\t.changeset/kind-owls.md"], read)).toMatch(
    /^\.changeset\/kind-owls\.md: .*"the" is no verb/,
  );
});

test("in pre-release mode a changeset releases the app as a patch, never a minor (Q813)", () => {
  expect(appBump('---\n"@spaka/desktop": minor\n---\n\nfeat: x\n')).toBe("minor");
  expect(appBump("---\n---\n")).toBeUndefined();
  const files = (pre: boolean, bump: string) => (path: string) =>
    path === ".changeset/pre.json"
      ? pre
        ? '{"mode":"pre","tag":"rc"}'
        : undefined
      : path === ".changeset/kind-owls.md"
        ? `---\n"@spaka/desktop": ${bump}\n---\n\nfeat: add x\n`
        : undefined;
  const lines = ["M\tapps/desktop/src/main/index.ts", "A\t.changeset/kind-owls.md"];
  expect(problem(lines, files(true, "minor"))).toMatch(/kind-owls\.md: a minor changeset[\s\S]*Q813/);
  expect(problem(lines, files(true, "patch"))).toBeUndefined();
  expect(problem(lines, files(false, "minor"))).toBeUndefined();
});
