// An export's stylesheet minified (Q744): Tailwind's compiler writes it
// readable, for the preview, where nobody downloads it. lightningcss is a
// native module, loaded when first needed: where it is missing (a script
// bundled for Node alone), the stylesheet stays as it is.
type Lightning = typeof import("lightningcss");
let lightning: Promise<Lightning | undefined> | undefined;

/** The stylesheet without its spaces and comments; as it is when lightningcss can't read it. */
export async function minifyCss(css: string): Promise<string> {
  lightning ??= import("lightningcss").catch(() => undefined);
  const loaded = await lightning;
  if (!loaded) return css;
  try {
    return new TextDecoder().decode(
      loaded.transform({ filename: "site.css", code: new TextEncoder().encode(withNestingSelector(css)), minify: true })
        .code,
    );
  } catch {
    return css;
  }
}

/**
 * Each selector that starts with a combinator, `> a` in a nested rule or in daisyUI's
 * `@scope (.join) { > :where(:focus) {…} }`, written `& > a`, which says the same and which
 * lightningcss reads. Only whole selectors of a rule's prelude: `:has(> a)` stays as it is.
 */
function withNestingSelector(css: string): string {
  return css.replace(/(^|[{};])([^{};]*?)(?=\{)/g, (whole, before: string, prelude: string) => {
    if (!/[>+~]/.test(prelude) || prelude.trimStart().startsWith("@")) return whole;
    const parts: string[] = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < prelude.length; i++) {
      const char = prelude[i];
      if (char === "(" || char === "[") depth++;
      else if (char === ")" || char === "]") depth--;
      else if (char === "," && depth === 0) {
        parts.push(prelude.slice(start, i));
        start = i + 1;
      }
    }
    parts.push(prelude.slice(start));
    return before + parts.map((part) => part.replace(/^(\s*)([>+~])/, "$1& $2")).join(",");
  });
}
