// A ">" inside a quoted attribute value, as in a handler's `() =>` or `>=`,
// does not end the tag for the runtime's rewriting of a page.
import { describe, expect, test } from "vitest";
import { addTrapFields, TRAP_FIELD } from "./collected.ts";
import { linksIcon } from "./icon.ts";
import { addCreditsLink, fillAlts, imagesIn, pageLanguage, withSrcset } from "./media.ts";
import { injectHead, markPageStyles } from "./runtime.ts";
import { memorySource } from "./source.ts";
import { openingTags } from "./tags.ts";

/** Handlers holding ">", in double and single quotes. */
const HANDLERS = [
  `hx-on::after-request="if (event.detail.xhr.status >= 200) { this.reset() }"`,
  `hx-on::after-request='if (event.detail.xhr.status >= 200) { this.reset() }'`,
  `x-on:submit="items.filter((i) => i.done)"`,
  `x-on:submit='items.filter((i) => i.done)'`,
  `data-note="a > b"`,
  `data-note='a > b'`,
];

describe("an opening tag", () => {
  test("ends at the first > outside its quoted values", () => {
    for (const handler of HANDLERS) {
      const tag = `<form hx-post="/_data/newsletter" ${handler} class="row">`;
      expect(`${tag}<input></form>`.match(openingTags("form"))).toEqual([tag]);
    }
  });

  test("reads a quote that does not start a value as a character", () => {
    expect(`<img alt=don't src="/media/a.jpg"><p>it's</p>`.match(openingTags("img"))).toEqual([
      `<img alt=don't src="/media/a.jpg">`,
    ]);
    expect(`<img src=/media/a.jpg title=5"><p>"</p>`.match(openingTags("img"))).toEqual([
      `<img src=/media/a.jpg title=5">`,
    ]);
  });

  test("is not found when a value's quote never closes, as the browser reads it", () => {
    expect(`<form class="row><input>`.match(openingTags("form"))).toBeNull();
  });

  test("is found fast in a long tag that never ends", () => {
    const tag = `<img${" a=\"x\" b='y' c=z d".repeat(5000)}`;
    const start = performance.now();
    expect(tag.match(openingTags("img"))).toBeNull();
    // A reading that goes back over the tag takes minutes; a CI runner may stop for seconds.
    expect(performance.now() - start).toBeLessThan(process.env.CI ? 15_000 : 500);
  });

  test("of another element is not taken for it", () => {
    expect(`<formula><form-field name="a"><form>`.match(openingTags("form"))).toEqual(["<form>"]);
  });
});

describe("the trap field (Q180) of a form with a handler", () => {
  test("goes after the whole opening tag, which keeps its class and handler", () => {
    for (const handler of HANDLERS) {
      const tag = `<form hx-post="/_data/newsletter" ${handler} class="row">`;
      const html = addTrapFields(`${tag}<input name="email"></form>`);
      expect(html.startsWith(`${tag}<div aria-hidden="true"`)).toBe(true);
      expect(html.match(new RegExp(`name="${TRAP_FIELD}"`, "g"))).toHaveLength(1);
    }
  });

  test("is added when the address comes after the handler", () => {
    const html = addTrapFields(`<form x-on:submit="(e) => e" hx-post="/_server/join"><input></form>`);
    expect(html).toContain(`<form x-on:submit="(e) => e" hx-post="/_server/join"><div aria-hidden="true"`);
  });

  test("is not added for an address written inside a handler", () => {
    const html = addTrapFields(`<form x-on:submit="go(' action=/_data/x') > 0"><input></form>`);
    expect(html).not.toContain(TRAP_FIELD);
    // Two attributes with no space between them, which browsers read.
    const joined = addTrapFields(`<form class="a"x-on:submit="go(' action=/_data/x')"><input></form>`);
    expect(joined).not.toContain(TRAP_FIELD);
  });

  test("is added to a form written in capitals", () => {
    const html = addTrapFields(`<form hx-post="/_data/a"></form><FORM ACTION="/_DATA/b"></FORM>`);
    expect(html.match(new RegExp(`name="${TRAP_FIELD}"`, "g"))).toHaveLength(2);
  });

  test("is not added for an attribute the browser reads apart", () => {
    // data/x="…" is data, then x="…": its value is not an action.
    expect(addTrapFields(`<form data/x="action=/_data/q"><input></form>`)).not.toContain(TRAP_FIELD);
  });
});

describe("an image with > in an attribute", () => {
  const source = memorySource({ "media/a.jpg": "", "media/a.json": JSON.stringify({ alt: "A loaf" }) });

  test("gets its alt text, its srcset, and is counted", () => {
    for (const handler of HANDLERS) {
      const tag = `<img ${handler} src="/media/a.jpg">`;
      expect(fillAlts(tag, source)).toBe(`<img alt="A loaf" ${handler} src="/media/a.jpg">`);
      expect(withSrcset(tag, new Map([["media/a.jpg", [480]]]))).toBe(
        `<img srcset="/media/a-480w.webp 480w" sizes="100vw" ${handler} src="/media/a.jpg">`,
      );
      expect(imagesIn(tag)).toEqual(["media/a.jpg"]);
    }
  });
});

describe("the page's head and root with > in an attribute", () => {
  test("the head goes after the whole <head> and <html> tags", () => {
    expect(injectHead(`<html x-data="{ wide: innerWidth >= 900 }"><body></body></html>`, "<meta>")).toBe(
      `<html x-data="{ wide: innerWidth >= 900 }"><head><meta></head><body></body></html>`,
    );
    expect(injectHead(`<head data-x='a > b'><title>t</title></head>`, "<meta>")).toBe(
      `<head data-x='a > b'><meta><title>t</title></head>`,
    );
  });

  test("a stylesheet is marked whole", () => {
    expect(
      markPageStyles(`<head><link onload="this.media = 1 > 0 ? 'all' : ''" rel="stylesheet" href="/a.css"></head>`),
    ).toBe(
      `<head><link data-spaka-page onload="this.media = 1 > 0 ? 'all' : ''" rel="stylesheet" href="/a.css"></head>`,
    );
  });

  test("a link preloaded is not marked for the stylesheet named in its handler", () => {
    const link = `<link rel="preload" as="style" href="/a.css" onload="this.rel='stylesheet'">`;
    expect(markPageStyles(`<head>${link}</head>`)).toBe(`<head>${link}</head>`);
  });

  test("the credits link is not added twice, whatever the marker's case", () => {
    const html = `<footer><p DATA-SPAKA-CREDITS>x</p></footer>`;
    expect(addCreditsLink(html)).toBe(html);
  });

  test("a stylesheet marked already is not marked again", () => {
    const link = `<link rel="stylesheet"data-spaka-page href="/a.css">`;
    expect(markPageStyles(`<head>${link}</head>`)).toBe(`<head>${link}</head>`);
  });

  test("the language, the icon and the credits link are read outside quoted values", () => {
    expect(pageLanguage(`<html x-data="{ open: () => true }" lang="fr-CA">`)).toBe("fr-CA");
    expect(pageLanguage(`<html data-x="x lang=de">`)).toBeUndefined();
    expect(linksIcon(`<link data-x="a > b" rel="icon" href="/i.svg">`)).toBe(true);
    expect(linksIcon(`<link title="x rel=icon" rel="stylesheet">`)).toBe(false);
    expect(linksIcon(`<link-x rel="icon"><link data-rel="icon" rel="stylesheet">`)).toBe(false);
    expect(addCreditsLink(`<body><a x-on:click="(e) => e" href="/credits">Credits</a></body>`)).not.toContain(
      "data-spaka-credits",
    );
  });
});
