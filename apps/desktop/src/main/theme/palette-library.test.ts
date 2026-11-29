import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { PaletteLibrary } from "./palette-library";

const fileIn = () => join(mkdtempSync(join(tmpdir(), "palettes-")), "palettes.json");
const at = () => new Date("2026-11-29T10:00:00Z");
const margotDark = { "--theme-color-primary": "#fb923c", "--theme-color-surface": "#1c1410" };

test("a website's saved palette is kept in its file and offered again, the latest first (Q565)", () => {
  const file = fileIn();
  const library = new PaletteLibrary(file, at);
  expect(library.list()).toEqual([]);
  library.save({ name: "Atelier Brume", dark: false, colors: { "--theme-color-surface": "#f6f8fb" } });
  const saved = library.save({ name: "Chez Margot dark", dark: true, colors: margotDark });
  expect(saved).toEqual({
    id: "chez-margot-dark",
    name: "Chez Margot dark",
    dark: true,
    colors: margotDark,
    saved: "2026-11-29T10:00:00.000Z",
  });
  // Another start of Spaka reads them back.
  expect(new PaletteLibrary(file).list().map((p) => p.name)).toEqual(["Chez Margot dark", "Atelier Brume"]);
});

test("only the theme's colors are kept; a palette with none is refused", () => {
  const library = new PaletteLibrary(fileIn(), at);
  const saved = library.save({
    name: "Odd",
    dark: false,
    colors: { ...margotDark, "--theme-radius": "1rem", "--theme-color-text": "red; } body { x: y", "--evil": "#000" },
  });
  expect(saved.colors).toEqual(margotDark);
  expect(() => library.save({ name: "Empty", dark: false, colors: { "--theme-radius": "1rem" } })).toThrow();
});

test("the same colors are not kept twice, and a name taken by other colors gets a number", () => {
  const library = new PaletteLibrary(fileIn(), at);
  library.save({ name: "Night", dark: true, colors: margotDark });
  library.save({ name: "Day", dark: false, colors: { "--theme-color-surface": "#ffffff" } });
  const again = library.save({
    name: "Margot at night",
    dark: true,
    colors: { ...margotDark, "--theme-color-primary": "#FB923C" },
  });
  expect(library.list().map((p) => p.name)).toEqual(["Margot at night", "Day"]);
  expect(again.id).toBe("margot-at-night");
  const other = library.save({ name: "Day", dark: false, colors: { "--theme-color-surface": "#fafafa" } });
  expect(other).toMatchObject({ name: "Day 2", id: "day-2" });
});

test("a damaged file is read as no palette, and an entry that is not one is left out", () => {
  const file = fileIn();
  writeFileSync(file, "{ not json");
  expect(new PaletteLibrary(file).list()).toEqual([]);
  writeFileSync(file, JSON.stringify([{ id: "a", name: "A", dark: false, colors: margotDark }, { id: 1 }, "x"]));
  expect(new PaletteLibrary(file).list().map((p) => p.id)).toEqual(["a"]);
  new PaletteLibrary(file, at).save({ name: "B", dark: true, colors: margotDark });
  // The same colors as A: B takes its place.
  expect(JSON.parse(readFileSync(file, "utf8")).map((p: { id: string }) => p.id)).toEqual(["b"]);
});

test("a palette of the website is edited in place, its name and place kept (Q569)", () => {
  const library = new PaletteLibrary(fileIn(), at);
  library.save({ name: "Night", dark: true, colors: margotDark });
  library.save({ name: "Day", dark: false, colors: { "--theme-color-surface": "#ffffff" } });
  const updated = library.update("night", { "--theme-color-primary": "#123456", "--theme-radius": "1rem" });
  expect(updated).toMatchObject({ name: "Night", colors: { ...margotDark, "--theme-color-primary": "#123456" } });
  expect(library.list().map((p) => p.id)).toEqual(["day", "night"]);
  expect(library.update("missing", margotDark)).toBeUndefined();
});
