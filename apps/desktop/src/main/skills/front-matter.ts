// A skill's front matter (ADR 0010), read once here for every agent, and
// written anew for them with what they are given of it.
import { parse } from "yaml";

/** A skill's name, as the Agent Skills format allows it. */
export const SKILL_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export type SkillFront = {
  name: string;
  description: string;
  /** Only the maker starts it, by its name: Claude is not offered it. */
  manual?: true;
};

const FRONT = /^---\r?\n([\s\S]*?)\r?\n---/;
/** Far more than a skill says of itself: past it, the text is not a front matter to read. */
const MAX_FRONT = 16 * 1024;

/** A skill's name and description, from the text of its SKILL.md. */
export function parseSkill(text: string): SkillFront | { problem: string } {
  const front = FRONT.exec(text)?.[1];
  if (!front) return { problem: "SKILL.md does not start with a front matter block (--- … ---)." };
  if (front.length > MAX_FRONT) return { problem: "Its front matter is too long." };
  const said = (key: string) => field(front, key).replace(/\s+/g, " ").trim();
  const name = said("name");
  if (!SKILL_NAME.test(name) || name.length > 64)
    return { problem: "Its name must be lowercase letters, digits and hyphens, at most 64 characters." };
  const what = said("description");
  if (!what) return { problem: "SKILL.md has no description." };
  // Claude's own field for when to read it: told with the rest, to every agent.
  const when = said("when_to_use");
  // Half of a character, which YAML can spell, would make the file written anew unreadable.
  const description = [what, /^(~|null)$/i.test(when) ? "" : when]
    .filter(Boolean)
    .join(" ")
    .replace(/\p{Surrogate}/gu, "\ufffd");
  const manual = onlyByHand(front, said(MANUAL));
  return { name, description, ...(manual ? { manual: true as const } : {}) };
}

const MANUAL = "disable-model-invocation";

/**
 * Whether the skill waits for the maker. A value this reads otherwise than the
 * agents' kits would hand the skill to them: what does not say no says yes.
 */
function onlyByHand(front: string, value: string): boolean {
  if (new RegExp(`^\\?[ \\t]+["']?${MANUAL}`, "m").test(front)) return true;
  return !!value && !/^(false|no|off|0|~|null)$/i.test(value);
}

/**
 * One field of a front matter: its line and the indented ones that follow, read
 * as YAML by itself, so that a mistake in another field takes nothing from it.
 * What is not YAML, often a colon in a description with no quotes ("Use it for:
 * menus"), is the text as it is written.
 */
function field(front: string, key: string): string {
  const lines = front.split(/\r?\n/);
  const starts = new RegExp(`^(["']?)${key}\\1[ \\t]*:`);
  // Written twice, the last one counts, as for the agents' kits.
  const at = lines.findLastIndex((line) => starts.test(line));
  if (at < 0) return "";
  // A comment, at the margin too, ends no field.
  const rest = lines.slice(at + 1).filter((line) => !line.startsWith("#"));
  const end = rest.findIndex((line) => /^\S/.test(line));
  // Indented with tabs, which YAML refuses, as with spaces.
  const more = (end < 0 ? rest : rest.slice(0, end)).map((line) =>
    line.replace(/^\s+/, (by) => by.replaceAll("\t", "  ")),
  );
  const value = [lines[at]!.replace(starts, ""), ...more];
  try {
    // Every plain value as its text: 007 is a name, not seven.
    const read: unknown = parse(`_:${value.join("\n")}`, { schema: "failsafe", uniqueKeys: false, logLevel: "error" });
    const text = (read as { _?: unknown })._;
    if (typeof text === "string") return text;
  } catch {}
  return value
    .join(" ")
    .trim()
    .replace(/^(["'])([\s\S]*)\1$/, "$2");
}

/**
 * A SKILL.md as the agents get it, whoever wrote it: what Spaka read of its
 * front matter, and its text. Each agent's kit reads other fields, its own way,
 * which may do more than tell the agent something.
 */
export function skillFile({ name, description, manual }: SkillFront, body: string): string {
  // Claude's binary ends the front matter at the first "---", in a description too.
  const quoted = JSON.stringify(description).replace(/--/g, "-\\u002d");
  const head = [`name: ${name}`, `description: ${quoted}`, ...(manual ? ["disable-model-invocation: true"] : [])];
  return `---\n${head.join("\n")}\n---\n\n${body.trimStart()}`;
}

/** A skill's description as Spaka lists it to the agents that have no field of their own for one the maker alone starts. */
export const listedAs = ({ description, manual }: SkillFront) =>
  manual ? `${description} (Only when the maker asks for this skill.)` : description;

/** The text of a SKILL.md after its front matter. */
export const skillBody = (text: string) => text.replace(FRONT, "");
