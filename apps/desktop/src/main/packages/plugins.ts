// Plugins (ADR 0020, Q638-Q643): packages under @get-spaka, published with
// provenance from get-spaka/plugins, that describe themselves in their
// package.json's `spaka` field: what they give a website, the secrets they
// need, and a Markdown file of their note for the agent. Spaka's rules take
// such a version whatever its age and downloads (Q638, Q657); add_package asks
// the maker for its required secrets (Q658); the website's settings show it
// in a Plugins group (Q656); its note becomes a skill of the website's agent.
// It may also declare settings, values that are not secret, kept in the
// website's folder (Q664); secrets kept by Spaka for its setup alone, never
// given to the website's server (`"server": false`, Q662); and a setup module
// Spaka runs to read its state and act, such as setting up a domain (Q663).
// get-spaka/plugins' scripts/plugin-field.ts reads the field the same way.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { skillFile } from "../skills/front-matter";

/** The scope of Spaka's plugins on npm (Q638). Others' packages are not read as plugins yet. */
export const PLUGIN_SCOPE = "@get-spaka/";
/** Where they are published from, with provenance (Q640). */
export const PLUGINS_REPOSITORY = "https://github.com/get-spaka/plugins";

export type PluginSecret = {
  name: string;
  purpose: string;
  where?: string;
  optional?: boolean;
  /** false: kept by Spaka for the plugin's setup, never given to the website's server (Q662). */
  server?: false;
};
/** A value of the plugin's that is not secret (Q664): `{domain}` in its default is the website's published domain. */
export type PluginSetting = { name: string; label: string; purpose: string; default?: string };
export type PluginField = {
  gives: string;
  secrets: PluginSecret[];
  settings?: PluginSetting[];
  /** The path of its setup module in the package (Q663). */
  setup?: string;
  agent?: string;
};
/** A plugin installed in a website: its field, and its note for the agent read from its file. */
export type Plugin = {
  name: string;
  version: string;
  gives: string;
  secrets: PluginSecret[];
  settings?: PluginSetting[];
  setup?: string;
  note?: string;
};

/** A secret's name, as modules read it: RESEND_API_KEY. */
const SECRET_NAME = /^[A-Z][A-Z0-9_]{0,63}$/;
/** What it gives is one sentence, shown in the website's settings. */
const MOST_GIVES = 160;
const MOST_SECRETS = 8;
const MOST_SETTINGS = 8;
const MOST_LABEL = 40;
/** The longest note for the agent Spaka reads. */
const MOST_NOTE_BYTES = 20 * 1024;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** The `spaka` field read, or what is wrong with it. */
export function readPluginField(field: unknown): PluginField | { problems: string[] } {
  if (!field || typeof field !== "object" || Array.isArray(field))
    return { problems: ["spaka must be an object: { gives, secrets, agent }."] };
  const f = field as Record<string, unknown>;
  const problems: string[] = [];
  const gives = text(f.gives);
  if (!gives) problems.push("spaka.gives must say in one sentence what the plugin gives a website.");
  else if (gives.length > MOST_GIVES) problems.push(`spaka.gives is longer than ${MOST_GIVES} characters.`);
  const secrets: PluginSecret[] = [];
  if (f.secrets !== undefined) {
    if (!Array.isArray(f.secrets)) problems.push("spaka.secrets must be a list.");
    else if (f.secrets.length > MOST_SECRETS) problems.push(`spaka.secrets lists more than ${MOST_SECRETS} secrets.`);
    else
      for (const [i, s] of f.secrets.entries()) {
        const secret = (s ?? {}) as Record<string, unknown>;
        const name = text(secret.name);
        const purpose = text(secret.purpose);
        if (!SECRET_NAME.test(name))
          problems.push(`spaka.secrets[${i}].name must be capitals, digits and underscores: RESEND_API_KEY.`);
        if (!purpose) problems.push(`spaka.secrets[${i}].purpose must say what the secret is for.`);
        if (secret.where !== undefined && !text(secret.where))
          problems.push(`spaka.secrets[${i}].where, when given, must say where to find it.`);
        if (secret.optional !== undefined && typeof secret.optional !== "boolean")
          problems.push(`spaka.secrets[${i}].optional must be true or false.`);
        if (secret.server !== undefined && typeof secret.server !== "boolean")
          problems.push(`spaka.secrets[${i}].server must be true or false.`);
        if (secrets.some((other) => other.name === name)) problems.push(`spaka.secrets names ${name} twice.`);
        secrets.push({
          name,
          purpose,
          ...(text(secret.where) ? { where: text(secret.where) } : {}),
          ...(secret.optional === true ? { optional: true } : {}),
          ...(secret.server === false ? { server: false as const } : {}),
        });
      }
  }
  const settings: PluginSetting[] = [];
  if (f.settings !== undefined) {
    if (!Array.isArray(f.settings)) problems.push("spaka.settings must be a list.");
    else if (f.settings.length > MOST_SETTINGS)
      problems.push(`spaka.settings lists more than ${MOST_SETTINGS} settings.`);
    else
      for (const [i, s] of f.settings.entries()) {
        const setting = (s ?? {}) as Record<string, unknown>;
        const name = text(setting.name);
        const label = text(setting.label);
        const purpose = text(setting.purpose);
        if (!SECRET_NAME.test(name))
          problems.push(`spaka.settings[${i}].name must be capitals, digits and underscores: EMAIL_FROM.`);
        if (!label || label.length > MOST_LABEL)
          problems.push(`spaka.settings[${i}].label must name it in at most ${MOST_LABEL} characters.`);
        if (!purpose) problems.push(`spaka.settings[${i}].purpose must say what the setting is for.`);
        if (setting.default !== undefined && (typeof setting.default !== "string" || setting.default.length > 200))
          problems.push(`spaka.settings[${i}].default, when given, must be text of at most 200 characters.`);
        if (settings.some((other) => other.name === name) || secrets.some((other) => other.name === name))
          problems.push(`spaka.settings names ${name} twice, or as a secret too.`);
        settings.push({
          name,
          label,
          purpose,
          ...(typeof setting.default === "string" && setting.default.trim() ? { default: setting.default.trim() } : {}),
        });
      }
  }
  let setup: string | undefined;
  if (f.setup !== undefined) {
    setup = text(f.setup);
    if (!/^[\w.-]+(\/[\w.-]+)*\.m?js$/.test(setup) || setup.split("/").includes(".."))
      problems.push("spaka.setup must be the path of a JavaScript module inside the package, such as dist/setup.js.");
  }
  let agent: string | undefined;
  if (f.agent !== undefined) {
    agent = text(f.agent);
    if (!/^[\w.-]+(\/[\w.-]+)*\.md$/.test(agent) || agent.split("/").includes(".."))
      problems.push("spaka.agent must be the path of a Markdown file inside the package, such as AGENT.md.");
  }
  return problems.length
    ? { problems }
    : {
        gives,
        secrets,
        ...(settings.length ? { settings } : {}),
        ...(setup ? { setup } : {}),
        ...(agent ? { agent } : {}),
      };
}

/** A repository's address as a person opens it, from package.json's field. */
function repositoryOf(repository: unknown): string | undefined {
  const raw = typeof repository === "string" ? repository : (repository as { url?: unknown } | undefined)?.url;
  if (typeof raw !== "string") return undefined;
  return raw
    .trim()
    .replace(/^git\+/, "")
    .replace(/^(?:git|ssh):\/\/(?:git@)?/, "https://")
    .replace(/\.git(#.*)?$/, "");
}

/**
 * Whether a version of a package is one of Spaka's plugins as published
 * (Q638, Q657): under @get-spaka, with a provenance, from get-spaka/plugins.
 * npm's registry refuses a provenance whose repository is not the one
 * package.json names, so the two together say where it was built.
 */
export function isSpakaRelease(
  name: string,
  manifest: { repository?: unknown; dist?: { attestations?: { provenance?: unknown } } } | undefined,
): boolean {
  return (
    name.startsWith(PLUGIN_SCOPE) &&
    !!manifest?.dist?.attestations?.provenance &&
    repositoryOf(manifest.repository) === PLUGINS_REPOSITORY
  );
}

/** A package's name as a skill's: @get-spaka/email is get-spaka-email. */
export const pluginSkillName = (name: string) =>
  name
    .replace(/^@/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * The plugin installed as `name` in the website's node_modules, or
 * undefined: not under @get-spaka, not installed, or without a readable
 * `spaka` field. A note that is missing, too large or outside the package is
 * left out.
 */
export function installedPlugin(projectDir: string, name: string): Plugin | undefined {
  if (!name.startsWith(PLUGIN_SCOPE)) return undefined;
  const dir = pluginDir(projectDir, name);
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  } catch {
    return undefined;
  }
  if (json.name !== name || json.spaka === undefined) return undefined;
  const field = readPluginField(json.spaka);
  if ("problems" in field) return undefined;
  let note: string | undefined;
  if (field.agent) {
    const file = resolve(dir, field.agent);
    const inside = !relative(dir, file).startsWith(`..${sep}`);
    try {
      if (inside && existsSync(file) && statSync(file).size <= MOST_NOTE_BYTES)
        note = readFileSync(file, "utf8").trim() || undefined;
    } catch {}
  }
  return {
    name,
    version: typeof json.version === "string" ? json.version : "",
    gives: field.gives,
    secrets: field.secrets,
    ...(field.settings ? { settings: field.settings } : {}),
    ...(field.setup ? { setup: field.setup } : {}),
    ...(note ? { note } : {}),
  };
}

/** The plugins among the website's own packages, as package.json lists them, in the order of their names. */
export function installedPlugins(projectDir: string): Plugin[] {
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(readFileSync(join(projectDir, "package.json"), "utf8"));
  } catch {
    return [];
  }
  const names = new Set<string>();
  for (const field of ["dependencies", "devDependencies", "optionalDependencies"]) {
    const deps = json[field];
    if (deps && typeof deps === "object") for (const name of Object.keys(deps)) names.add(name);
  }
  return [...names]
    .filter((name) => name.startsWith(PLUGIN_SCOPE))
    .sort()
    .flatMap((name) => installedPlugin(projectDir, name) ?? []);
}

/** The skill a plugin's note becomes for the website's agent: its name, description and SKILL.md. */
export function pluginSkill(plugin: Plugin): { name: string; description: string; text: string } | undefined {
  if (!plugin.note) return undefined;
  const name = pluginSkillName(plugin.name);
  const description = `How to use the plugin ${plugin.name}, installed in this website: ${plugin.gives.replace(/\.$/, "")}. Read it before writing a server module that uses it.`;
  const server = plugin.secrets.filter((s) => s.server !== false);
  const secrets = server.length
    ? `\n\nIts secrets, which the modules read from env: ${server.map((s) => `${s.name} (${s.purpose.replace(/\.$/, "")}${s.optional ? "; optional" : ""})`).join(", ")}. Ask for one with ask_secret, never in the conversation.`
    : "";
  const settings = plugin.settings?.length
    ? `\n\nIts settings, which the modules read from env too and the maker changes in the plugin's page of the website's settings: ${plugin.settings.map((s) => `${s.name} (${s.purpose.replace(/\.$/, "")})`).join(", ")}.`
    : "";
  return {
    name,
    description,
    text: skillFile({ name, description }, `${plugin.note}${secrets}${settings}\n`),
  };
}

/** The path of a plugin's package in the website, where its setup module is. */
export const pluginDir = (projectDir: string, name: string) => join(projectDir, "node_modules", ...name.split("/"));

/** The secrets of a plugin Spaka asks the maker for when it is added (Q658): those not optional. */
export const requiredSecrets = (plugin: Plugin) => plugin.secrets.filter((s) => !s.optional);

/** The secrets the website's plugins declare, each with its plugin's name, for its Secrets (Q658). */
export const declaredSecrets = (projectDir: string) =>
  installedPlugins(projectDir).flatMap((plugin) =>
    plugin.secrets.map((s) => ({
      plugin: plugin.name,
      name: s.name,
      purpose: s.purpose,
      ...(s.optional ? { optional: true } : {}),
      ...(s.server === false ? { server: false as const } : {}),
    })),
  );

/** The names of the secrets the website's plugins keep from its server (Q662): never given to modules or exports. */
export const keptFromServer = (projectDir: string) =>
  new Set(declaredSecrets(projectDir).flatMap((s) => (s.server === false ? [s.name] : [])));

/**
 * What the agent is told once a plugin is added (Q639, Q658): what it
 * gives, how its required secrets went, the optional ones it may ask for,
 * and the plugin's note, which is also a skill of the website's agent from
 * its next turn.
 */
export function pluginAddedText(plugin: Plugin, given: Record<string, boolean>): string {
  const lines = [`${plugin.name} is one of Spaka's plugins: ${plugin.gives}`];
  for (const secret of requiredSecrets(plugin))
    lines.push(
      given[secret.name]
        ? secret.server === false
          ? `Its secret ${secret.name} is given, kept by Spaka for the plugin's setup: modules never read it.`
          : `Its secret ${secret.name} is given: modules read it as env.${secret.name}.`
        : `Spaka asked the maker for its secret ${secret.name}, which they did not give: the plugin needs it, so tell them they can give it in the website's settings, in Secrets.`,
    );
  const optional = plugin.secrets.filter((s) => s.optional && s.server !== false);
  if (optional.length)
    lines.push(
      `It can also use ${optional.map((s) => `${s.name} (${s.purpose.replace(/\.$/, "")})`).join(", ")}: ask for ${optional.length === 1 ? "it" : "one"} with ask_secret when the maker wants what it brings.`,
    );
  if (plugin.setup)
    lines.push(
      "The maker sets it up in its page of the website's settings, in Plugins: tell them to go there for what it still needs.",
    );
  if (plugin.note) lines.push(`How to use it, from the plugin:\n\n${plugin.note}`);
  return lines.join("\n\n");
}
