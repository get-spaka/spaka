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
      // The first turn: refused before a word.
      { type: "assistant", error: "authentication_failed", message: { content: [] } },
      { type: "result", subtype: "success", is_error: true, result: "Not logged in", duration_ms: 1 },
      // The second: refused once the agent had begun its reply.
      {
        type: "stream_event",
        parent_tool_use_id: null,
        event: { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      },
      {
        type: "stream_event",
        parent_tool_use_id: null,
        event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "A warm page" } },
      },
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

    // A sign-in that ended while the binary still says signed in: a new error, which a sign-in cancelled leaves.
    await w.getByTestId("message-input").fill("Make it warm");
    await w.getByTestId("message-input").press("Enter");
    await w.getByTestId("agent-error").waitFor();
    const signedInAt = () =>
      // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
      launched.app.evaluate(() => (globalThis as any).spaka.settings.get().claudeSignedInAt);
    const first = await signedInAt();
    expect(first).toBeGreaterThan(0);
    await claude(true);
    await until(async () => (await w.getByTestId("account-bar").count()) === 0);
    expect(await signedInAt()).toBe(first);
    expect(await w.getByTestId("agent-error").count()).toBe(1);
    // A key given goes through the app's own way of telling it: the error goes, the reply cut short stays, as stopped.
    // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
    await launched.app.evaluate(() => (globalThis as any).spaka.agent.setApiKey("sk-ant-e2e"));
    await until(async () => (await w.getByTestId("agent-error").count()) === 0);
    const reply = await w.getByTestId("agent-message").textContent();
    expect(reply).toContain("A warm page");
    expect(reply).toContain("Stopped.");

    // Claude signed out again: a settled error does not come back.
    await claude(false);
    await until(async () => (await w.getByTestId("account-bar-action").textContent()) === "Connect…");
    expect(await w.getByTestId("agent-error").count()).toBe(0);
  });
});
