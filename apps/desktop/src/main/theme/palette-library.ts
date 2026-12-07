// This website's palettes (Q566): the palettes the agent made for a website,
// kept for that website in Spaka's data, beside Site's own, and offered in its
// Theme tab before Spaka's twelve. Never offered to another website.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { THEME_VARIABLES } from "@spaka/runtime";
import type { SavedPalette } from "../../shared/ipc";
import { replaceFile } from "../replace-file";

/** The twelve colors of a palette, as the theme names them. */
export const PALETTE_COLORS = THEME_VARIABLES.filter((v) => v.startsWith("--theme-color-"));
const COLORS = new Set<string>(PALETTE_COLORS);
/** A color as CSS writes one, short and without what would end a declaration. */
const COLOR_VALUE = /^[#\w(),.%\s/+-]{1,64}$/;

/** A palette's colors, its core colors alone; none if it has none. */
export function paletteColors(colors: Record<string, unknown>): Record<string, string> | undefined {
  const kept = Object.fromEntries(
    Object.entries(colors).filter(
      (entry): entry is [string, string] =>
        COLORS.has(entry[0]) && typeof entry[1] === "string" && COLOR_VALUE.test(entry[1].trim()),
    ),
  );
  return Object.keys(kept).length ? Object.fromEntries(Object.entries(kept).map(([k, v]) => [k, v.trim()])) : undefined;
}

function valid(entry: unknown): SavedPalette | undefined {
  if (!entry || typeof entry !== "object") return undefined;
  const e = entry as Record<string, unknown>;
  const colors =
    e.colors && typeof e.colors === "object" ? paletteColors(e.colors as Record<string, unknown>) : undefined;
  if (typeof e.id !== "string" || typeof e.name !== "string" || typeof e.dark !== "boolean" || !colors)
    return undefined;
  return {
    id: e.id,
    name: e.name,
    dark: e.dark,
    colors,
    ...(typeof e.saved === "string" ? { saved: e.saved } : {}),
  };
}

const same = (a: Record<string, string>, b: Record<string, string>) => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k]?.toLowerCase() === b[k]?.toLowerCase());
};

export class PaletteLibrary {
  private cache: SavedPalette[] | undefined;

  constructor(
    private readonly file: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** The palettes, the latest saved first. */
  list(): SavedPalette[] {
    if (!this.cache) {
      try {
        const read = JSON.parse(readFileSync(this.file, "utf8"));
        this.cache = Array.isArray(read) ? read.map(valid).filter((p): p is SavedPalette => !!p) : [];
      } catch {
        this.cache = [];
      }
    }
    return this.cache;
  }

  /**
   * Saves a palette, first in the list. The same colors saved again are not
   * kept twice: that palette moves first, under its new name. A name already
   * taken by other colors gets a number ("Chez Margot dark 2").
   */
  save(palette: { name: string; dark: boolean; colors: Record<string, string | undefined> }): SavedPalette {
    const colors = paletteColors(palette.colors);
    if (!colors) throw new Error("A palette needs at least one of the theme's colors.");
    const list = this.list();
    const kept = list.filter((p) => !same(p.colors, colors));
    const base = palette.name.trim().slice(0, 60) || "Palette";
    let name = base;
    for (let n = 2; kept.some((p) => p.name === name); n++) name = `${base} ${n}`;
    const slug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "palette";
    let id = slug;
    for (let n = 2; kept.some((p) => p.id === id); n++) id = `${slug}-${n}`;
    const saved: SavedPalette = {
      id,
      name,
      dark: palette.dark,
      colors,
      saved: this.now().toISOString(),
    };
    this.write([saved, ...kept]);
    return saved;
  }

  /**
   * One palette's colors changed in place, its name and place in the list
   * kept: a palette of the website edited while it is shown (Q570, as Q114 for
   * Site's own). None when there is no such palette.
   */
  update(id: string, colors: Record<string, string | undefined>): SavedPalette | undefined {
    const changed = paletteColors(colors);
    const list = this.list();
    const at = list.findIndex((p) => p.id === id);
    if (at < 0 || !changed) return undefined;
    const updated = { ...list[at]!, colors: { ...list[at]!.colors, ...changed } };
    this.write(list.map((p, i) => (i === at ? updated : p)));
    return updated;
  }

  /**
   * A palette of the website renamed by the maker (Q780), its colors and place
   * kept. A name taken by another palette gets a number, as in save; an empty
   * one changes nothing. None when there is no such palette.
   */
  rename(id: string, name: string): SavedPalette | undefined {
    const list = this.list();
    const at = list.findIndex((p) => p.id === id);
    const base = name.trim().slice(0, 60);
    if (at < 0) return undefined;
    if (!base) return list[at];
    const others = list.filter((p) => p.id !== id);
    let unique = base;
    for (let n = 2; others.some((p) => p.name === unique); n++) unique = `${base} ${n}`;
    const renamed = { ...list[at]!, name: unique };
    this.write(list.map((p, i) => (i === at ? renamed : p)));
    return renamed;
  }

  /** A palette of the website deleted (Q780), with its place, for Undo to put it back. */
  remove(id: string): { palette: SavedPalette; at: number } | undefined {
    const list = this.list();
    const at = list.findIndex((p) => p.id === id);
    if (at < 0) return undefined;
    const palette = list[at]!;
    this.write(list.filter((_, i) => i !== at));
    return { palette, at };
  }

  /**
   * A deleted palette put back at its place (Q780, Undo). Its colors saved
   * again meanwhile are not kept twice; an id or a name taken meanwhile gets a
   * number.
   */
  restore(palette: SavedPalette, at: number): SavedPalette | undefined {
    const checked = valid(palette);
    if (!checked) return undefined;
    const list = this.list();
    if (list.some((p) => same(p.colors, checked.colors))) return undefined;
    let id = checked.id;
    for (let n = 2; list.some((p) => p.id === id); n++) id = `${checked.id}-${n}`;
    let name = checked.name;
    for (let n = 2; list.some((p) => p.name === name); n++) name = `${checked.name} ${n}`;
    const back = { ...checked, id, name };
    const place = Math.max(0, Math.min(Number.isInteger(at) ? at : 0, list.length));
    this.write([...list.slice(0, place), back, ...list.slice(place)]);
    return back;
  }

  private write(list: SavedPalette[]) {
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(`${this.file}.tmp`, JSON.stringify(list, null, 2));
    replaceFile(`${this.file}.tmp`, this.file);
    this.cache = list;
  }
}
