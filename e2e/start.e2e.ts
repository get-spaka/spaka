import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { slow, until } from "../apps/desktop/src/main/test-wait.ts";
import { type LaunchedApp, launchApp, SHOWN } from "./app.ts";

// The start screen (Q245, Q249, Q263, Q264): with no website open, the sidebar
// and one large panel of templates. Chips filter them, originals first with
// a badge; a thumbnail moves on hover, a click chooses it, View shows it large
// through the pictures of its pages, at desktop or phone width (Q541, Q544);
// an imported template is shown, then added. The first message creates the
// website from the chosen template, its packages installed before the agent
// starts, and the window takes its usual layout.
/** The start screen's chips after All, in their order (Q630). */
const CHIPS = ["business", "portfolio", "blog", "launch", "event", "product", "app"];
const FOLDER = join(import.meta.dirname, "../apps/desktop/templates");
/** The app's own templates, by id. */
const builtIn = () =>
  readdirSync(FOLDER)
    .filter((id) => existsSync(join(FOLDER, id, "template.json")))
    .sort();
const category = (id: string): string => JSON.parse(readFileSync(join(FOLDER, id, "template.json"), "utf8")).category;

describe("the start screen", () => {
  let launched: LaunchedApp;
  const main = <T>(code: string): Promise<T> =>
    launched.app.evaluate(
      // biome-ignore lint/security/noGlobalEval: the step, written by the check itself
      (_electron, code) => eval(code),
      code,
    ) as Promise<T>;

  beforeAll(async () => {
    launched = await launchApp();
    await launched.window.getByTestId("start").waitFor();
  });
  afterAll(async () => {
    await launched?.close();
  });

  test("the top bar leaves the window's own buttons free, on whichever side the system draws them", async () => {
    const w = launched.window;
    const measure = () =>
      w.getByTestId("start").evaluate((start) => {
        // The window's title bar where the system draws its buttons over the page (not in TypeScript's DOM yet).
        type Overlay = { visible: boolean; getTitlebarAreaRect(): DOMRect };
        const overlay = (navigator as Navigator & { windowControlsOverlay?: Overlay }).windowControlsOverlay;
        const area = overlay?.visible ? overlay.getTitlebarAreaRect() : undefined;
        const top = start.firstElementChild as HTMLElement;
        const box = top.getBoundingClientRect();
        const style = getComputedStyle(top);
        return {
          drawn: document.documentElement.classList.contains("platform-overlay"),
          area: area && { left: area.x, right: area.x + area.width },
          // Where the bar's own content may go, in the window's coordinates.
          content: {
            left: box.left + Number.parseFloat(style.paddingLeft),
            right: box.right - Number.parseFloat(style.paddingRight),
          },
        };
      });
    const fits = (bar: Awaited<ReturnType<typeof measure>>) => {
      // Windows and Linux draw the window's buttons over the interface; macOS keeps its traffic lights apart.
      expect(bar.drawn).toBe(process.platform !== "darwin");
      // A window shown has the title bar area to read; where the buttons are drawn, the content stays inside it.
      if (bar.drawn && SHOWN) expect(bar.area).toBeDefined();
      if (bar.area) {
        expect(bar.content.right).toBeLessThanOrEqual(bar.area.right);
        expect(bar.content.left).toBeGreaterThanOrEqual(bar.area.left);
      }
    };
    // Beside the sidebar, the bar meets the window's right edge only.
    fits(await measure());
    // The sidebar hidden, it meets the left edge too, where Linux may put the buttons.
    await w.getByLabel("Hide the sidebar").click();
    await until(async () => (await w.getByTestId("sidebar").count()) === 0);
    const alone = await measure();
    fits(alone);
    if (alone.area) expect(alone.content.left).toBeGreaterThan(0);
    await w.getByLabel("Show the sidebar").click();
    await w.getByTestId("sidebar").waitFor();
  });

  test("the templates, by name, and a chip per category they have", async () => {
    const w = launched.window;
    // From scratch at first: the templates folded away, neither zone the maker's yet.
    await expect(w.getByTestId("start-way-scratch").getAttribute("aria-pressed")).resolves.toBe("true");
    await expect(w.getByTestId("start-templates").getAttribute("data-folded")).resolves.toBe("true");
    await expect(w.getByTestId("start-templates").getAttribute("data-active")).resolves.toBeNull();
    await expect(w.getByTestId("start-prompt").getAttribute("data-active")).resolves.toBeNull();
    await expect(w.getByTestId("chosen-template-none").isVisible()).resolves.toBe(true);
    // From a template: they unfold.
    await w.getByTestId("start-way-template").click();
    await expect(w.getByTestId("start-templates").getAttribute("data-folded")).resolves.toBeNull();
    await w.getByTestId("template-card").first().waitFor();
    const cards = w.getByTestId("template-card");
    const ids = await cards.evaluateAll((els) => els.map((el) => el.getAttribute("data-template") ?? ""));
    expect(ids).toEqual(expect.arrayContaining(["reel", "ember", "corner", "beacon"]));
    // By name, with no badge for the original designs any more (Q396); each name is its id.
    expect(ids).toEqual([...ids].sort((a, b) => a.localeCompare(b)));
    // A chip per category a template has, in this order, Product before App (Q630).
    const chips = await w.getByTestId("template-chip").evaluateAll((els) => els.map((el) => el.dataset.category));
    expect(chips).toEqual(["all", ...CHIPS.filter((c) => builtIn().some((id) => category(id) === c))]);
    expect(chips).toEqual(expect.arrayContaining(["business", "event", "product"]));
    await w.locator('[data-testid="template-chip"][data-category="event"]').click();
    const events = await cards.evaluateAll((els) => els.map((el) => el.getAttribute("data-template")));
    // Every event template and no other, by their manifests: a new template changes the list.
    expect(events.sort()).toEqual(builtIn().filter((id) => category(id) === "event"));
    expect(events).toEqual(expect.arrayContaining(["kindly", "marquee", "plinth"]));
    await w.locator('[data-testid="template-chip"][data-category="all"]').click();
    await expect(cards.count()).resolves.toBe(ids.length);
    await launched.capture("start");
  });

  test("the product sites under Product; the app templates among the websites, their cards saying App, their chip after Product (Q629, Q630)", async () => {
    const w = launched.window;
    if ((await w.getByTestId("start-templates").getAttribute("data-folded")) === "true")
      await w.getByTestId("start-way-template").click();
    const cards = w.getByTestId("template-card");
    const shown = () => cards.evaluateAll((els) => els.map((el) => el.getAttribute("data-template") ?? ""));
    const chip = (c: string) => w.locator(`[data-testid="template-chip"][data-category="${c}"]`);
    // The three product sites (Q629), by their manifests.
    await chip("product").click();
    await expect(chip("product").getAttribute("aria-pressed")).resolves.toBe("true");
    const products = await shown();
    expect(products.sort()).toEqual(builtIn().filter((id) => category(id) === "product"));
    expect(products).toEqual(expect.arrayContaining(["covered", "heats", "pocket"]));
    for (const id of products)
      await expect(
        w
          .locator(`[data-testid="template-card"][data-template="${id}"] [data-testid="template-category"]`)
          .textContent(),
      ).resolves.toBe("Product");

    // The app templates, by their manifests: wave 1's (Q624), their chip the last one, after Product.
    const apps = builtIn().filter((id) => category(id) === "app");
    expect(apps).toEqual(expect.arrayContaining(["dowel", "fingerpost", "shim"]));
    const chips = await w.getByTestId("template-chip").evaluateAll((els) => els.map((el) => el.dataset.category));
    expect(chips.slice(-2)).toEqual(["product", "app"]);

    // All: one grid, the apps among the websites by name, each card saying App in the accent.
    await chip("all").click();
    const all = await shown();
    expect(all).toEqual(expect.arrayContaining(apps));
    expect(all).toEqual([...all].sort((a, b) => a.localeCompare(b)));
    const label = (id: string) =>
      w.locator(`[data-testid="template-card"][data-template="${id}"] [data-testid="template-category"]`);
    const color = (id: string) => label(id).evaluate((el) => getComputedStyle(el).color);
    const accent = await w.evaluate(() => {
      const probe = document.createElement("span");
      probe.className = "text-primary";
      document.body.append(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    });
    for (const id of apps) {
      await expect(label(id).textContent()).resolves.toBe("App");
      await expect(color(id)).resolves.toBe(accent);
    }
    await expect(color("pocket")).resolves.not.toBe(accent);
    // Every app template and no other: a new one changes the list.
    await chip("app").click();
    await expect(chip("app").getAttribute("aria-pressed")).resolves.toBe("true");
    expect((await shown()).sort()).toEqual(apps);
    await launched.capture("start-app-chip");
    await chip("all").click();
  });

  test("a thumbnail moves on hover; a click chooses it and the message box says so", async () => {
    const w = launched.window;
    const card = w.locator('[data-testid="template-card"][data-template="ember"]');
    await card.hover();
    await card.getByTestId("template-hover").waitFor();
    await expect(card.getByTestId("template-hover").getAttribute("src")).resolves.toMatch(/^data:image\/webp/);
    // From a template, none chosen yet: nothing is sent.
    await expect(w.getByTestId("chosen-template-missing").isVisible()).resolves.toBe(true);
    await card.locator("button[aria-pressed]").click();
    await expect(card.getAttribute("data-chosen")).resolves.toBe("true");
    await expect(w.getByTestId("chosen-template").textContent()).resolves.toBe("Starting from Ember");
    // Cleared, it is still a start from a template: nothing is sent until one is chosen.
    await w.getByTestId("chosen-template-clear").click();
    await expect(w.getByTestId("chosen-template-missing").isVisible()).resolves.toBe(true);
    await expect(w.getByTestId("start-way-template").getAttribute("aria-pressed")).resolves.toBe("true");
    await w.getByTestId("message-input").fill("A ceramics studio in Lisbon.");
    await expect(w.getByTestId("send").isDisabled()).resolves.toBe(true);
    await w.getByTestId("message-input").press("Enter");
    await expect(w.getByTestId("start").isVisible()).resolves.toBe(true);
    await w.getByTestId("message-input").fill("");
  });

  test("the zone the maker is in has a thicker border: the templates, or the message box", async () => {
    const w = launched.window;
    const templates = w.getByTestId("start-templates");
    const box = w.getByTestId("start-prompt");
    // Three zones, one under the other: the two ways to start, the templates, the message box.
    for (const id of ["start-top", "start-templates", "start-prompt"])
      await expect(w.getByTestId(id).isVisible()).resolves.toBe(true);
    const form = w.locator('[data-tour="conversation"]');
    const active = async () => {
      const lit = {
        templates: (await templates.getAttribute("data-active")) === "true",
        box: (await box.getAttribute("data-active")) === "true",
      };
      // The message box's own frame is the one drawn thicker, not the whole zone.
      expect((await form.getAttribute("data-active")) === "true").toBe(lit.box);
      return lit;
    };
    await w.getByTestId("start-way-template").click();
    await expect(active()).resolves.toEqual({ templates: true, box: false });
    await expect(w.getByTestId("start-way-template").getAttribute("aria-pressed")).resolves.toBe("true");
    await launched.capture("start-zone-templates");
    // Choosing a template takes the maker to the message box.
    const card = w.locator('[data-testid="template-card"][data-template="ember"]');
    await card.locator("button[aria-pressed]").click();
    await expect(active()).resolves.toEqual({ templates: false, box: true });
    await expect(w.evaluate(() => document.activeElement?.getAttribute("data-testid"))).resolves.toBe("message-input");
    await launched.capture("start-zone-prompt");
    // Choosing another one changes the template only: the message box stays lit, the templates never are.
    await w.evaluate(() => {
      const zone = document.querySelector('[data-testid="start-templates"]')!;
      const page = window as unknown as { litTemplates: boolean };
      page.litTemplates = false;
      new MutationObserver(() => {
        if (zone.hasAttribute("data-active")) page.litTemplates = true;
      }).observe(zone, { attributes: true, attributeFilter: ["data-active"] });
    });
    await w.locator('[data-testid="template-card"][data-template="reel"] button[aria-pressed]').click();
    await expect(w.getByTestId("chosen-template").textContent()).resolves.toBe("Starting from Reel");
    await expect(active()).resolves.toEqual({ templates: false, box: true });
    await expect(w.evaluate(() => (window as unknown as { litTemplates: boolean }).litTemplates)).resolves.toBe(false);
    await w.locator('[data-testid="template-card"][data-template="ember"] button[aria-pressed]').click();
    // Choosing it again leaves it, and the maker is back among the templates.
    await card.locator("button[aria-pressed]").click();
    await expect(active()).resolves.toEqual({ templates: true, box: false });
    await w.getByTestId("start-way-scratch").click();
    await expect(active()).resolves.toEqual({ templates: false, box: true });
    await expect(w.getByTestId("start-way-scratch").getAttribute("aria-pressed")).resolves.toBe("true");
    // From scratch, the templates fold away and the message box, taller, rises to the middle.
    await expect(templates.getAttribute("data-folded")).resolves.toBe("true");
    await expect(w.getByTestId("chosen-template-none").isVisible()).resolves.toBe(true);
    await until(async () => ((await templates.boundingBox())?.height ?? 2) < 2);
    const field = await w.getByTestId("message-input").boundingBox();
    expect(field!.height).toBeGreaterThan(150);
    await launched.capture("start-scratch");
    // Back to the templates: they unfold.
    await w.getByTestId("start-way-template").click();
    await expect(templates.getAttribute("data-folded")).resolves.toBeNull();
    await until(async () => ((await templates.boundingBox())?.height ?? 0) > 200);
    // A click anywhere in a zone makes it the maker's.
    await w.getByRole("heading", { name: "Templates" }).click();
    await expect(active()).resolves.toEqual({ templates: true, box: false });
  });

  test("View shows a template large: the picture of each page, at desktop or phone width (Q541, Q544)", async () => {
    const w = launched.window;
    const card = w.locator('[data-testid="template-card"][data-template="reel"]');
    await card.hover();
    await card.getByTestId("template-view").click();
    await w.getByTestId("template-large").waitFor();
    // Its home page, whole, as template:shoot took it at desktop width: no site running.
    const picture = w.getByTestId("template-picture");
    const shown = () =>
      picture.evaluate((img: HTMLImageElement) => ({ page: img.dataset.page, width: img.naturalWidth }));
    await until(async () => (await shown()).width > 0);
    await expect(shown()).resolves.toEqual({ page: "home", width: 1200 });
    await expect(w.getByTestId("template-frame").getAttribute("data-device")).resolves.toBe("desktop");
    // Its pages, from the select: its own and one record's page.
    const pages = await w
      .getByTestId("template-page")
      .evaluate((el: HTMLSelectElement) => [...el.options].map((o) => o.value));
    expect(pages).toEqual(expect.arrayContaining(["/", "/work", "/studio", "/contact", "/work/maasveer"]));
    await w.getByTestId("template-page").selectOption("/studio");
    await until(async () => (await shown()).page === "studio" && (await shown()).width > 0);
    // At phone width: its picture of that page, 390 pixels at twice the density (less for a page so tall
    // that WebP's largest height holds it only narrower).
    await w.getByTestId("template-device-phone").click();
    await until(async () => {
      const { width } = await shown();
      return width > 300 && width <= 780;
    });
    await expect(w.getByTestId("template-device-phone").getAttribute("aria-pressed")).resolves.toBe("true");
    await expect(w.getByTestId("template-frame").getAttribute("data-device")).resolves.toBe("phone");
    await expect(shown()).resolves.toMatchObject({ page: "studio" });
    await launched.capture("start-view");
    // Chosen from here, then back to the grid.
    await w.getByTestId("template-choose").click();
    await expect(w.getByTestId("chosen-template").textContent()).resolves.toBe("Starting from Reel");
    await w.getByTestId("template-back").click();
    await w.getByTestId("template-card").first().waitFor();
    await expect(w.getByTestId("template-large").count()).resolves.toBe(0);
  });

  test("an imported template is shown before it is added, then listed and chosen", async () => {
    const w = launched.window;
    const dir = join(mkdtempSync(join(tmpdir(), "spaka-import-")), "lighthouse");
    const beacon = join(import.meta.dirname, "../apps/desktop/templates/beacon");
    cpSync(beacon, dir, { recursive: true });
    const manifest = JSON.parse(readFileSync(join(dir, "template.json"), "utf8"));
    writeFileSync(join(dir, "template.json"), JSON.stringify({ ...manifest, id: "lighthouse", name: "Lighthouse" }));
    const skills = join(dir, ".spaka/skills");
    renameSync(join(skills, "beacon-design"), join(skills, "lighthouse-design"));
    const skill = join(skills, "lighthouse-design/SKILL.md");
    writeFileSync(skill, readFileSync(skill, "utf8").replace("name: beacon-design", "name: lighthouse-design"));
    await main(`globalThis.spaka.checks.importPath = ${JSON.stringify(dir)}`);

    await w.getByTestId("template-import").click();
    await w.getByTestId("template-import-dialog").waitFor();
    await expect(w.getByTestId("template-import-dialog").textContent()).resolves.toContain("Lighthouse");
    await w.getByTestId("template-import-add").click();
    await w.locator('[data-testid="template-card"][data-template="lighthouse"]').waitFor();
    await expect(w.getByTestId("chosen-template").textContent()).resolves.toBe("Starting from Lighthouse");
    // Back to Reel for the website.
    await w.locator('[data-testid="template-card"][data-template="reel"] button[aria-pressed]').click();
    await expect(w.getByTestId("chosen-template").textContent()).resolves.toBe("Starting from Reel");
  });

  test("the first message creates the website from the chosen template; the window takes its usual layout", async () => {
    const w = launched.window;
    // Nothing but the templates and the message box: the agent asks the template's choices (Q297).
    await expect(w.getByTestId("template-questions").count()).resolves.toBe(0);
    // No plan mode from a template: the card of pages and the adaptation stand for it (Q312).
    await expect(w.getByTestId("mode-select").count()).resolves.toBe(0);
    await w.getByTestId("message-input").fill("A ceramics studio in Lisbon.");
    await w.getByTestId("message-input").press("Enter");
    // Once its packages are installed, from npm when no check of this run has had them yet.
    await w.getByTestId("conversation").waitFor({ timeout: slow(60_000) });
    await w.getByTestId("preview").waitFor();
    await expect(w.getByTestId("start").count()).resolves.toBe(0);
    await expect(w.getByTestId("project-name").textContent()).resolves.toBe("A ceramics studio in Lisbon");
    const project = await w.evaluate(() =>
      // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
      (window as any).spaka.invoke("projects:current"),
    );
    const reel = join(import.meta.dirname, "../apps/desktop/templates/reel/template.json");
    expect(project.template).toEqual({ id: "reel", version: JSON.parse(readFileSync(reel, "utf8")).version });
    expect(JSON.parse(readFileSync(join(project.path, ".spaka/project.json"), "utf8")).template.id).toBe("reel");
    // The template is copied into the website, without its manifest and pictures (Q229, Q246)…
    for (const path of [
      "pages/work.liquid",
      "parts/header.liquid",
      "package.json",
      "pnpm-lock.yaml",
      ".spaka/skills/reel-design/SKILL.md",
      ".spaka/template-texts.json",
    ])
      expect(existsSync(join(project.path, path)), path).toBe(true);
    expect(existsSync(join(project.path, "template.json"))).toBe(false);
    expect(existsSync(join(project.path, "TEMPLATE.md"))).toBe(false);
    // Its packages installed before the website opened: its pages load with them, and the agent finds them.
    const dependencies = Object.keys(JSON.parse(readFileSync(join(project.path, "package.json"), "utf8")).dependencies);
    expect(dependencies).toEqual(expect.arrayContaining(["motion", "ogl"]));
    for (const name of dependencies)
      expect(existsSync(join(project.path, "node_modules", name, "package.json")), name).toBe(true);
    // The preview shows the template's site at once, its pages among them.
    const routes = await main<string[]>("globalThis.spaka.preview.state().routes.map((r) => r.route)");
    expect(routes).toEqual(expect.arrayContaining(["/", "/work", "/studio", "/contact"]));
    await until(() => main<boolean>("globalThis.spaka.preview.view.getVisible()"));
    expect(existsSync(join(project.path, "pictures"))).toBe(false);
    // …the conversation shows the maker's words, and the agent gets them with what adapting the template means.
    await expect(w.getByTestId("maker-message").textContent()).resolves.toBe("A ceramics studio in Lisbon.");
    const received = await main<string[]>("globalThis.spaka.replayed");
    expect(received.at(-1)).toContain('template "Reel"');
    expect(received.at(-1)).toContain("reel-design skill");
    expect(received.at(-1)?.endsWith("A ceramics studio in Lisbon.")).toBe(true);
    // Its guide with the first message, kept beside the website while it is adapted (Q299, Q302)…
    const guide = readFileSync(join(import.meta.dirname, "../apps/desktop/templates/reel/TEMPLATE.md"), "utf8").trim();
    expect(received.at(-1)).toContain(`<template-guide>\n${guide}\n</template-guide>`);
    expect(existsSync(join(project.path, ".spaka/adaptation/TEMPLATE.md"))).toBe(true);
    // …and the card of pages first, listing the template's page types, home first (Q302, Q306).
    expect(received.at(-1)).toMatch(
      /1\. First, before you change any file: show the maker the card of pages with choose_pages/,
    );
    const listed = [...(received.at(-1) ?? "").matchAll(/^ {2}- (\/[a-z-]*) \(/gm)].map((m) => m[1]);
    expect(listed[0]).toBe("/");
    expect(listed).toEqual(expect.arrayContaining(["/work", "/studio", "/contact"]));
    await launched.capture("start-sent");
  });

  test("the Blocks tab shows this design's blocks first, and one dragged into the page goes in (Q235)", async () => {
    const w = launched.window;
    await until(() => w.locator('[data-testid="agent-message"][data-status="done"]').count(), 30_000);
    const project = await w.evaluate(() =>
      // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
      (window as any).spaka.invoke("projects:current"),
    );
    await w.getByTestId("tab-blocks").click();
    const design = w.getByTestId("blocks-design");
    await design.waitFor();
    const ids = await design.getByTestId("block").evaluateAll((els) => els.map((el) => el.getAttribute("data-block")));
    expect(ids).toHaveLength(7);
    expect(ids).toEqual(expect.arrayContaining(["hero-reel-kinetic", "team-reel-pile", "gallery-reel-horizontal"]));
    // First in the tab, and not again in the kinds' groups below.
    const first = await w.getByTestId("block").first().getAttribute("data-block");
    expect(ids).toContain(first);
    await expect(w.locator('[data-testid="blocks-group"] [data-block="team-reel-pile"]').count()).resolves.toBe(0);
    await design
      .locator("img")
      .first()
      .waitFor({ timeout: slow(20_000) });
    await launched.capture("start-design-blocks");

    // Dragged into the home page, below its first section.
    const page = (js: string) =>
      main<unknown>(`globalThis.spaka.preview.view.webContents.executeJavaScript(${JSON.stringify(js)})`);
    await w.evaluate(() =>
      // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
      (window as any).spaka.invoke("preview:navigate", "/"),
    );
    await until(() => page("!!document.querySelector('spaka-editor') && location.pathname === '/'"));
    const home = () => readFileSync(join(project.path, "pages/index.liquid"), "utf8");
    const before = home();
    const drag = (type: string) => `(() => {
      const first = document.querySelector('main > *, body > section');
      const r = first.getBoundingClientRect();
      const data = new DataTransfer();
      data.setData('application/x-spaka-block', 'team-reel-pile');
      const event = new DragEvent(${JSON.stringify(type)}, { bubbles: true, cancelable: true, dataTransfer: data,
        clientX: 200, clientY: Math.round(Math.min(r.bottom - 2, r.top + r.height * 0.75)) });
      return !document.elementFromPoint(200, 10).dispatchEvent(event);
    })()`;
    await page(drag("dragover"));
    await page(drag("drop"));
    await until(async () => home() !== before);
    expect(home()).toContain("{% render 'team-reel-pile' %}");
    const part = readFileSync(join(project.path, "parts/team-reel-pile.liquid"), "utf8");
    // The design's own markup, its texts as lorem ipsum for the site's own (Q223).
    const block = readFileSync(
      join(import.meta.dirname, "../apps/desktop/templates/reel/blocks/team/team-reel-pile/block.liquid"),
      "utf8",
    );
    expect(part.split("\n")[0]).toBe(block.split("\n")[0]);
    expect(part).toContain("{{ member.obsession }}");
    expect(part).toMatch(/\b(?:lorem|ipsum|amet|adipiscing)\b/i);
    expect(existsSync(join(project.path, "data/team/_datasource.yaml"))).toBe(true);
  });

  test("the adaptation's list shows the home page to look at; a click picks the next page, Continue sends it (Q303, Q313)", async () => {
    const w = launched.window;
    await w.getByTestId("tab-conversation").click();
    const bar = w.getByTestId("adaptation-bar");
    await bar.waitFor();
    // The replayed turn showed no card: its end keeps every page type, the home page adapted.
    const status = (route: string) =>
      w.locator(`[data-testid="adaptation-step"][data-route="${route}"]`).getAttribute("data-status");
    await expect(status("/")).resolves.toBe("ready");
    await expect(status("/studio")).resolves.toBe("todo");
    const steps = await w
      .getByTestId("adaptation-step")
      .evaluateAll((els) => els.map((el) => el.getAttribute("data-route")));
    expect(steps[0]).toBe("/");
    await launched.capture("start-adaptation-bar");
    // A click on a page to do makes it the next one.
    await w.locator('[data-testid="adaptation-step"][data-route="/studio"] button').first().click();
    await until(async () => (await w.getByTestId("adaptation-continue").textContent()) === "Continue: Studio");
    await w.getByTestId("adaptation-continue").click();
    await until(async () => (await status("/studio")) === "doing" || (await status("/studio")) === "ready", 30_000);
    await expect(status("/")).resolves.toBe("done");
    const received = await main<string[]>("globalThis.spaka.replayed");
    expect(received.at(-1)).toMatch(/Next page of the adaptation: Studio \(\/studio\)\. Adapted already: /);
    await expect(w.getByTestId("maker-message").last().textContent()).resolves.toBe("Continue: Studio");
    await until(
      () =>
        w
          .locator('[data-testid="agent-message"]')
          .last()
          .getAttribute("data-status")
          .then((s) => s === "done"),
      30_000,
    );

    // The pages still showing the template's contents are marked in the grid (Q305)…
    const toAdapt = (route: string) =>
      w.locator(`[data-testid="page-thumb"][data-route="${route}"] [data-testid="page-to-adapt"]`).count();
    await until(async () => (await toAdapt("/work")) === 1).catch(async (error) => {
      const thumbs = await w
        .getByTestId("page-thumb")
        .evaluateAll((els) =>
          els.map(
            (el) =>
              `${el.getAttribute("data-route")}:${el.querySelector('[data-testid="page-to-adapt"]') ? "to adapt" : "-"}`,
          ),
        );
      const steps = await w.evaluate(() =>
        // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
        (window as any).spaka.invoke("adaptation:get"),
      );
      throw new Error(`${error.message}; thumbnails ${JSON.stringify(thumbs)}; adaptation ${JSON.stringify(steps)}`);
    });
    await expect(toAdapt("/contact")).resolves.toBe(1);
    await expect(toAdapt("/")).resolves.toBe(0);
    await expect(toAdapt("/studio")).resolves.toBe(0);
    // …and named before publishing, which stays possible (Q311).
    await w.getByTestId("export-open").click();
    const warning = w.getByTestId("publish-adaptation");
    await warning.waitFor();
    await expect(warning.textContent()).resolves.toMatch(/Work and Contact still show the template's contents/);
    await expect(w.getByTestId("spaka-card").count()).resolves.toBe(0);
    await launched.capture("start-publish-warning");
    await w.getByTestId("publish-anyway").click();
    await w.getByTestId("spaka-card").waitFor();
    await w.getByTestId("publish-elsewhere").click();
    await w.getByTestId("publish-host-steps").waitFor();
    await w.getByTestId("export-close").click();
  });
});
