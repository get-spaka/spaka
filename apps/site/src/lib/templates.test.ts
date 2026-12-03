import { expect, test } from "vitest";
import { compareVersions, readCatalogue, readInventory } from "./templates";

test("versions compare by their numbers, not as text", () => {
  expect(compareVersions("1.10.0", "1.9.2")).toBe(1);
  expect(compareVersions("1.1.0", "1.1.0")).toBe(0);
  expect(compareVersions("1.0.9", "1.1")).toBe(-1);
});

test("the catalogue's templates, each at its latest version, by name, pictures on templates.spaka.app", () => {
  const entry = (id: string, version: string, extra: object = {}) => ({
    id,
    version,
    name: id[0]!.toUpperCase() + id.slice(1),
    description: `${id} ${version}`,
    category: "business",
    tags: ["a"],
    cover: `templates/${id}/${version}/cover.webp`,
    hover: `templates/${id}/${version}/hover.webp`,
    ...extra,
  });
  const list = readCatalogue({
    format: 2,
    templates: [
      entry("spindle", "1.10.0"),
      entry("aspect", "1.2.0", { category: "nonsense" }),
      entry("spindle", "1.9.0"),
    ],
  });
  expect(list.map((t) => `${t.id}@${t.version}`)).toEqual(["aspect@1.2.0", "spindle@1.10.0"]);
  expect(list[0]!.category).toBe("business");
  expect(list[1]!.cover).toBe("https://templates.spaka.app/templates/spindle/1.10.0/cover.webp");
  expect(() => readCatalogue({ format: 1, templates: [] })).toThrow("format 2");
});

test("the product sites keep their own category, one the site doesn't know is shown as business (Q629)", () => {
  const entry = (id: string, category: string) => ({
    id,
    version: "1.0.0",
    category,
    cover: `templates/${id}/1.0.0/cover.webp`,
  });
  const list = readCatalogue({
    format: 2,
    templates: [entry("pocket", "product"), entry("ledger", "app"), entry("later", "kiosk")],
  });
  expect(Object.fromEntries(list.map((t) => [t.id, t.category]))).toEqual({
    pocket: "product",
    ledger: "app",
    later: "business",
  });
});

test("each template's fonts and movement level, read from the inventory's table by its name (Q603)", () => {
  const inventory = [
    "# Templates inventory",
    "",
    "| Template | Category | Fonts | Movement level | Signature effect |",
    "|---|---|---|---|---|",
    "| Codicil | business | Baskervville (+ SC) / IBM Plex Sans | gentle: the redline once | red pen |",
    "| Folio | portfolio | Inter Tight / Inter Tight + Geist Mono, Newsreader | expressive: Lenis | a preview |",
    "| Odd | business | Karla | lively: not a level | — |",
    "",
    "Some text.",
  ].join("\n");
  expect(Object.fromEntries(readInventory(inventory))).toEqual({
    codicil: { level: "gentle", fonts: ["Baskervville", "IBM Plex Sans"] },
    folio: { level: "expressive", fonts: ["Inter Tight", "Geist Mono", "Newsreader"] },
    odd: { level: undefined, fonts: ["Karla"] },
  });
});
