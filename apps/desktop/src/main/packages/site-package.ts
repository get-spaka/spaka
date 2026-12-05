// A website's package.json, which every project has (Q715), and its `spaka`
// field: the kit (ADR 0022, Q710) and the plugins' settings (Q664). Only
// Spaka writes the field. It keeps the value it last read or wrote for each
// website, so that it can put the field back after the agent rewrote the
// file, as it puts back the dependencies (Q536).
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Kit, type PluginSettingsByPlugin, type SiteField, siteFieldOf } from "@spaka/runtime";

/** Where the plugins' settings were kept before Q715; a website that has it gives it up when opened. */
export const OLD_PLUGIN_SETTINGS = ".spaka/plugins.json";

/** The field Spaka last read or wrote for each website folder. */
const known = new Map<string, SiteField>();

type Manifest = Record<string, unknown>;

function manifestFile(projectDir: string) {
  return join(projectDir, "package.json");
}

/** package.json's object; undefined when there is none, null when it does not read as one. */
function readManifest(projectDir: string): Manifest | undefined | null {
  const file = manifestFile(projectDir);
  if (!existsSync(file)) return undefined;
  try {
    const json = JSON.parse(readFileSync(file, "utf8"));
    return json && typeof json === "object" && !Array.isArray(json) ? json : null;
  } catch {
    return null;
  }
}

function writeManifest(projectDir: string, json: Manifest) {
  writeFileSync(manifestFile(projectDir), `${JSON.stringify(json, null, 2)}\n`);
}

/** The field as written: what is at its default left out, and no field at all when nothing is left. */
function withField(json: Manifest, field: SiteField): Manifest {
  const written: Record<string, unknown> = {};
  if (field.kit !== "daisyui") written.kit = field.kit;
  const plugins = Object.fromEntries(Object.entries(field.plugins).filter(([, v]) => Object.keys(v).length));
  if (Object.keys(plugins).length) written.plugins = plugins;
  const next: Manifest = { ...json };
  if (Object.keys(written).length) next.spaka = written;
  else delete next.spaka;
  return next;
}

/** The website's field, as Spaka last knew it, else as its package.json says. */
export function readSiteField(projectDir: string): SiteField {
  const field = siteFieldOf(readManifest(projectDir) ?? undefined);
  known.set(projectDir, field);
  return field;
}

/**
 * Changes the field. Refused while package.json does not read as JSON, which
 * the maker or the agent corrects first.
 */
export function writeSiteField(projectDir: string, change: (field: SiteField) => SiteField): SiteField {
  const json = readManifest(projectDir);
  if (json === null) throw new Error("package.json does not read as JSON: correct it first.");
  const field = change(siteFieldOf(json ?? undefined));
  writeManifest(projectDir, withField(json ?? { private: true, type: "module" }, field));
  known.set(projectDir, field);
  return field;
}

/** The plugins' settings the maker chose for this website. */
export function pluginSettingsOf(projectDir: string): PluginSettingsByPlugin {
  return readSiteField(projectDir).plugins;
}

/** Writes them. */
export function writePluginSettings(projectDir: string, plugins: PluginSettingsByPlugin) {
  writeSiteField(projectDir, (field) => ({ ...field, plugins }));
}

/** The package.json Spaka writes for a project that has none (Q715). */
const NEW_MANIFEST = { private: true, type: "module" };

/** Whether a package.json's text is the one Spaka wrote for a new project, untouched since. */
export function isNewManifest(text: string): boolean {
  try {
    const json = JSON.parse(text);
    return (
      !!json &&
      typeof json === "object" &&
      Object.keys(json).length === 2 &&
      json.private === true &&
      json.type === "module"
    );
  } catch {
    return false;
  }
}

/**
 * Makes sure a project has its package.json (Q715): written when missing, and
 * the plugins' settings of .spaka/plugins.json moved into its field, the old
 * file then removed. Run when a project is made or opened.
 */
export function ensureSitePackage(projectDir: string) {
  const json = readManifest(projectDir);
  if (json === undefined) writeManifest(projectDir, { ...NEW_MANIFEST });
  const old = join(projectDir, OLD_PLUGIN_SETTINGS);
  if (json !== null && existsSync(old)) {
    let moved: PluginSettingsByPlugin = {};
    try {
      moved = siteFieldOf({ spaka: { plugins: JSON.parse(readFileSync(old, "utf8")) } }).plugins;
    } catch {}
    // What package.json already says wins over the old file.
    writeSiteField(projectDir, (field) => ({ ...field, plugins: { ...moved, ...field.plugins } }));
    rmSync(old, { force: true });
  }
  readSiteField(projectDir);
}

/**
 * After the agent wrote package.json: its `spaka` field put back as Spaka
 * last knew it. What the agent is told, when there was something to put back.
 */
export function putBackSiteField(projectDir: string): string | undefined {
  const before = known.get(projectDir);
  const json = readManifest(projectDir);
  if (!before || !json) return undefined;
  const now = siteFieldOf(json);
  if (JSON.stringify(withField({}, now)) === JSON.stringify(withField({}, before))) return undefined;
  writeManifest(projectDir, withField(json, before));
  return "Spaka put package.json's \"spaka\" field back as it was: it holds the website's kit and its plugins' settings, which only Spaka changes.";
}

/**
 * The agent's set_kit (Q715): a project with no page yet becomes an app,
 * written with Basecoat (ADR 0022). Refused once a page exists, since the kit
 * never changes after that.
 */
export function setKit(projectDir: string, kit: Kit, hasPages: boolean): string {
  const field = readSiteField(projectDir);
  if (field.kit === kit) return `The website is already written with ${kitName(kit)}.`;
  if (hasPages) return `The website already has pages written with ${kitName(field.kit)}: its kit no longer changes.`;
  writeSiteField(projectDir, (f) => ({ ...f, kit }));
  return `The website is now written with ${kitName(kit)}.`;
}

/** Whether the website has a page yet: a .liquid file anywhere under pages/. */
export function hasPages(projectDir: string): boolean {
  try {
    return readdirSync(join(projectDir, "pages"), { recursive: true }).some((f) => String(f).endsWith(".liquid"));
  } catch {
    return false;
  }
}

export function kitName(kit: Kit): string {
  return kit === "basecoat" ? "Basecoat" : "daisyUI";
}
