import { describe, expect, test } from "vitest";
import { minifyCss } from "./minify.ts";
import { siteStylesheet } from "./shared.ts";

describe("an export's stylesheet (Q744)", () => {
  test("is minified, its layers, nesting and custom properties kept", async () => {
    const css = await siteStylesheet(
      ["btn", "text-primary", "md:flex"],
      ".hero { & h1 { color: var(--color-primary); } }",
    );
    const small = await minifyCss(css);
    expect(small.length).toBeLessThan(css.length * 0.85);
    expect(small).not.toMatch(/\n\s+/);
    expect(small).toContain("@layer");
    expect(small).toMatch(/\.hero\s*\{?[^}]*h1|\.hero h1/);
    expect(small).toContain("--color-primary");
  });

  test("a stylesheet lightningcss can't read is kept as it is", async () => {
    expect(await minifyCss("a { color: red")).toMatch(/a\s*\{/);
    expect(await minifyCss("}}} not css {{{")).toBe("}}} not css {{{");
  });
});
