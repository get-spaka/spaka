// Basecoat's stylesheet for an app (ADR 0022), made from its sources rather
// than its built file: written with @apply, they compile with the site's own
// Tailwind, so that its components follow the theme through the bridge
// (BASECOAT_BRIDGE_CSS) and its dark variant is Spaka's (ADR 0017).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { LAYER_ORDER, tailwindTheme } from "@spaka/runtime";
import { compile } from "tailwindcss";

const resolveFrom = createRequire(import.meta.url);

/** The style of Basecoat's components Spaka ships: vega, shadcn/ui's default. */
const STYLE = "basecoat-vega.css";

let source: string | undefined;

/**
 * Basecoat's sources as one stylesheet for Tailwind: its @imports inlined,
 * its default variables kept in the theme layer, below the bridge, its dark
 * palette and its own @theme and dark variant left out (the theme and
 * BASECOAT_TAILWIND_THEME give them), its `html.dark` selectors made
 * Spaka's, and its components in the kit layer (LAYER_ORDER).
 */
export function basecoatSource(): string {
  if (source !== undefined) return source;
  const dist = dirname(resolveFrom.resolve("basecoat-css/css"));
  const css = inline(join(dist, STYLE));
  source = adapt(css);
  return source;
}

/** The text of a stylesheet with its @imports replaced by the files' text. */
function inline(file: string, seen = new Set<string>()): string {
  if (seen.has(file)) return "";
  seen.add(file);
  return readFileSync(file, "utf8").replace(/^@import\s+"([^"]+)";\s*$/gm, (_, path: string) =>
    inline(join(dirname(file), path), seen),
  );
}

/** Basecoat's text made to fit Spaka's theme, modes and layers. */
export function adapt(css: string): string {
  return removeBlock(removeBlock(css, /^\.dark\s*\{/m), /^@theme\s*\{/m)
    .replace(/^@custom-variant dark .*$/m, "")
    .replace(/^:root\s*\{/m, "@layer theme {\n:root {")
    .replace(/(@layer theme \{\n:root \{[\s\S]*?\n\})/, "$1\n}")
    .replaceAll("html.dark ", '[data-spaka-mode-shown="dark"] ')
    .replaceAll("@layer components", "@layer kit");
}

/** The text without the first block whose opening matches, braces counted. */
function removeBlock(css: string, opening: RegExp): string {
  const match = opening.exec(css);
  if (!match) return css;
  let depth = 0;
  for (let i = match.index + match[0].length - 1; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}" && --depth === 0) return css.slice(0, match.index) + css.slice(i + 1);
  }
  return css;
}

let base: string | undefined;

/** Tailwind's own stylesheet, its preflight and theme. */
function tailwindBase(): string {
  base ??= readFileSync(resolveFrom.resolve("tailwindcss/index.css"), "utf8");
  return base;
}

/** An app's stylesheet for these classes: Tailwind's, Basecoat's components and the site's styles/*.css. */
export async function basecoatTailwind(classes: string[], styles = ""): Promise<string> {
  const compiler = await compile(`${tailwindBase()}\n${tailwindTheme("basecoat")}\n${basecoatSource()}\n${styles}`);
  return compiler.build(classes);
}

let preview: Promise<string> | undefined;

/**
 * Basecoat's components compiled once, for the preview, whose Tailwind
 * compiles the page's own classes in the page (BASECOAT_CSS).
 */
export function basecoatPreviewCss(): Promise<string> {
  preview ??= compile(`${tailwindBase()}\n${tailwindTheme("basecoat")}\n${basecoatSource()}`).then(
    (c) => `${LAYER_ORDER}\n${c.build([])}`,
  );
  return preview;
}
