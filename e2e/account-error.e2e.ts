import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { until } from "../apps/desktop/src/main/test-wait.ts";
import { type LaunchedApp, launchApp } from "./app.ts";

// A message Claude refused because the maker was signed out (#229): its error
// stays in the conversation while it is true, and goes once Claude is signed in.
describe("a sign-in error once Claude is signed in", () => {
  let launched: LaunchedApp;
  const scratch = mkdtempSync(join(tmpdir(), "spaka-account-error-"));

  /** What Claude's binary answers when asked whether it is signed in, then the change told as its sign-in's end is. */
  const claude = (loggedIn: boolean, tell = true) =>
    launched.app.evaluate(
      async (_electron, [loggedIn, tell]) => {
        // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
        const { agent } = (globalThis as any).spaka;
        agent.o.auth.status = async () => ({ loggedIn, method: loggedIn ? "claude.ai" : "none" });
        if (tell) await agent.signInChanged();
      },
      [loggedIn, tell] as const,
    );

  beforeAll(async () => {
    const recording = join(scratch, "signed-out.jsonl");
    const lines = [
      { type: "assistant", error: "authentication_failed", message: { content: [] } },
      { type: "result", subtype: "success", is_error: true, result: "Not logged in", duration_ms: 1 },
    ];
    writeFileSync(recording, lines.map((m, i) => `${JSON.stringify({ t: i, m })}\n`).join(""));
    launched = await launchApp({ env: { SPAKA_AGENT_REPLAY: recording } });
    await launched.window.getByTestId("message-input").waitFor();
  });
  afterAll(async () => {
    await launched?.close();
    rmSync(scratch, { recursive: true, force: true });
  });

  test("it is shown while Claude is signed out, and goes with the bar once signed in", async () => {
    const w = launched.window;
    await claude(false, false);
    await w.getByTestId("message-input").fill("A bakery in Lyon");
    await w.getByTestId("message-input").press("Enter");
    await w.getByTestId("agent-error").waitFor();
    expect(await w.getByTestId("agent-error").textContent()).toContain("not signed in to Claude");
    await until(async () => (await w.getByTestId("account-bar-action").textContent()) === "Connect…");
    await launched.capture("account-error-signed-out");

    await claude(true);
    await until(async () => (await w.getByTestId("account-bar").count()) === 0);
    await until(async () => (await w.getByTestId("agent-error").count()) === 0);
    expect(await w.getByTestId("maker-message").textContent()).toBe("A bakery in Lyon");
    await launched.capture("account-error-signed-in");

    // Claude signed out again: a settled error does not come back.
    await claude(false);
    await until(async () => (await w.getByTestId("account-bar-action").textContent()) === "Connect…");
    expect(await w.getByTestId("agent-error").count()).toBe(0);
  });
});
