import { describe, expect, it } from "vitest";
import { adapt, basecoatPreviewCss, basecoatSource } from "./basecoat.ts";
import { siteStylesheet } from "./shared.ts";

// ADR 0022: an app's stylesheet is Basecoat's, compiled from its sources to follow the theme.
describe("Basecoat for an app", () => {
  it("puts the components in the kit layer and leaves out Basecoat's own dark palette and variant", () => {
    const source = basecoatSource();
    expect(source).not.toMatch(/@import/);
    expect(source).not.toMatch(/@custom-variant dark \(&:is\(html\.dark/);
    expect(source).not.toMatch(/^\.dark\s*\{/m);
    expect(source).not.toMatch(/html\.dark /);
    expect(source).not.toMatch(/@layer components/);
    expect(source).toMatch(/@layer kit/);
  });

  it("keeps Basecoat's default variables in the theme layer, below the bridge", () => {
    expect(adapt(":root {\n  --radius: 1rem;\n}\n.dark {\n  --x: 1;\n}\n")).toBe(
      "@layer theme {\n:root {\n  --radius: 1rem;\n}\n}\n\n",
    );
  });

  it("compiles an app's stylesheet: no daisyUI, the bridge, Basecoat's button styled by the theme", async () => {
    const css = await siteStylesheet(["btn", "card", "text-muted-foreground", "dark:bg-primary"], "", "basecoat");
    expect(css.startsWith("@layer theme, base, daisyui, kit, components, utilities;")).toBe(true);
    expect(css).toContain("--background: var(--theme-color-surface");
    expect(css).toMatch(/@layer kit\s*\{[\s\S]*\.btn/);
    expect(css).toContain('data-spaka-mode-shown="dark"');
    expect(css).not.toContain("--color-base-100");
  });

  it("keeps a website on daisyUI", async () => {
    const css = await siteStylesheet(["btn"], "");
    expect(css).toContain("@layer daisyui");
    expect(css).not.toContain("@layer kit {");
  });

  it("compiles the preview's stylesheet once", async () => {
    const css = await basecoatPreviewCss();
    expect(css).toMatch(/\.btn/);
    expect(await basecoatPreviewCss()).toBe(css);
  });
});
