// The fallbacks of a website's fonts at export (Q741). Each family the site's
// stylesheets declare with @font-face gets fallbacks of the same measures:
// local fonts of its kind (Arial, Helvetica Neue… for a sans-serif) resized
// so that a line takes the same room, as fontaine and next/font do. Their
// rules go into site.css; the head names them after their family and
// preloads the files of the heading's and the body's fonts.
import { fromBuffer } from "@capsizecss/unpack";
import type { SiteFonts } from "@spaka/runtime";
import { fallbackName } from "@spaka/runtime";
import { generateFontFace, getMetricsForFamily, resolveCategoryFallbacks } from "fontaine";

type FontFace = { family: string; src?: string; style: string; range?: string };

const unquote = (text: string) => text.trim().replace(/^(["'])(.*)\1$/, "$2");

/** The @font-face rules of a stylesheet: each one's family, first file, style and characters. */
export function fontFaces(css: string): FontFace[] {
  const faces: FontFace[] = [];
  for (const [, body] of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const read = (name: string) => new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`, "i").exec(body!)?.[1]?.trim();
    const family = read("font-family");
    if (!family) continue;
    const src = /url\(\s*(["']?)([^"')]+)\1\s*\)/i.exec(read("src") ?? "")?.[2];
    faces.push({
      family: unquote(family),
      ...(src ? { src } : {}),
      style: read("font-style") ?? "normal",
      ...(read("unicode-range") ? { range: read("unicode-range")!.replace(/\s+/g, "") } : {}),
    });
  }
  return faces;
}

/** The face a page's Latin text uses first in a style: the range that holds the basic Latin letters. */
const latin = (faces: FontFace[], style: string) =>
  faces.find((f) => f.style === style && (!f.range || /U\+0{1,4}-0*FF\b/i.test(f.range))) ??
  faces.find((f) => f.style === style);
const latinNormal = (faces: FontFace[]) => latin(faces, "normal");

/** The first family a theme variable names, as written in theme.css. */
const themeFamily = (theme: string | undefined, name: string) => {
  const value = new RegExp(`--theme-font-${name}\\s*:\\s*([^;]+)`).exec(theme ?? "")?.[1];
  return value ? unquote(value.split(",")[0]!) : undefined;
};

/**
 * The fallbacks' @font-face rules, and what the head needs to use them. A
 * family whose measures can't be read (neither known nor its file readable)
 * gets none.
 */
export async function fontFallbacks(
  styles: string,
  theme: string | undefined,
  readFile: (path: string) => Uint8Array | undefined,
): Promise<{ css: string; fonts: SiteFonts }> {
  const byFamily = new Map<string, FontFace[]>();
  for (const face of fontFaces(styles)) byFamily.set(face.family, [...(byFamily.get(face.family) ?? []), face]);
  let css = "";
  const fallbacks: string[] = [];
  const fileOf = (face: FontFace | undefined) =>
    face?.src && !/^[a-z]+:/i.test(face.src) ? readFile(face.src.replace(/^\//, "")) : undefined;
  for (const [family, faces] of byFamily) {
    const data = fileOf(latinNormal(faces));
    const metrics =
      (await getMetricsForFamily(family).catch(() => null)) ??
      (data ? await fromBuffer(Buffer.from(data)).catch(() => null) : null);
    if (!metrics) continue;
    // A family fontaine knows has a category (serif, sans-serif…); one read from its file falls back as a sans-serif.
    const category = "category" in metrics ? metrics.category : undefined;
    const locals = resolveCategoryFallbacks({
      fontFamily: family,
      fallbacks: {},
      metrics: category ? { category } : null,
    });
    // The last rule of a name wins where its local font exists: the first choice is written last, as fontaine does.
    // The italic, when its file can be read, gets its own: the local font slanted, resized to the italic's
    // measures, so that an italic word in a heading keeps its width when the real face arrives.
    const italicData = fileOf(latin(faces, "italic"));
    const italic = italicData ? await fromBuffer(Buffer.from(italicData)).catch(() => null) : null;
    for (const local of [...locals].reverse()) {
      const localMetrics = await getMetricsForFamily(local).catch(() => null);
      if (!localMetrics) continue;
      css += generateFontFace(metrics, { name: fallbackName(family), font: local, metrics: localMetrics });
      if (italic)
        css += generateFontFace(italic, { name: fallbackName(family), font: local, metrics: localMetrics }).replace(
          "{",
          "{\n  font-style: italic;",
        );
    }
    fallbacks.push(family);
  }
  const preload = [themeFamily(theme, "heading"), themeFamily(theme, "body")]
    .map((family) => family && byFamily.get(family) && latinNormal(byFamily.get(family)!)?.src)
    .filter((src): src is string => !!src && src.startsWith("/"));
  return { css, fonts: { fallbacks, preload: [...new Set(preload)] } };
}
