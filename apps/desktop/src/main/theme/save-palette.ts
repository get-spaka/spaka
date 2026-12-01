// save_palette (Q566, ADR 0017): a palette the agent made, written into the
// site's theme.css, in :root or in the dark block, and kept among the site's palettes.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lightnessOf } from "@spaka/runtime";
import { contrast, READ_TOGETHER } from "../../shared/palettes";
import { replaceFile } from "../replace-file";
import { PALETTE_COLORS, type PaletteLibrary, paletteColors } from "./palette-library";
import { hasDarkMode, writeTheme } from "./theme-file";

export function savePalette(
  root: string,
  library: PaletteLibrary,
  { name, place, colors }: { name: string; place: "root" | "dark"; colors: Record<string, string> },
): string {
  const kept = paletteColors(colors) ?? {};
  const wrong = PALETTE_COLORS.filter((c) => !kept[c]);
  if (wrong.length)
    return `Nothing was written: give all twelve colors, as CSS writes them. Missing or not a color: ${wrong.join(", ")}.`;
  const file = join(root, "theme.css");
  const before = existsSync(file) ? readFileSync(file, "utf8") : "";
  const css = writeTheme(before, kept, place === "dark" ? "dark" : "light");
  writeFileSync(`${file}.tmp`, css);
  replaceFile(`${file}.tmp`, file);
  const surface = lightnessOf(kept["--theme-color-surface"]!);
  const saved = library.save({ name, dark: surface !== undefined && surface < 0.5, colors: kept });

  const hard = READ_TOGETHER.map(([bg, text]) => [bg, text, contrast(kept[bg]!, kept[text]!)] as const)
    .filter(([, , ratio]) => ratio < 4.5)
    .map(([bg, text, ratio]) => `${text} on ${bg} (${ratio.toFixed(1)}:1)`);
  return [
    place === "dark"
      ? `Wrote "${saved.name}" into theme.css's dark block${hasDarkMode(before) ? "" : ": the site now has Light & dark, its :root palette being the light one"}.`
      : `Wrote "${saved.name}" into theme.css's :root.`,
    "It is kept among this website's palettes, in the Theme tab.",
    ...(hard.length
      ? [`Hard to read, below 4.5:1: ${hard.join(", ")}. Change those colors and save the palette again.`]
      : []),
  ].join(" ");
}
