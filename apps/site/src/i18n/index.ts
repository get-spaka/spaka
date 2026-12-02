import { en, type Words } from "./en";
import { fr } from "./fr";

// The site's two languages (Q596): English at the root, French under /fr/.

export type Lang = "en" | "fr";

export const LANGS: readonly Lang[] = ["en", "fr"];

const WORDS: Record<Lang, Words> = { en, fr };

/** A language's words. */
export function words(lang: Lang): Words {
  return WORDS[lang];
}

/** The other language than `lang`. */
export function other(lang: Lang): Lang {
  return lang === "en" ? "fr" : "en";
}

/** A page's path without its language: "/fr/templates/" → "/templates/", "/fr" → "/". */
export function bare(path: string): string {
  const french = /^\/fr(\/.*)?$/.exec(path);
  return french ? (french[1] ?? "/") : path;
}

/** The same page's path in `lang`: "/templates/" in French is "/fr/templates/". */
export function pathIn(lang: Lang, path: string): string {
  const page = bare(path);
  if (lang === "en") return page;
  return page === "/" ? "/fr/" : `/fr${page}`;
}

/**
 * The language a reader's browser prefers of the two, from `navigator.languages`:
 * the first of its languages that is English or French, if any.
 */
export function preferred(languages: readonly string[]): Lang | undefined {
  for (const tag of languages) {
    const lang = tag.toLowerCase().split("-")[0];
    if (lang === "en" || lang === "fr") return lang;
  }
  return undefined;
}
