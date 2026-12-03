// Plugins (ADR 0020, Q638-Q643): packages under @get-spaka, published with
// provenance from get-spaka/plugins, that describe themselves in their
// package.json's `spaka` field: what they give a website, the secrets they
// need, and a Markdown file of their note for the agent. Spaka's rules take
// such a version whatever its age and downloads (Q638, Q657); add_package asks
// the maker for its required secrets (Q658); the website's settings show it
// in a Plugins group (Q656); its note becomes a skill of the website's agent.
// get-spaka/plugins' scripts/plugin-field.ts reads the field the same way.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

/** The scope of Spaka's plugins on npm (Q638). Others' packages are not read as plugins yet. */
export const PLUGIN_SCOPE = "@get-spaka/";
/** Where they are published from, with provenance (Q640). */
export const PLUGINS_REPOSITORY = "https://github.com/get-spaka/plugins";

export type PluginSecret = { name: string; purpose: string; where?: string; optional?: boolean };
export type PluginField = { gives: string; secrets: PluginSecret[]; agent?: string };
/** A plugin installed in a website: its field, and its note for the agent read from its file. */
export type Plugin = { name: string; version: string; gives: string; secrets: PluginSecret[]; note?: string };

/** A secret's name, as modules read it: RESEND_API_KEY. */
const SECRET_NAME = /^[A-Z][A-Z0-9_]{0,63}$/;
/** What it gives is one sentence, shown in the website's settings. */
const MOST_GIVES = 160;
const MOST_SECRETS = 8;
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
        if (secrets.some((other) => other.name === name)) problems.push(`spaka.secrets names ${name} twice.`);
        secrets.push({
          name,
          purpose,
          ...(text(secret.where) ? { where: text(secret.where) } : {}),
          ...(secret.optional === true ? { optional: true } : {}),
        });
      }
  }
  let agent: string | undefined;
  if (f.agent !== undefined) {
    agent = text(f.agent);
    if (!/^[\w.-]+(\/[\w.-]+)*\.md$/.test(agent) || agent.split("/").includes(".."))
      problems.push("spaka.agent must be the path of a Markdown file inside the package, such as AGENT.md.");
  }
  return problems.length ? { problems } : { gives, secrets, ...(agent ? { agent } : {}) };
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
  const dir = join(projectDir, "node_modules", ...name.split("/"));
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
  const secrets = plugin.secrets.length
    ? `\n\nIts secrets, which the modules read from env: ${plugin.secrets.map((s) => `${s.name} (${s.purpose.replace(/\.$/, "")}${s.optional ? "; optional" : ""})`).join(", ")}. Ask for one with ask_secret, never in the conversation.`
    : "";
  return {
    name,
    description,
    text: `---\nname: ${name}\ndescription: ${JSON.stringify(description)}\n---\n\n${plugin.note}${secrets}\n`,
  };
}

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
    })),
  );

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
        ? `Its secret ${secret.name} is given: modules read it as env.${secret.name}.`
        : `Spaka asked the maker for its secret ${secret.name}, which they did not give: the plugin needs it, so tell them they can give it in the website's settings, in Secrets.`,
    );
  const optional = plugin.secrets.filter((s) => s.optional);
  if (optional.length)
    lines.push(
      `It can also use ${optional.map((s) => `${s.name} (${s.purpose.replace(/\.$/, "")})`).join(", ")}: ask for ${optional.length === 1 ? "it" : "one"} with ask_secret when the maker wants what it brings.`,
    );
  if (plugin.note) lines.push(`How to use it, from the plugin:\n\n${plugin.note}`);
  return lines.join("\n\n");
}
