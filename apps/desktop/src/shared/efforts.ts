// The efforts the maker can pick for a model (Q272): those it accepts, none
// for a model that does not think (Devstral 2, slice 3 of openrouter-and-mistral).
import type { Effort, ModelChoice } from "./ipc";

const EFFORTS: Effort[] = ["low", "medium", "high"];

/**
 * The efforts a model accepts: none for one that does not think (Devstral 2);
 * low, medium and high for a model not on offer, whose own are not known.
 */
export function effortsOf(models: ModelChoice[], model: string): Effort[] {
  const choice = models.find((m) => m.id === model);
  return choice ? choice.efforts : EFFORTS;
}

/** The effort a model change keeps: the same if the new model accepts it, else medium, else its first; none to change without any. */
export function effortFor(allowed: Effort[], effort: Effort): Effort | undefined {
  if (!allowed.length || allowed.includes(effort)) return undefined;
  return allowed.includes("medium") ? "medium" : allowed[0];
}
