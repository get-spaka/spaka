// A plugin's settings (Q664): values that are not secret, such as the address
// a website's e-mails come from. The maker's choices are kept in the website's
// folder, .spaka/plugins.json, so they travel with it; the website's server
// modules read them from env as they read secrets, and the exports write them
// with them. A setting the maker left takes the plugin's default, where
// {domain} is the website's published domain: none until it is published.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { installedPlugins, type Plugin } from "./plugins";

export const PLUGIN_SETTINGS = ".spaka/plugins.json";
/** The longest value of a setting. */
const MOST_VALUE = 200;

type Stored = Record<string, Record<string, string>>;

/** A plugin's setting as the maker sees it: what it is, and its value, chosen or by default. */
export type PluginSettingValue = {
  name: string;
  label: string;
  purpose: string;
  /** The value the modules read: the maker's, else the default; none when the default needs a domain not known yet. */
  value?: string;
  /** The default, {domain} filled in when known. */
  default?: string;
  /** Whether the maker chose the value. */
  set: boolean;
};

function read(projectDir: string): Stored {
  try {
    const raw = JSON.parse(readFileSync(join(projectDir, PLUGIN_SETTINGS), "utf8"));
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const stored: Stored = {};
    for (const [plugin, values] of Object.entries(raw))
      if (values && typeof values === "object" && !Array.isArray(values))
        stored[plugin] = Object.fromEntries(
          Object.entries(values).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
        );
    return stored;
  } catch {
    return {};
  }
}

/** A default with {domain} filled in, or undefined when it needs a domain not known yet. */
export function filledDefault(value: string | undefined, domain: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  if (!value.includes("{domain}")) return value;
  return domain ? value.replaceAll("{domain}", domain) : undefined;
}

/** A plugin's settings, with their values in this website. */
export function pluginSettings(projectDir: string, plugin: Plugin, domain?: string): PluginSettingValue[] {
  const chosen = read(projectDir)[plugin.name] ?? {};
  return (plugin.settings ?? []).map((setting) => {
    const fallback = filledDefault(setting.default, domain);
    const own = chosen[setting.name];
    const value = own ?? fallback;
    return {
      name: setting.name,
      label: setting.label,
      purpose: setting.purpose,
      ...(value !== undefined ? { value } : {}),
      ...(fallback !== undefined ? { default: fallback } : {}),
      set: own !== undefined,
    };
  });
}

/** Every plugin's settings by name, as the website's server modules read them from env. */
export function settingValues(projectDir: string, domain?: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const plugin of installedPlugins(projectDir))
    for (const setting of pluginSettings(projectDir, plugin, domain))
      if (setting.value !== undefined) values[setting.name] = setting.value;
  return values;
}

/**
 * Chooses a setting's value; an empty one goes back to the default. Refused
 * for a setting the plugin does not declare, or a value too long or on more
 * than one line.
 */
export function setPluginSetting(projectDir: string, plugin: Plugin, name: string, value: string) {
  if (!plugin.settings?.some((s) => s.name === name)) throw new Error(`${plugin.name} has no setting ${name}.`);
  const trimmed = value.trim();
  if (trimmed.length > MOST_VALUE) throw new Error(`A setting's value is at most ${MOST_VALUE} characters.`);
  if (/[\r\n]/.test(trimmed)) throw new Error("A setting's value is on one line.");
  const stored = read(projectDir);
  const own = { ...(stored[plugin.name] ?? {}) };
  if (trimmed) own[name] = trimmed;
  else delete own[name];
  if (Object.keys(own).length) stored[plugin.name] = own;
  else delete stored[plugin.name];
  const file = join(projectDir, PLUGIN_SETTINGS);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(stored, null, 2)}\n`);
}
