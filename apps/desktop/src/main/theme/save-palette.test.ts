import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { PALETTES } from "../../shared/palettes";
import { PaletteLibrary } from "./palette-library";
import { savePalette } from "./save-palette";
import { hasDarkMode, readTheme } from "./theme-file";

const THEME = `:root {
  --theme-color-primary: #9a3412;
  --theme-color-surface: #fffbeb;
  --theme-font-heading: "Fraunces", Georgia, serif;
  --theme-radius: 0.75rem;
}
`;
const midnight = PALETTES.find((p) => p.id === "midnight")!.colors;
const paper = PALETTES.find((p) => p.id === "paper")!.colors;

function site() {
  const root = mkdtempSync(join(tmpdir(), "save-palette-"));
  writeFileSync(join(root, "theme.css"), THEME);
  const library = new PaletteLibrary(join(root, "..", `palettes-${Date.now()}-${Math.random()}.json`));
  return { root, library, theme: () => readFileSync(join(root, "theme.css"), "utf8") };
}

test("a dark palette for a site with one mode gives it Light & dark, and joins the website's palettes with a moon (Q566)", () => {
  const { root, library, theme } = site();
  const answer = savePalette(root, library, {
    name: "Chez Margot dark",
    place: "dark",
    colors: midnight,
  });
  expect(answer).toContain("the site now has Light & dark");
  expect(answer).not.toContain("Hard to read");
  expect(hasDarkMode(theme())).toBe(true);
  expect(readTheme(theme(), "dark")["--theme-color-surface"]).toBe(midnight["--theme-color-surface"]);
  // The light palette, fonts and roundness stay in :root.
  expect(readTheme(theme())).toMatchObject({ "--theme-color-surface": "#fffbeb", "--theme-radius": "0.75rem" });
  expect(library.list()[0]).toMatchObject({ name: "Chez Margot dark", dark: true });
  // Saved again, the dark block is changed, not added twice.
  expect(savePalette(root, library, { name: "Again", place: "dark", colors: midnight })).not.toContain(
    "now has Light & dark",
  );
  expect(theme().match(/data-spaka-mode/g)).toHaveLength(1);
});

test("a palette for :root replaces the site's colors only; a light one has no moon", () => {
  const { root, library, theme } = site();
  expect(savePalette(root, library, { name: "Paper", place: "root", colors: paper })).toContain(":root");
  expect(readTheme(theme())).toMatchObject({ ...paper, "--theme-radius": "0.75rem" });
  expect(hasDarkMode(theme())).toBe(false);
  expect(library.list()[0]?.dark).toBe(false);
});

test("nothing is written without all twelve colors, and colors hard to read are named", () => {
  const { root, library, theme } = site();
  const { "--theme-color-text": _, ...eleven } = paper;
  expect(savePalette(root, library, { name: "Short", place: "root", colors: eleven })).toMatch(
    /^Nothing was written.*--theme-color-text/,
  );
  expect(theme()).toBe(THEME);
  expect(library.list()).toEqual([]);
  const faint = { ...paper, "--theme-color-text": "#eeeeee" };
  expect(savePalette(root, library, { name: "Faint", place: "root", colors: faint })).toContain(
    "Hard to read, below 4.5:1: --theme-color-text on --theme-color-surface",
  );
});
