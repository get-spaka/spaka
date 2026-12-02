// The pictures of each template's pages, from the templates' submodule
// (pictures/pages/<page>-desktop.webp, -phone.webp, made by template:shoot),
// copied into the site as they are: every page on a computer, the home page
// alone on a phone (the phones' pictures, much taller, weigh twice as much).

const files = import.meta.glob<string>(
  [
    "../../../desktop/templates/*/pictures/pages/*-desktop.webp",
    "../../../desktop/templates/*/pictures/pages/home-phone.webp",
  ],
  { eager: true, query: "?url", import: "default" },
);

import { resolve } from "node:path";
import sharp from "sharp";

/** A picture's address and its size, which the page gives so that nothing moves as it arrives. */
export type Sized = { url: string; width: number; height: number };
export type PagePicture = { page: string; desktop: Sized; phone?: Sized };

/** A picture of the submodule, its key in the glob below, with its size. */
async function sizedPicture(key: string, url: string): Promise<Sized> {
  const { width = 0, height = 0 } = await sharp(resolve("src/lib", key)).metadata();
  return { url, width, height };
}

/** A template's pages pictured, home first, then by name, with their sizes. */
export async function pagePictures(id: string): Promise<PagePicture[]> {
  const pages = new Map<string, { page: string; desktop?: Sized; phone?: Sized }>();
  for (const [key, url] of Object.entries(files)) {
    const m = /\/templates\/([^/]+)\/pictures\/pages\/(.+)-(desktop|phone)\.webp$/.exec(key);
    if (!m || m[1] !== id) continue;
    const page = pages.get(m[2]!) ?? { page: m[2]! };
    page[m[3] as "desktop" | "phone"] = await sizedPicture(key, url);
    pages.set(m[2]!, page);
  }
  return [...pages.values()]
    .filter((p): p is PagePicture => Boolean(p.desktop))
    .sort((a, b) => (a.page === "home" ? -1 : b.page === "home" ? 1 : a.page.localeCompare(b.page)));
}
