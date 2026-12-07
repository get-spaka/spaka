// The GitHub account (Q587, Q589): the code, then the Spaka Publish app's
// install, then a token renewed as it ends; against GitHub faked as spike 5
// found it answers.
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { GitHubAccountState } from "../../shared/ipc";
import { allSealed } from "../sealed";
import { GitHubAccount, type GitHubError } from "./github-account";

const vault = {
  encrypt: async (text: string) => Buffer.from([...text].reverse().join("")),
  decrypt: async (data: Buffer) => [...data.toString()].reverse().join(""),
};

type Answer = { status?: number; body?: unknown } | "offline";

/** github.com and its API at one address, faked: each path answers with the next of its answers, the last one again. */
function github(answers: Record<string, Answer[]>) {
  const calls: { path: string; body?: Record<string, string>; auth?: string | null }[] = [];
  const fake: typeof fetch = async (input, init) => {
    const path = new URL(String(input)).pathname;
    calls.push({
      path,
      ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}),
      auth: new Headers(init?.headers).get("authorization"),
    });
    const list = answers[path];
    const answer = list && list.length > 1 ? list.shift() : list?.[0];
    if (!answer || answer === "offline") throw new TypeError("fetch failed");
    return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), {
      status: answer.status ?? 200,
    });
  };
  return { fake, calls };
}

let dir: string;
let clock: number;
const states: GitHubAccountState[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "spaka-github-"));
  clock = Date.parse("2026-12-01T10:00:00.000Z");
  states.length = 0;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const account = async (fake: typeof fetch, wait?: (ms: number, signal: AbortSignal) => Promise<void>) => {
  // What an earlier one wrote is on disk before this one reads it.
  await allSealed();
  const made = new GitHubAccount({
    userData: dir,
    vault,
    web: "https://github.test",
    api: "https://github.test",
    app: { clientId: "Iv-test", slug: "spaka-publish" },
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

const code = {
  body: {
    device_code: "dev",
    user_code: "WDJB-MJHT",
    verification_uri: "https://github.test/login/device",
    expires_in: 900,
    interval: 5,
  },
};
const pending = { body: { error: "authorization_pending" } };
const token = (n = 1) => ({
  body: {
    access_token: `token-${n}`,
    expires_in: 28800,
    refresh_token: `refresh-${n}`,
    refresh_token_expires_in: 15724800,
  },
});
const user = { body: { login: "camille-roux" } };
const none = { body: { total_count: 0, installations: [] } };
const installed = (selection = "selected") => ({
  body: {
    total_count: 1,
    installations: [{ id: 42, repository_selection: selection, account: { login: "camille-roux" } }],
  },
});

describe("connecting GitHub (Q589)", () => {
  test("the code, then the install looked for until found: connected, the token kept encrypted", async () => {
    const gh = github({
      "/login/device/code": [code],
      "/login/oauth/access_token": [pending, pending, token()],
      "/user": [user],
      "/user/installations": [none, none, installed()],
    });
    const a = await account(gh.fake);
    expect(await a.connect()).toEqual({ status: "connected", login: "camille-roux", installed: "selected" });
    expect(states.map((s) => s.status)).toEqual(["code", "install", "connected", "connected"]);
    expect(states[0]).toMatchObject({ status: "code", code: "WDJB-MJHT", expires: "2026-12-01T10:15:00.000Z" });
    // The Client ID alone: no secret is ever sent.
    expect(gh.calls[0]).toEqual({ path: "/login/device/code", body: { client_id: "Iv-test" }, auth: null });
    expect(gh.calls.filter((c) => c.path === "/login/oauth/access_token").at(-1)?.body).toEqual({
      client_id: "Iv-test",
      device_code: "dev",
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
    });
    expect(gh.calls.find((c) => c.path === "/user")?.auth).toBe("Bearer token-1");
    // Kept by the vault: nothing readable on disk.
    await allSealed();
    const file = readFileSync(join(dir, "github-account.bin"), "utf8");
    expect(file).not.toContain("token-1");
    expect(a.manageUrl()).toBe("https://github.test/settings/installations/42");
    expect(a.installUrl()).toBe("https://github.test/apps/spaka-publish/installations/new");
  });

  test("already installed: step 2 is ticked by itself", async () => {
    const gh = github({
      "/login/device/code": [code],
      "/login/oauth/access_token": [token()],
      "/user": [user],
      "/user/installations": [installed("all")],
    });
    expect(await (await account(gh.fake)).connect()).toEqual({
      status: "connected",
      login: "camille-roux",
      installed: "all",
    });
    expect(states.map((s) => s.status)).not.toContain("install");
  });

  test("slow_down waits 5 s more; a moment offline does not end it", async () => {
    const waits: number[] = [];
    const gh = github({
      "/login/device/code": [code],
      "/login/oauth/access_token": [{ body: { error: "slow_down" } }, "offline", token()],
      "/user": [user],
      "/user/installations": [installed()],
    });
    const a = await account(gh.fake, async (ms) => {
      waits.push(ms);
      clock += ms;
    });
    await a.connect();
    expect(waits).toEqual([5000, 10000, 10000]);
  });

  test.each([
    ["the code entered too late", { body: { error: "expired_token" } }, "code-over"],
    ["Spaka refused on GitHub", { body: { error: "access_denied" } }, "denied"],
  ] as const)("%s ends it, said", async (_what, answer, error) => {
    const gh = github({ "/login/device/code": [code], "/login/oauth/access_token": [answer] });
    const a = await account(gh.fake);
    await expect(a.connect()).rejects.toMatchObject({ code: error } satisfies Partial<GitHubError>);
    expect(a.state()).toEqual({ status: "signed-out", error });
  });

  test("the 15 minutes past, it ends", async () => {
    const gh = github({ "/login/device/code": [code], "/login/oauth/access_token": [pending] });
    const a = await account(gh.fake);
    await expect(a.connect()).rejects.toMatchObject({ code: "code-over" });
  });

  test("cancelled while waiting for the install: the token got is forgotten too", async () => {
    let a!: GitHubAccount;
    let looked = 0;
    const gh = github({
      "/login/device/code": [code],
      "/login/oauth/access_token": [token()],
      "/user": [user],
      "/user/installations": [none],
    });
    a = await account(gh.fake, async (ms, signal) => {
      clock += ms;
      if (ms === 3000 && ++looked === 2) a.cancel();
      if (signal.aborted) return;
    });
    await expect(a.connect()).rejects.toMatchObject({ code: "cancelled" });
    expect(a.state()).toEqual({ status: "signed-out" });
    await allSealed();
    expect(existsSync(join(dir, "github-account.bin"))).toBe(false);
  });
});

describe("once connected", () => {
  const connected = async (more: Record<string, Answer[]> = {}) => {
    const gh = github({
      "/login/device/code": [code],
      "/login/oauth/access_token": [token(1)],
      "/user": [user],
      "/user/installations": [installed()],
      ...more,
    });
    const a = await account(gh.fake);
    await a.connect();
    return { a, gh };
  };

  test("a token that ends soon is renewed first, without a secret, the new refresh token kept", async () => {
    const { a, gh } = await connected();
    expect(await a.token()).toBe("token-1");
    clock += 8 * 3600_000 - 60_000;
    gh.calls.length = 0;
    // The renewal's answer: the next of the path's answers.
    const renewed = github({ "/login/oauth/access_token": [token(2), token(3)] });
    const b = await account(renewed.fake);
    expect(await b.token()).toBe("token-2");
    expect(renewed.calls[0]?.body).toEqual({
      client_id: "Iv-test",
      grant_type: "refresh_token",
      refresh_token: "refresh-1",
    });
    clock += 8 * 3600_000;
    expect(await b.token()).toBe("token-3");
    expect(renewed.calls[1]?.body?.refresh_token).toBe("refresh-2");
  });

  test("a renewal GitHub refuses forgets the account: connect again", async () => {
    await connected();
    clock += 9 * 3600_000;
    const refused = github({ "/login/oauth/access_token": [{ body: { error: "bad_refresh_token" } }] });
    const b = await account(refused.fake);
    await expect(b.token()).rejects.toMatchObject({ code: "signed-out" });
    expect(b.state()).toEqual({ status: "signed-out", error: "signed-out" });
  });

  test("the install removed on GitHub since: read again, the account waits for it", async () => {
    await connected();
    const later = github({ "/user/installations": [none] });
    const b = await account(later.fake);
    expect(await b.findInstall()).toBe(false);
    expect(b.state()).toEqual({ status: "install", login: "camille-roux", waiting: false });
    expect((await account(later.fake)).manageUrl()).toBeUndefined();
  });

  test("a call refused with 401 is sent once more with a renewed token", async () => {
    const { a } = await connected();
    const api = github({
      "/repos/camille-roux/terra-lenta": [{ status: 401 }, { body: { full_name: "camille-roux/terra-lenta" } }],
      "/login/oauth/access_token": [token(2)],
    });
    const b = await account(api.fake);
    const answer = await b.request("/repos/camille-roux/terra-lenta");
    expect(await answer.json()).toEqual({ full_name: "camille-roux/terra-lenta" });
    expect(api.calls.map((c) => [c.path, c.auth])).toEqual([
      ["/repos/camille-roux/terra-lenta", "Bearer token-1"],
      ["/login/oauth/access_token", null],
      ["/repos/camille-roux/terra-lenta", "Bearer token-2"],
    ]);
    expect(a.login()).toBe("camille-roux");
  });

  test("disconnect forgets it on this computer", async () => {
    const { a } = await connected();
    a.disconnect();
    expect(a.state()).toEqual({ status: "signed-out" });
    await allSealed();
    expect(existsSync(join(dir, "github-account.bin"))).toBe(false);
  });
});
