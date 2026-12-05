import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { fontFaces, fontFallbacks } from "./fonts.ts";

const fonts = join(import.meta.dirname, "../../../apps/desktop/fonts");
const LATIN = "U+0000-00FF, U+0131, U+0152-0153";
const styles = `/* The site's fonts. */
@font-face { font-family: "Fraunces"; src: url("/fonts/fraunces-ext.woff2") format("woff2"); font-style: normal; unicode-range: U+0100-02BA; }
@font-face { font-family: "Fraunces"; src: url("/fonts/fraunces.woff2") format("woff2"); font-style: normal; unicode-range: ${LATIN}; }
@font-face { font-family: "Fraunces"; src: url("/fonts/fraunces-italic.woff2") format("woff2"); font-style: italic; }
@font-face { font-family: 'House Sans'; src: url(/fonts/house.woff2) format("woff2"); }
@font-face { font-family: "Gone"; src: url(/fonts/gone.woff2); }`;
const theme = `:root { --theme-font-heading: "Fraunces", Georgia, serif; --theme-font-body: "House Sans", system-ui, sans-serif; }`;
const read = (path: string) =>
  ({
    "fonts/fraunces.woff2": readFileSync(join(fonts, "fraunces/normal.woff2")),
    "fonts/fraunces-italic.woff2": readFileSync(join(fonts, "fraunces/italic.woff2")),
    // A family fontaine doesn't know: its measures read from its file.
    "fonts/house.woff2": readFileSync(join(fonts, "inter/normal.woff2")),
  })[path];

describe("the fallbacks of a website's fonts (Q741)", () => {
  test("each @font-face read: family, first file, style, characters", () => {
    expect(fontFaces(styles)[1]).toEqual({
      family: "Fraunces",
      src: "/fonts/fraunces.woff2",
      style: "normal",
      range: "U+0000-00FF,U+0131,U+0152-0153",
    });
    expect(fontFaces(styles)[3]).toEqual({ family: "House Sans", src: "/fonts/house.woff2", style: "normal" });
  });

  test("a resized local font for each family, of its kind; the heading's and body's Latin files preloaded", async () => {
    const { css, fonts } = await fontFallbacks(styles, theme, read);
    expect(fonts.fallbacks).toEqual(["Fraunces", "House Sans"]);
    expect(fonts.preload).toEqual(["/fonts/fraunces.woff2", "/fonts/house.woff2"]);
    // Fraunces is a serif: Times New Roman's kind; House Sans, read from its file, a sans-serif.
    const fraunces = css.split("@font-face").filter((f) => f.includes('"Fraunces fallback"'));
    expect(fraunces.some((f) => f.includes("Times New Roman"))).toBe(true);
    const house = css.split("@font-face").filter((f) => f.includes('"House Sans fallback"'));
    expect(house.some((f) => f.includes('local("Arial")'))).toBe(true);
    for (const face of [...fraunces, ...house]) {
      expect(face).toMatch(/size-adjust: \d+(\.\d+)?%/);
      expect(face).toMatch(/ascent-override: \d+(\.\d+)?%/);
    }
    // The italic gets its own, measured on its file: an italic word in a heading keeps its width (Linen).
    const italic = fraunces.filter((f) => f.includes("font-style: italic"));
    const upright = fraunces.filter((f) => !f.includes("font-style: italic"));
    expect(italic.length).toBe(upright.length);
    const adjust = (face: string) => /size-adjust: ([\d.]+)%/.exec(face)![1];
    expect(adjust(italic.find((f) => f.includes("Times New Roman"))!)).not.toBe(
      adjust(upright.find((f) => f.includes("Times New Roman"))!),
    );
    expect(house.some((f) => f.includes("font-style: italic"))).toBe(false);
    // A family whose measures can't be read has none.
    expect(css).not.toContain("Gone fallback");
  });
});
