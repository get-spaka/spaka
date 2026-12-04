import { describe, expect, it } from "vitest";
import { exportHead, previewHead, tailwindStyle } from "./head.ts";

// ADR 0022, Q715: an app's pages load Basecoat instead of daisyUI.
describe("the head of an app's pages", () => {
  it("loads Basecoat's stylesheet, bridge and script in the preview", () => {
    const head = previewHead({ vendorBase: "/v/", theme: "", kit: "basecoat" });
    expect(head).toContain('href="/v/basecoat.css"');
    expect(head).not.toContain("daisyui.css");
    expect(head).toContain("--background: var(--theme-color-surface");
    expect(head).toContain('<script src="/v/basecoat.js" defer data-spaka-runtime>');
  });

  it("keeps a website's on daisyUI, with no Basecoat script", () => {
    const head = previewHead({ vendorBase: "/v", theme: "" });
    expect(head).toContain('href="/v/daisyui.css"');
    expect(head).not.toContain("basecoat");
  });

  it("gives the preview's Tailwind Basecoat's names", () => {
    expect(tailwindStyle("", "basecoat")).toContain("--color-muted-foreground: var(--muted-foreground)");
    expect(tailwindStyle("")).not.toContain("--color-muted-foreground");
    // The preview's preflight, after basecoat.css, must not draw borders in the text's color.
    expect(tailwindStyle("", "basecoat")).toMatch(/@layer base \{[\s\S]*border-color: var\(--color-border\)/);
    expect(tailwindStyle("")).not.toContain("border-color: var(--color-border)");
  });

  it("loads Basecoat's script once exported", () => {
    expect(exportHead(undefined, undefined, "basecoat")).toContain('<script src="/assets/basecoat.js" defer>');
    expect(exportHead(undefined)).not.toContain("basecoat");
  });
});
