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

/** A skill's name and description, from the text of its SKILL.md. */
export function parseSkill(text: string): SkillFront | { problem: string } {
  const front = FRONT.exec(text)?.[1];
  if (!front) return { problem: "SKILL.md does not start with a front matter block (--- … ---)." };
  const fields = fieldsOf(front);
  const said = (key: string) => {
    const value = fields[key];
    return typeof value === "string" || typeof value === "number" ? String(value).replace(/\s+/g, " ").trim() : "";
  };
  const name = said("name");
  if (!SKILL_NAME.test(name) || name.length > 64)
    return { problem: "Its name must be lowercase letters, digits and hyphens, at most 64 characters." };
  if (!said("description")) return { problem: "SKILL.md has no description." };
  // Claude's own field for when to read it: told with the rest, to every agent.
  const description = [said("description"), said("when_to_use")].filter(Boolean).join(" ");
  return { name, description, ...(fields["disable-model-invocation"] === true ? { manual: true as const } : {}) };
}

function fieldsOf(front: string): Record<string, unknown> {
  try {
    const fields: unknown = parse(front, { logLevel: "error" });
    if (fields && typeof fields === "object") return fields as Record<string, unknown>;
  } catch {
    // Often a colon in a description with no quotes, "Use it for: menus": each line is then a field, as it is written.
  }
  const lines = front.split(/\r?\n/).flatMap((line) => {
    const [, key, value] = /^([\w-]+):[ \t]*(.*)$/.exec(line) ?? [];
    return key ? [[key, value!.trim().replace(/^(["'])([\s\S]*)\1$/, "$2")] as const] : [];
  });
  return Object.fromEntries(lines);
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

/** The text of a SKILL.md after its front matter. */
export const skillBody = (text: string) => text.replace(FRONT, "");
