import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { until } from "../apps/desktop/src/main/test-wait.ts";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";

// Where Spaka's sandbox does not start (Q816, Q819), as Ubuntu says it when its
// AppArmor profile is not loaded: the start screen becomes a page that says why
// and how to repair it, with Check again; in a website, a bar over the message
// box says it in one line and opens the same explanation, and nothing is sent.
// The interface's side, on every system: the main process stands in for the
// Linux check (SPAKA_SANDBOX_REFUSES); the refusals themselves are Linux's tests.
const WORDS = "bwrap: setting up uid map: Permission denied";

describe("a sandbox that does not start", () => {
  let launched: LaunchedApp;
  const invoke = <T>(channel: string, ...args: unknown[]) =>
    launched.window.evaluate(
      // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
      ([channel, args]) => (window as any).spaka.invoke(channel, ...args),
      [channel, args] as const,
    ) as Promise<T>;

  beforeAll(async () => {
    launched = await launchApp({ env: { SPAKA_SANDBOX_REFUSES: WORDS } });
  }, 60_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
  });

  test("the start screen says why, the repair for Ubuntu's refusal, and checks again", async () => {
    const w = launched.window;
    await w.getByTestId("sandbox-panel").waitFor();
    expect(await w.getByTestId("start").count()).toBe(0);
    expect(await w.locator("h1").first().textContent()).toBe("The agent can't work on this computer");
    const help = w.getByTestId("sandbox-help");
    expect(await help.getAttribute("data-cause")).toBe("apparmor");
    expect(await help.textContent()).toContain("sudo apt install --reinstall spaka");
    expect(await help.textContent()).toContain(WORDS);
    await launched.capture("sandbox-panel");
    await w.getByTestId("sandbox-check").click();
    // Refused again: the page stays, ready for another try.
    await until(async () => await w.getByTestId("sandbox-check").isEnabled());
    expect(await w.getByTestId("sandbox-panel").count()).toBe(1);
  });

  test("in a website, a bar over the message box opens the same explanation, and nothing can be sent", async () => {
    const w = launched.window;
    await invoke("projects:create", "Marie's bakery");
    await w.getByTestId("sandbox-bar").waitFor();
    expect(await w.getByTestId("account-bar").count()).toBe(0);
    await w.getByTestId("message-input").fill("Make the opening hours bigger.");
    expect(await w.getByTestId("send").isDisabled()).toBe(true);
    await w.getByTestId("sandbox-how").click();
    await w.getByTestId("sandbox-dialog").waitFor();
    expect(await w.getByTestId("sandbox-dialog").textContent()).toContain("Spaka's AppArmor profile isn't loaded");
    await launched.capture("sandbox-dialog");
    await w.keyboard.press("Escape");
    await until(async () => (await w.getByTestId("sandbox-dialog").count()) === 0);
  });
});
