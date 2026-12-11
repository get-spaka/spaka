import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";

// The accounts (Q269, Q275): with no account, the start screen is the list of
// accounts (Q774); a key connects its account, whose models the selector then
// lists, grouped by account; the settings' Accounts page shows all four. The
// key here is a stand-in: no request reaches Google.
const STAND_IN = "AIza-e2e-stand-in-not-a-key";

describe("the accounts", () => {
  let launched: LaunchedApp;
  let w: Page;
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
  const groups = () =>
    w
      .getByTestId("model-select")
      .locator("optgroup")
      .evaluateAll((els) =>
        els.map(
          (g) =>
            `${g.getAttribute("label")}: ${[...g.querySelectorAll("option")].map((o) => o.textContent).join(", ")}`,
        ),
      );

  beforeAll(async () => {
    // The binary is asked whether it is signed in, which a replayed agent skips.
    launched = await launchApp({ env: { SPAKA_AGENT_REPLAY: "" } });
    w = launched.window;
    await w.getByTestId("accounts-panel").waitFor();
    // A fresh installation: Claude's binary is not signed in.
    await until(async () => (await invoke("agent:status")).auth === "signed-out", 30_000);
  }, 60_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
  });

  test("with no account, the start screen becomes the list of accounts, with nothing to send (Q774)", async () => {
    const panel = w.getByTestId("accounts-panel");
    expect(await panel.locator("h1").textContent()).toBe("Connect your AI");
    for (const id of ["claude", "chatgpt", "openai", "gemini", "vertex"])
      expect(await w.getByTestId(`accounts-${id}`).count()).toBe(1);
    expect(await w.getByTestId("message-input").count()).toBe(0);
    await launched.capture("accounts-first-launch");
  });

  test("a Gemini key pasted in the list connects Gemini: its models are offered, its default chosen (Q414)", async () => {
    await w.getByTestId("accounts-gemini-open").click();
    await w.getByTestId("accounts-gemini-input").fill(STAND_IN);
    await w.getByTestId("accounts-gemini-input").press("Enter");
    await until(async () => (await w.getByTestId("accounts-panel").count()) === 0);
    const status = await invoke("agent:status");
    expect(status.accounts).toEqual({
      chatgpt: false,
      antigravity: false,
      openai: false,
      gemini: true,
      vertex: false,
      openrouter: false,
      mistral: false,
    });
    expect(await groups()).toEqual(["Gemini: Gemini 4 Hydrogen, Gemini 4 Carbon, Gemini 4 Neon, Gemini 3.8 Flash"]);
    expect(await w.getByTestId("model-select").inputValue()).toBe("gemini/gemini-4-neon");
    expect(await w.getByTestId("account-bar").count()).toBe(0);
    await w.getByTestId("message-input").fill("Un site pour un fleuriste");
    expect(await w.getByTestId("send").isDisabled()).toBe(false);
    // Kept encrypted, never as typed.
    expect(readFileSync(join(launched.dataDir, "accounts/keys.bin"), "utf8")).not.toContain(STAND_IN);
    await launched.capture("accounts-gemini-connected");
  });

  test("the settings' Accounts page shows the four accounts; removing the key brings the list back", async () => {
    await invoke("settings:open", "agent");
    await until(async () => (await w.getByTestId("settings-title").textContent()) === "Accounts");
    // The panel asks for the accounts as it opens.
    await until(async () => (await w.locator('[data-setting="gemini-key"]').textContent())?.includes("kept"));
    for (const id of ["account", "api-key", "chatgpt", "openai-key", "gemini-key", "vertex-key", "vertex-gcloud"])
      expect(await w.locator(`[data-setting="${id}"]`).count()).toBe(1);
    expect(await w.locator('[data-setting="gemini-key"]').textContent()).toContain("kept");
    expect(await w.getByTestId("chatgpt-sign-in").textContent()).toBe("Sign in…");
    // New websites get a connected account's model.
    expect(await w.getByTestId("new-model").inputValue()).toBe("gemini/gemini-4-neon");
    await launched.capture("accounts-settings");
    await w.getByTestId("gemini-key-remove").click();
    await until(async () => (await invoke("agent:status")).accounts.gemini === false);
    await w.getByTestId("settings-close").click();
    await w.getByTestId("accounts-panel").waitFor();
  });

  test("an OpenAI key typed in the settings connects OpenAI's models; the selector also offers to connect another", async () => {
    await invoke("settings:open", "agent");
    await w.getByTestId("openai-key-use").click();
    await w.getByTestId("openai-key-input").fill("sk-e2e-stand-in-not-a-key");
    await w.getByTestId("openai-key-input").press("Enter");
    await until(async () => (await invoke("agent:status")).accounts.openai === true);
    await w.getByTestId("settings-close").click();
    await until(async () => (await w.getByTestId("accounts-panel").count()) === 0);
    expect(await groups()).toEqual(["OpenAI: GPT-6.1 Terra, GPT-6.1 Sol, GPT-6.2 Sol, GPT-6.2 Astra"]);
    await w.getByTestId("model-select").selectOption("connect-another-account");
    await until(async () => (await w.getByTestId("settings-title").textContent()) === "Accounts");
    await invoke("agent:set-key", "openai", null);
  });

  test("an OpenRouter or a Mistral AI key is saved in the settings, beside the page where it is made, and removed (Q783)", async () => {
    const cases = [
      {
        account: "openrouter",
        key: "sk-or-e2e-stand-in-not-a-key",
        group: "OpenRouter: GPT-6.2 Sol, GPT-6.1 Terra, Gemini 4 Neon, Gemini 4 Hydrogen, Kimi K3.1 Pro, Qwen3.8 Max",
      },
      {
        account: "mistral",
        key: "e2e-stand-in-not-a-key",
        group: "Mistral AI: Mistral Large 4, Mistral Medium 3.5, Devstral 2",
      },
    ] as const;
    for (const c of cases) {
      await invoke("settings:open", "agent");
      await w.getByTestId(`${c.account}-key-use`).waitFor();
      expect(await w.getByTestId(`${c.account}-key-get`).count()).toBe(1);
      await w.getByTestId(`${c.account}-key-use`).click();
      await w.getByTestId(`${c.account}-key-input`).fill(c.key);
      await w.getByTestId(`${c.account}-key-input`).press("Enter");
      await until(async () => (await invoke("agent:status")).accounts[c.account] === true);
      expect(readFileSync(join(launched.dataDir, "accounts/keys.bin"), "utf8")).not.toContain(c.key);
      await w.getByTestId("settings-close").click();
      await until(async () => (await w.getByTestId("accounts-panel").count()) === 0);
      expect(await groups()).toEqual([c.group]);
      await invoke("settings:open", "agent");
      await w.getByTestId(`${c.account}-key-remove`).click();
      await until(async () => (await invoke("agent:status")).accounts[c.account] === false);
      await w.getByTestId(`${c.account}-key-use`).waitFor();
      await w.getByTestId("settings-close").click();
    }
  });

  test("Vertex AI connects with an express key, or with gcloud's sign-in and a project, one replacing the other (Q280)", async () => {
    await invoke("settings:open", "agent");
    await w.getByTestId("vertex-key-use").click();
    await w.getByTestId("vertex-key-input").fill("AQ.e2e-stand-in-not-a-key");
    await w.getByTestId("vertex-key-input").press("Enter");
    await until(async () => (await invoke("agent:status")).accounts.vertex === true);
    await w.getByTestId("settings-close").click();
    await until(async () => (await w.getByTestId("accounts-panel").count()) === 0);
    expect(await groups()).toEqual(["Vertex AI: Gemini 4 Hydrogen, Gemini 4 Carbon, Gemini 4 Neon, Gemini 3.8 Flash"]);
    expect(await w.getByTestId("model-select").inputValue()).toBe("vertex/gemini-4-neon");
    expect(readFileSync(join(launched.dataDir, "accounts/keys.bin"), "utf8")).not.toContain("AQ.e2e");

    // A project on gcloud's sign-in replaces the key; whether the sign-in is made depends on this computer.
    await invoke("settings:open", "agent");
    await w.getByTestId("vertex-gcloud-use").click();
    await w.getByTestId("vertex-gcloud-input").fill("e2e-project");
    await w.getByTestId("vertex-gcloud-input").press("Enter");
    await until(async () => (await invoke("agent:status")).vertexGcloud?.project === "e2e-project");
    await until(async () => (await w.locator('[data-setting="vertex-gcloud"]').textContent())?.includes("e2e-project"));
    expect(await w.locator('[data-setting="vertex-key"]').textContent()).not.toContain("kept");
    await launched.capture("accounts-vertex");
    await w.getByTestId("vertex-gcloud-stop").click();
    await until(async () => !(await invoke("agent:status")).vertexGcloud);
    expect((await invoke("agent:status")).accounts.vertex).toBe(false);
  });
});
