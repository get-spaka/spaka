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

  test("is minified with daisyUI's join, collapse and toggles, whose scoped rules start with a combinator", async () => {
    // daisyUI writes `@scope (.join) { > :where(:focus) {…} }`, which lightningcss refused:
    // eleven templates' stylesheets were left readable.
    const css = await siteStylesheet(["join", "join-item", "collapse", "collapse-title", "btn"], "");
    expect(css).toMatch(/\n\s*> /);
    const small = await minifyCss(css);
    expect(small).not.toMatch(/\n\s+/);
    expect(small).toMatch(/@scope\s*\(/);
    expect(small).toMatch(/&>:where\(:focus/);
    // A relative selector as an argument (:has(> a)) stays as it is.
    expect(await minifyCss(".a:has(> b, + c) { color: red }\n@scope (.s) {\n  > x, + y { color: blue }\n}")).toBe(
      ".a:has(>b,+c){color:red}@scope(.s){&>x,&+y{color:#00f}}",
    );
  });

  test("a stylesheet lightningcss can't read is kept as it is", async () => {
    expect(await minifyCss("a { color: red")).toMatch(/a\s*\{/);
    expect(await minifyCss("}}} not css {{{")).toBe("}}} not css {{{");
  });
});
