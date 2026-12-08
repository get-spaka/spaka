import { expect, test } from "vitest";
import { en } from "./en";
import { fr } from "./fr";
import { bare, labels, pathIn, preferred } from "./index";

test("both languages have the same words, none of them empty (Q596)", () => {
  expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  for (const words of [en, fr]) for (const [key, text] of Object.entries(words)) expect(text.trim(), key).not.toBe("");
});

test("the app's labels are bold and the rest of the text is escaped (Q782)", () => {
  expect(labels("Click **Go back to this version**, then **Publish**.")).toBe(
    'Click <strong class="font-semibold text-snow">Go back to this version</strong>, then <strong class="font-semibold text-snow">Publish</strong>.',
  );
  expect(labels("<b>A & B</b> isn't **bold** yet")).toBe(
    '&#60;b&#62;A &#38; B&#60;/b&#62; isn&#39;t <strong class="font-semibold text-snow">bold</strong> yet',
  );
});

test("only the texts the home page draws through labels() mark labels with ** (Q782)", () => {
  const drawn = [
    "home.computer.lead",
    "home.computer.privateText",
    "home.versions.backText",
    "home.versions.devGitText",
    "home.publish.lead",
    "home.publish.changesText",
  ];
  for (const words of [en, fr]) {
    const marked = Object.entries(words).filter(([, text]) => text.includes("**"));
    expect(marked.map(([key]) => key).sort()).toEqual([...drawn].sort());
  }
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
