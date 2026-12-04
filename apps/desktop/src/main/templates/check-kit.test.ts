import { expect, test } from "vitest";
import { kitProblems } from "./check";

// Q710, Q715: a template's package.json says its kit alone, Basecoat for an app.
const pkg = (spaka: unknown) => JSON.stringify({ private: true, type: "module", spaka });

test("an app written with Basecoat, for an app that serves it, passes", () => {
  expect(kitProblems(pkg({ kit: "basecoat" }), "app", "0.2.0")).toEqual([]);
  expect(kitProblems(JSON.stringify({ private: true }), "restaurant", undefined)).toEqual([]);
  expect(kitProblems(undefined, "app", undefined)).toEqual([]);
});

test("Basecoat is an app's kit, and needs the app that serves it", () => {
  expect(kitProblems(pkg({ kit: "basecoat" }), "restaurant", "0.2.0")).toEqual([
    "package.json: Basecoat is an app's kit (Q710): a website is written with daisyUI.",
  ]);
  expect(kitProblems(pkg({ kit: "basecoat" }), "app", undefined)).toEqual([
    'package.json: Basecoat needs Spaka 0.2.0 or later: add "app": "0.2.0" to template.json.',
  ]);
});

test("a template's field holds no plugins' settings and no unknown kit", () => {
  expect(
    kitProblems(pkg({ kit: "bulma", plugins: { "@get-spaka/email": { from: "a@b.c" } } }), "app", "0.2.0"),
  ).toEqual([
    'package.json: "spaka" holds "plugins": a template\'s says its kit alone; the plugins\' settings are the maker\'s.',
    'package.json: "bulma" is not a kit: basecoat, or none for daisyUI.',
  ]);
  expect(kitProblems(pkg("basecoat"), "app", "0.2.0")).toEqual([
    'package.json: "spaka" is an object, such as { "kit": "basecoat" }.',
  ]);
});
