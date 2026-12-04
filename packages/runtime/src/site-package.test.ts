// A website's `spaka` field (Q713): its kit and its plugins' settings.
import { expect, test } from "vitest";
import { kitOf, siteField, siteFieldOf } from "./site-package.ts";
import { memorySource } from "./source.ts";

test("a website with no field, or no package.json, is written in daisyUI (Q713)", () => {
  expect(kitOf(memorySource({}))).toBe("daisyui");
  expect(kitOf(memorySource({ "package.json": '{"private":true}' }))).toBe("daisyui");
  expect(kitOf(memorySource({ "package.json": "{ nope" }))).toBe("daisyui");
});

test("an app says Basecoat (ADR 0022, Q710)", () => {
  expect(kitOf(memorySource({ "package.json": '{"spaka":{"kit":"basecoat"}}' }))).toBe("basecoat");
});

test("a kit Spaka does not know reads as daisyUI", () => {
  expect(siteFieldOf({ spaka: { kit: "bootstrap" } }).kit).toBe("daisyui");
});

test("the plugins' settings keep their strings only", () => {
  const source = memorySource({
    "package.json": JSON.stringify({
      spaka: { plugins: { "@get-spaka/email": { EMAIL_FROM: "a@b.c", BAD: 3 }, nope: "x" } },
    }),
  });
  expect(siteField(source).plugins).toEqual({ "@get-spaka/email": { EMAIL_FROM: "a@b.c" } });
});
