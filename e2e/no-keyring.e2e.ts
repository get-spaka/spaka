import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { until } from "../apps/desktop/src/main/test-wait.ts";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";

// A Linux computer without a keyring (Q820): Electron would seal the secrets
// with Chromium's built-in key, the same everywhere. Spaka keeps them all the
// same, sealed by a key of its own in its data, and Settings › Accounts says
// that a keyring keeps them safer. The check's vault answers as Chromium does
// there, on every system: what is checked is Spaka's side of it.
describe("without a keyring", () => {
  let launched: LaunchedApp;
  const invoke = (channel: string, ...args: unknown[]) =>
    launched.window.evaluate(
      ({ channel, args }) =>
        (window as unknown as { spaka: { invoke: (...a: unknown[]) => Promise<unknown> } }).spaka.invoke(
          channel,
          ...args,
        ),
      { channel, args },
    );
  /** The file the keys typed in the settings are kept in. */
  const keys = () => join(launched.dataDir, "accounts", "keys.bin");

  beforeAll(async () => {
    launched = await launchApp({ env: { SPAKA_NO_KEYRING: "1", SPAKA_AGENT_REPLAY: "" } });
    await launched.window.getByTestId("accounts-panel").waitFor();
  }, 60_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
  });

  test("Settings › Accounts says so, and a key typed there is kept, sealed by Spaka's own key", async () => {
    const w = launched.window;
    await invoke("settings:open", "agent");
    await until(async () => (await w.getByTestId("settings-title").textContent()) === "Accounts");
    await w.getByTestId("no-keyring").waitFor();
    expect(await w.getByTestId("no-keyring").textContent()).toContain("GNOME Keyring, or KWallet on KDE");
    await w.getByTestId("openai-key-use").click();
    await w.getByTestId("openai-key-input").fill("sk-e2e-stand-in-not-a-key");
    await w.getByTestId("openai-key-input").press("Enter");
    await until(async () => ((await invoke("agent:status")) as { accounts: { openai: boolean } }).accounts.openai);
    // Written, sealed by Spaka's key: neither in clear, nor with the key every computer has.
    await until(() => existsSync(keys()));
    const sealed = readFileSync(keys());
    expect(sealed.subarray(0, 4).toString()).toBe("spk1");
    expect(sealed.includes("sk-e2e-stand-in-not-a-key")).toBe(false);
    // Its key, the maker's account's alone (Windows has no such rights).
    const key = join(launched.dataDir, "vault-key");
    expect(readFileSync(key)).toHaveLength(32);
    if (process.platform !== "win32") expect(statSync(key).mode & 0o777).toBe(0o600);
    await invoke("agent:set-key", "openai", null);
  });
});
