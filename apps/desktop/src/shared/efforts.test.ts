import { expect, test } from "vitest";
import { effortFor, effortsOf } from "./efforts";
import type { ModelChoice } from "./ipc";

const models: ModelChoice[] = [
  { id: "mistral/mistral-large-4", name: "Mistral Large 4", efforts: ["low", "medium", "high"], account: "mistral" },
  { id: "mistral/mistral-medium-3.5", name: "Mistral Medium 3.5", efforts: ["high"], account: "mistral" },
  { id: "mistral/devstral-2512", name: "Devstral 2", efforts: [], account: "mistral" },
];

test("a model that does not think offers no effort; one not on offer, the usual three", () => {
  expect(effortsOf(models, "mistral/devstral-2512")).toEqual([]);
  expect(effortsOf(models, "mistral/mistral-medium-3.5")).toEqual(["high"]);
  expect(effortsOf(models, "openai/gpt-6-luna")).toEqual(["low", "medium", "high"]);
});

test("a model change keeps the effort if it can, else medium, else the model's first, and none for no effort", () => {
  expect(effortFor(["low", "medium", "high"], "high")).toBeUndefined();
  expect(effortFor(["low", "medium", "high"], "max")).toBe("medium");
  expect(effortFor(["high"], "medium")).toBe("high");
  expect(effortFor([], "medium")).toBeUndefined();
});
