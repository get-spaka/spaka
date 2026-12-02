import { expect, test } from "vitest";
import { compareVersions, readCatalogue } from "./templates";

test("versions compare by their numbers, not as text", () => {
  expect(compareVersions("1.10.0", "1.9.2")).toBe(1);
  expect(compareVersions("1.1.0", "1.1.0")).toBe(0);
  expect(compareVersions("1.0.9", "1.1")).toBe(-1);
});

test("the catalogue's templates, each at its latest version, by name, pictures on templates.spaka.app", () => {
  const entry = (id: string, version: string, extra: object = {}) => ({
    id,
    version,
    name: id[0]!.toUpperCase() + id.slice(1),
    description: `${id} ${version}`,
    category: "business",
    tags: ["a"],
    cover: `templates/${id}/${version}/cover.webp`,
    hover: `templates/${id}/${version}/hover.webp`,
    ...extra,
  });
  const list = readCatalogue({
    format: 2,
    templates: [
      entry("spindle", "1.10.0"),
      entry("aspect", "1.2.0", { category: "nonsense" }),
      entry("spindle", "1.9.0"),
    ],
  });
  expect(list.map((t) => `${t.id}@${t.version}`)).toEqual(["aspect@1.2.0", "spindle@1.10.0"]);
  expect(list[0]!.category).toBe("business");
  expect(list[1]!.cover).toBe("https://templates.spaka.app/templates/spindle/1.10.0/cover.webp");
  expect(() => readCatalogue({ format: 1, templates: [] })).toThrow("format 2");
});
