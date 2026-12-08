import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { AccountTroubles, type CheckUrls, checkKey, outcomeOf, troubleOf } from "./account-trouble";

describe("the keys checked with the provider's list of models (Q776)", () => {
  let server: Server;
  let urls: CheckUrls;
  const seen: { url?: string; auth?: string; goog?: string }[] = [];
  beforeAll(async () => {
    server = createServer((req, res) => {
      seen.push({ url: req.url, auth: req.headers.authorization, goog: req.headers["x-goog-api-key"] as string });
      const key = req.headers.authorization?.slice(7) ?? (req.headers["x-goog-api-key"] as string);
      const status = { good: 200, bad: 401, unknown: 400, busy: 429, down: 503 }[key] ?? 200;
      res.writeHead(status).end("{}");
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    urls = {
      openai: `${base}/openai/v1/models`,
      gemini: `${base}/gemini/v1beta/models`,
      openrouter: `${base}/openrouter/api/v1/key`,
      mistral: `${base}/mistral/v1/models`,
    };
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  test("OpenAI's key goes as a bearer token, Gemini's in x-goog-api-key", async () => {
    await checkKey("openai", "good", urls);
    await checkKey("gemini", "good", urls);
    expect(seen.at(-2)).toMatchObject({ url: "/openai/v1/models", auth: "Bearer good" });
    expect(seen.at(-1)).toMatchObject({ url: "/gemini/v1beta/models", goog: "good" });
  });

  test("OpenRouter's and Mistral's keys go as bearer tokens, OpenRouter's to the key's own limits (Q761-Q762)", async () => {
    await checkKey("openrouter", "good", urls);
    await checkKey("mistral", "good", urls);
    expect(seen.at(-2)).toMatchObject({ url: "/openrouter/api/v1/key", auth: "Bearer good" });
    expect(seen.at(-1)).toMatchObject({ url: "/mistral/v1/models", auth: "Bearer good" });
    expect(await checkKey("openrouter", "bad", urls)).toBe("refused");
    expect(await checkKey("mistral", "bad", urls)).toBe("refused");
  });

  test("a key that works, or is only rate-limited, has no trouble", async () => {
    expect(await checkKey("openai", "good", urls)).toBeUndefined();
    expect(await checkKey("openai", "busy", urls)).toBeUndefined();
  });

  test("401 is a refused key, and Google's 400 too; a 503 is no answer", async () => {
    expect(await checkKey("openai", "bad", urls)).toBe("refused");
    expect(await checkKey("gemini", "unknown", urls)).toBe("refused");
    expect(await checkKey("openai", "unknown", urls)).toBeUndefined();
    expect(await checkKey("gemini", "down", urls)).toBe("unreachable");
  });

  test("no server at the address is no answer", async () => {
    expect(await checkKey("openai", "good", { ...urls, openai: "http://127.0.0.1:9/" })).toBe("unreachable");
  });
});

describe("what a failed turn says of its account", () => {
  test("the network's errors are no answer, a refusal is denied, anything else says nothing", () => {
    expect(outcomeOf("TypeError: fetch failed")).toBe("no-answer");
    expect(outcomeOf("getaddrinfo ENOTFOUND api.openai.com")).toBe("no-answer");
    expect(outcomeOf("401 Incorrect API key provided")).toBe("denied");
    expect(outcomeOf("Not logged in · Please run /login")).toBe("denied");
    expect(outcomeOf("The model produced an invalid tool call")).toBeUndefined();
    // OpenRouter's 403s for a flagged message or a key past its own limit: the key is good.
    expect(
      outcomeOf('403 {"error":{"message":"openai/gpt-6.2-sol requires moderation. Your input was flagged."}}'),
    ).toBeUndefined();
    expect(outcomeOf('403 {"error":{"message":"Key limit exceeded (total limit)."}}')).toBeUndefined();
    // OpenRouter short of credit and Mistral without billing are not refused keys (openrouter-mistral.md).
    expect(
      outcomeOf(
        '402: {"message":"This request would exceed your available credits given your current in-flight requests.","code":402}',
      ),
    ).toBeUndefined();
    expect(
      outcomeOf('Mistral API error (402): {"message":"You need a subscription to access this API."}'),
    ).toBeUndefined();
  });

  test("a refusal is a refused key on a key, an ended sign-in otherwise", () => {
    expect(troubleOf("denied", true)).toBe("refused");
    expect(troubleOf("denied", false)).toBe("ended");
    expect(troubleOf("no-answer", true)).toBe("unreachable");
    expect(troubleOf("ok", false)).toBeUndefined();
  });
});

describe("the troubles kept", () => {
  test("told only when they change; listed for the accounts still connected", () => {
    const changed = vi.fn();
    const troubles = new AccountTroubles(changed);
    troubles.set("openai", "refused");
    troubles.set("openai", "refused");
    troubles.set("chatgpt", "unreachable");
    expect(changed).toHaveBeenCalledTimes(2);
    expect(troubles.of(() => true)).toEqual({ openai: "refused", chatgpt: "unreachable" });
    expect(troubles.of((a) => a !== "openai")).toEqual({ chatgpt: "unreachable" });
    troubles.forgetUnreachable();
    expect(troubles.of(() => true)).toEqual({ openai: "refused" });
    troubles.set("openai", undefined);
    expect(troubles.of(() => true)).toBeUndefined();
  });
});
