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

export type PagePicture = { page: string; desktop: string; phone?: string };

/** A template's pages pictured, home first, then by name. */
export function pagePictures(id: string): PagePicture[] {
  const pages = new Map<string, PagePicture>();
  for (const [path, url] of Object.entries(files)) {
    const m = /\/templates\/([^/]+)\/pictures\/pages\/(.+)-(desktop|phone)\.webp$/.exec(path);
    if (!m || m[1] !== id) continue;
    const page = pages.get(m[2]!) ?? { page: m[2]!, desktop: "" };
    if (m[3] === "desktop") page.desktop = url;
    else page.phone = url;
    pages.set(m[2]!, page);
  }
  return [...pages.values()]
    .filter((p) => p.desktop)
    .sort((a, b) => (a.page === "home" ? -1 : b.page === "home" ? 1 : a.page.localeCompare(b.page)));
}
