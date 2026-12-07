import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { PaletteLibrary } from "./palette-library";

const fileIn = () => join(mkdtempSync(join(tmpdir(), "palettes-")), "palettes.json");
const at = () => new Date("2026-11-29T10:00:00Z");
const margotDark = { "--theme-color-primary": "#fb923c", "--theme-color-surface": "#1c1410" };

test("a website's saved palette is kept in its file and offered again, the latest first (Q566)", () => {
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

test("a palette of the website is edited in place, its name and place kept (Q570)", () => {
  const library = new PaletteLibrary(fileIn(), at);
  library.save({ name: "Night", dark: true, colors: margotDark });
  library.save({ name: "Day", dark: false, colors: { "--theme-color-surface": "#ffffff" } });
  const updated = library.update("night", { "--theme-color-primary": "#123456", "--theme-radius": "1rem" });
  expect(updated).toMatchObject({ name: "Night", colors: { ...margotDark, "--theme-color-primary": "#123456" } });
  expect(library.list().map((p) => p.id)).toEqual(["day", "night"]);
  expect(library.update("missing", margotDark)).toBeUndefined();
});

test("a palette of the website is renamed, its colors and place kept; a name taken gets a number (Q780)", () => {
  const library = new PaletteLibrary(fileIn(), at);
  library.save({ name: "Day", dark: false, colors: { "--theme-color-surface": "#ffffff" } });
  library.save({ name: "Night", dark: true, colors: margotDark });
  expect(library.rename("day", "  Chez Margot  ")).toMatchObject({ id: "day", name: "Chez Margot" });
  expect(library.rename("night", "Chez Margot")?.name).toBe("Chez Margot 2");
  // An empty name changes nothing; a palette renamed to its own name keeps it.
  expect(library.rename("day", "   ")?.name).toBe("Chez Margot");
  expect(library.rename("day", "Chez Margot")?.name).toBe("Chez Margot");
  expect(library.list().map((p) => p.id)).toEqual(["night", "day"]);
  expect(library.rename("missing", "Any")).toBeUndefined();
});

test("a deleted palette comes back at its place with Undo, never twice (Q780)", () => {
  const file = fileIn();
  const library = new PaletteLibrary(file, at);
  library.save({ name: "One", dark: false, colors: { "--theme-color-surface": "#ffffff" } });
  library.save({ name: "Two", dark: false, colors: { "--theme-color-surface": "#eeeeee" } });
  library.save({ name: "Three", dark: false, colors: { "--theme-color-surface": "#dddddd" } });
  const deleted = library.remove("two");
  expect(deleted?.at).toBe(1);
  expect(new PaletteLibrary(file).list().map((p) => p.name)).toEqual(["Three", "One"]);
  expect(library.restore(deleted!.palette, deleted!.at)?.id).toBe("two");
  expect(new PaletteLibrary(file).list().map((p) => p.name)).toEqual(["Three", "Two", "One"]);
  // Its colors already there (Undo pressed twice, or saved again meanwhile): not kept twice.
  expect(library.restore(deleted!.palette, deleted!.at)).toBeUndefined();
  expect(library.list()).toHaveLength(3);
  expect(library.remove("missing")).toBeUndefined();
});

test("a palette put back whose name and id were taken meanwhile gets a number (Q780)", () => {
  const library = new PaletteLibrary(fileIn(), at);
  library.save({ name: "Night", dark: true, colors: margotDark });
  const deleted = library.remove("night")!;
  library.save({ name: "Night", dark: true, colors: { "--theme-color-surface": "#000000" } });
  expect(library.restore(deleted.palette, 9)).toMatchObject({ id: "night-2", name: "Night 2" });
  expect(library.list().map((p) => p.id)).toEqual(["night", "night-2"]);
});
