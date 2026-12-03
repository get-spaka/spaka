// The sharing picture of each page (the plan's slice 9): a 1200 × 630 card
// made when the site is built, at /og/<name>.jpg, that a link to the page shows
// when it is shared. src/pages/og/[card].jpg.ts lists and draws the cards; the
// layout and the help's route middleware point each page to its own.

import type { Lang } from "../i18n";

export const SHARE_WIDTH = 1200;
export const SHARE_HEIGHT = 630;

export type ShareCard = {
  /** The page's path: "/", "/fr/templates/spindle/". */
  path: string;
  lang: Lang;
  /** The small line above the title: the section. */
  eyebrow: string;
  title: string;
  /** A line or two under the title. */
  lead?: string;
  /** A template's id, whose home page is pictured on the card. */
  template?: string;
};

/** A page's card's name: "/" is "home", "/fr/" "fr-home", "/fr/templates/spindle/" "fr-templates-spindle". */
export function shareName(path: string): string {
  const french = /^\/fr(\/|$)/.test(path);
  const page = (french ? path.slice(3) : path).replace(/^\/+|\/+$/g, "").replaceAll("/", "-") || "home";
  return french ? `fr-${page}` : page;
}

/** A page's card's address on the site. */
export function shareImage(path: string): string {
  return `/og/${shareName(path)}.jpg`;
}
