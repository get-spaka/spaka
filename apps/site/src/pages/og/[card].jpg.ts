// Each page's sharing picture (src/lib/share.ts), drawn when the site is
// built: satori lays the card out as SVG, with Inter, and sharp makes it a
// JPEG (a PNG of the gradients and the pictures weighs five times more).
// Spotlight's look (Q605): the night, the grid fading out, the violet beam
// from above; a template's card shows its home page.

import { getCollection } from "astro:content";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import type { APIRoute, GetStaticPaths } from "astro";
import satori from "satori";
import sharp from "sharp";
import { fill, LANGS, type Lang, pathIn, words } from "../../i18n";
import { posts } from "../../lib/blog";
import { SHARE_HEIGHT, SHARE_WIDTH, type ShareCard, shareName } from "../../lib/share";
import { templates } from "../../lib/templates";

/** Every page's card, in both languages: the help's guides among them. */
async function shareCards(): Promise<ShareCard[]> {
  const cards: ShareCard[] = [];
  const all = await templates();
  const guides = await getCollection("docs");
  const legal = await getCollection("legal");
  for (const lang of LANGS) {
    const w = words(lang);
    const at = (path: string) => pathIn(lang, path);
    cards.push(
      {
        path: at("/"),
        lang,
        eyebrow: "spaka.app",
        title: [w["hero.title1"], w["hero.title2"], w["hero.title3"]].join("\n"),
      },
      {
        path: at("/download/"),
        lang,
        eyebrow: w["nav.download"],
        title: w["downloadPage.title"],
        lead: w["downloadPage.lead"],
      },
      {
        path: at("/templates/"),
        lang,
        eyebrow: w["nav.templates"],
        title: fill(w["templates.title"], { count: all.length }),
        lead: w["templates.lead"],
      },
      ...all.map((t) => ({
        path: at(`/templates/${t.id}/`),
        lang,
        eyebrow: "Template",
        title: t.name,
        lead: t.description,
        template: t.id,
      })),
      { path: at("/blog/"), lang, eyebrow: "Spaka", title: w["blog.title"], lead: w["blog.lead"] },
      ...(await posts(lang)).map((post) => ({
        path: at(`/blog/${post.slug}/`),
        lang,
        eyebrow: w["nav.blog"],
        title: post.data.title,
        lead: post.data.description,
      })),
      { path: at("/changelog/"), lang, eyebrow: "Spaka", title: w["changelog.title"], lead: w["changelog.lead"] },
      ...legal
        .filter((entry) => entry.id.startsWith(`${lang}/`))
        .map((entry) => ({
          path: at(`/${entry.id.slice(3)}/`),
          lang,
          eyebrow: "Spaka",
          title: entry.data.title,
          lead: entry.data.description,
        })),
    );
  }
  // The help's guides: "docs/install" is /docs/install/, "fr/docs/install" /fr/docs/install/.
  for (const guide of guides) {
    const lang: Lang = guide.id.startsWith("fr/") ? "fr" : "en";
    cards.push({
      path: `/${guide.id}/`,
      lang,
      eyebrow: words(lang)["nav.help"],
      title: guide.data.title,
      lead: guide.data.description,
    });
  }
  return cards;
}

export const getStaticPaths = (async () =>
  (await shareCards()).map((card) => ({
    params: { card: shareName(card.path) },
    props: { card },
  }))) satisfies GetStaticPaths;

const require = createRequire(import.meta.url);
const inter = (weight: number) =>
  readFileSync(require.resolve(`@fontsource/inter/files/inter-latin-${weight}-normal.woff`));
const FONTS = [
  { name: "Inter", data: inter(400), weight: 400 as const, style: "normal" as const },
  { name: "Inter", data: inter(600), weight: 600 as const, style: "normal" as const },
];

const ROOT = resolve(process.cwd());
const ICON = `data:image/svg+xml;base64,${readFileSync(resolve(ROOT, "src/assets/spaka.svg")).toString("base64")}`;
// The grid of the first screen, fading out from the top.
const GRID = `data:image/svg+xml;base64,${Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_WIDTH}" height="${SHARE_HEIGHT}">
    <defs>
      <pattern id="g" width="56" height="56" patternUnits="userSpaceOnUse"><path d="M56 0H0V56" fill="none" stroke="#ffffff" stroke-opacity="0.06"/></pattern>
      <radialGradient id="f" cx="50%" cy="0%" r="85%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <mask id="m"><rect width="100%" height="100%" fill="url(#f)"/></mask>
    </defs>
    <rect width="100%" height="100%" fill="url(#g)" mask="url(#m)"/>
  </svg>`,
).toString("base64")}`;

const COLORS = {
  night: "#050507",
  snow: "#f4f3f8",
  mist: "#a6a4b3",
  dusk: "#7a7889",
  glow: "#a9a6ff",
  soft: "#c7c5ff",
  edge: "#2a2838",
};

/** A text cut at a word before `max` characters, with an ellipsis. */
function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, text.lastIndexOf(" ", max - 1)).replace(/[,;:.]$/, "")}…`;
}

type Node = { type: string; props: Record<string, unknown> & { style?: Record<string, unknown>; children?: unknown } };
const h = (
  type: string,
  style: Record<string, unknown>,
  children?: unknown,
  props: Record<string, unknown> = {},
): Node => ({
  type,
  props: { ...props, style, children },
});

/** A template's home page, as a JPEG satori can embed. */
async function homePicture(id: string): Promise<string | undefined> {
  const file = resolve(ROOT, `../desktop/templates/${id}/pictures/pages/home-desktop.webp`);
  try {
    const jpeg = await sharp(file)
      .resize({ width: 1040, height: 1040, fit: "cover", position: "top" })
      .jpeg({ quality: 82 })
      .toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch {
    return undefined;
  }
}

async function draw(card: ShareCard): Promise<Buffer> {
  const picture = card.template ? await homePicture(card.template) : undefined;
  const home = card.path === "/" || card.path === "/fr/";
  const lines = card.title.split("\n");
  // The home's promise keeps each of its lines on one line: at 72 px a line holds
  // about 30 characters, so a longer one draws the whole promise smaller (Q785).
  const longest = Math.max(...lines.map((line) => line.length));
  const titleSize = home ? (longest > 28 ? 60 : 72) : picture ? 64 : card.title.length > 48 ? 60 : 72;
  const text = h(
    "div",
    { display: "flex", flexDirection: "column", width: picture ? 560 : 980, gap: 22 },
    [
      h("div", { fontSize: 22, letterSpacing: 3, textTransform: "uppercase", color: COLORS.glow }, card.eyebrow),
      h(
        "div",
        {
          display: "flex",
          flexDirection: "column",
          fontSize: titleSize,
          fontWeight: 600,
          letterSpacing: -2.4,
          lineHeight: 1.06,
          color: COLORS.snow,
        },
        lines.map((line, i) =>
          h("div", { color: home && i === lines.length - 1 ? COLORS.soft : COLORS.snow }, cut(line, 90)),
        ),
      ),
      card.lead
        ? h("div", { fontSize: 26, lineHeight: 1.45, color: COLORS.mist }, cut(card.lead, picture ? 120 : 150))
        : null,
    ].filter(Boolean),
  );
  const tree = h(
    "div",
    {
      width: SHARE_WIDTH,
      height: SHARE_HEIGHT,
      display: "flex",
      position: "relative",
      backgroundColor: COLORS.night,
      fontFamily: "Inter",
    },
    [
      h("img", { position: "absolute", left: 0, top: 0, width: SHARE_WIDTH, height: SHARE_HEIGHT }, undefined, {
        src: GRID,
      }),
      h("div", {
        position: "absolute",
        left: 0,
        top: 0,
        width: SHARE_WIDTH,
        height: SHARE_HEIGHT,
        backgroundImage:
          "radial-gradient(ellipse 55% 75% at 50% 0%, rgba(138,135,240,0.42), rgba(110,108,192,0.12) 55%, rgba(5,5,7,0) 80%)",
      }),
      picture
        ? h(
            "div",
            {
              position: "absolute",
              left: 680,
              top: 150,
              width: 620,
              height: 620,
              display: "flex",
              borderRadius: 18,
              border: `1px solid ${COLORS.edge}`,
              overflow: "hidden",
              boxShadow: "0 0 80px rgba(138,135,240,0.35)",
            },
            h("img", { width: 620, height: 620, objectFit: "cover", objectPosition: "top" }, undefined, {
              src: picture,
            }),
          )
        : null,
      h(
        "div",
        {
          position: "absolute",
          left: 0,
          top: 0,
          width: SHARE_WIDTH,
          height: SHARE_HEIGHT,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
        },
        [
          h("div", { display: "flex", alignItems: "center", gap: 16 }, [
            h("img", { width: 44, height: 44, borderRadius: 10 }, undefined, { src: ICON }),
            h("div", { fontSize: 32, fontWeight: 600, letterSpacing: -0.8, color: COLORS.snow }, "Spaka"),
          ]),
          text,
          h(
            "div",
            { fontSize: 22, color: COLORS.dusk },
            `spaka.app${card.path === "/" ? "" : card.path.replace(/\/$/, "")}`,
          ),
        ],
      ),
    ].filter(Boolean),
  );
  // satori's element type is React's; the tree above is the same shape, without React.
  const svg = await satori(tree as unknown as Parameters<typeof satori>[0], {
    width: SHARE_WIDTH,
    height: SHARE_HEIGHT,
    fonts: FONTS,
  });
  return sharp(Buffer.from(svg)).jpeg({ quality: 88, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer();
}

export const GET: APIRoute = async ({ props }) => {
  const jpeg = await draw((props as { card: ShareCard }).card);
  return new Response(new Uint8Array(jpeg), { headers: { "Content-Type": "image/jpeg" } });
};
