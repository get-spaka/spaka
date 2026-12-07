import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { PALETTES } from "../apps/desktop/src/shared/palettes.ts";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";
import { previewDriver } from "./preview-driver.ts";

// Palettes clicked one after another (the page follows each), with a theme
// as the real agent writes it: a Google Fonts @import whose address holds
// semicolons; and the "Original" palette, the agent's first colours (Q113, Q623),
// edited while it is the one shown (Q114).
const IMPORT =
  "@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Fraunces:wght@500;700&display=swap');";

const MARGOT_DARK = {
  "--theme-color-primary": "#fb923c",
  "--theme-color-secondary": "#fbbf24",
  "--theme-color-surface": "#1c1410",
  "--theme-color-text": "#f5ede4",
};

describe("the palettes", () => {
  let launched: LaunchedApp;
  let path: string;
  const { invoke, until, page } = previewDriver(() => launched);
  const theme = () => readFileSync(join(path, "theme.css"), "utf8");
  const primary = () =>
    page(`getComputedStyle(document.documentElement).getPropertyValue("--theme-color-primary").trim()`);
  const tile = (id: string) => launched.window.getByTestId(`palette-${id}`);
  const pressed = async (id: string) => (await tile(id).getAttribute("aria-pressed")) === "true";
  let agent: string;

  beforeAll(async () => {
    launched = await launchApp();
    await launched.window.getByTestId("message-input").waitFor();
    await invoke("conversation:send", "A bakery in Lyon. Warm colours please.");
    await until(() => launched.window.locator('[data-testid="agent-message"][data-status="done"]').count(), 30_000);
    path = (await invoke("projects:current")).path;
    agent = /--theme-color-primary:\s*([^;]+);/.exec(theme())![1]!.trim();
    // The fonts as the real agent loads them, with a shipped font, so the Theme tab writes its @font-face region.
    writeFileSync(
      join(path, "theme.css"),
      `${IMPORT}\n\n${theme().replace(/--theme-font-body:[^;]*;/, "--theme-font-body: 'Inter', system-ui, sans-serif;")}`,
    );
    // A palette the agent made for this website, kept in Spaka's data for it (Q566), and one made for
    // another website, which this one never offers.
    const id = (await invoke("projects:current")).id as string;
    const palettesOf = (project: string) => {
      const dir = join(launched.dataDir, "projects", project);
      mkdirSync(dir, { recursive: true });
      return join(dir, "palettes.json");
    };
    writeFileSync(
      palettesOf(id),
      JSON.stringify([{ id: "margot-dark", name: "Chez Margot dark", dark: true, colors: MARGOT_DARK }]),
    );
    writeFileSync(
      palettesOf("another-website"),
      JSON.stringify([
        { id: "elsewhere", name: "Elsewhere", dark: false, colors: { "--theme-color-primary": "#00ff00" } },
      ]),
    );
    await invoke("preview:navigate", "/");
    await until(() => page("location.pathname === '/'"));
    await launched.window.getByTestId("tab-theme").click();
    await launched.window.getByTestId("theme").waitFor();
  }, 60_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
  });

  test('the agent\'s colours are the "Original" palette, shown as chosen', async () => {
    await until(() => pressed("own"));
  });

  test("palettes one after another: each is written and shown", async () => {
    for (const p of PALETTES.filter((p) => p.colors["--theme-color-primary"] !== agent).slice(0, 4)) {
      await tile(p.id).click();
      const want = p.colors["--theme-color-primary"];
      await until(async () => theme().includes(want) && (await primary()) === want);
      expect(await pressed(p.id)).toBe(true);
      expect(await pressed("own")).toBe(false);
      expect(theme().startsWith(`${IMPORT}\n`)).toBe(true);
    }
  });

  test('"Original" brings the agent\'s colours back', async () => {
    await tile("own").click();
    await until(async () => (await primary()) === agent);
    expect(await pressed("own")).toBe(true);
  });

  const setPrimary = async (value: string) => {
    const field = launched.window.locator('[data-name="--theme-color-primary"] input:not([type])');
    await field.fill(value);
    await field.press("Enter");
    await until(async () => (await primary()) === value);
  };

  test('a colour changed while it is shown changes "Site\'s own" too', async () => {
    await setPrimary("#123456");
    expect(await pressed("own")).toBe(true);
    expect((await invoke("theme:get")).own["--theme-color-primary"]).toBe("#123456");
  });

  test("a colour changed from another palette leaves it as it was", async () => {
    await tile("forest").click();
    await until(
      async () => (await primary()) === PALETTES.find((p) => p.id === "forest")!.colors["--theme-color-primary"],
    );
    await setPrimary("#654321");
    expect((await invoke("theme:get")).own["--theme-color-primary"]).toBe("#123456");
    await tile("own").click();
    await until(async () => (await primary()) === "#123456");
  });

  test("this website's palettes, under Yours (Q623): Original, then the agent's, a moon on the dark ones; never another website's (Q566)", async () => {
    const group = launched.window.getByTestId("site-palettes");
    const saved = group.getByTestId("palette-saved-margot-dark");
    expect(await group.getByTestId("palette-own").count()).toBe(1);
    expect(await launched.window.getByTestId("palette-saved-elsewhere").count()).toBe(0);
    await saved.waitFor();
    expect(await saved.getByLabel("Dark palette").count()).toBe(1);
    await saved.click();
    await until(async () => (await primary()) === "#fb923c" && theme().includes("--theme-color-surface: #1c1410"));
    expect(await saved.getAttribute("aria-pressed")).toBe("true");
    // Spaka's light palettes have no moon.
    expect(await tile("forest").getByLabel("Dark palette").count()).toBe(0);
  });

  test("a site with one mode: one list, light and dark mixed, two palettes to ask for and the button to give it light & dark (Q565)", async () => {
    const w = launched.window;
    expect(await w.getByTestId("modes-back").count()).toBe(0);
    expect(await w.getByTestId("mode").count()).toBe(0);
    expect(await tile("forest").count()).toBe(1);
    expect(await tile("midnight").count()).toBe(1);
    for (const id of ["ask-light", "ask-dark", "ask-both"]) expect(await w.getByTestId(id).count()).toBe(1);
    expect(await w.getByTestId("ask-both").textContent()).toContain("Add light & dark");
    expect(await w.getByTestId("one-mode").textContent()).toBe("Your website or app has one mode.");
    expect(await w.getByText("asks you how they choose").count()).toBe(1);
    // In its own section, Modes, at the head of the tab, above the palettes.
    expect((await w.getByTestId("ask-both").boundingBox())!.y).toBeLessThan((await tile("own").boundingBox())!.y);
    expect(await w.getByTestId("both-modes").count()).toBe(0);
    await launched.capture("theme-one-mode");
  });

  test("an edited palette of Spaka's is kept as one of the website's, then edited in place (Q570)", async () => {
    const w = launched.window;
    const forest = PALETTES.find((p) => p.id === "forest")!.colors;
    await tile("forest").click();
    await until(async () => (await primary()) === forest["--theme-color-primary"]);
    expect(await w.getByTestId("save-palette").count()).toBe(0);
    await setPrimary("#2f7d5b");
    await w.getByTestId("save-palette").waitFor();

    // Another palette replaces the edited colours, and the note brings them back.
    await tile("paper").click();
    await w.getByTestId("colors-replaced").waitFor();
    expect(await w.getByTestId("colors-replaced").textContent()).toContain("Your changes to Forest were replaced");
    await w.getByTestId("colors-replaced-undo").click();
    await until(async () => (await primary()) === "#2f7d5b");
    await w.getByTestId("save-palette").waitFor();

    // Saved: "Forest, edited", among the website's palettes, shown as chosen; the button goes.
    await w.getByTestId("save-palette").click();
    const edited = w.getByTestId("site-palettes").getByTestId("palette-saved-forest-edited");
    await edited.waitFor();
    expect(await edited.textContent()).toContain("Forest, edited");
    await until(async () => (await edited.getAttribute("aria-pressed")) === "true");
    expect(await w.getByTestId("save-palette").count()).toBe(0);
    await launched.capture("theme-palette-saved");

    // Paper, then back to "Forest, edited": the edited colour is there.
    await tile("paper").click();
    expect(await w.getByTestId("colors-replaced").count()).toBe(0);
    await edited.click();
    await until(async () => (await primary()) === "#2f7d5b");

    // Edited while shown, it changes in place: no new tile, no button.
    const before = await w.getByTestId("site-palettes").getByRole("button").count();
    await setPrimary("#1f5d43");
    expect(await w.getByTestId("site-palettes").getByRole("button").count()).toBe(before);
    expect(await w.getByTestId("save-palette").count()).toBe(0);
    const id = (await invoke("projects:current")).id as string;
    await until(async () =>
      readFileSync(join(launched.dataDir, "projects", id, "palettes.json"), "utf8").includes("#1f5d43"),
    );
  });

  test("a palette of the website is renamed and deleted from its ⋮, never the one in use; Undo brings it back (Q780)", async () => {
    const w = launched.window;
    const id = (await invoke("projects:current")).id as string;
    const kept = () => readFileSync(join(launched.dataDir, "projects", id, "palettes.json"), "utf8");
    const group = w.getByTestId("site-palettes");
    // "Forest, edited" is in use: its Delete is greyed, and says why.
    await group.getByTestId("palette-saved-forest-edited").hover();
    await w.getByTestId("palette-more-forest-edited").click();
    const remove = w.getByTestId("palette-delete-item");
    await remove.waitFor();
    expect(await remove.getAttribute("data-disabled")).not.toBeNull();
    expect(await remove.textContent()).toContain("Choose another palette first");
    await w.waitForTimeout(300);
    await launched.capture("theme-palette-menu");
    await w.keyboard.press("Escape");
    await until(async () => (await remove.count()) === 0);
    // Spaka's palettes and the Original have no menu.
    expect(await w.getByTestId("palette-more-own").count()).toBe(0);
    expect(await w.locator('[data-testid^="palette-more-"]').count()).toBe(2);

    // Renamed in place: Enter keeps the name, in the tile and in the website's data.
    await group.getByTestId("palette-saved-margot-dark").hover();
    await w.getByTestId("palette-more-margot-dark").click();
    await w.getByTestId("palette-rename-item").click();
    const field = w.getByTestId("palette-rename");
    await field.waitFor();
    await until(async () => await field.evaluate((el) => el === document.activeElement));
    await field.fill("Margot by night");
    await field.press("Enter");
    await until(async () => (await group.getByTestId("palette-saved-margot-dark").textContent()) === "Margot by night");
    await until(async () => kept().includes('"Margot by night"'));
    // The focus goes back to its ⋮, for the keyboard.
    await until(async () =>
      w.evaluate(() => document.activeElement?.getAttribute("data-testid") === "palette-more-margot-dark"),
    );
    // Escape leaves the name as it was.
    await group.getByTestId("palette-saved-margot-dark").hover();
    await w.getByTestId("palette-more-margot-dark").click();
    await w.getByTestId("palette-rename-item").click();
    await field.fill("Not this one");
    await field.press("Escape");
    await until(async () => (await group.getByTestId("palette-saved-margot-dark").textContent()) === "Margot by night");

    // A click elsewhere keeps the name, and the focus where it went.
    await group.getByTestId("palette-saved-margot-dark").hover();
    await w.getByTestId("palette-more-margot-dark").click();
    await w.getByTestId("palette-rename-item").click();
    await field.fill("Chez Margot by night");
    const hex = w.locator('[data-name="--theme-color-secondary"] input:not([type])');
    await hex.click();
    await until(async () => (await field.count()) === 0);
    expect(await hex.evaluate((el) => el === document.activeElement)).toBe(true);
    await until(
      async () => (await group.getByTestId("palette-saved-margot-dark").textContent()) === "Chez Margot by night",
    );
    await until(async () => kept().includes('"Chez Margot by night"'));

    // Deleted at once; the note's Undo puts it back at its place.
    await group.getByTestId("palette-saved-margot-dark").hover();
    await w.getByTestId("palette-more-margot-dark").click();
    await w.getByTestId("palette-delete-item").click();
    await until(async () => (await group.getByTestId("palette-saved-margot-dark").count()) === 0);
    expect(await w.getByTestId("palette-deleted").textContent()).toContain("“Chez Margot by night” was deleted");
    await until(async () => !kept().includes("margot-dark"));
    await until(async () =>
      w.evaluate(() => document.activeElement?.getAttribute("data-testid") === "palette-deleted-undo"),
    );
    // An Undo meant for another website puts nothing in this one.
    const deleted = {
      palette: { id: "x", name: "X", dark: false, colors: { "--theme-color-primary": "#010203" } },
      at: 0,
    };
    expect(await invoke("palettes:restore", { ...deleted, project: "another-website" })).toBeUndefined();
    expect(kept()).not.toContain("#010203");
    await w.getByTestId("palette-deleted-undo").click();
    await group.getByTestId("palette-saved-margot-dark").waitFor();
    expect(await w.getByTestId("palette-deleted").count()).toBe(0);
    await until(async () => kept().includes('"Chez Margot by night"'));
    expect(JSON.parse(kept()).map((p: { id: string }) => p.id)).toEqual(["forest-edited", "margot-dark"]);
  });
});
