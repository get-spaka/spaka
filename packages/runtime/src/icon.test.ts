import { expect, it } from "vitest";
import { iconAddress, SPAKA_ICON } from "./icon.ts";

// Q746: a website's own icon at its root, or else Spaka's.
it("takes the website's favicon.ico, then its favicon.svg, then Spaka's", () => {
  expect(iconAddress((p) => p === "favicon.ico" || p === "favicon.svg")).toEqual({
    href: "/favicon.ico",
    spaka: false,
  });
  expect(iconAddress((p) => p === "favicon.svg")).toEqual({ href: "/favicon.svg", spaka: false });
  expect(iconAddress(() => false)).toEqual({ href: "/favicon.svg", spaka: true });
  expect(SPAKA_ICON).toMatch(/^<svg[\s\S]*<title>Spaka<\/title>[\s\S]*<\/svg>\n$/);
});
