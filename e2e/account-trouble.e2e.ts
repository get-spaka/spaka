import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { Page } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";

// An account that no longer works (Q774-Q776): the OpenAI and Gemini keys are
// checked with a fake of the providers' lists of models, which refuses one key
// and leaves another unanswered. With no account that works, the start screen
// is the list of accounts, the broken one first; with one that does not answer,
// a bar over the message box says so, and Try again asks once more.
describe("an account that no longer works", () => {
  let launched: LaunchedApp;
  let w: Page;
  let server: Server;
  // What the fake answers for each key; one not listed works.
  const answers: Record<string, number> = { "sk-e2e-refused": 401, "AIza-e2e-down": 503 };
  const invoke = (channel: string, ...args: unknown[]) =>
    launched.window.evaluate(
      // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
      ([channel, args]) => (window as any).spaka.invoke(channel, ...args),
      [channel, args] as const,
    );
  const until = async (read: () => Promise<unknown>, timeout = 10_000) => {
    timeout *= SLOW;
    const started = Date.now();
    for (;;) {
      const value = await read().catch(() => undefined);
      if (value) return value;
      if (Date.now() - started > timeout) throw new Error(`timed out waiting for: ${read}`);
      await new Promise((r) => setTimeout(r, 50));
    }
  };

  beforeAll(async () => {
    server = createServer((req, res) => {
      const key = req.headers.authorization?.slice("Bearer ".length) ?? String(req.headers["x-goog-api-key"]);
      res.writeHead(answers[key] ?? 200, { "content-type": "application/json" }).end("{}");
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    // Claude's binary is asked whether it is signed in, which a replayed agent skips: here it is not.
    launched = await launchApp({
      env: {
        SPAKA_AGENT_REPLAY: "",
        SPAKA_ACCOUNT_CHECKS: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      },
    });
    w = launched.window;
    await until(async () => (await invoke("agent:status")).auth === "signed-out", 30_000);
    await w.getByTestId("accounts-panel").waitFor();
  }, 60_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
    await new Promise<void>((r) => server.close(() => r()));
  });

  test("a refused key, the only account: the list puts it first, with its fix (Q774)", async () => {
    await invoke("agent:set-key", "openai", "sk-e2e-refused");
    await until(async () => (await invoke("agent:status")).trouble?.openai === "refused");
    const panel = w.getByTestId("accounts-panel");
    await until(async () => (await panel.locator("h1").textContent()) === "Your OpenAI key no longer works");
    const first = panel.locator("[data-testid^='accounts-']").first();
    expect(await first.getAttribute("data-testid")).toBe("accounts-openai");
    expect(await first.getAttribute("data-trouble")).toBe("refused");
    expect(await w.getByTestId("accounts-openai-open").textContent()).toBe("Replace the key…");
    await launched.capture("account-trouble-refused");

    // A new key that works: the start screen comes back.
    await w.getByTestId("accounts-openai-open").click();
    await w.getByTestId("accounts-openai-input").fill("sk-e2e-good");
    await w.getByTestId("accounts-openai-input").press("Enter");
    await until(async () => (await w.getByTestId("accounts-panel").count()) === 0);
    expect((await invoke("agent:status")).trouble).toBeUndefined();
  });

  test("a provider that does not answer: a bar over the message box, sending waits, Try again asks again (Q775)", async () => {
    await invoke("agent:set-key", "openai", null);
    await invoke("agent:set-key", "gemini", "AIza-e2e-down");
    await until(async () => (await invoke("agent:status")).trouble?.gemini === "unreachable");
    // A provider that does not answer may answer later: the start screen stays.
    const bar = w.getByTestId("account-bar");
    await bar.waitFor();
    expect(await bar.getAttribute("data-trouble")).toBe("unreachable");
    expect(await bar.textContent()).toContain("Spaka can't reach Google.");
    await w.getByTestId("message-input").fill("Un site pour un fleuriste");
    expect(await w.getByTestId("send").isDisabled()).toBe(true);
    await launched.capture("account-trouble-unreachable");

    answers["AIza-e2e-down"] = 200;
    await w.getByTestId("account-bar-action").click();
    await until(async () => (await w.getByTestId("account-bar").count()) === 0);
    // The bar's buttons are in the message box's form: they never send the message.
    expect(await w.getByTestId("message-input").inputValue()).toBe("Un site pour un fleuriste");
    await until(async () => !(await w.getByTestId("send").isDisabled()));
  });
});
