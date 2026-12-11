import { expect, test } from "vitest";
import { appBump, appFiles, coversApp, firstLine, overshoot, problem } from "./changeset-check.ts";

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
  const read = (path: string) =>
    path.endsWith(".md") ? '---\n"@spaka/desktop": patch\n---\n\nfix: the reset waits\n' : undefined;
  expect(problem(["M\tdocs/plans/changesets.md", "A\t.changeset/kind-owls.md"], read)).toMatch(
    /^\.changeset\/kind-owls\.md: .*"the" is no verb/,
  );
});

test("in pre-release mode no changeset brings the candidates past the version they try (Q813)", () => {
  expect(appBump('---\n"@spaka/desktop": minor\n---\n\nfeat: x\n')).toBe("minor");
  expect(appBump("---\r\n'@spaka/desktop': major\r\n---\r\n")).toBe("major");
  expect(appBump("---\n---\n")).toBeUndefined();
  expect(overshoot("minor", "0.2.1-rc.0")).toMatch(/past 0\.2\.1[\s\S]*Q813/);
  expect(overshoot("major", "0.3.0-rc.0")).toMatch(/past 0\.3\.0/);
  expect(overshoot("minor", "0.3.0-rc.0")).toBeUndefined();
  expect(overshoot("major", "1.0.0-rc.0")).toBeUndefined();
  expect(overshoot("patch", "0.2.1-rc.0")).toBeUndefined();
  expect(overshoot("none", "0.2.1-rc.0")).toBeUndefined();
  expect(overshoot("minor", "0.2.1")).toBeUndefined();
  const files =
    (pre: boolean, bump: string, first = "feat: add x") =>
    (path: string) =>
      path === ".changeset/pre.json"
        ? pre
          ? '{"mode":"pre","tag":"rc"}'
          : undefined
        : path === "apps/desktop/package.json"
          ? '{"version":"0.2.1-rc.0"}'
          : path === ".changeset/kind-owls.md"
            ? `---\n"@spaka/desktop": ${bump}\n---\n\n${first}\n`
            : undefined;
  const lines = ["M\tapps/desktop/src/main/index.ts", "A\t.changeset/kind-owls.md"];
  expect(problem(lines, files(true, "minor"))).toMatch(/kind-owls\.md: a minor changeset[\s\S]*Q813/);
  expect(problem(lines, files(true, "patch"))).toBeUndefined();
  expect(problem(lines, files(false, "minor"))).toBeUndefined();
  expect(problem(["modified\t.changeset/kind-owls.md"], files(true, "minor"))).toMatch(/a minor changeset/);
  expect(problem(["R100\t.changeset/old.md\t.changeset/kind-owls.md"], files(true, "minor"))).toMatch(/a minor/);
  expect(problem(["D\t.changeset/kind-owls.md"], files(true, "minor"))).toBeUndefined();
  expect(problem(["removed\t.changeset/kind-owls.md"], files(true, "minor"))).toBeUndefined();
  expect(problem(["renamed\t.changeset/kind-owls.md"], files(true, "minor"))).toMatch(/a minor/);
  expect(problem(["copied\t.changeset/kind-owls.md"], files(true, "minor"))).toMatch(/a minor/);
  expect(overshoot("minor", "0.2.1-rc.0+build")).toMatch(/past 0\.2\.1/);
  const noVersion = (path: string) => (path === "apps/desktop/package.json" ? "{}" : files(true, "patch")(path));
  expect(problem(["M\tdocs/x.md"], noVersion)).toMatch(/version can't be read/);
  const both = problem(lines, files(true, "minor", "feat: adds x"));
  expect(both).toMatch(/imperative[\s\S]*a minor changeset/);
});
