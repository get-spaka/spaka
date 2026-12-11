// Antigravity's quota in the agent (Q801): its trouble, its time, its end.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { AgentStatus } from "../../shared/ipc";
import type { AgyAccount } from "./acp/account";
import { AcpSession } from "./acp/session";
import { Agent, type AgentOptions } from "./agent";

let quotaUntil: number | undefined;
let usedUp: boolean;
const usage = async () => {
  if (usedUp) quotaUntil = Date.now() + 60 * 60_000;
  return usedUp;
};
const agy = {
  connected: () => true,
  status: () => ({ signingIn: false, version: "1.5.28", ...(quotaUntil ? { quotaUntil } : {}) }),
  clearQuota: () => {
    quotaUntil = undefined;
  },
  asking: false,
  quotaUsedUp: usage,
  name: async (model: string) => `named by ${model}`,
  signIn: async () => true,
  signOut: async () => {},
  close: () => {
    closed++;
  },
} as unknown as AgyAccount & { quotaUsedUp: () => Promise<boolean> };

let statuses: AgentStatus[];
let closed = 0;
const agent = () =>
  new Agent({
    auth: { hasApiKey: false, env: () => ({}), cancelSignIn: () => {} },
    session: {},
    agy,
    dataFor: () => "",
    emitConversation: () => {},
    emitStatus: (s: AgentStatus) => statuses.push(s),
  } as unknown as AgentOptions);
const trouble = (a: Agent) => a.status().trouble?.antigravity;
// biome-ignore lint/suspicious/noExplicitAny: the private steps the session calls
const quota = (a: Agent) => (a as any).agyQuota();
// biome-ignore lint/suspicious/noExplicitAny: the private steps the session calls
const turn = (a: Agent, outcome: string) => (a as any).turnAccount("antigravity", outcome);

beforeEach(() => {
  vi.useFakeTimers();
  quotaUntil = undefined;
  usedUp = true;
  statuses = [];
  agy.quotaUsedUp = usage;
});
afterEach(() => vi.useRealTimers());

test("a quota used up blocks the account until its time, then goes by itself and the screens hear of it", async () => {
  const a = agent();
  quota(a);
  expect(trouble(a)).toBe("quota");
  await vi.advanceTimersByTimeAsync(59 * 60_000);
  expect(trouble(a)).toBe("quota");
  const told = statuses.length;
  await vi.advanceTimersByTimeAsync(2 * 60_000);
  expect(trouble(a)).toBeUndefined();
  expect(statuses.length).toBeGreaterThan(told);
});

test("a limit of a moment, with every limit left in agy usage, blocks nothing", async () => {
  usedUp = false;
  const a = agent();
  quota(a);
  await vi.advanceTimersByTimeAsync(0);
  expect(trouble(a)).toBeUndefined();
});

test("with no time known, the account is tried again after a while", async () => {
  const a = agent();
  agy.quotaUsedUp = async () => true;
  quota(a);
  await vi.advanceTimersByTimeAsync(9 * 60_000);
  expect(trouble(a)).toBe("quota");
  await vi.advanceTimersByTimeAsync(2 * 60_000);
  expect(trouble(a)).toBeUndefined();
});

test("a quota kept from before a restart stays until its time; one past is forgotten", () => {
  quotaUntil = Date.now() + 60_000;
  expect(trouble(agent())).toBe("quota");
  quotaUntil = Date.now() - 60_000;
  expect(trouble(agent())).toBeUndefined();
  expect(quotaUntil).toBeUndefined();
});

test("a turn done clears the quota; a refused sign-in is an ended sign-in, not a refused key", () => {
  quotaUntil = Date.now() + 60_000;
  const a = agent();
  turn(a, "ok");
  expect(trouble(a)).toBeUndefined();
  expect(quotaUntil).toBeUndefined();
  turn(a, "denied");
  expect(trouble(a)).toBe("ended");
});

test("an agy usage answer that comes after the quota was cleared keeps no time, and none comes back at the next launch", async () => {
  let answer: (usedUp: boolean) => void = () => {};
  agy.quotaUsedUp = () =>
    new Promise<boolean>((resolve) => {
      answer = (u) => {
        quotaUntil = Date.now() + 5 * 60 * 60_000;
        resolve(u);
      };
    });
  const a = agent();
  quota(a);
  turn(a, "ok");
  answer(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(quotaUntil).toBeUndefined();
  expect(trouble(agent())).toBeUndefined();
});

test("an agy usage that fails keeps the quota and tries again after a while", async () => {
  agy.quotaUsedUp = async () => {
    throw new Error("no window");
  };
  const a = agent();
  quota(a);
  await vi.advanceTimersByTimeAsync(0);
  expect(trouble(a)).toBe("quota");
  await vi.advanceTimersByTimeAsync(11 * 60_000);
  expect(trouble(a)).toBeUndefined();
});

test("a sign-in that finished clears the account's trouble; signing out too", async () => {
  const a = agent();
  turn(a, "denied");
  expect(trouble(a)).toBe("ended");
  await a.signInAntigravity();
  expect(trouble(a)).toBeUndefined();
  turn(a, "denied");
  await a.signOutAntigravity();
  expect(trouble(a)).toBeUndefined();
});

test("the app quitting ends a sign-in under way", () => {
  closed = 0;
  agent().close();
  expect(closed).toBe(1);
});

test("a sign-in starts the idle Antigravity sessions again, each the same session on its own project", async () => {
  const calls: string[] = [];
  const fake = (name: string, busy = false) =>
    Object.create(AcpSession.prototype, {
      busy: { value: busy },
      close: { value: () => calls.push(`close ${name}`) },
      start: { value: () => calls.push(`start ${name}`) },
    }) as AcpSession;
  const a = agent();
  // biome-ignore lint/suspicious/noExplicitAny: the agent's private state
  const inner = a as any;
  const shown = fake("shown");
  const other = fake("other");
  inner.current = { id: "p1" };
  inner.sessions.set("p1", shown);
  inner.sessions.set("p2", other);
  inner.sessions.set("p3", fake("working", true));
  await a.signInAntigravity();
  expect(calls).toEqual(["close shown", "start shown", "close other"]);
  expect(inner.sessions.get("p1")).toBe(shown);
});

test("an Antigravity model names through its CLI, by its own id; not while the quota is used up (Q799, Q801)", async () => {
  const a = agent();
  expect(await a.nameWebsite("antigravity/gemini-4-hydrogen", "Une boulangerie")).toBe("named by gemini-4-hydrogen");
  quota(a);
  expect(await a.nameWebsite("antigravity/gemini-4-hydrogen", "Une boulangerie")).toBeUndefined();
});
