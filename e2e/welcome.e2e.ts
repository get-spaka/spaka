import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";
import { writeFakeAgy } from "./fixtures/fake-agy.ts";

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
  const fresh = async (env: Record<string, string> = {}) => {
    launched = await launchApp({ welcome: true, env: { SPAKA_AGENT_REPLAY: "", ...env } });
    await until(async () => (await invoke("agent:status")).auth === "signed-out", 30_000);
    await launched.window.getByTestId("welcome").waitFor();
    return launched.window;
  };
  afterEach(async () => {
    await launched?.close();
    launched = undefined;
  });

  test(
    "with no account it lists the eight providers in two lists, and cannot be skipped (Q771, Q782, Q803)",
    async () => {
      const w = await fresh();
      const listed = (group: string) =>
        w
          .getByTestId("welcome")
          .locator(`[data-group="${group}"]`)
          .locator(":scope > div > [data-testid]")
          .evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
      // Google AI only on macOS until its Windows sandbox (plan antigravity.md, slice 9).
      const mac = process.platform === "darwin";
      expect(await listed("plan")).toEqual([
        "welcome-claude",
        "welcome-chatgpt",
        ...(mac ? ["welcome-antigravity"] : []),
      ]);
      if (mac) expect(await w.getByTestId("welcome-antigravity").textContent()).toContain("Google AI");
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

  // Q805: Google AI's sign-in stays in its row, with a fake of the CLI's own
  // `login`: waiting for the browser, then a code instead, which connects it.
  test.skipIf(process.platform !== "darwin")(
    "Google AI signs in in its row, with a code instead of the browser (Q805), then their order moved with the keys (Q808)",
    async () => {
      const dir = mkdtempSync(join(tmpdir(), "spaka-fake-agy-"));
      try {
        const w = await fresh({ SPAKA_AGY: writeFakeAgy(dir), SPAKA_AGY_FAKE_LOGIN: "1" });
        const row = w.getByTestId("welcome-antigravity");
        await w.getByTestId("welcome-antigravity-open").click();
        await w.getByTestId("welcome-antigravity-open-page").waitFor();
        expect(await row.textContent()).toContain("Finish signing in in your browser");
        await w.getByTestId("welcome-antigravity-use-code").click();
        await w.getByTestId("welcome-antigravity-code").waitFor();
        expect(await row.textContent()).toContain("paste the code it shows");
        // A wrong code first: refused, said as the code's, then a new sign-in for another.
        await w.getByTestId("welcome-antigravity-code").fill("bad");
        await w.getByTestId("welcome-antigravity-continue").click();
        await until(async () =>
          (await w.getByTestId("welcome").textContent())?.includes("Google didn't take that code"),
        );
        await w.getByTestId("welcome-antigravity-open").click();
        await w.getByTestId("welcome-antigravity-use-code").click();
        await w.getByTestId("welcome-antigravity-code").waitFor();
        await w.getByTestId("welcome-antigravity-code").fill("good");
        await w.getByTestId("welcome-antigravity-continue").click();
        await until(async () => (await invoke("agent:status")).accounts.antigravity === true);
        await until(async () => (await w.getByTestId("welcome").count()) === 0);
        // Q808: with a second account, their order atop Accounts; moved with the keys,
        // the handle keeps its focus and its new place is said.
        await invoke("agent:set-key", "gemini", STAND_IN);
        await invoke("settings:open", "agent");
        const handles = w.getByTestId("account-order-handle");
        await until(async () => (await handles.count()) === 2);
        const first = await w.getByTestId("account-order-row").first().getAttribute("data-account");
        await handles.first().focus();
        await w.keyboard.press("ArrowDown");
        await until(
          async () => (await w.getByTestId("account-order-row").last().getAttribute("data-account")) === first,
        );
        await until(async () =>
          w.evaluate(
            (account) => document.activeElement?.closest("[data-account]")?.getAttribute("data-account") === account,
            first,
          ),
        );
        expect(await w.getByTestId("account-order-said").textContent()).toMatch(/moved to 2 of 2/);
        expect(settings().accountOrder.indexOf(first)).toBeGreaterThan(-1);
        await w.keyboard.press("ArrowUp");
        await until(
          async () => (await w.getByTestId("account-order-row").first().getAttribute("data-account")) === first,
        );
        expect(await w.getByTestId("account-order-said").textContent()).toMatch(/moved to 1 of 2/);
      } finally {
        await launched?.close();
        launched = undefined;
        rmSync(dir, { recursive: true, force: true });
      }
    },
    90_000 * SLOW,
  );
});
