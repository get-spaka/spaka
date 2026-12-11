// A new website's name (Q407, Q408), asked of a small model once the website is
// created: the name drawn from the maker's first sentence shows at once, and
// this one takes its place when it comes, unless the maker renamed the website
// meanwhile. The model is the settings' choice, by default the small model of
// the account the website runs on.
import { type AgentAccount, accountOf } from "../../shared/ipc";

/**
 * The small model of each account: the one that names a website by default.
 * Mistral Small 4 names the websites made on a Mistral key without being one
 * the agent is offered (Q762).
 */
export const NAMING_DEFAULTS: Record<AgentAccount, string> = {
  claude: "claude-haiku-5-5",
  gemini: "gemini/gemini-3.8-flash",
  vertex: "vertex/gemini-3.8-flash",
  openai: "openai/gpt-6.1-terra",
  chatgpt: "chatgpt/gpt-6.1-terra",
  // Q799: Hydrogen at low names the websites of Antigravity's account.
  antigravity: "antigravity/gemini-4-hydrogen",
  openrouter: "openrouter/openai/gpt-6.1-terra",
  mistral: "mistral/mistral-small-2603",
};

/**
 * The models that may name a website: those on offer, with the small model of
 * each of their accounts that names without being on offer (Mistral Small 4).
 */
export function namingOffered(models: { id: string; account: AgentAccount }[]): string[] {
  // Antigravity names websites once slice 5 asks its CLI (Q799); until then, none of its models.
  models = models.filter((m) => m.account !== "antigravity");
  const ids = models.map((m) => m.id);
  const small = [...new Set(models.map((m) => NAMING_DEFAULTS[m.account]))].filter((id) => !ids.includes(id));
  return [...ids, ...small];
}

export const NAMING_INSTRUCTIONS =
  "You name websites and web apps. Given what a maker wrote about the website or app they want, answer with a name for it, and nothing else: " +
  "two to five words, in the language they wrote in, the business's or the person's own name if they gave one. " +
  "No quotes, no punctuation at the end, no explanation.";

/**
 * The model that names a website on `websiteModel`, of the models on offer: the
 * settings' choice, else the small model of the website's account, else the
 * website's own model.
 */
export function namingModelFor(setting: string, websiteModel: string, offered: string[]): string | undefined {
  if (setting !== "auto" && offered.includes(setting)) return setting;
  const small = NAMING_DEFAULTS[accountOf(websiteModel)];
  if (offered.includes(small)) return small;
  return offered.includes(websiteModel) ? websiteModel : undefined;
}

/** The name in a model's reply: its first line, without quotes, a label or a final stop; none if it is not a name. */
export function nameFromReply(reply: string | undefined): string | undefined {
  const line = reply
    ?.split("\n")
    .map((l) => l.trim())
    .find(Boolean);
  if (!line) return undefined;
  const name = line
    .replace(/^(name|nom)\s*:\s*/i, "")
    .replace(/^[\s"'“”«»*_`]+|[\s"'“”«»*_`]+$/g, "")
    .replace(/[.!?,;:]+$/, "")
    .trim();
  if (!name || name.length > 60 || name.split(/\s+/).length > 8) return undefined;
  return name;
}
