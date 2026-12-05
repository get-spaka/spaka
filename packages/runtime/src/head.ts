// What the runtime puts into the <head> of every page of the preview: the
// libraries a project is written for (ADR 0004, ADR 0006) and its theme.
// Projects never load them themselves.
import { fontPreloads, type SiteFonts, withFallbackFamilies } from "./fonts.ts";
import { linksIcon } from "./icon.ts";
import { LAYER_ORDER } from "./layers.ts";
import { modeScript } from "./modes.ts";
import { NO_ASSETS, type SiteAssets, STILL_CSS, scriptTags } from "./scripts.ts";
import type { Kit } from "./site-package.ts";
import { bridgeCss, hasLightAndDark, tailwindTheme, themeStyle } from "./theme.ts";

/**
 * The libraries the preview serves, by file name, with the package file each
 * comes from. daisyui.css is served with its components in the daisyui layer
 * (daisyuiBelowComponents), as in an export. basecoat.css is not a package's
 * file: the preview compiles it once from Basecoat's sources (ADR 0022).
 */
export const VENDOR = {
  "daisyui.css": { module: "daisyui/daisyui.css", type: "text/css" },
  "tailwind.js": { module: "@tailwindcss/browser", type: "text/javascript" },
  "htmx.js": { module: "htmx.org/dist/htmx.js", type: "text/javascript" },
  "basecoat.js": { module: "basecoat-css/all.min", type: "text/javascript" },
} as const;

/** The compiled stylesheet of Basecoat's components the preview serves for an app (ADR 0022). */
export const BASECOAT_CSS = "basecoat.css";

/** The stylesheet of a website's kit, among the preview's libraries. */
function kitStylesheet(kit: Kit): string {
  return kit === "basecoat" ? BASECOAT_CSS : "daisyui.css";
}

/**
 * The preview's head. Tailwind is compiled in the page by its browser build,
 * so a class the agent has just written is styled at once; an export compiles
 * the stylesheet instead. Every element carries data-spaka-runtime, so that the
 * preview tells them apart from the page's own.
 */
export function previewHead({
  vendorBase,
  theme,
  assets = NO_ASSETS,
  styles = "",
  kit = "daisyui",
}: {
  vendorBase: string;
  theme: string;
  /** The website's kit (Q715): daisyUI's components, or Basecoat's for an app (ADR 0022). */
  kit?: Kit;
  /** The site's scripts (ADR 0011); its modules start only in visitor mode. */
  assets?: SiteAssets;
  /** The site's stylesheets, styles/*.css, compiled in the page with Tailwind's. */
  styles?: string;
}): string {
  const base = vendorBase.replace(/\/$/, "");
  return [
    `<meta charset="utf-8" data-spaka-runtime>`,
    `<meta name="viewport" content="width=device-width, initial-scale=1" data-spaka-runtime>`,
    `<style id="spaka-layers" data-spaka-runtime>${LAYER_ORDER}</style>`,
    `<link rel="stylesheet" href="${base}/${kitStylesheet(kit)}" data-spaka-runtime>`,
    `<style id="spaka-theme" data-spaka-runtime>${themeStyle(theme)}</style>`,
    // Always there in the preview, since the Theme tab can turn a site to Light & dark without a reload (ADR 0017).
    modeScript(" data-spaka-runtime"),
    `<style id="spaka-bridge" data-spaka-runtime>${bridgeCss(kit)}</style>`,
    `<style id="spaka-still" data-spaka-runtime>${STILL_CSS}</style>`,
    `<style id="spaka-styles" type="text/tailwindcss" data-spaka-runtime>${tailwindStyle(styles, kit)}</style>`,
    `<script src="${base}/tailwind.js" data-spaka-runtime></script>`,
    `<script src="${base}/htmx.js" data-spaka-runtime></script>`,
    // Basecoat's script sets up its components (dropdown, tabs, select…) on what enters the page and tears down what leaves it.
    kit === "basecoat" ? `<script src="${base}/basecoat.js" defer data-spaka-runtime></script>` : "",
    ...scriptTags(assets, `${base}/${START_SCRIPT}`, { wait: true }),
  ].join("");
}

/** What the preview's Tailwind compiles beside the classes: the theme's names for the kit, then the site's stylesheets. */
export function tailwindStyle(styles: string, kit: Kit = "daisyui"): string {
  const theme = kit === "basecoat" ? `${tailwindTheme(kit)}\n${BASECOAT_PREVIEW_BASE}` : tailwindTheme(kit);
  return styles ? `${theme}\n${styles}` : theme;
}

/**
 * Basecoat's base colors, given again after the preview's Tailwind: its
 * preflight comes after basecoat.css in the page, and in the same layer would
 * draw every border in the text's color (an export compiles both at once).
 */
const BASECOAT_PREVIEW_BASE = `@layer base {
  *, ::after, ::before, ::backdrop, ::file-selector-button {
    border-color: var(--color-border);
    outline-color: color-mix(in oklab, var(--color-ring) 50%, transparent);
  }
}`;

/** Spaka's start script (ADR 0011), served beside the libraries in the preview, in assets/ once exported. */
export const START_SCRIPT = "spaka-start.js";

/** Where an export puts the site's own assets: the compiled stylesheet and htmx. */
export const ASSETS = "assets";

/** Basecoat's script, among an app's assets once exported (ADR 0022). */
export const BASECOAT_JS = "basecoat.js";

/** Whether a page uses htmx: an hx- attribute anywhere in it (Q744). */
export const usesHtmx = (html: string) => /\s(?:data-)?hx-[\w:-]+\s*=/i.test(html);

/**
 * The head of every page of an exported or published site: its theme, written
 * in the page (Q743), its compiled stylesheet, htmx when the page uses it
 * (Q744), its icon when the page links none (Q746), its scripts. A site with
 * Light & dark gets the mode script after its theme, which it reads (ADR 0017).
 * Without the page, htmx is always there.
 */
export function exportHead(
  theme: string | undefined,
  assets: SiteAssets = NO_ASSETS,
  kit: Kit = "daisyui",
  { page, icon, fonts }: { page?: string; icon?: string; fonts?: SiteFonts } = {},
): string {
  return [
    `<meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1">`,
    // The first screen's fonts asked for at once, their fallbacks named in the theme (Q741).
    fontPreloads(fonts, page),
    theme !== undefined ? `<style>${withFallbackFamilies(themeStyle(theme), fonts?.fallbacks ?? [])}</style>` : "",
    hasLightAndDark(theme) ? modeScript() : "",
    `<link rel="stylesheet" href="/${ASSETS}/site.css">`,
    page === undefined || usesHtmx(page) ? `<script src="/${ASSETS}/htmx.js" defer></script>` : "",
    kit === "basecoat" ? `<script src="/${ASSETS}/${BASECOAT_JS}" defer></script>` : "",
    icon && !(page && linksIcon(page)) ? `<link rel="icon" href="${icon}">` : "",
    ...scriptTags(assets, `/${ASSETS}/${START_SCRIPT}`, { wait: false }),
  ].join("");
}
