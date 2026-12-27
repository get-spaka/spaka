// When Claude counts as signed in to (#229): what settles the conversation's sign-in errors.
import { beforeEach, expect, test } from "vitest";
import { Agent, type AgentOptions } from "./agent";

let loggedIn: boolean;
let unsure: boolean;
let signedIn: number;
let at: number;
const agent = () =>
  new Agent({
    auth: {
      hasApiKey: false,
      env: () => ({}),
      status: async () => ({ loggedIn, method: loggedIn ? "claude.ai" : "none", ...(unsure ? { unsure } : {}) }),
    },
    session: {},
    dataFor: () => "",
    emitConversation: () => {},
    emitStatus: () => {},
    onClaudeSignedIn: (when: number) => {
      signedIn++;
      at = when;
    },
  } as unknown as AgentOptions);

beforeEach(() => {
  signedIn = 0;
  unsure = false;
});

test("a check the binary did not answer, then one it did: no sign-in was made", async () => {
  loggedIn = false;
  unsure = true;
  const a = agent();
  await a.checkSignIn();
  loggedIn = true;
  unsure = false;
  await a.signInChanged();
  expect(signedIn).toBe(0);
});

test("signed out, then signed in: told once", async () => {
  loggedIn = false;
  const a = agent();
  await a.checkSignIn();
  await a.signInChanged();
  expect(signedIn).toBe(0);
  loggedIn = true;
  await a.signInChanged();
  expect(signedIn).toBe(1);
  await a.checkSignIn();
  expect(signedIn).toBe(1);
});

test("a sign-in found at launch is not a new one: it may have ended", async () => {
  loggedIn = true;
  await agent().checkSignIn();
  expect(signedIn).toBe(0);
});

test("signing in over a sign-in that ended counts when it finishes, not when it starts or is cancelled", async () => {
  loggedIn = true;
  const a = agent();
  await a.checkSignIn();
  await a.signInChanged();
  await a.signInChanged(false);
  expect(signedIn).toBe(0);
  await a.signInChanged(true);
  expect(signedIn).toBe(1);
});

test("a sign-in made while the binary does not answer counts at its next answer, at the time it was made", async () => {
  loggedIn = false;
  const a = agent();
  await a.checkSignIn();
  unsure = true;
  const before = Date.now();
  const change = a.signInChanged(true);
  const after = Date.now();
  await change;
  expect(signedIn).toBe(0);
  unsure = false;
  loggedIn = true;
  await a.checkSignIn();
  expect(signedIn).toBe(1);
  expect(at).toBeGreaterThanOrEqual(before);
  expect(at).toBeLessThanOrEqual(after);
});

test("signed out, no answer, then signed in: a sign-in made elsewhere counts", async () => {
  loggedIn = false;
  const a = agent();
  await a.checkSignIn();
  unsure = true;
  await a.checkSignIn();
  unsure = false;
  loggedIn = true;
  await a.checkSignIn();
  expect(signedIn).toBe(1);
});

test("a sign-in the binary denies is forgotten", async () => {
  loggedIn = true;
  const a = agent();
  await a.checkSignIn();
  loggedIn = false;
  await a.signInChanged(true);
  expect(signedIn).toBe(0);
});
