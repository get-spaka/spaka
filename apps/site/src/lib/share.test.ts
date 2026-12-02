import { expect, test } from "vitest";
import { shareImage, shareName } from "./share";

test("each page's sharing picture is named after its path, French ones apart", () => {
  expect(shareName("/")).toBe("home");
  expect(shareName("/fr/")).toBe("fr-home");
  expect(shareName("/fr")).toBe("fr-home");
  expect(shareName("/templates/spindle/")).toBe("templates-spindle");
  expect(shareName("/fr/templates/spindle/")).toBe("fr-templates-spindle");
  expect(shareName("/docs/")).toBe("docs");
  expect(shareName("/fr/docs/install/")).toBe("fr-docs-install");
  // A page whose first word only starts like "fr" is not French.
  expect(shareName("/free/")).toBe("free");
  expect(shareImage("/blog/why-spaka/")).toBe("/og/blog-why-spaka.jpg");
});
