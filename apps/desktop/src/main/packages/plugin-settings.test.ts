// A plugin's settings (Q664): kept in the website's folder, their defaults
// filled with its domain, read by its server modules as env.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { filledDefault, pluginSettings, setPluginSetting, settingValues } from "./plugin-settings";
import { installedPlugin } from "./plugins";

const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function site() {
  const root = mkdtempSync(join(tmpdir(), "spaka-plugin-settings-"));
  made.push(root);
  writeFileSync(join(root, "package.json"), JSON.stringify({ dependencies: { "@get-spaka/email": "0.1.0" } }));
  const dir = join(root, "node_modules", "@get-spaka", "email");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({
      name: "@get-spaka/email",
      version: "0.1.0",
      spaka: {
        gives: "Sends e-mail.",
        settings: [
          { name: "EMAIL_FROM", label: "Sent from", purpose: "The address.", default: "hello@{domain}" },
          { name: "EMAIL_NAME", label: "Sender's name", purpose: "The name." },
        ],
      },
    }),
  );
  return root;
}

test("a default needs the website's domain when it names it", () => {
  expect(filledDefault("hello@{domain}", "true-line.spaka.page")).toBe("hello@true-line.spaka.page");
  expect(filledDefault("hello@{domain}", undefined)).toBeUndefined();
  expect(filledDefault("Studio", undefined)).toBe("Studio");
  expect(filledDefault(undefined, "x.spaka.page")).toBeUndefined();
});

test("chosen in the website's folder, back to the default when emptied, read as env", () => {
  const root = site();
  const plugin = installedPlugin(root, "@get-spaka/email")!;
  expect(pluginSettings(root, plugin, "true-line.spaka.page")).toEqual([
    {
      name: "EMAIL_FROM",
      label: "Sent from",
      purpose: "The address.",
      value: "hello@true-line.spaka.page",
      default: "hello@true-line.spaka.page",
      set: false,
    },
    { name: "EMAIL_NAME", label: "Sender's name", purpose: "The name.", set: false },
  ]);
  expect(settingValues(root)).toEqual({});
  expect(settingValues(root, "true-line.spaka.page")).toEqual({ EMAIL_FROM: "hello@true-line.spaka.page" });

  setPluginSetting(root, plugin, "EMAIL_NAME", "  True Line Bike Fit ");
  setPluginSetting(root, plugin, "EMAIL_FROM", "studio@truelinebikefit.com");
  // In the website's package.json, beside its dependencies (Q715).
  expect(JSON.parse(readFileSync(join(root, "package.json"), "utf8"))).toEqual({
    dependencies: { "@get-spaka/email": "0.1.0" },
    spaka: {
      plugins: { "@get-spaka/email": { EMAIL_NAME: "True Line Bike Fit", EMAIL_FROM: "studio@truelinebikefit.com" } },
    },
  });
  expect(settingValues(root)).toEqual({ EMAIL_FROM: "studio@truelinebikefit.com", EMAIL_NAME: "True Line Bike Fit" });

  setPluginSetting(root, plugin, "EMAIL_FROM", "");
  expect(pluginSettings(root, plugin, "x.spaka.page")[0]).toMatchObject({ value: "hello@x.spaka.page", set: false });

  expect(() => setPluginSetting(root, plugin, "OTHER", "x")).toThrow("@get-spaka/email has no setting OTHER.");
  expect(() => setPluginSetting(root, plugin, "EMAIL_NAME", "a\nb")).toThrow("on one line");
  expect(() => setPluginSetting(root, plugin, "EMAIL_NAME", "x".repeat(201))).toThrow("at most 200");
});
