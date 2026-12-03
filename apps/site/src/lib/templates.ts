import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// The templates, read when the site is built (the plan's slice 5): the
// catalogue of templates.spaka.app (format 2, ADR 0016) gives each one's
// versions, words and pictures; the latest version of each is shown. The
// pictures of its pages come from the templates' submodule, which the
// catalogue doesn't carry.

export const TEMPLATES_HOST = "https://templates.spaka.app";

// In the order of the app's TEMPLATE_CATEGORIES: the product sites, Pocket, Covered and
// Heats, have their own category, and `app` is the app templates' (Q629, Q630).
export const CATEGORIES = ["business", "portfolio", "blog", "launch", "event", "product", "app"] as const;
export type Category = (typeof CATEGORIES)[number];

export type Template = {
  id: string;
  name: string;
  version: string;
  description: string;
  category: Category;
  tags: string[];
  cover: string;
  hover: string;
};

type Entry = Partial<Record<keyof Template, unknown>> & { cover?: unknown; hover?: unknown };

/** -1, 0 or 1 as version `a` is older, the same or newer than `b` ("1.10.0" is newer than "1.9.2"). */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

/** The templates of a format 2 catalogue, each at its latest version, by name. */
export function readCatalogue(catalogue: unknown): Template[] {
  const entries = (catalogue as { format?: unknown; templates?: unknown })?.templates;
  if ((catalogue as { format?: unknown })?.format !== 2 || !Array.isArray(entries)) {
    throw new Error("The templates' catalogue is not in format 2");
  }
  const latest = new Map<string, Template>();
  for (const e of entries as Entry[]) {
    if (typeof e.id !== "string" || typeof e.version !== "string" || typeof e.cover !== "string") continue;
    const known = latest.get(e.id);
    if (known && compareVersions(known.version, e.version) >= 0) continue;
    latest.set(e.id, {
      id: e.id,
      name: typeof e.name === "string" ? e.name : e.id,
      version: e.version,
      description: typeof e.description === "string" ? e.description : "",
      category: CATEGORIES.includes(e.category as Category) ? (e.category as Category) : "business",
      tags: Array.isArray(e.tags) ? e.tags.filter((t): t is string => typeof t === "string") : [],
      cover: `${TEMPLATES_HOST}/${e.cover}`,
      hover: typeof e.hover === "string" ? `${TEMPLATES_HOST}/${e.hover}` : `${TEMPLATES_HOST}/${e.cover}`,
    });
  }
  return [...latest.values()].sort((a, b) => a.name.localeCompare(b.name));
}

let catalogue: Promise<Template[]> | undefined;

/** The templates, asked once per build. Unreachable, the catalogue fails the CI's build, and leaves a computer's empty. */
export function templates(): Promise<Template[]> {
  catalogue ??= fetch(`${TEMPLATES_HOST}/catalogue.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`templates.spaka.app answered ${r.status}`);
      return r.json();
    })
    .then(readCatalogue)
    .catch((error: Error) => {
      if (process.env.CI) throw error;
      console.warn(`[site] No templates' catalogue (${error.message}): the gallery is empty.`);
      return [];
    });
  return catalogue;
}

/** The movement levels a template's brief sets (Q454, Q467), stillest first. */
export const LEVELS = ["still", "gentle", "expressive", "orchestrated", "immersive"] as const;
export type Level = (typeof LEVELS)[number];

/** What the templates' inventory says of a template. */
export type Inventoried = { level?: Level; fonts: string[] };

/**
 * Each template by its name, lowercased, from the table of the templates'
 * inventory (docs/template-briefs/inventory.md): its "Fonts" column,
 * "Alfa Slab One / Karla + Cutive Mono", and its "Movement level" column, which
 * starts with the level, "gentle: soft reveals…".
 */
export function readInventory(inventory: string): Map<string, Inventoried> {
  const templates = new Map<string, Inventoried>();
  let header: string[] | undefined;
  for (const line of inventory.split("\n")) {
    if (!line.startsWith("|")) {
      header = undefined;
      continue;
    }
    const cells = line.split("|").map((c) => c.trim());
    if (!header) {
      header = cells;
      continue;
    }
    if (/^-+$/.test(cells[1] ?? "")) continue;
    const at = (name: string) => cells[header!.indexOf(name)] ?? "";
    const level = /^([a-z]+)/.exec(at("Movement level"))?.[1] as Level | undefined;
    const fonts = at("Fonts")
      .replace(/\([^)]*\)/g, "")
      .split(/[/+,]/)
      .map((f) => f.trim())
      .filter(Boolean);
    templates.set(cells[1]!.toLowerCase(), {
      level: level && LEVELS.includes(level) ? level : undefined,
      fonts: [...new Set(fonts)],
    });
  }
  return templates;
}

let inventory: Map<string, Inventoried> | undefined;

/** What the inventory says of a template, by its name. */
export function inventoried(name: string): Inventoried {
  inventory ??= readInventory(readFileSync(resolve(process.cwd(), "../../docs/template-briefs/inventory.md"), "utf8"));
  return inventory.get(name.toLowerCase()) ?? { fonts: [] };
}
