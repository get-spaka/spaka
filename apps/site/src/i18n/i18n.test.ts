import { expect, test } from "vitest";
import { en } from "./en";
import { fr } from "./fr";
import { bare, pathIn, preferred } from "./index";

test("both languages have the same words, none of them empty (Q596)", () => {
  expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  for (const words of [en, fr]) for (const [key, text] of Object.entries(words)) expect(text.trim(), key).not.toBe("");
});

test("a page's path in the other language: French under /fr/, English at the root", () => {
  expect(pathIn("fr", "/")).toBe("/fr/");
  expect(pathIn("fr", "/templates/")).toBe("/fr/templates/");
  expect(pathIn("en", "/fr/templates/")).toBe("/templates/");
  expect(pathIn("en", "/fr")).toBe("/");
  expect(pathIn("fr", "/fr/blog/")).toBe("/fr/blog/");
  expect(bare("/french-press/")).toBe("/french-press/");
});

test("the language a browser prefers is its first English or French one, if any", () => {
  expect(preferred(["fr-FR", "en-US"])).toBe("fr");
  expect(preferred(["de-DE", "en-GB", "fr"])).toBe("en");
  expect(preferred(["FR-ca"])).toBe("fr");
  expect(preferred(["de", "es"])).toBeUndefined();
  expect(preferred([])).toBeUndefined();
});
