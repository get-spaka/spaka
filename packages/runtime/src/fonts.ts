// A website's fonts once published (Q741): each family the site declares gets
// a fallback of the same measures, a local font resized to take the room the
// real one will, so that the text doesn't move when it arrives. The export
// writes the fallbacks' @font-face rules in site.css and names them here; the
// head puts each name right after its family in the theme, and preloads the
// files of the heading's and the body's fonts.

import { NAME_END, TAG_REST } from "./tags.ts";

/** What the export found about the site's fonts. */
export type SiteFonts = {
  /** The families given a fallback, as the site names them: "Sofia Sans" has "Sofia Sans fallback". */
  fallbacks: string[];
  /** The font files the first screen needs, by address. */
  preload: string[];
  /** The heading font's Latin italic file, preloaded by a page whose first heading holds an italic word (Q754). */
  italic?: string;
};

/** The fallback's name for a family, as fontaine names it. */
export const fallbackName = (family: string) => `${family} fallback`;

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The CSS with each family's fallback named right after it, wherever a list of
 * families names it: font-family declarations and the theme's --theme-font-*
 * variables. @font-face rules keep their one family.
 */
export function withFallbackFamilies(css: string, families: string[]): string {
  if (!families.length) return css;
  const names = families.map(literal).join("|");
  // A family as a list's item: after a colon or a comma, before a comma, a semicolon, a brace or !important.
  const item = new RegExp(`([:,]\\s*)(["']?)(${names})\\2(?=\\s*(?:[,;}]|!|$))`, "g");
  return css
    .split(/(@font-face\s*\{[^}]*\})/)
    .map((part, i) =>
      i % 2
        ? part
        : part.replace(item, (_all, before, quote, family) => {
            const next = `"${fallbackName(family)}"`;
            return `${before}${quote}${family}${quote}, ${next}`;
          }),
    )
    .join("");
}

const HEADING = new RegExp(`<h1${NAME_END}${TAG_REST}>([\\s\\S]*?)<\\/h1>`, "i");

/** Whether a page's first heading holds an italic word: <h1>Five rooms around a <em>courtyard</em></h1>. */
const italicHeading = (page: string) => /<(?:em|i)\b/i.test(HEADING.exec(page)?.[1] ?? "");

/**
 * The preload tags of the font files a page's first screen needs: the heading's and the body's,
 * and the heading's italic when the page's first heading holds an italic word, which would
 * otherwise arrive late and break the heading on other lines (Q754).
 */
export function fontPreloads(fonts: SiteFonts | undefined, page?: string): string {
  const italic = fonts?.italic && page !== undefined && italicHeading(page) ? [fonts.italic] : [];
  return [...(fonts?.preload ?? []), ...italic]
    .map(
      (href) =>
        `<link rel="preload" href="${href}" as="font"${/\.woff2$/i.test(href) ? ' type="font/woff2"' : ""} crossorigin>`,
    )
    .join("");
}
