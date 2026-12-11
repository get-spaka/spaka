// Antigravity's models, written by hand (Q797): Gemini 4 Neon by default,
// Carbon and Hydrogen, as the CLI 1.5.28 offers them on a Google AI plan
// (spike 6). Claude through Antigravity comes later, after a trial. A
// project's model id is "antigravity/gemini-4-neon"; the CLI's own id follows.
import type { Effort, ModelChoice } from "../../../shared/ipc";
import config from "./models.json";

type Configured = { id: string; name: string; default?: boolean; efforts: Effort[] };

export const AGY_MODELS: Configured[] = config.models as Configured[];

/** The models a maker signed in to Antigravity can pick. */
export function agyChoices(): ModelChoice[] {
  return AGY_MODELS.map((m) => ({
    id: `antigravity/${m.id}`,
    name: m.name,
    efforts: m.efforts,
    account: "antigravity" as const,
    ...(m.default ? { default: true } : {}),
  }));
}
