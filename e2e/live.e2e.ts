import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { until } from "../apps/desktop/src/main/test-wait.ts";
import { type LaunchedApp, launchApp } from "./app.ts";

type Line = { t: number; hold?: string; m: { type: string; event?: { type: string; delta?: object } } };

/**
 * fixtures/bakery.jsonl, its playback waiting for this check (Q818) at each
 * moment it looks at: the theme written, the home page's heading, its two
 * sections, the page on the disk.
 */
function held(): string {
  const lines = readFileSync(join(import.meta.dirname, "fixtures/bakery.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as Line);
  const index = (found: (text: string, line: Line) => boolean, from = 0) => {
    const at = lines.findIndex((line, i) => i >= from && found(JSON.stringify(line.m), line));
    if (at < 0) throw new Error("bakery.jsonl no longer holds what this check looks for");
    return at;
  };
  const home = index((text, line) => line.m.type === "stream_event" && text.includes('pages/in"'));
  lines[home]!.hold = "theme";
  lines[index((text) => text.includes("Chez Margot</h1>"), home) + 1]!.hold = "heading";
  const written = index((_, line) => line.m.type === "assistant", home);
  lines[written]!.hold = "sections";
  // After the answer to the writing, as the agent begins the next page.
  lines[written + 2]!.hold = "written";
  return lines.map((line) => JSON.stringify(line)).join("\n");
}

// ADR 0009: the preview shows what the agent is writing before it reaches the
// disk: the page's heading appears while pages/index.liquid does not exist yet.
describe("the preview follows what the agent writes", () => {
  let launched: LaunchedApp;
  let dir: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "spaka-live-"));
    const recording = join(dir, "held.jsonl");
    writeFileSync(recording, held());
    launched = await launchApp({ env: { SPAKA_AGENT_REPLAY: recording } });
    await launched.window.getByTestId("message-input").waitFor();
  });
  afterAll(async () => {
    await launched?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  /** What the disk has and what the preview shows. */
  const shown = () =>
    launched.app.evaluate(async () => {
      const { existsSync } = process.getBuiltinModule("node:fs");
      // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
      const { preview } = (globalThis as any).spaka;
      const page = await preview.view.webContents.executeJavaScript(
        "({ heading: document.querySelector('h1')?.textContent ?? null, sections: document.querySelectorAll('section').length })",
      );
      return {
        onDisk: existsSync(`${preview.project.path}/pages/index.liquid`),
        visible: preview.view.getVisible(),
        ...page,
      } as { onDisk: boolean; visible: boolean; heading: string | null; sections: number };
    });
  /** Waits for the playback to come to `name`, and for the preview to show `state` there; then lets it go on. */
  const at = async (name: string, state: Partial<Awaited<ReturnType<typeof shown>>>) => {
    // biome-ignore lint/suspicious/noExplicitAny: idem
    await until(() => launched.app.evaluate((_, n) => (globalThis as any).spaka.replayHolds.at === n, name));
    let last: unknown;
    await until(
      async () => {
        const now = await shown();
        last = now;
        return Object.entries(state).every(([key, value]) => now[key as keyof typeof now] === value);
      },
      10_000,
      { hint: () => `at "${name}" the preview shows ${JSON.stringify(last)}` },
    );
    // biome-ignore lint/suspicious/noExplicitAny: idem
    await launched.app.evaluate((_, n) => (globalThis as any).spaka.replayHolds.release(n), name);
  };

  test("the page takes shape before the file is written", async () => {
    await launched.window.getByTestId("message-input").fill("A bakery in Lyon");
    await launched.window.getByTestId("message-input").press("Enter");
    // The page in the theme's colours is shown before any text (decisions, Q87).
    await at("theme", { onDisk: false, visible: true, heading: null, sections: 0 });
    // The heading, then sections one after the other, all before the file exists.
    await at("heading", { onDisk: false, heading: "Chez Margot", sections: 1 });
    await at("sections", { onDisk: false, heading: "Chez Margot", sections: 2 });
    await at("written", { onDisk: true, heading: "Chez Margot", sections: 2 });
    await launched.window.locator('[data-testid="agent-message"][data-status="done"]').waitFor();
    // Then it moved on to the next page the agent wrote.
    await until(async () => (await shown()).heading === "Chez Margot · Menu");
    // The page was never reloaded: the same document all along.
    await expect(
      launched.app.evaluate(() =>
        // biome-ignore lint/suspicious/noExplicitAny: idem
        (globalThis as any).spaka.preview.view.webContents.executeJavaScript(
          "performance.getEntriesByType('navigation').length",
        ),
      ),
    ).resolves.toBe(1);
  });
});
