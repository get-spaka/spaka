import { describe, expect, test } from "vitest";
import { fontPreloads, withFallbackFamilies } from "./fonts.ts";
import { exportHead } from "./head.ts";

describe("a website's fonts once published (Q741)", () => {
  test("each family's fallback named right after it, in the theme and the rules, never in @font-face", () => {
    const css = `@font-face { font-family: "Sofia Sans"; src: url(/fonts/a.woff2); }
:root { --theme-font-body: "Sofia Sans", "Avenir Next", sans-serif; --theme-font-heading: Fraunces, serif; }
h1 { font-family: var(--theme-font-heading); }
.mono { font-family: 'Sofia Sans' !important; }
.other { font-family: "Sofia Sans Condensed", sans-serif; }`;
    const out = withFallbackFamilies(css, ["Sofia Sans", "Fraunces"]);
    expect(out).toContain('@font-face { font-family: "Sofia Sans"; src');
    expect(out).toContain('--theme-font-body: "Sofia Sans", "Sofia Sans fallback", "Avenir Next", sans-serif;');
    expect(out).toContain('--theme-font-heading: Fraunces, "Fraunces fallback", serif;');
    expect(out).toContain(`font-family: 'Sofia Sans', "Sofia Sans fallback" !important;`);
    // Another family whose name begins the same stays as it is.
    expect(out).toContain('.other { font-family: "Sofia Sans Condensed", sans-serif; }');
    expect(withFallbackFamilies(css, [])).toBe(css);
  });

  test("the first screen's fonts preloaded, before the theme", () => {
    expect(fontPreloads({ fallbacks: [], preload: ["/fonts/a.woff2"] })).toBe(
      '<link rel="preload" href="/fonts/a.woff2" as="font" type="font/woff2" crossorigin>',
    );
    const head = exportHead(':root { --theme-font-body: "Sofia Sans", sans-serif; }', undefined, undefined, {
      fonts: { fallbacks: ["Sofia Sans"], preload: ["/fonts/a.woff2"] },
    });
    expect(head.indexOf('rel="preload"')).toBeLessThan(head.indexOf("<style>"));
    expect(head).toContain('"Sofia Sans", "Sofia Sans fallback", sans-serif');
  });

  test("the heading's italic preloaded by a page whose first heading holds an italic word (Q750)", () => {
    const fonts = { fallbacks: [], preload: ["/fonts/fraunces.woff2"], italic: "/fonts/fraunces-italic.woff2" };
    const italic = '<link rel="preload" href="/fonts/fraunces-italic.woff2"';
    const head = (page: string) => exportHead(undefined, undefined, undefined, { page, fonts });
    expect(head('<h1 class="t">Five rooms around a <em>courtyard</em></h1>')).toContain(italic);
    expect(head("<h1>A <i>quiet</i> house</h1>")).toContain(italic);
    expect(head("<h1>Five rooms</h1><h2>An <em>old</em> town</h2>")).not.toContain(italic);
    expect(head("<header><h1><img src=a.png alt=Logo></h1></header>")).not.toContain(italic);
    expect(head("<h1>Five rooms</h1>")).toContain("/fonts/fraunces.woff2");
  });
});
