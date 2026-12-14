import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { PluginRecord } from "../../shared/ipc";
import { slow } from "../test-wait";
import { readSetupState, runSetup, type SetupRun } from "./plugin-setup";

const here = dirname(fileURLToPath(import.meta.url));
// Spaka's Node: Electron run as Node, as the app runs it.
const electron = createRequire(import.meta.url)("electron") as string;
let scratch = "";
let hostFile = "";

beforeAll(async () => {
  scratch = mkdtempSync(join(tmpdir(), "spaka-plugin-setup-"));
  hostFile = join(scratch, "hosts", "plugin-setup.mjs");
  await build({
    input: join(here, "plugin-setup-host.ts"),
    platform: "node",
    logLevel: "silent",
    output: { file: hostFile, format: "esm" },
  });
}, slow(60_000));

afterAll(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

/** A website with a plugin whose setup module is this code, and a run of it. */
function plugin(code: string, run: Partial<SetupRun> = {}) {
  const site = mkdtempSync(join(scratch, "site-"));
  const module = join(site, "node_modules", "@get-spaka", "trial", "setup.js");
  mkdirSync(dirname(module), { recursive: true });
  writeFileSync(join(dirname(module), "package.json"), JSON.stringify({ name: "@get-spaka/trial", type: "module" }));
  writeFileSync(module, code);
  const saved: Record<string, unknown>[] = [];
  const lines: string[] = [];
  return {
    site,
    saved,
    lines,
    run: (more: Partial<SetupRun> = {}) =>
      runSetup({
        executable: electron,
        hostFile,
        module,
        readable: [join(site, "node_modules")],
        call: "state",
        secrets: {},
        settings: {},
        site: {},
        store: {},
        saveStore: (store) => saved.push(store),
        onLine: (line) => lines.push(line),
        ...run,
        ...more,
      }),
  };
}

describe("a plugin's setup module (Q663)", () => {
  test(
    "is given its secrets, settings, site and store, and its state is read",
    async () => {
      const trial = plugin(
        `export function state(ctx) {
        console.log("reading", ctx.site.domain);
        return {
          rows: [
            { label: "Key", detail: ctx.secrets.TRIAL_KEY ? "given" : "missing", state: ctx.secrets.TRIAL_KEY ? "ready" : "missing" },
            { label: "From " + ctx.settings.TRIAL_FROM, state: "waiting", action: { id: "check", label: "Check again" } },
            { label: "Kept " + ctx.store.get("id") },
          ],
        };
      }`,
      );
      const state = await trial.run({
        secrets: { TRIAL_KEY: "k" },
        settings: { TRIAL_FROM: "hello@true-line.spaka.page" },
        site: { domain: "true-line.spaka.page", host: "spaka" },
        store: { id: "d-1" },
      });
      expect(state).toMatchObject({
        state: "waiting",
        rows: [
          { label: "Key", detail: "given", state: "ready" },
          { label: "From hello@true-line.spaka.page", state: "waiting", action: { id: "check", label: "Check again" } },
          { label: "Kept d-1" },
        ],
      });
      expect(trial.lines).toEqual(["reading true-line.spaka.page"]);
    },
    slow(30_000),
  );

  test(
    "an action runs, keeps what it keeps, sets DNS records through Spaka, then its state is read",
    async () => {
      const set: PluginRecord[][] = [];
      const trial = plugin(
        `export async function act(action, ctx) {
        await ctx.store.set("domain", action + "-1");
        await ctx.dns.set([{ type: "txt", name: "_trial.True-Line.spaka.page.", content: "v=1" }, { type: "A", name: "x", content: "1.2.3.4" }]);
      }
      export async function state(ctx) {
        return { rows: [{ label: "Domain " + ctx.store.get("domain") }], records: await ctx.dns.get(), recordsToCopy: true };
      }`,
      );
      const state = await trial.run({
        call: "act",
        action: "create",
        dns: {
          set: async (records) => {
            set.push(records);
            return true;
          },
          get: async () => set.flat(),
        },
      });
      expect(trial.saved).toEqual([{ domain: "create-1" }]);
      // Only TXT, CNAME and MX, their names in full and in lower case.
      expect(set).toEqual([[{ type: "TXT", name: "_trial.true-line.spaka.page", content: "v=1" }]]);
      expect(state).toMatchObject({
        state: "ready",
        rows: [{ label: "Domain create-1" }],
        records: [{ type: "TXT", name: "_trial.true-line.spaka.page", content: "v=1" }],
        recordsToCopy: true,
      });
    },
    slow(30_000),
  );

  test(
    "without Spaka's hosting it has no DNS, and what it throws is its failure",
    async () => {
      const trial = plugin(`export function state(ctx) { if (!ctx.dns) throw new Error("no DNS here"); return {}; }`);
      await expect(trial.run()).rejects.toThrow("no DNS here");
    },
    slow(30_000),
  );

  test(
    "it reads nothing outside the website's packages",
    async () => {
      const outside = join(scratch, "outside.txt");
      writeFileSync(outside, "private");
      const trial = plugin(
        `import { readFileSync } from "node:fs";
      export function state() { return { rows: [{ label: readFileSync(${JSON.stringify(outside)}, "utf8") }] }; }`,
      );
      await expect(trial.run()).rejects.toThrow(/ERR_ACCESS_DENIED|access/i);
    },
    slow(30_000),
  );

  test(
    "one that takes too long is stopped",
    async () => {
      const trial = plugin(`export function state() { return new Promise(() => {}); }`);
      await expect(trial.run({ timeout: 1500 })).rejects.toThrow("more than 2 seconds");
    },
    slow(30_000),
  );
});

describe("its state, as Spaka reads it", () => {
  test("bounded, its kind the plugin's word or the worst of its rows", () => {
    const at = new Date("2026-12-03T12:00:00Z");
    expect(readSetupState(null, at)).toEqual({ state: "ready", rows: [], at: "2026-12-03T12:00:00.000Z" });
    expect(
      readSetupState(
        {
          rows: [
            { label: "a", state: "waiting" },
            { label: "b", state: "missing", action: { id: "x" } },
            { label: "", state: "failed" },
            { label: "c", state: "nonsense" },
          ],
          recordsToCopy: true,
        },
        at,
      ),
    ).toEqual({
      state: "missing",
      rows: [{ label: "a", state: "waiting" }, { label: "b", state: "missing" }, { label: "c" }],
      at: "2026-12-03T12:00:00.000Z",
    });
    expect(readSetupState({ state: "failed", rows: [{ label: "a", state: "ready" }] }, at).state).toBe("failed");
  });
});
