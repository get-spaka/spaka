// The theme: about twenty core values every project defines in theme.css
// (ADR 0006), and the bridge that points daisyUI's and Tailwind's names at
// them, so that `btn-primary`, `bg-base-200` or `font-heading` follow the theme.
import { DARK_VARIANT, MODE_ATTRIBUTE, MODES_PROPERTY } from "./modes.ts";
import type { Kit } from "./site-package.ts";

/** daisyUI variable, theme variable, fallback used before theme.css exists. */
export const THEME_MAP: readonly (readonly [daisy: string, theme: string, fallback: string])[] = [
  ["--color-base-100", "--theme-color-surface", "#ffffff"],
  ["--color-base-200", "--theme-color-surface-alt", "#f4f4f5"],
  ["--color-base-300", "--theme-color-border", "#e4e4e7"],
  ["--color-base-content", "--theme-color-text", "#18181b"],
  ["--color-primary", "--theme-color-primary", "#4f46e5"],
  ["--color-primary-content", "--theme-color-primary-content", "#ffffff"],
  ["--color-secondary", "--theme-color-secondary", "#db2777"],
  ["--color-secondary-content", "--theme-color-secondary-content", "#ffffff"],
  ["--color-accent", "--theme-color-accent", "#0d9488"],
  ["--color-accent-content", "--theme-color-accent-content", "#ffffff"],
  ["--color-neutral", "--theme-color-neutral", "#27272a"],
  ["--color-neutral-content", "--theme-color-neutral-content", "#fafafa"],
  ["--radius-box", "--theme-radius", "0.75rem"],
];

/**
 * The theme's style values beside its colors (Q225-Q228): the corners of
 * buttons and fields (square 0rem, like the rest, or a 9999px pill), relief
 * (0 flat, 1 raised), density (the base size of buttons and fields, 0.25rem
 * normal) and the width of borders. Absent, a site looks as it did before.
 */
export const STYLE_MAP: readonly (readonly [daisy: string, theme: string, fallback: string])[] = [
  ["--radius-field", "--theme-radius-field", "calc(var(--radius-box) * 0.5)"],
  ["--depth", "--theme-depth", "1"],
  ["--size-field", "--theme-size", "0.25rem"],
  ["--size-selector", "--theme-size", "0.25rem"],
  ["--border", "--theme-border", "1px"],
];

/**
 * The status colors (info, success, warning, error), derived from the
 * theme's background (Q225): a fixed hue each, their lightness following the
 * background's so that they belong to it and read on it, and their text
 * black or white, whichever reads on them. Relative colors, computed by the
 * browser: a palette changed in the Theme tab carries them along.
 */
export const STATUS_TONES: readonly {
  name: string;
  /** Its lightness, `from - by` times the background's. */
  from: number;
  by: number;
  chroma: number;
  hue: number;
}[] = [
  { name: "info", from: 0.76, by: 0.23, chroma: 0.14, hue: 245 },
  { name: "success", from: 0.76, by: 0.23, chroma: 0.14, hue: 150 },
  { name: "warning", from: 0.85, by: 0.08, chroma: 0.16, hue: 75 },
  { name: "error", from: 0.76, by: 0.23, chroma: 0.18, hue: 27 },
];
/** A status color's text is near white below this lightness, near black above. */
export const STATUS_TEXT_AT = 0.66;
const SURFACE = "var(--theme-color-surface, #ffffff)";
export const STATUS_COLORS: readonly (readonly [name: string, value: string])[] = STATUS_TONES.flatMap(
  ({ name, from, by, chroma, hue }) => [
    [`--color-${name}`, `oklch(from ${SURFACE} calc(${from} - ${by} * l) ${chroma} ${hue})`],
    [
      `--color-${name}-content`,
      `oklch(from var(--color-${name}) clamp(0.2, (${STATUS_TEXT_AT} - l) * 1000, 0.99) 0.02 h)`,
    ],
  ],
);

/** The core variables a theme.css defines. */
export const THEME_VARIABLES = [
  ...THEME_MAP.map(([, theme]) => theme),
  "--theme-radius-field",
  "--theme-depth",
  "--theme-size",
  "--theme-border",
  "--theme-font-heading",
  "--theme-font-body",
] as const;

const FONT_FALLBACK = 'ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji"';

/** Plain CSS: daisyUI's variables pointed at the theme's, and the fonts. */
export const BRIDGE_CSS = `/* daisyUI's variables pointed at the theme's */
:root {
${[...THEME_MAP, ...STYLE_MAP].map(([d, t, f]) => `  ${d}: var(${t}, ${f});`).join("\n")}
  --radius-selector: calc(var(--radius-box) * 0.5);
${STATUS_COLORS.map(([d, v]) => `  ${d}: ${v};`).join("\n")}
}
body { font-family: var(--theme-font-body, ${FONT_FALLBACK}); background-color: var(--color-base-100); color: var(--color-base-content); }
h1, h2, h3, h4 { font-family: var(--theme-font-heading, var(--theme-font-body, ${FONT_FALLBACK})); }
`;

/**
 * An image the maker zoomed (Q547) is scaled past its frame and cut back to
 * it for the eye, but a page still counts it whole and would scroll sideways
 * to it: what contains it cuts what goes past. In the base layer, so that a
 * class of the template's still has the last word. Not the page's body, whose
 * overflow is the window's: an image right in it is not cut. \`data-spaka-zoomed\`
 * marks the image while the maker is setting it in the preview.
 */
export const ZOOMED_IMAGE = `@layer base {
  :where(:not(html, body):has(> img[class*="[transform:scale("], > img[data-spaka-zoomed])) { overflow: clip; }
}`;

/** Tailwind's `@theme`: the same names as utilities (bg-primary, rounded-box, font-heading…). */
export const TAILWIND_THEME = `@theme inline {
${THEME_MAP.map(([d, t, f]) => `  ${d}: var(${t}, ${f});`).join("\n")}
  --radius-field: var(--theme-radius-field, calc(var(--theme-radius, 0.75rem) * 0.5));
  --radius-selector: calc(var(--theme-radius, 0.75rem) * 0.5);
${STATUS_COLORS.map(([d, v]) => `  ${d}: ${v};`).join("\n")}
  --font-heading: var(--theme-font-heading, ${FONT_FALLBACK});
  --font-body: var(--theme-font-body, ${FONT_FALLBACK});
}
${DARK_VARIANT}
${ZOOMED_IMAGE}`;

/**
 * Basecoat's variables, shadcn/ui's names (ADR 0022), and the theme's that
 * each one follows: the variable, the theme's value, its fallback before
 * theme.css exists. Basecoat's `secondary` and `accent` are neutral grounds
 * (a quiet button, a hovered row), not brand colors, so they follow the
 * surface's alternate as `muted` does: an app has one accent, the primary (Q708).
 */
export const BASECOAT_MAP: readonly (readonly [basecoat: string, theme: string, fallback: string])[] = [
  ["--background", "--theme-color-surface", "#ffffff"],
  ["--foreground", "--theme-color-text", "#18181b"],
  ["--card", "--theme-color-surface", "#ffffff"],
  ["--card-foreground", "--theme-color-text", "#18181b"],
  ["--popover", "--theme-color-surface", "#ffffff"],
  ["--popover-foreground", "--theme-color-text", "#18181b"],
  ["--primary", "--theme-color-primary", "#4f46e5"],
  ["--primary-foreground", "--theme-color-primary-content", "#ffffff"],
  ["--secondary", "--theme-color-surface-alt", "#f4f4f5"],
  ["--secondary-foreground", "--theme-color-text", "#18181b"],
  ["--muted", "--theme-color-surface-alt", "#f4f4f5"],
  ["--accent", "--theme-color-surface-alt", "#f4f4f5"],
  ["--accent-foreground", "--theme-color-text", "#18181b"],
  ["--border", "--theme-color-border", "#e4e4e7"],
  ["--input", "--theme-color-border", "#e4e4e7"],
  ["--ring", "--theme-color-primary", "#4f46e5"],
  ["--sidebar", "--theme-color-surface-alt", "#f4f4f5"],
  ["--sidebar-foreground", "--theme-color-text", "#18181b"],
  ["--sidebar-primary", "--theme-color-primary", "#4f46e5"],
  ["--sidebar-primary-foreground", "--theme-color-primary-content", "#ffffff"],
  ["--sidebar-accent", "--theme-color-border", "#e4e4e7"],
  ["--sidebar-accent-foreground", "--theme-color-text", "#18181b"],
  ["--sidebar-border", "--theme-color-border", "#e4e4e7"],
  ["--sidebar-ring", "--theme-color-primary", "#4f46e5"],
  ["--radius", "--theme-radius", "0.625rem"],
];

/** Basecoat's names Tailwind gives utilities to (bg-background, text-muted-foreground…), as Basecoat's own @theme does. */
const BASECOAT_COLORS = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "border",
  "input",
  "ring",
  "sidebar",
  "sidebar-foreground",
  "sidebar-primary",
  "sidebar-primary-foreground",
  "sidebar-accent",
  "sidebar-accent-foreground",
  "sidebar-border",
  "sidebar-ring",
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
];

const MUTED_FOREGROUND =
  "color-mix(in oklch, var(--theme-color-text, #18181b) 62%, var(--theme-color-surface, #ffffff))";

/** Plain CSS for an app: Basecoat's variables pointed at the theme's, the status colors, and the fonts. */
export const BASECOAT_BRIDGE_CSS = `/* Basecoat's variables pointed at the theme's (ADR 0022) */
:root {
${BASECOAT_MAP.map(([b, t, f]) => `  ${b}: var(${t}, ${f});`).join("\n")}
  --muted-foreground: ${MUTED_FOREGROUND};
${STATUS_COLORS.map(([d, v]) => `  ${d}: ${v};`).join("\n")}
  --destructive: var(--color-error);
}
body { font-family: var(--theme-font-body, ${FONT_FALLBACK}); background-color: var(--background); color: var(--foreground); }
h1, h2, h3, h4 { font-family: var(--theme-font-heading, var(--theme-font-body, ${FONT_FALLBACK})); }
`;

/** Tailwind's `@theme` for an app: Basecoat's names, its radii, the status colors and the fonts. */
export const BASECOAT_TAILWIND_THEME = `@theme inline {
${BASECOAT_COLORS.map((name) => `  --color-${name}: var(--${name});`).join("\n")}
${STATUS_COLORS.map(([d, v]) => `  ${d}: ${v};`).join("\n")}
  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);
  --radius-2xl: calc(var(--radius) + 8px);
  --font-sans: var(--theme-font-body, ${FONT_FALLBACK});
  --font-heading: var(--theme-font-heading, var(--theme-font-body, ${FONT_FALLBACK}));
  --font-body: var(--theme-font-body, ${FONT_FALLBACK});
}
${DARK_VARIANT}
${ZOOMED_IMAGE}`;

/** The bridge to the theme for a website's kit. */
export function bridgeCss(kit: Kit): string {
  return kit === "basecoat" ? BASECOAT_BRIDGE_CSS : BRIDGE_CSS;
}

/** Tailwind's `@theme` for a website's kit. */
export function tailwindTheme(kit: Kit): string {
  return kit === "basecoat" ? BASECOAT_TAILWIND_THEME : TAILWIND_THEME;
}

/** The dark palette of a site with Light & dark: a second block of theme.css, its colors only (ADR 0017, Q569). */
export const DARK_SELECTOR = `:root[${MODE_ATTRIBUTE}="dark"]`;
const DARK_BLOCK = new RegExp(`:root\\[${MODE_ATTRIBUTE}=(["']?)dark\\1\\]\\s*\\{([^}]*)\\}`);

/** The declarations of theme.css's dark block; none on a site with one mode. */
export function darkBlock(css: string): string | undefined {
  return DARK_BLOCK.exec(css.replace(/\/\*[\s\S]*?\*\//g, ""))?.[2];
}

/** Whether a site has Light & dark: its theme.css has a dark block (Q564). */
export function hasLightAndDark(css: string | undefined): boolean {
  return !!css && darkBlock(css) !== undefined;
}

/**
 * The theme as a page shows it: theme.css, and the color scheme its
 * background calls for, so that a dark site has dark scrollbars and form
 * controls (Q225). On a site with Light & dark, the dark block is also the
 * device's dark mode, unless the visitor chose light (ADR 0017). Never
 * written into theme.css itself.
 */
export function themeStyle(css: string): string {
  const dark = darkBlock(css);
  const light = dark === undefined ? css : css.replace(/\/\*[\s\S]*?\*\//g, "").replace(DARK_BLOCK, "");
  let out = `${css}\n:root { color-scheme: ${schemeOf(light)}; }\n`;
  if (dark === undefined) return out;
  const body = dark.trim().replace(/;?$/, ";");
  const scheme = schemeOf(dark);
  out += `${DARK_SELECTOR} { color-scheme: ${scheme}; }\n`;
  out += `@media (prefers-color-scheme: dark) {\n  :root:not([${MODE_ATTRIBUTE}="light"]) { ${body} color-scheme: ${scheme}; }\n}\n`;
  out += `:root { ${MODES_PROPERTY}: 2; }\n`;
  return out;
}

/** "dark" for a background darker than mid-grey, else "light". */
function schemeOf(css: string): "dark" | "light" {
  const surface = /--theme-color-surface\s*:\s*([^;}]+)/.exec(css)?.[1]?.trim();
  const l = surface ? lightnessOf(surface) : undefined;
  return l !== undefined && l < 0.5 ? "dark" : "light";
}

/** A color's perceived lightness, 0 to 1, for the common notations; none for another. */
export function lightnessOf(color: string): number | undefined {
  const c = color.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,8})$/.exec(c)?.[1];
  let rgb: number[] | undefined;
  if (hex) {
    const full = hex.length <= 4 ? [...hex.slice(0, 3)].map((x) => x + x).join("") : hex.slice(0, 6);
    rgb = [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16) / 255);
  }
  const fn = /^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)/.exec(c);
  if (fn)
    rgb = fn.slice(1, 4).map((v) => (v!.endsWith("%") ? Number.parseFloat(v!) / 100 : Number.parseFloat(v!) / 255));
  if (rgb) {
    const lin = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const y = 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
    return Math.cbrt(y);
  }
  const ok = /^okl(?:ch|ab)\(\s*([\d.]+)(%?)/.exec(c);
  if (ok) return ok[2] ? Number.parseFloat(ok[1]!) / 100 : Number.parseFloat(ok[1]!);
  const hsl = /^hsla?\(\s*[\d.]+(?:deg)?[\s,]+[\d.]+%[\s,]+([\d.]+)%/.exec(c);
  if (hsl) return Number.parseFloat(hsl[1]!) / 100;
  if (c === "white") return 1;
  if (c === "black") return 0;
  return undefined;
}

/** A stylesheet that is still being written: keep the finished declarations, close the open blocks. */
export function repairCss(css: string): string {
  let cut = Math.max(css.lastIndexOf(";"), css.lastIndexOf("}"), css.lastIndexOf("{")) + 1;
  const openComment = css.lastIndexOf("/*");
  if (openComment >= 0 && css.indexOf("*/", openComment) < 0) cut = Math.min(cut, openComment);
  const kept = css.slice(0, cut);
  const depth = (kept.match(/{/g)?.length ?? 0) - (kept.match(/}/g)?.length ?? 0);
  return kept + "}".repeat(Math.max(0, depth));
}
