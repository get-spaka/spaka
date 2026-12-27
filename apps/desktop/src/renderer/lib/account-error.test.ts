import { expect, test } from "vitest";
import type { AgentStatus } from "../../shared/ipc";
import { accountErrorSettled } from "./account-error";
import { t } from "./strings";

const status = (over: Partial<AgentStatus>) =>
  ({ auth: "signed-out", accounts: { openai: false, vertex: false }, ...over }) as AgentStatus;
const { signInNeeded, accountNeeded, gcloudSignInNeeded, noAnswer } = t.errors;
const claude = "claude-opus-5-5";
const openai = "openai/gpt-6.2-sol";

test("Claude's error is settled once Claude is signed in, not before", () => {
  for (const auth of ["unknown", "signed-out", "signing-in"] as const)
    expect(accountErrorSettled(signInNeeded, status({ auth }), claude)).toBe(false);
  expect(accountErrorSettled(signInNeeded, status({ auth: "signed-in" }), claude)).toBe(true);
  expect(accountErrorSettled(signInNeeded, status({ auth: "signed-in", trouble: { claude: "ended" } }), claude)).toBe(
    false,
  );
});

test("Claude's error is not settled by the account of another model", () => {
  const connected = status({ accounts: { openai: true } as AgentStatus["accounts"] });
  expect(accountErrorSettled(signInNeeded, connected, openai)).toBe(false);
});

test("another account's error is settled once the model's account works", () => {
  const accounts = { openai: true, vertex: true } as AgentStatus["accounts"];
  for (const error of [accountNeeded, gcloudSignInNeeded]) {
    expect(accountErrorSettled(error, status({}), openai)).toBe(false);
    expect(accountErrorSettled(error, status({ accounts, trouble: { openai: "refused" } }), openai)).toBe(false);
    expect(accountErrorSettled(error, status({ accounts }), openai)).toBe(true);
    expect(accountErrorSettled(error, status({ auth: "unknown" }), claude)).toBe(false);
  }
});

test("an error that is not an account's stays", () => {
  expect(accountErrorSettled(noAnswer, status({ auth: "signed-in" }), claude)).toBe(false);
});
