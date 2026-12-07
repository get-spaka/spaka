import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { allSealed } from "../sealed";
import { type AccountError, type AccountState, deviceName, SpakaAccount } from "./spaka-account";

const vault = {
  encrypt: async (text: string) => Buffer.from([...text].reverse().join("")),
  decrypt: async (data: Buffer) => [...data.toString()].reverse().join(""),
};

/** Spaka's hosting, faked: it answers each path with the next of its answers. */
function hosting(answers: Record<string, ({ status: number; body?: unknown } | "offline")[]>) {
  const calls: { path: string; body?: unknown; auth?: string | null }[] = [];
  const fake: typeof fetch = async (input, init) => {
    const path = new URL(String(input)).pathname;
    calls.push({
      path,
      ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}),
      auth: new Headers(init?.headers).get("authorization"),
    });
    const answer = answers[path]?.shift();
    if (!answer || answer === "offline") throw new TypeError("fetch failed");
    return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), { status: answer.status });
  };
  return { fake, calls };
}

let dir: string;
let clock: number;
const states: AccountState[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "spaka-account-"));
  clock = Date.parse("2026-11-30T10:00:00.000Z");
  states.length = 0;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const account = async (fake: typeof fetch, wait?: (ms: number, signal: AbortSignal) => Promise<void>) => {
  // What an earlier one wrote is on disk before this one reads it.
  await allSealed();
  const made = new SpakaAccount({
    userData: dir,
    vault,
    device: () => "Matt's MacBook Air",
    api: "https://api.spaka.test/",
    fetch: fake,
    now: () => clock,
    wait:
      wait ??
      (async (ms) => {
        clock += ms;
      }),
    onChange: (state) => states.push(state),
  });
  await made.load();
  return made;
};

const started = { status: 202, body: { code: "the-code", expires: "2026-11-30T10:15:00.000Z", interval: 2 } };
const waiting = { status: 202, body: { status: "waiting", interval: 2 } };
const signedIn = {
  status: 200,
  body: {
    status: "signed-in",
    session: "the-session",
    email: "maker@example.com",
    expires: "2027-02-28T10:00:00.000Z",
  },
};

describe("the Spaka account", () => {
  test("signing in: the e-mail is asked for, the code polled until confirmed, the session kept encrypted", async () => {
    const { fake, calls } = hosting({
      "/auth/start": [started],
      "/auth/poll": [waiting, "offline", waiting, signedIn],
    });
    const spaka = await account(fake);
    expect(spaka.state()).toEqual({ status: "signed-out" });
    expect(await spaka.signIn(" Maker@Example.com")).toEqual({
      status: "signed-in",
      email: "maker@example.com",
      expires: "2027-02-28T10:00:00.000Z",
    });
    expect(calls[0]).toEqual({
      path: "/auth/start",
      body: { email: " Maker@Example.com", device: "Matt's MacBook Air" },
      auth: null,
    });
    // A moment offline did not end the sign-in.
    expect(calls.slice(1).map((c) => [c.path, c.body])).toEqual(Array(4).fill(["/auth/poll", { code: "the-code" }]));
    expect(clock - Date.parse("2026-11-30T10:00:00.000Z")).toBe(8000);
    expect(states.map((s) => s.status)).toEqual(["signing-in", "signed-in"]);
    expect(spaka.session()).toBe("the-session");
    // Kept by the vault, never in clear, and read again by a new start of the app.
    const file = join(dir, "spaka-account.bin");
    await allSealed();
    expect(readFileSync(file, "utf8")).not.toContain("the-session");
    expect((await account(fake)).session()).toBe("the-session");
  });

  test("the hosting's refusals keep their code, and the maker stays signed out", async () => {
    for (const [answer, code] of [
      [{ status: 400, body: { error: { code: "bad-email", message: "This is not an e-mail address." } } }, "bad-email"],
      [{ status: 429, body: { error: { code: "too-many-sign-ins", message: "Too many." } } }, "too-many-sign-ins"],
      [{ status: 500, body: { error: { code: "internal", message: "Spaka's hosting failed." } } }, "failed"],
      ["offline", "unreachable"],
    ] as const) {
      const spaka = await account(hosting({ "/auth/start": [answer] }).fake);
      const error = (await spaka.signIn("maker@example.com").catch((e) => e)) as AccountError;
      expect(error.code).toBe(code);
      expect(spaka.state()).toEqual({ status: "signed-out", error: code });
    }
  });

  test("a link not confirmed in time ends the sign-in, whatever the hosting answers", async () => {
    const polls = Array.from({ length: 1000 }, () => waiting);
    const spaka = await account(hosting({ "/auth/start": [started], "/auth/poll": polls }).fake);
    await expect(spaka.signIn("maker@example.com")).rejects.toMatchObject({ code: "sign-in-over" });
    expect(clock).toBeLessThan(Date.parse("2026-11-30T10:16:00.000Z"));
    expect(spaka.state()).toEqual({ status: "signed-out", error: "sign-in-over" });

    const over = { status: 410, body: { error: { code: "sign-in-over", message: "This sign-in is over." } } };
    const told = await account(hosting({ "/auth/start": [started], "/auth/poll": [over] }).fake);
    await expect(told.signIn("maker@example.com")).rejects.toMatchObject({ code: "sign-in-over" });
  });

  test("cancelling stops the polls at once and shows no error", async () => {
    const { fake, calls } = hosting({ "/auth/start": [started], "/auth/poll": [waiting, waiting, signedIn] });
    let polls = 0;
    const spaka: SpakaAccount = await account(fake, async (_ms, signal) => {
      if (++polls === 2) spaka.cancelSignIn();
      expect(polls === 2 ? signal.aborted : !signal.aborted).toBe(true);
    });
    await expect(spaka.signIn("maker@example.com")).rejects.toMatchObject({ code: "cancelled" });
    expect(calls.filter((c) => c.path === "/auth/poll")).toHaveLength(1);
    expect(spaka.state()).toEqual({ status: "signed-out" });
    expect(spaka.session()).toBeUndefined();
  });

  test("a new sign-in replaces the one waiting", async () => {
    const other = { status: 202, body: { ...started.body, code: "other-code" } };
    const { fake, calls } = hosting({ "/auth/start": [started, other], "/auth/poll": [signedIn] });
    const spaka = await account(fake, (_ms, signal) => {
      if (calls.length === 1) return new Promise((r) => signal.addEventListener("abort", () => r()));
      return Promise.resolve();
    });
    const first = spaka.signIn("old@example.com");
    await new Promise((r) => setTimeout(r, 0));
    expect(spaka.state()).toMatchObject({ status: "signing-in", email: "old@example.com" });
    const second = spaka.signIn("maker@example.com");
    await expect(first).rejects.toMatchObject({ code: "cancelled" });
    await expect(second).resolves.toMatchObject({ status: "signed-in" });
    expect(calls.find((c) => c.path === "/auth/poll")?.body).toEqual({ code: "other-code" });
  });

  test("signing out forgets the session here and ends it at the hosting, even offline", async () => {
    const { fake, calls } = hosting({ "/auth/start": [started], "/auth/poll": [signedIn], "/auth/sign-out": [] });
    const spaka = await account(fake);
    await spaka.signIn("maker@example.com");
    await spaka.signOut();
    expect(calls.at(-1)).toMatchObject({ path: "/auth/sign-out", auth: "Bearer the-session" });
    await allSealed();
    expect(existsSync(join(dir, "spaka-account.bin"))).toBe(false);
    expect(spaka.state()).toEqual({ status: "signed-out" });
  });

  test("the account and its websites; a session the hosting refuses, or past its date, is signed out", async () => {
    const me = { account: { id: "a", email: "maker@example.com", created: "2026-11-30" }, sites: [] };
    const refused = { status: 401, body: { error: { code: "signed-out", message: "Sign in." } } };
    const { fake, calls } = hosting({
      "/auth/start": [started, started],
      "/auth/poll": [signedIn, signedIn],
      "/account": [{ status: 200, body: me }, refused],
    });
    const spaka = await account(fake);
    await expect(spaka.account()).rejects.toMatchObject({ code: "signed-out" });
    await spaka.signIn("maker@example.com");
    expect(await spaka.account()).toEqual(me);
    expect(calls.at(-1)).toMatchObject({ path: "/account", auth: "Bearer the-session" });
    await expect(spaka.account()).rejects.toMatchObject({ code: "signed-out" });
    expect(spaka.state().status).toBe("signed-out");

    await spaka.signIn("maker@example.com");
    clock = Date.parse("2027-02-28T10:00:00.000Z");
    expect(spaka.state().status).toBe("signed-out");
    expect(spaka.session()).toBeUndefined();
  });

  test("the computer's name, as the maker knows it", () => {
    expect(deviceName("Matts-MacBook-Air.local")).toBe("Matts-MacBook-Air");
    expect(deviceName("DESKTOP-1A2B3C")).toBe("DESKTOP-1A2B3C");
    expect(deviceName("")).toBe("a computer");
  });
});
