// Light & dark with a real agent (ADR 0017, Q564-Q570): the Theme tab's
// requests, as a maker makes them, on two websites.
//
// - A bakery, light: "Add light & dark", the maker answering that
//   visitors get a switch in the header. Its theme gets a dark block, the agent
//   saves the palette among the website's, writes the switch, and the exported
//   site shows the device's mode, then the visitor's choice, kept.
// - A cocktail bar, likely dark: "Ask for a light palette" replaces its
//   palette, the site keeping one mode; then "Add light & dark", the
//   maker keeping the recommended choice, gives it its dark block back.
//
// Opt-in, as the other checks with a real agent:
//   SPAKA_REAL_AGENT=1: Claude, in the packaged app (`pnpm package` first), with .cache/agent-config signed in;
//   SPAKA_REAL_PI=1: Gemini 4 Hydrogen in Spaka's own harness, with GEMINI_API_KEY in the terminal or .env.
// Writes e2e/.runs/agent-modes/<agent>-*.png and <agent>.json, what each turn did.

import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { devKey as key } from "../apps/desktop/src/main/dev-keys.ts";
import { slow } from "../apps/desktop/src/main/test-wait.ts";
import { hasDarkMode, readTheme } from "../apps/desktop/src/main/theme/theme-file.ts";
import { lightnessOf } from "../packages/runtime/src/theme.ts";
import { agentConfigDir, type LaunchedApp, launchApp, runsDir, SLOW } from "./app.ts";
import { maker, walk } from "./real-maker.ts";

const shots = join(runsDir, "agent-modes");
const CASES = [
  { agent: "claude", run: process.env.SPAKA_REAL_AGENT === "1" },
  { agent: "pi", run: process.env.SPAKA_REAL_PI === "1" },
];
const surface = (css: string, mode: "light" | "dark" = "light") =>
  lightnessOf(readTheme(css, mode)["--theme-color-surface"] ?? "") ?? Number.NaN;

for (const { agent, run } of CASES)
  describe.skipIf(!run)(`the ${agent} agent and light & dark`, () => {
    let launched: LaunchedApp;
    let server: Server;
    let origin = "";
    let served = "";
    const m = maker(() => launched);
    const report: Record<string, unknown> = { agent };
    // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
    const main = <T>(fn: (spaka: any, arg: any, electron: any) => T, arg?: unknown) =>
      launched.app.evaluate(
        (electron, [source, arg]) =>
          new Function("u", "a", "e", `return (${source})(u, a, e)`)(
            (globalThis as { spaka?: unknown }).spaka,
            arg,
            electron,
          ),
        [fn.toString(), arg] as const,
      ) as Promise<Awaited<T>>;
    const theme = (path: string) => readFileSync(join(path, "theme.css"), "utf8");
    const palettes = async () => {
      const id = (await m.invoke<{ id: string }>("projects:current")).id;
      const file = join(launched.dataDir, "projects", id, "palettes.json");
      return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as { name: string; dark: boolean }[]) : [];
    };
    /** Clicks a request of the Theme tab and drives the turn it starts. */
    const ask = async (testId: string, question?: () => Promise<void>) => {
      const turns = async () =>
        (await m.invoke<{ items: { kind: string }[] }>("conversation:get")).items.filter((i) => i.kind === "agent")
          .length;
      const before = await turns();
      await m.w().getByTestId("tab-theme").click();
      await m.w().getByTestId(testId).click();
      for (const started = Date.now(); (await turns()) === before; ) {
        if (Date.now() - started > 30_000) throw new Error(`${testId} started no turn`);
        await new Promise((r) => setTimeout(r, 200));
      }
      return m.drive(question ? { question } : {});
    };
    /** Answers the card on how visitors get their mode with the choice naming a switch in the header, if any. */
    const headerSwitch = async () => {
      const card = m.waitingQuestion();
      for (;;) {
        const choices = card.getByTestId("question-choice");
        const texts = await choices.allTextContents();
        const at = texts.findIndex((t) => /switch|toggle/i.test(t) && /header/i.test(t));
        (report.questions as string[][] | undefined)?.push(texts);
        await choices.nth(Math.max(at, 0)).click();
        const next = card.getByTestId("question-next");
        if (!(await next.count())) return card.getByTestId("question-answer").click();
        await next.click();
      }
    };
    /** The exported home page, read in a view of its own with the device in a mode, after `steps`. */
    const visit = (device: "light" | "dark", steps: string[] = []) =>
      main(
        async (_u, [url, device, steps], electron) => {
          const view = new electron.WebContentsView({ webPreferences: { partition: `modes-${Date.now()}` } });
          try {
            await view.webContents.loadURL("about:blank");
            view.webContents.debugger.attach("1.3");
            await view.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", {
              features: [{ name: "prefers-color-scheme", value: device }],
            });
            await view.webContents.loadURL(url);
            for (const step of steps) {
              if (step === "reload")
                await new Promise<void>((r) => {
                  view.webContents.once("did-finish-load", () => r());
                  view.webContents.reload();
                });
              else await view.webContents.executeJavaScript(step);
            }
            return await view.webContents.executeJavaScript(`({
              shown: document.documentElement.getAttribute("data-spaka-mode-shown"),
              background: getComputedStyle(document.body).backgroundColor,
              controls: document.querySelectorAll("[data-spaka-mode-set], select[data-spaka-mode]").length,
            })`);
          } finally {
            view.webContents.close();
          }
        },
        [`${origin}/`, device, steps],
      ) as Promise<{ shown: string | null; background: string; controls: number }>;

    beforeAll(async () => {
      mkdirSync(shots, { recursive: true });
      server = createServer((req, res) => {
        const path = normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname));
        let file = join(served, path);
        if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
        if (!served || !file.startsWith(served) || !existsSync(file)) return void res.writeHead(404).end();
        const types: Record<string, string> = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript" };
        res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
        res.end(readFileSync(file));
      });
      await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
      origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      launched =
        agent === "claude"
          ? await launchApp({
              packaged: true,
              env: {
                SPAKA_AGENT_REPLAY: "",
                SPAKA_AGENT_CONFIG_DIR: agentConfigDir(),
                SPAKA_AGENT_RECORD: join(runsDir, "agent-modes-claude.jsonl"),
              },
            })
          : await launchApp({ env: { SPAKA_AGENT_REPLAY: "" } });
      await launched.window.getByTestId("message-input").waitFor({ timeout: slow(60_000) });
      if (agent === "claude") {
        for (const started = Date.now(); (await m.invoke<{ auth: string }>("agent:status")).auth !== "signed-in"; ) {
          if (Date.now() - started > 30_000) throw new Error("Claude is not signed in in .cache/agent-config");
          await new Promise((r) => setTimeout(r, 500));
        }
      } else {
        const gemini = key("GEMINI_API_KEY");
        if (!gemini) throw new Error("Set GEMINI_API_KEY in the terminal or in the repository's .env.");
        await main((u, k) => u.piAccounts.setKey("gemini", k), gemini);
      }
    }, 120_000 * SLOW);
    afterAll(async () => {
      writeFileSync(join(shots, `${agent}.json`), JSON.stringify(report, null, 2));
      await launched?.close();
      server?.close();
    });

    test("a light bakery switched to light & dark, with a switch in the header", async () => {
      const project = await m.invoke<{ path: string }>("projects:create", "Chez Margot");
      if (agent === "pi") await m.invoke("agent:set-model", "gemini/gemini-4-hydrogen");
      await m.invoke(
        "conversation:send",
        "A website for Chez Margot, a bakery in Lyon open from 7 am: sourdough, viennoiseries and tarts, the shop's hours and where to find it. One page is enough.",
      );
      const built = await m.drive({});
      const before = theme(project.path);
      report.bakery = { built: built.ms, surface: surface(before), darkBlock: hasDarkMode(before) };

      report.questions = [];
      const switched = await ask("ask-both", headerSwitch);
      const after = theme(project.path);
      const site = walk(project.path)
        .filter((f) => f.endsWith(".liquid"))
        .map((f) => readFileSync(f, "utf8"))
        .join("\n");
      const saved = await palettes();
      await launched.capture(`agent-modes/${agent}-bakery-theme`);
      Object.assign(report.bakery as object, {
        switched: switched.ms,
        darkBlock: hasDarkMode(after),
        light: surface(after),
        dark: surface(after, "dark"),
        darkColors: Object.keys(readTheme(after, "dark")).filter((k) => k.startsWith("--theme-color-")).length,
        palettes: saved,
        control: /data-spaka-mode-set|data-spaka-mode[\s>]/.test(site),
      });
      expect.soft(hasDarkMode(after), "a dark block").toBe(true);
      expect.soft(surface(after), ":root stays light").toBeGreaterThan(0.5);
      expect.soft(surface(after, "dark"), "the dark block is dark").toBeLessThan(0.5);
      expect
        .soft(
          saved.some((p) => p.dark),
          "a dark palette among the website's",
        )
        .toBe(true);
      expect.soft(/data-spaka-mode-set|data-spaka-mode[\s>]/.test(site), "a switch or a menu").toBe(true);

      served = join(shots, `${agent}-bakery-export`);
      rmSync(served, { recursive: true, force: true });
      await m.invoke("export:run", served, "static");
      const light = await visit("light");
      const dark = await visit("dark");
      const toggled = await visit("dark", [
        `document.querySelector('[data-spaka-mode-set="toggle"], [data-spaka-mode-set="light"]')?.click()`,
        "reload",
      ]);
      Object.assign(report.bakery as object, { exported: { light, dark, toggled } });
      expect.soft(light.shown).toBe("light");
      expect.soft(dark.shown).toBe("dark");
      expect.soft(dark.background).not.toBe(light.background);
      expect.soft(toggled.shown, "the visitor's choice, kept").toBe("light");
    }, 3_600_000);

    test("a cocktail bar: a light palette for its one mode, then light & dark", async () => {
      const project = await m.invoke<{ path: string }>("projects:create", "Minuit Quinze");
      if (agent === "pi") await m.invoke("agent:set-model", "gemini/gemini-4-hydrogen");
      await m.invoke(
        "conversation:send",
        "A website for Minuit Quinze, a cocktail bar in Marseille open from 7 pm to 2 am: the cocktails, the DJ nights, and how to book a table. One page is enough.",
      );
      await m.drive({});
      const first = theme(project.path);
      const light = await ask("ask-light");
      const lighter = theme(project.path);
      await launched.capture(`agent-modes/${agent}-bar-light`);
      const both = await ask("ask-both");
      const after = theme(project.path);
      await launched.capture(`agent-modes/${agent}-bar-both`);
      report.bar = {
        first: { surface: surface(first), darkBlock: hasDarkMode(first) },
        light: { ms: light.ms, surface: surface(lighter), darkBlock: hasDarkMode(lighter) },
        both: { ms: both.ms, light: surface(after), dark: surface(after, "dark"), darkBlock: hasDarkMode(after) },
        palettes: await palettes(),
      };
      expect.soft(surface(lighter), "a light palette").toBeGreaterThan(0.5);
      expect.soft(hasDarkMode(lighter), "still one mode").toBe(false);
      expect.soft(hasDarkMode(after), "then a dark block").toBe(true);
      expect.soft(surface(after), ":root light").toBeGreaterThan(0.5);
      expect.soft(surface(after, "dark"), "the dark block dark").toBeLessThan(0.5);
    }, 3_600_000);
  });
