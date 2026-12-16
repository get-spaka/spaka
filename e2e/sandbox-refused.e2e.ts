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
  // biome-ignore lint/suspicious/noExplicitAny: the main process's objects, for checks
  const main = <T>(fn: (spaka: any) => T) =>
    launched.app.evaluate(
      (_electron, source) => new Function("u", `return (${source})(u)`)((globalThis as { spaka?: unknown }).spaka),
      fn.toString(),
    ) as Promise<Awaited<T>>;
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
    // What the interface hears as Check again runs: a check, then its answer.
    await w.evaluate(() => {
      const page = window as unknown as {
        heard: string[];
        spaka: { on: (channel: string, listener: (state: { state: string }) => void) => void };
      };
      page.heard = [];
      page.spaka.on("sandbox:changed", (state) => page.heard.push(state.state));
    });
    await w.getByTestId("sandbox-check").click();
    await until(async () => (await w.evaluate(() => (window as unknown as { heard: string[] }).heard)).length === 2);
    expect(await w.evaluate(() => (window as unknown as { heard: string[] }).heard)).toEqual(["checking", "failed"]);
    // Refused again: the page stays, ready for another try.
    await until(async () => (await w.getByTestId("sandbox-check").getAttribute("aria-disabled")) !== "true");
    expect(await w.getByTestId("sandbox-panel").count()).toBe(1);
  });

  test("in a website, a bar over the message box opens the same explanation, and nothing can be sent", async () => {
    const w = launched.window;
    await invoke("projects:create", "Marie's bakery");
    await w.getByTestId("sandbox-bar").waitFor();
    expect(await w.getByTestId("account-bar").count()).toBe(0);
    await w.getByTestId("message-input").fill("Make the opening hours bigger.");
    expect(await w.getByTestId("send").isDisabled()).toBe(true);
    // Neither Enter nor another way to the main process starts the agent.
    await w.getByTestId("message-input").press("Enter");
    expect(await w.getByTestId("message-input").inputValue()).toBe("Make the opening hours bigger.");
    await expect(invoke("conversation:send", "Make the opening hours bigger.")).rejects.toThrow(
      "Spaka's sandbox doesn't work on this computer",
    );
    // An answer, a plan approved or Continue resumes nothing either; Continue says why in its bar.
    await expect(invoke("conversation:answer", "card", { kind: "skipped" })).rejects.toThrow("sandbox doesn't work");
    await expect(invoke("conversation:approve-plan", "card")).rejects.toThrow("sandbox doesn't work");
    expect(await invoke("adaptation:continue")).toContain("Spaka's sandbox doesn't work on this computer");
    // Nothing reached the conversation.
    expect((await invoke<{ items: unknown[] } | null>("conversation:get"))?.items ?? []).toEqual([]);
    // The page's place beside the conversation (an empty website shows no page yet; its place is given).
    await until(() => main((u) => !!u.preview.bounds));
    await w.getByTestId("sandbox-how").click();
    await w.getByTestId("sandbox-dialog").waitFor();
    expect(await w.getByTestId("sandbox-dialog").textContent()).toContain("AppArmor refused it");
    await launched.capture("sandbox-dialog");
    // The page's own view, which nothing in the window draws over, is given no place under the explanation.
    await until(async () => !(await main((u) => !!u.preview.bounds)));
    // The focus in the explanation, then back on its button.
    expect(await w.evaluate(() => document.activeElement?.getAttribute("data-testid"))).toBe("sandbox-check");
    await w.keyboard.press("Escape");
    await until(async () => (await w.getByTestId("sandbox-dialog").count()) === 0);
    expect(await w.evaluate(() => document.activeElement?.getAttribute("data-testid"))).toBe("sandbox-how");
    await until(() => main((u) => !!u.preview.bounds));
    // At full width the explanation closes with the conversation, and the page has its place.
    await w.getByTestId("sandbox-how").click();
    await w.getByTestId("sandbox-dialog").waitFor();
    // By the menu's Page at Full Width, which its shortcut reaches with the explanation open.
    const fullWidth = () => main((u) => u.win.webContents.send("menu:command", "preview-only"));
    await fullWidth();
    await until(async () => (await w.getByTestId("sandbox-dialog").count()) === 0);
    await until(() => main((u) => !!u.preview.bounds));
    await fullWidth();
    await w.getByTestId("sandbox-bar").waitFor();
  });
});
