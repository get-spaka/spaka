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
      loaded.transform({ filename: "site.css", code: new TextEncoder().encode(css), minify: true }).code,
    );
  } catch {
    return css;
  }
}
