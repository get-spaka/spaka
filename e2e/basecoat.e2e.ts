import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, runsDir, SLOW } from "./app.ts";
import { previewDriver } from "./preview-driver.ts";

// An app written with Basecoat (ADR 0022, Q710, Q715, Q716): the recorded
// bakery made an app by its package.json, its page written with Basecoat's
// components. The preview loads Basecoat instead of daisyUI and paints its
// components with the theme, in light and in dark; Basecoat's script sets up
// what htmx brings; the Theme tab shows an app's six colors and its states;
// the exports compile Basecoat and ship its script.
const PAGE = `<!doctype html><html lang="en"><head><title>Book a fitting</title></head><body class="bg-muted">
<article class="card" id="panel">
  <header><h2>Book a fitting</h2><p>One rider at a time.</p></header>
  <section>
    <span class="badge" data-variant="secondary" id="free">7 free</span>
    <button class="btn" id="book">Book 10:30</button>
    <button class="btn" data-variant="outline" id="more" hx-get="/fragments/days" hx-target="#slot" hx-swap="innerHTML">Other days</button>
    <div id="slot"></div>
    <div class="border-t" id="rule"></div>
    <p class="text-muted-foreground dark:text-primary" id="note">Free up to a day before.</p>
  </section>
</article>
</body></html>`;
const DAYS = `<div class="tabs" id="days">
  <nav role="tablist" aria-orientation="horizontal">
    <button type="button" role="tab" id="days-tab-1" aria-controls="days-panel-1" aria-selected="true" tabindex="0">Today</button>
    <button type="button" role="tab" id="days-tab-2" aria-controls="days-panel-2" aria-selected="false" tabindex="-1">Tomorrow</button>
  </nav>
  <div role="tabpanel" id="days-panel-1" aria-labelledby="days-tab-1" tabindex="-1">10:30</div>
  <div role="tabpanel" id="days-panel-2" aria-labelledby="days-tab-2" tabindex="-1" hidden>9:00</div>
</div>`;

describe("an app written with Basecoat", () => {
  let launched: LaunchedApp;
  let path: string;
  const { invoke, until, page } = previewDriver(() => launched);
  /** A color as the page computes it, through a probe element, to compare with a component's. */
  const color = (css: string) =>
    page(
      `(() => { const p = document.createElement("i"); p.style.color = ${JSON.stringify(css)}; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; })()`,
    );
  const style = (selector: string, property: string) =>
    page(`getComputedStyle(document.querySelector(${JSON.stringify(selector)}))[${JSON.stringify(property)}]`);

  beforeAll(async () => {
    launched = await launchApp();
    await launched.window.getByTestId("message-input").waitFor();
    await invoke("conversation:send", "A bakery in Lyon. Warm colours please.");
    await until(() => launched.window.locator('[data-testid="agent-message"][data-status="done"]').count(), 30_000);
    path = (await invoke("projects:current")).path as string;
    const manifest = JSON.parse(readFileSync(join(path, "package.json"), "utf8"));
    writeFileSync(join(path, "package.json"), JSON.stringify({ ...manifest, spaka: { kit: "basecoat" } }, null, 2));
    mkdirSync(join(path, "fragments"), { recursive: true });
    writeFileSync(join(path, "fragments", "days.liquid"), DAYS);
    writeFileSync(join(path, "pages", "index.liquid"), PAGE);
    await invoke("preview:navigate", "/");
    await until(() => page("!!document.querySelector('#book')"), 20_000);
  }, 90_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
  });

  test("the preview loads Basecoat, not daisyUI, and paints its components with the theme", async () => {
    await until(() => page("!!document.querySelector('link[href$=\"/basecoat.css\"]')"));
    expect(await page("!!document.querySelector('link[href$=\"/daisyui.css\"]')")).toBe(false);
    await until(async () => (await style("#book", "backgroundColor")) === (await color("var(--theme-color-primary)")));
    // A change to the page pushes the styles again, as the agent's turns and the maker's edits do: still Basecoat's.
    writeFileSync(
      join(path, "pages", "index.liquid"),
      PAGE.replace("One rider at a time.", "One rider at a time, by appointment."),
    );
    await until(() => page("document.body.textContent.includes('by appointment')"));
    // The bridge's border, the theme's (or its fallback when the theme has none).
    expect(await style("#panel", "borderTopColor")).toBe(await color("var(--border)"));
    expect(await color("var(--border)")).not.toBe(await style("#note", "color"));
    // A plain border too, which the preview's own preflight would otherwise draw in the text's color.
    expect(await style("#rule", "borderTopColor")).toBe(await color("var(--border)"));
    expect(await style("#book", "borderTopLeftRadius")).not.toBe("0px");
    await launched.capture("basecoat-light");
  });

  test("Spaka's dark mode, not Basecoat's html.dark, turns its dark variant on", async () => {
    const light = await style("#note", "color");
    await page("document.documentElement.classList.add('dark'), true");
    expect(await style("#note", "color")).toBe(light);
    await page("document.documentElement.setAttribute('data-spaka-mode-shown', 'dark'), true");
    await until(async () => (await style("#note", "color")) === (await color("var(--theme-color-primary)")));
    await page(
      "document.documentElement.removeAttribute('data-spaka-mode-shown'), document.documentElement.classList.remove('dark'), true",
    );
  });

  test("Basecoat's script sets up what htmx brings", async () => {
    await page("document.querySelector('#more').click(), true");
    await until(() => page("document.querySelector('#days')?.hasAttribute('data-tabs-initialized') ?? false"), 10_000);
    await page("document.querySelector('#days-tab-2').click(), true");
    await until(() =>
      page("!document.querySelector('#days-panel-2').hidden && document.querySelector('#days-panel-1').hidden"),
    );
  });

  test("the Theme tab shows an app's six colors and its states (Q716)", async () => {
    await launched.window.getByTestId("tab-theme").click();
    const tab = launched.window.getByTestId("theme");
    await tab.waitFor();
    await until(async () => (await tab.getByTestId("theme-color").count()) === 6);
    const names = await tab
      .getByTestId("theme-color")
      .evaluateAll((rows) => rows.map((r) => r.getAttribute("data-name")));
    expect(names).toEqual([
      "--theme-color-surface",
      "--theme-color-surface-alt",
      "--theme-color-border",
      "--theme-color-text",
      "--theme-color-primary",
      "--theme-color-primary-content",
    ]);
    const states = tab.getByTestId("theme-states").locator("[data-name]");
    expect(await states.evaluateAll((s) => s.map((e) => e.getAttribute("data-name")))).toEqual([
      "info",
      "success",
      "warning",
      "error",
    ]);
    await launched.capture("basecoat-theme-tab");
  });

  test("the exports compile Basecoat and ship its script", async () => {
    const out = join(runsDir, "export-basecoat");
    rmSync(out, { recursive: true, force: true });
    await invoke("export:run", out, "static");
    const css = readFileSync(join(out, "assets", "site.css"), "utf8");
    // Minified by lightningcss (Q744), which drops the statement of the layers' order when
    // they first appear in that order: the order is the one of their first appearance.
    const layers = [...css.matchAll(/@layer ([\w-]+)/g)].map((m) => m[1]);
    expect([...new Set(layers)].filter((l) => l !== "properties")).toEqual([
      "theme",
      "base",
      "daisyui",
      "kit",
      "components",
      "utilities",
    ]);
    expect(css).toMatch(/@layer kit\s*\{[\s\S]*\.btn/);
    expect(css).not.toContain("--color-base-100");
    expect(existsSync(join(out, "assets", "basecoat.js"))).toBe(true);
    expect(readFileSync(join(out, "index.html"), "utf8")).toContain('<script src="/assets/basecoat.js" defer>');

    const node = join(runsDir, "export-basecoat-node");
    rmSync(node, { recursive: true, force: true });
    await invoke("export:run", node, "node");
    expect(JSON.parse(readFileSync(join(node, "site.json"), "utf8")).kit).toBe("basecoat");
    expect(existsSync(join(node, "public", "assets", "basecoat.js"))).toBe(true);
  });

  test("the Blocks tab and the agent are offered an app's blocks, not a website's (Q717)", async () => {
    const kinds = new Set(((await invoke("gallery:list")) as { kind: string }[]).map((b) => b.kind));
    expect([...kinds].length).toBeGreaterThan(5);
    for (const kind of kinds) expect(kind).toMatch(/^app-/);
    const thumbnail = (await invoke("gallery:thumbnail", "app-states-empty")) as string;
    expect(thumbnail).toMatch(/^data:image\/png/);
  });
});
