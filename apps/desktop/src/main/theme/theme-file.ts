// The Theme tab's reading and writing of theme.css (Q93): only the core
// values (THEME_VARIABLES), changed where they are written, the rest of the
// file left as the agent or the maker wrote it. A site with Light & dark has a
// second block, `:root[data-spaka-mode="dark"]`, holding its dark colors only;
// everything else stays in `:root`, shared by both modes (ADR 0017, Q567).
import { DARK_SELECTOR, THEME_VARIABLES } from "@spaka/runtime";

export type ThemeVariable = (typeof THEME_VARIABLES)[number];
export type ThemeValues = Partial<Record<ThemeVariable, string>>;
/** The mode the Theme tab sets: light is `:root`, as on a site with one mode. */
export type ThemeMode = "light" | "dark";

const CORE = new Set<string>(THEME_VARIABLES);
const isColor = (name: string) => name.startsWith("--theme-color-");

type Declaration = { name: string; value: string; start: number; end: number };
type Block = { start: number; open: number; close: number; declarations: Declaration[] };

const mask = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, (c) => " ".repeat(c.length));

function declarationsOf(css: string, masked: string, open: number, close: number): Declaration[] {
  const declarations: Declaration[] = [];
  const decl = /(--[\w-]+)\s*:\s*([^;}]*?)\s*(;|$)/g;
  const body = masked.slice(open, close);
  for (let d = decl.exec(body); d; d = decl.exec(body)) {
    const valueStart = open + d.index + d[0].indexOf(":") + 1;
    const raw = css.slice(valueStart, open + d.index + d[0].length - d[3]!.length);
    const lead = raw.length - raw.trimStart().length;
    declarations.push({
      name: d[1]!,
      value: raw.trim(),
      start: valueStart + lead,
      end: valueStart + lead + raw.trim().length,
    });
  }
  return declarations;
}

/** The :root block holding the theme, with its declarations; comments are skipped. */
function rootBlock(css: string): Block | undefined {
  const masked = mask(css);
  const re = /(^|[}\s;])(:root)\s*\{/g;
  let found: Block | undefined;
  for (let m = re.exec(masked); m; m = re.exec(masked)) {
    const open = m.index + m[0].length;
    const close = masked.indexOf("}", open);
    if (close < 0) break;
    const block = {
      start: m.index + m[1]!.length,
      open,
      close,
      declarations: declarationsOf(css, masked, open, close),
    };
    found ??= block;
    // The block that defines the theme wins over an earlier, unrelated :root.
    if (block.declarations.some((x) => CORE.has(x.name))) return block;
  }
  return found;
}

/** The dark block of a site with Light & dark; none on a site with one mode. */
function darkBlockOf(css: string): Block | undefined {
  const masked = mask(css);
  const m = /:root\[data-spaka-mode=(["']?)dark\1\]\s*\{/.exec(masked);
  if (!m) return undefined;
  const open = m.index + m[0].length;
  const close = masked.indexOf("}", open);
  if (close < 0) return undefined;
  return { start: m.index, open, close, declarations: declarationsOf(css, masked, open, close) };
}

/** Whether the site has Light & dark: its theme.css has a dark block (Q564). */
export function hasDarkMode(css: string | undefined): boolean {
  return !!css && darkBlockOf(css) !== undefined;
}

/**
 * The theme's core values as theme.css sets them; the last declaration of a
 * name wins. In the dark mode, the dark block's colors over the shared values.
 */
export function readTheme(css: string, mode: ThemeMode = "light"): ThemeValues {
  const out: ThemeValues = {};
  for (const d of rootBlock(css)?.declarations ?? []) if (CORE.has(d.name)) out[d.name as ThemeVariable] = d.value;
  if (mode === "dark")
    for (const d of darkBlockOf(css)?.declarations ?? [])
      if (CORE.has(d.name) && isColor(d.name)) out[d.name as ThemeVariable] = d.value;
  return out;
}

/** The colours of a theme in a mode (its fonts and roundness aside), for the "Site's own" palette (Q113). */
export function themeColors(css: string | undefined, mode: ThemeMode = "light"): ThemeValues | undefined {
  if (!css) return undefined;
  const colors = Object.fromEntries(
    Object.entries(readTheme(css, mode)).filter(([name]) => isColor(name)),
  ) as ThemeValues;
  return Object.keys(colors).length ? colors : undefined;
}

/**
 * theme.css with these values set: changed in place, missing ones added at
 * the end of their block. In the dark mode the colors go to the dark block,
 * written at the end of the file if there is none yet, and the rest to `:root`.
 */
export function writeTheme(css: string, values: ThemeValues, mode: ThemeMode = "light"): string {
  const entries = Object.entries(values).filter(([name, v]) => CORE.has(name) && v !== undefined) as [
    ThemeVariable,
    string,
  ][];
  if (mode === "light") return writeBlock(css, entries, rootBlock(css), ":root");
  const shared = writeBlock(
    css,
    entries.filter(([n]) => !isColor(n)),
    rootBlock(css),
    ":root",
  );
  return writeBlock(
    shared,
    entries.filter(([n]) => isColor(n)),
    darkBlockOf(shared),
    DARK_SELECTOR,
  );
}

function writeBlock(css: string, entries: [string, string][], block: Block | undefined, selector: string): string {
  if (!entries.length) return css;
  if (!block) {
    const lines = entries.map(([n, v]) => `  ${n}: ${v};`).join("\n");
    const sep = css && !css.endsWith("\n") ? "\n" : "";
    return `${css}${sep}${css ? "\n" : ""}${selector} {\n${lines}\n}\n`;
  }
  const edits: { start: number; end: number; text: string }[] = [];
  const missing: [string, string][] = [];
  for (const [name, value] of entries) {
    const last = block.declarations.filter((d) => d.name === name).at(-1);
    if (last) {
      if (last.value !== value) edits.push({ start: last.start, end: last.end, text: value });
    } else missing.push([name, value]);
  }
  if (missing.length) {
    const first = block.declarations[0];
    const line = first ? css.slice(css.lastIndexOf("\n", first.start) + 1) : "";
    const indent = /^[ \t]+/.exec(line)?.[0] ?? "  ";
    // After the last declaration, ending it with a semicolon if it had none.
    const lastDecl = block.declarations.at(-1);
    let at = block.close;
    let text = missing.map(([n, v]) => `${indent}${n}: ${v};`).join("\n");
    if (lastDecl) {
      const after = css.slice(lastDecl.end, block.close);
      const semi = /^\s*;/.exec(after);
      at = semi ? lastDecl.end + semi[0].length : lastDecl.end;
      text = `${semi ? "" : ";"}\n${text}`;
    } else {
      const inside = css.slice(block.open, block.close);
      text = `${inside.startsWith("\n") ? "" : "\n"}${text}\n`;
    }
    edits.push({ start: at, end: at, text });
  }
  let out = css;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}
