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

/** A text with its {names} replaced: fill("Version {version}", { version: "0.2.0" }). */
export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (all, name: string) => (name in values ? String(values[name]) : all));
}

/**
 * A text as HTML, its app labels in bold as VOICE.md writes them: "Click **Publish**"
 * gives "Click <strong>Publish</strong>". The rest is escaped.
 */
export function labels(text: string): string {
  const escaped = text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  return escaped.replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold text-snow">$1</strong>');
}

/** A day as the language writes it: "December 10, 2026", « 10 décembre 2026 ». */
export function day(lang: Lang, date: string | Date): string {
  const d = typeof date === "string" ? new Date(`${date}T12:00:00Z`) : date;
  return d.toLocaleDateString(lang === "en" ? "en-US" : "fr-FR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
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
