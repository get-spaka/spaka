// What a website says of itself in its package.json's `spaka` field (Q713):
// its kit, Basecoat for an app, daisyUI otherwise (ADR 0022, Q710), and its
// plugins' settings (Q664). The field travels with the website, into a copy,
// an export and a template; only Spaka writes it.
import type { ProjectSource } from "./source.ts";

/** The component kits a website is written in: daisyUI for a website (ADR 0006), Basecoat for an app (ADR 0022). */
export const KITS = ["daisyui", "basecoat"] as const;
export type Kit = (typeof KITS)[number];

/** A plugin's settings the maker chose, by the plugin's package name, then the setting's name. */
export type PluginSettingsByPlugin = Record<string, Record<string, string>>;

/** The `spaka` field as Spaka reads it, whatever the file holds. */
export type SiteField = { kit: Kit; plugins: PluginSettingsByPlugin };

/** The field of a package.json's parsed object; a missing or wrong part reads as its default. */
export function siteFieldOf(manifest: unknown): SiteField {
  const field = isObject(manifest) ? manifest.spaka : undefined;
  const raw = isObject(field) ? field : {};
  const kit = KITS.includes(raw.kit as Kit) ? (raw.kit as Kit) : "daisyui";
  const plugins: PluginSettingsByPlugin = {};
  if (isObject(raw.plugins))
    for (const [plugin, values] of Object.entries(raw.plugins))
      if (isObject(values))
        plugins[plugin] = Object.fromEntries(
          Object.entries(values).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
        );
  return { kit, plugins };
}

/** The website's field, read from its package.json; daisyUI and no settings when there is none or it does not read. */
export function siteField(source: ProjectSource): SiteField {
  const text = source.read("package.json");
  if (text === undefined) return siteFieldOf(undefined);
  try {
    return siteFieldOf(JSON.parse(text));
  } catch {
    return siteFieldOf(undefined);
  }
}

/** The website's kit. */
export function kitOf(source: ProjectSource): Kit {
  return siteField(source).kit;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
