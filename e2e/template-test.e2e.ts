// `pnpm template:test` (Q666-Q668): an app template's tests, Vitest files in its tests/ folder, played in Spaka's
// preview engine, in the Node export and in the Cloudflare export under `wrangler dev`, each on a database of its
// own made by the migrations and the seeds. The checks' own app is Rollcall, a sign-up sheet of three places: a
// race of three people for the last two, a limit per visitor, its e-mails read in the preview alone, a task, a clock
// set (Q690).
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, test } from "vitest";

const root = join(import.meta.dirname, "..");
const rollcall = join(import.meta.dirname, "fixtures/templates/rollcall");
const made: string[] = [];

afterAll(() => {
  for (const folder of made) rmSync(folder, { recursive: true, force: true });
});

function templateTest(folder: string, ...flags: string[]): { status: number | null; out: string } {
  const run = spawnSync(process.execPath, [join(root, "apps/desktop/scripts/template.mjs"), "test", folder, ...flags], {
    cwd: root,
    encoding: "utf8",
    timeout: 300_000,
    env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" },
  });
  // biome-ignore lint/suspicious/noControlCharactersInRegex: the terminal's colors, taken out
  return { status: run.status, out: `${run.stdout}\n${run.stderr}`.replace(/\u001b\[[0-9;]*m/g, "") };
}

/** What is left of the runs' copies of the tests, in Spaka's repository where Vitest resolves them. */
function leftCopies(): string[] {
  const folder = join(root, "e2e/.runs/template-test");
  return existsSync(folder) ? readdirSync(folder) : [];
}

test("Rollcall's tests pass in the preview, the Node export and the Cloudflare export, leaving nothing", () => {
  const run = templateTest(rollcall);
  expect(run.status, run.out).toBe(0);
  expect(run.out).toContain("✓ The tests pass in preview, node, cloudflare.");
  // The preview keeps the e-mails and reads them; the exports send none and skip that test (Q667).
  expect(run.out).toMatch(/── preview ──[\s\S]*Tests\s+7 passed \(7\)/);
  expect(run.out.match(/Tests\s+6 passed \| 1 skipped \(7\)/g)).toHaveLength(2);
  // Ben, Chloe and Dan race for the last two places: which two get one changes from one run to the next.
  const reminded = [
    ...run.out.matchAll(/E-mail kept by Spaka's preview, not sent: "Tomorrow" to (\w+)@example\.com\./g),
  ];
  const names = reminded.map((m) => m[1]);
  expect(names).toContain("anne");
  expect(names.filter((name) => ["ben", "chloe", "dan"].includes(name!))).toHaveLength(2);
  expect(names).toHaveLength(3);
  expect(leftCopies()).toEqual([]);
}, 300_000);

test("a test that fails fails the command, named by the place it fails in", () => {
  const copy = mkdtempSync(join(tmpdir(), "spaka-rollcall-"));
  made.push(copy);
  cpSync(rollcall, copy, { recursive: true });
  writeFileSync(
    join(copy, "tests/place.test.ts"),
    `import { site } from "@spaka/test";
import { expect, test } from "vitest";

test("fails in the Node export alone", () => {
  expect(site.place).not.toBe("node");
});
`,
  );
  const run = templateTest(copy, "--place", "preview,node", "--no-build");
  expect(run.status, run.out).toBe(1);
  expect(run.out).toContain("✗ node: the tests did not all pass.");
  expect(run.out).not.toContain("── cloudflare ──");
  expect(leftCopies()).toEqual([]);
}, 300_000);

test("a test that fails is followed by what the export's server said: a module's error, in Node and in Cloudflare (#137)", () => {
  const copy = mkdtempSync(join(tmpdir(), "spaka-rollcall-"));
  made.push(copy);
  cpSync(rollcall, copy, { recursive: true });
  writeFileSync(
    join(copy, "server/boom.ts"),
    `export function action() {\n  throw new Error("Rollcall broke on purpose");\n}\n`,
  );
  writeFileSync(
    join(copy, "tests/boom.test.ts"),
    `import { site } from "@spaka/test";
import { expect, test } from "vitest";

test("an action that throws", async () => {
  expect((await site.send("boom", {})).status).toBe(200);
});
`,
  );
  const run = templateTest(copy, "--place", "node,cloudflare", "--no-build");
  expect(run.status, run.out).toBe(1);
  for (const place of ["node", "cloudflare"]) {
    const section = run.out.split(`── ${place} ──`)[1]!.split("── ")[0]!;
    expect(section, run.out).toMatch(
      // wrangler puts its own mark before the module's error: ✘ [ERROR], X [ERROR] on Windows.
      /What the server said:\r?\n\s+((✘|X) \[ERROR\] )?server\/boom \(action\): Rollcall broke on purpose/,
    );
  }
  expect(leftCopies()).toEqual([]);
}, 300_000);

test("a template without tests, or a place Spaka does not know, is told so", () => {
  const atelier = join(import.meta.dirname, "fixtures/templates/atelier");
  const none = templateTest(atelier, "--no-build");
  expect(none.status).toBe(1);
  expect(none.out).toMatch(/has no tests: an app template's are Vitest files in tests\//);
  const unknown = templateTest(rollcall, "--place", "vercel", "--no-build");
  expect(unknown.status).toBe(2);
  expect(unknown.out).toContain("Usage: pnpm template:test");
}, 120_000);
