import { expect, test } from "vitest";
import { moved, reorder } from "./account-order";

// Q808: the connected accounts' order for new websites, kept whole.

test("a row moved up, down, to the top and to the bottom", () => {
  const list = ["claude", "antigravity", "openai"];
  expect(moved(list, "openai", "antigravity")).toEqual(["claude", "openai", "antigravity"]);
  expect(moved(list, "claude", "antigravity")).toEqual(["antigravity", "claude", "openai"]);
  expect(moved(list, "openai", "claude")).toEqual(["openai", "claude", "antigravity"]);
  expect(moved(list, "claude", "openai")).toEqual(["antigravity", "openai", "claude"]);
});

test("the connected accounts first in their new order, the others as they were", () => {
  expect(reorder([], ["openai", "claude"])).toEqual([
    "openai",
    "claude",
    "chatgpt",
    "antigravity",
    "gemini",
    "vertex",
    "openrouter",
    "mistral",
  ]);
  expect(reorder(["mistral", "claude"], ["claude", "antigravity"]).slice(0, 3)).toEqual([
    "claude",
    "antigravity",
    "mistral",
  ]);
});
