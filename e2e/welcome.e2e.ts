import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";

// The welcome screen at first launch (Q769-Q772): with no account it shows the
// three steps beside the AI providers, with no way past it but connecting an
// account, which passes it for good. The key here is a stand-in: no request reaches Google.
const STAND_IN = "AIza-e2e-stand-in-not-a-key";

describe("the welcome screen", () => {
  let launched: LaunchedApp | undefined;
  const invoke = (channel: string, ...args: unknown[]) =>
    launched!.window.evaluate(
      // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
      ([channel, args]) => (window as any).spaka.invoke(channel, ...args),
      [channel, args] as const,
    );
  const settings = () => JSON.parse(readFileSync(join(launched!.dataDir, "settings.json"), "utf8"));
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
  // A fresh installation: Claude's binary is asked whether it is signed in, which a replayed agent skips.
  const fresh = async () => {
    launched = await launchApp({ welcome: true, env: { SPAKA_AGENT_REPLAY: "" } });
    await until(async () => (await invoke("agent:status")).auth === "signed-out", 30_000);
    await launched.window.getByTestId("welcome").waitFor();
    return launched.window;
  };
  afterEach(async () => {
    await launched?.close();
    launched = undefined;
  });

  test(
    "with no account it lists the seven providers in two lists, and cannot be skipped (Q771, Q782)",
    async () => {
      const w = await fresh();
      const listed = (group: string) =>
        w
          .getByTestId("welcome")
          .locator(`[data-group="${group}"]`)
          .locator(":scope > div > [data-testid]")
          .evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
      expect(await listed("plan")).toEqual(["welcome-claude", "welcome-chatgpt"]);
      expect(await listed("key")).toEqual([
        "welcome-openai",
        "welcome-gemini",
        "welcome-vertex",
        "welcome-openrouter",
        "welcome-mistral",
      ]);
      expect(await w.getByTestId("welcome").textContent()).toContain("Connect your AI");
      // Claude's three ways in are under its row (Q772).
      await w.getByTestId("welcome-claude-open").click();
      await w.getByTestId("welcome-claude-key").waitFor();
      await launched!.capture("welcome-first-launch");
      expect(await w.getByTestId("welcome-skip").count()).toBe(0);
      expect(settings().welcomeSeen).toBe(false);
    },
    90_000 * SLOW,
  );

  test(
    "a Gemini key pasted on it connects Gemini and passes it",
    async () => {
      const w = await fresh();
      await w.getByTestId("welcome-gemini-open").click();
      await w.getByTestId("welcome-gemini-input").fill(STAND_IN);
      await w.getByTestId("welcome-gemini-input").press("Enter");
      await until(async () => (await invoke("agent:status")).accounts.gemini === true);
      await until(async () => (await w.getByTestId("welcome").count()) === 0);
      await until(async () => settings().welcomeSeen === true);
      expect(readFileSync(join(launched!.dataDir, "accounts/keys.bin"), "utf8")).not.toContain(STAND_IN);
      // Removing the key later does not bring it back.
      await invoke("agent:set-key", "gemini", null);
      await w.getByTestId("accounts-panel").waitFor();
      expect(await w.getByTestId("welcome").count()).toBe(0);
    },
    90_000 * SLOW,
  );
});
