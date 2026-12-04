// The cascade layers of a site's styles, the same in the preview and once
// exported: Tailwind's theme and base, then the kit's components (daisyUI's
// for a website, Basecoat's for an app, ADR 0022), then the site's own
// `@layer components`, then the utilities. So a site that styles `.btn` in
// its components layer restyles the kit's buttons, and a class such as
// rounded-none still beats both.

/** The layers' order, declared before any of them: daisyUI's components in `daisyui`, Basecoat's in `kit`. */
export const LAYER_ORDER = "@layer theme, base, daisyui, kit, components, utilities;";

/**
 * daisyUI's components moved out of Tailwind's utilities layer into the
 * daisyui layer. daisyUI 5 puts them in `@layer utilities` (each in a
 * `daisyui.l1…` layer of its own), whether from its daisyui.css or compiled
 * by Tailwind with `@plugin "daisyui"`; there they beat every rule of a
 * site's `@layer components`. Each part of a utilities layer that holds a
 * `@layer daisyui…` goes, in its place and order, into `@layer daisyui`; the
 * rest stays a utility. Where daisyUI answers a Tailwind utility of the same
 * name with `revert-layer` (`.collapse:not(td, tr, colgroup)` against
 * Tailwind's `.collapse`, `visibility: collapse`), that answer is also kept
 * in the utilities layer, where its more precise selector still wins: from
 * the daisyui layer alone it would lose, and every collapse would vanish.
 * Nothing else is changed.
 */
export function daisyuiBelowComponents(css: string): string {
  return statements(css, 0, css.length)
    .map((statement) => {
      const utilities = /^((?:\s|\/\*[\s\S]*?\*\/)*)@layer\s+utilities\s*\{([\s\S]*)\}\s*$/.exec(statement);
      if (!utilities) return statement;
      const [, lead, inner] = utilities as unknown as [string, string, string];
      const groups: { daisyui: boolean; text: string }[] = [];
      const answers: string[] = [];
      for (const piece of statements(inner, 0, inner.length).flatMap(pieces)) {
        if (piece.daisyui) answers.push(...revertLayerAnswers(piece.text.replace(/\/\*[\s\S]*?\*\//g, "")));
        const last = groups.at(-1);
        if (last && (last.daisyui === piece.daisyui || !piece.text.trim())) last.text += piece.text;
        else groups.push(piece);
      }
      if (!groups.some((g) => g.daisyui)) return statement;
      const kept = answers.length > 0 ? `@layer utilities{${answers.join("")}}` : "";
      return lead + groups.map((g) => `@layer ${g.daisyui ? "daisyui" : "utilities"}{${g.text}}`).join("") + kept;
    })
    .join("");
}

/**
 * A part of the utilities layer as daisyUI's or not. A breakpoint's block
 * (`@media`, `@supports`, `@container`) holding daisyUI's classes beside
 * Tailwind's (`sm:btn-md` with `sm:flex-row`, compiled into one block) is cut
 * in its order into blocks of the same condition, each one daisyUI's or not:
 * moved whole, it would take that breakpoint's utilities with it.
 */
function pieces(part: string): { daisyui: boolean; text: string }[] {
  const plain = part.replace(/\/\*[\s\S]*?\*\//g, "");
  if (!/@layer\s+daisyui\b/.test(plain)) return [{ daisyui: false, text: part }];
  const block = /^(\s*)(@(?:media|supports|container)\b[^{]*)\{([\s\S]*)\}\s*$/.exec(part);
  if (!block) return [{ daisyui: true, text: part }];
  const [, lead, head, inner] = block as unknown as [string, string, string, string];
  const inside = statements(inner, 0, inner.length).flatMap(pieces);
  if (inside.every((p) => p.daisyui || !p.text.trim())) return [{ daisyui: true, text: part }];
  const groups: { daisyui: boolean; text: string }[] = [];
  for (const piece of inside) {
    const last = groups.at(-1);
    if (last && (last.daisyui === piece.daisyui || !piece.text.trim())) last.text += piece.text;
    else groups.push({ ...piece });
  }
  return groups.map((g, i) => ({ daisyui: g.daisyui, text: `${i === 0 ? lead : ""}${head}{${g.text}}` }));
}

/**
 * A rule's own `property: revert-layer` declarations, as rules of their own
 * (`.collapse:not(td,tr,colgroup){visibility:revert-layer}`), inside the same
 * `@media` blocks when the rule is a breakpoint's (`sm:collapse`).
 */
function revertLayerAnswers(part: string): string[] {
  const media = /^\s*(@media[^{]*)\{([\s\S]*)\}\s*$/.exec(part);
  if (media) {
    const [, head, inner] = media as unknown as [string, string, string];
    const answers = statements(inner, 0, inner.length).flatMap(revertLayerAnswers);
    return answers.length > 0 ? [`${head.trim()}{${answers.join("")}}`] : [];
  }
  const rule = /^\s*([^@{};][^{};]*)\{([\s\S]*)\}\s*$/.exec(part);
  if (!rule) return [];
  const [, head, body] = rule as unknown as [string, string, string];
  let own = "";
  let depth = 0;
  for (const c of body) {
    if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (depth === 0) own += c;
  }
  const declarations = own
    .split(";")
    .map((d) => d.trim())
    .filter((d) => /^[a-z-]+\s*:\s*revert-layer$/.test(d));
  return declarations.length > 0 ? [`${head.trim()}{${declarations.join(";")}}`] : [];
}

/**
 * The cascade layers the rules with exactly this selector are in, each as
 * "outer > inner" ("" for none): how the checks see where a rule landed.
 */
export function layersOf(css: string, selector: string): string[] {
  const found = new Set<string>();
  const heads: string[] = [];
  let text = "";
  for (const c of css.replace(/\/\*[\s\S]*?\*\//g, "")) {
    if (c === "{") {
      const head = text.trim();
      heads.push(head);
      text = "";
      if (head === selector)
        found.add(
          heads
            .filter((h) => h.startsWith("@layer "))
            .map((h) => h.slice(7))
            .join(" > "),
        );
    } else if (c === "}") {
      heads.pop();
      text = "";
    } else if (c === ";") text = "";
    else text += c;
  }
  return [...found].sort();
}

/** The statements and blocks between start and end, each with the space and comments before it. */
function statements(css: string, start: number, end: number): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = start;
  for (let i = start; i < end; i++) {
    const c = css[i];
    if (c === '"' || c === "'") {
      for (i++; i < end && css[i] !== c; i++) if (css[i] === "\\") i++;
    } else if (c === "/" && css[i + 1] === "*") {
      const close = css.indexOf("*/", i + 2);
      i = close < 0 ? end : close + 1;
    } else if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        parts.push(css.slice(from, i + 1));
        from = i + 1;
      }
    } else if (c === ";" && depth === 0) {
      parts.push(css.slice(from, i + 1));
      from = i + 1;
    }
  }
  if (from < end) parts.push(css.slice(from, end));
  return parts;
}
