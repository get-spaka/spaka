import { expect, test } from "vitest";
import type { ConversationItem } from "../../shared/conversation";
import { signInErrorSettled } from "./sign-in-error";
import { t } from "./strings";

const failed = (error: string): ConversationItem => ({
  kind: "agent",
  id: "1-a",
  parts: [],
  status: "failed",
  error,
  at: 1000,
});

test("a sign-in error is settled by a sign-in made after it", () => {
  const item = failed(t.errors.signInNeeded);
  expect(signInErrorSettled(item, 2000)).toBe(true);
  // Never signed in to, or only before the message.
  expect(signInErrorSettled(item, 0)).toBe(false);
  expect(signInErrorSettled(item, 500)).toBe(false);
});

test("a turn begun before the sign-in and failed after it keeps its error", () => {
  const item = { ...failed(t.errors.signInNeeded), failedAt: 3000 } as ConversationItem;
  expect(signInErrorSettled(item, 2000)).toBe(false);
  expect(signInErrorSettled(item, 4000)).toBe(true);
});

test("the other errors stay", () => {
  for (const error of [t.errors.accountNeeded, t.errors.gcloudSignInNeeded, t.errors.noAnswer, t.errors.agentStopped])
    expect(signInErrorSettled(failed(error), 2000)).toBe(false);
});
