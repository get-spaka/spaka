// Spike 6: measure.e2e.ts's three builds, by Google's Antigravity over ACP on
// the maker's Google sign-in (Q789-Q793). Runs only when SPAKA_AGY names
// Antigravity's ACP server; SPAKA_AGY_HOME is where its sign-in is kept.
// SPIKE6_MODEL (gemini-4-neon), SPIKE6_EFFORT (medium), SPIKE6_TAG name the run;
// each website is copied to .spike6/runs/<tag>-<n> and photographed.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";

const SPIKE = join(import.meta.dirname, "..", ".spike6");
const model = `antigravity/${process.env.SPIKE6_MODEL ?? "gemini-4-neon"}`;
const effort = process.env.SPIKE6_EFFORT ?? "medium";
const tag = process.env.SPIKE6_TAG ?? `${process.env.SPIKE6_MODEL ?? "gemini-4-neon"}-${effort}`;
const all = [
  "A website for Fleur de Loire, a florist in Nantes.",
  "A website for a small climbing gym in Grenoble called Le Bloc.",
  "A website for a freelance English-French translator.",
];
const from = Number(process.env.SPIKE6_FROM ?? 0);
const prompts = all.slice(from, from + Number(process.env.SPIKE6_BUILDS ?? all.length));

type Sample = { t: number; onDisk: boolean; visible: boolean; text: number; blocks: number; themed: boolean };

describe.skipIf(!process.env.SPAKA_AGY)("Antigravity builds a website (spike 6)", () => {
  let launched: LaunchedApp;
  const results: Record<string, unknown>[] = [];
  // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
  const invoke = (...args: unknown[]) => launched.window.evaluate((a) => (window as any).spaka.invoke(...a), args);

  beforeAll(async () => {
    launched = await launchApp({
      env: {
        SPAKA_AGENT_REPLAY: "",
        SPAKA_AGY: process.env.SPAKA_AGY as string,
        SPAKA_AGY_HOME: process.env.SPAKA_AGY_HOME ?? join(SPIKE, "home"),
        SPAKA_AGY_INSTRUCTIONS: process.env.SPAKA_AGY_INSTRUCTIONS ?? "append",
        SPAKA_AGY_SANDBOX: process.env.SPAKA_AGY_SANDBOX ?? "",
      },
    });
    await launched.window.getByTestId("message-input").waitFor();
  }, 60_000 * SLOW);
  afterAll(async () => {
    mkdirSync(join(SPIKE, "runs"), { recursive: true });
    writeFileSync(join(SPIKE, "runs", `${tag}.json`), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
    await launched?.close();
  });

  for (const [index, prompt] of prompts.entries()) {
    test(
      `build ${from + index + 1}`,
      async () => {
        await invoke("projects:close");
        await launched.app.evaluate(async () => {
          const { existsSync } = process.getBuiltinModule("node:fs");
          // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
          const u = (globalThis as any).spaka;
          const contents = u.preview.view.webContents;
          const started = Date.now();
          u.measure = { started, samples: [] as Sample[] };
          u.measure.timer = setInterval(async () => {
            const project = u.preview.project;
            if (!project) return;
            const page = await contents
              .executeJavaScript(
                "({ text: (document.body?.innerText ?? '').trim().length, blocks: document.querySelectorAll('body section, body header, body footer, body main > div').length, themed: (document.getElementById('spaka-theme')?.textContent ?? '').includes('--theme-') })",
              )
              .catch(() => ({ text: 0, blocks: 0, themed: false }));
            u.measure.samples.push({
              t: Date.now() - started,
              onDisk: existsSync(`${project.path}/pages/index.liquid`),
              visible: u.preview.view.getVisible(),
              ...page,
            });
          }, 50);
        });
        await invoke("conversation:send", prompt, { model, effort });
        await launched.window
          .locator('[data-testid="agent-message"]:not([data-status="working"])')
          .waitFor({ timeout: 1_200_000 });
        const { samples, project, origin, problems } = await launched.app.evaluate(
          async (_electron, out) => {
            // biome-ignore lint/suspicious/noExplicitAny: idem
            const u = (globalThis as any).spaka;
            clearInterval(u.measure.timer);
            const session = [...u.agent.sessions.values()][0];
            const { copyFileSync, existsSync: exists, mkdirSync: mkdir } = process.getBuiltinModule("node:fs");
            const log = `${u.agent.o.dataFor(session.projectId)}/acp.log`;
            mkdir(out, { recursive: true });
            if (exists(log)) copyFileSync(log, `${out}/acp.log`);
            return {
              samples: u.measure.samples as Sample[],
              project: u.preview.project?.path as string | undefined,
              origin: u.preview.origin as string,
              problems: session?.problems ?? [],
              stats: session?.stats,
            };
          },
          join(SPIKE, "runs", `${tag}-${from + index + 1}`),
        );
        const stats = await launched.app.evaluate(
          // biome-ignore lint/suspicious/noExplicitAny: idem
          () => [...(globalThis as any).spaka.agent.sessions.values()][0]?.stats,
        );
        const first = (f: (s: Sample) => boolean) => samples.find(f)?.t ?? null;
        const result = {
          prompt,
          model,
          effort,
          themeMs: first((s) => s.themed),
          firstTextMs: first((s) => s.visible && s.text > 0),
          firstSectionMs: first((s) => s.visible && s.blocks >= 2),
          fullPageMs: first((s) => s.onDisk),
          turnMs: samples.at(-1)?.t ?? null,
          stats,
          problems,
        };
        results.push(result);
        console.log(`[spike6] ${JSON.stringify(result)}`);
        // The website kept and photographed, its agent's log beside it.
        const out = join(SPIKE, "runs", `${tag}-${from + index + 1}`);
        rmSync(join(out, "project"), { recursive: true, force: true });
        if (project && existsSync(project)) cpSync(project, join(out, "project"), { recursive: true });
        const require = createRequire(join(import.meta.dirname, "..", "apps", "desktop", "package.json"));
        const { chromium } = require("playwright");
        const browser = await chromium.launch();
        for (const [name, viewport, scale] of [
          ["desktop", { width: 1440, height: 900 }, 1],
          ["phone", { width: 390, height: 844 }, 2],
        ] as const) {
          const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
          await page.goto(`${origin}/`, { waitUntil: "networkidle" }).catch(() => {});
          await page.waitForTimeout(1000);
          await page.screenshot({ path: join(out, `${name}.png`), fullPage: true });
        }
        await browser.close();
        expect(result.fullPageMs).not.toBeNull();
      },
      1_500_000 * SLOW,
    );
  }
});
