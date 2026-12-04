// Every project's package.json and its `spaka` field (Q715): the kit and the
// plugins' settings, moved from .spaka/plugins.json, kept from the agent.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import {
  ensureSitePackage,
  hasPages,
  OLD_PLUGIN_SETTINGS,
  putBackSiteField,
  readSiteField,
  setKit,
  writePluginSettings,
} from "./site-package";

const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function folder() {
  const root = mkdtempSync(join(tmpdir(), "spaka-site-package-"));
  made.push(root);
  return root;
}
const manifest = (root: string) => JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

test("a project without package.json gets one, written in daisyUI", () => {
  const root = folder();
  ensureSitePackage(root);
  expect(manifest(root)).toEqual({ private: true, type: "module" });
  expect(readSiteField(root).kit).toBe("daisyui");
});

test("the plugins' settings of .spaka/plugins.json move into the field, the file removed", () => {
  const root = folder();
  mkdirSync(join(root, ".spaka"));
  writeFileSync(join(root, "package.json"), JSON.stringify({ dependencies: { "@get-spaka/email": "0.1.0" } }));
  writeFileSync(join(root, OLD_PLUGIN_SETTINGS), JSON.stringify({ "@get-spaka/email": { EMAIL_NAME: "Studio" } }));
  ensureSitePackage(root);
  expect(manifest(root)).toEqual({
    dependencies: { "@get-spaka/email": "0.1.0" },
    spaka: { plugins: { "@get-spaka/email": { EMAIL_NAME: "Studio" } } },
  });
  expect(existsSync(join(root, OLD_PLUGIN_SETTINGS))).toBe(false);
});

test("a package.json that does not read is left for the maker, and the old file kept", () => {
  const root = folder();
  mkdirSync(join(root, ".spaka"));
  writeFileSync(join(root, "package.json"), "{ nope");
  writeFileSync(join(root, OLD_PLUGIN_SETTINGS), "{}");
  ensureSitePackage(root);
  expect(readFileSync(join(root, "package.json"), "utf8")).toBe("{ nope");
  expect(existsSync(join(root, OLD_PLUGIN_SETTINGS))).toBe(true);
});

test("a project with no page becomes an app; with pages its kit stays (Q715)", () => {
  const root = folder();
  ensureSitePackage(root);
  expect(setKit(root, "basecoat", true)).toMatch(/no longer changes/);
  expect(readSiteField(root).kit).toBe("daisyui");
  expect(setKit(root, "basecoat", false)).toMatch(/now written with Basecoat/);
  expect(manifest(root).spaka).toEqual({ kit: "basecoat" });
  expect(setKit(root, "daisyui", true)).toMatch(/no longer changes/);
});

test("a website has pages once a .liquid file is under pages/", () => {
  const root = folder();
  expect(hasPages(root)).toBe(false);
  mkdirSync(join(root, "pages", "events"), { recursive: true });
  expect(hasPages(root)).toBe(false);
  writeFileSync(join(root, "pages", "events", "[event].liquid"), "");
  expect(hasPages(root)).toBe(true);
});

test("the field the agent changed is put back, its other changes kept", () => {
  const root = folder();
  ensureSitePackage(root);
  setKit(root, "basecoat", false);
  writePluginSettings(root, { "@get-spaka/email": { EMAIL_NAME: "Studio" } });
  // The agent rewrites package.json, its field lost and a script added.
  writeFileSync(join(root, "package.json"), JSON.stringify({ private: true, type: "module", scripts: { x: "y" } }));
  expect(putBackSiteField(root)).toMatch(/put package.json's "spaka" field back/);
  expect(manifest(root)).toEqual({
    private: true,
    type: "module",
    scripts: { x: "y" },
    spaka: { kit: "basecoat", plugins: { "@get-spaka/email": { EMAIL_NAME: "Studio" } } },
  });
  expect(putBackSiteField(root)).toBeUndefined();
});
