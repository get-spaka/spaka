// Spaka's own harness in the whole app, with no key spent (ADR 0012): a
// conversation with Gemini 4 Hydrogen, recorded once by agent-pi.e2e.ts with
// SPAKA_PI_RECORD, is played back. Only the model's replies are recorded:
// its tool calls run for real, so the files, the gallery's blocks, the
// checks and the preview are the app's, as with a real model.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, LINUX, launchApp, SLOW } from "./app.ts";

const recorded = join(import.meta.dirname, "fixtures/pi-florist.jsonl");
// On Windows the shell is PowerShell (Q606): the recorded rm -f, which
// PowerShell would find ambiguous, is played back as its Remove-Item.
const fixture =
  process.platform === "win32" && existsSync(recorded)
    ? (() => {
        const text = readFileSync(recorded, "utf8").replace(
          /"name":"Bash","arguments":\{"command":"rm -f ([^"]+)"/,
          (_, files: string) =>
            `"name":"PowerShell","arguments":{"command":"Remove-Item -Force -Path ${files.split(" ").join(", ")}"`,
        );
        const file = join(mkdtempSync(join(tmpdir(), "pi-replay-")), "pi-florist.jsonl");
        writeFileSync(file, text);
        return file;
      })()
    : recorded;

// Its agent deletes the gallery's samples with rm: in sandbox-exec on macOS,
// with PowerShell's Remove-Item under Spaka's sandbox on Windows (Q606).
// Without a shell the samples would stay, Spaka would send the agent back to
// work, and the recording would run out of replies. Not on Linux, then: the
// shell runs only in Spaka's sandbox, which Linux has none of (pi/shell.ts).
describe.skipIf(!existsSync(fixture) || LINUX)("Spaka's own harness, played back", () => {
  let launched: LaunchedApp;
  // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
  const main = <T>(fn: (spaka: any, arg: any) => T, arg?: unknown) =>
    launched.app.evaluate(
      (_electron, [source, arg]) =>
        new Function("u", "a", `return (${source})(u, a)`)((globalThis as { spaka?: unknown }).spaka, arg),
      [fn.toString(), arg] as const,
    ) as Promise<Awaited<T>>;
  const invoke = (channel: string, ...args: unknown[]) =>
    launched.window.evaluate(
      // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
      ([channel, args]) => (window as any).spaka.invoke(channel, ...args),
      [channel, args] as const,
    );
  const until = async (read: () => Promise<unknown>, timeout: number) => {
    timeout *= SLOW;
    const started = Date.now();
    for (;;) {
      const value = await read().catch(() => undefined);
      if (value) return value;
      if (Date.now() - started > timeout) throw new Error(`timed out waiting for: ${read}`);
      await new Promise((r) => setTimeout(r, 100));
    }
  };
  /** Sends a message, waits for the end of its turn, and answers the agent's item. */
  const turn = async (text: string, settings?: unknown, during?: () => Promise<void>) => {
    const before = await launched.window.getByTestId("agent-message").count();
    await invoke("conversation:send", text, ...(settings ? [settings] : []));
    const ended = () =>
      launched.window.locator('[data-testid="agent-message"]:not([data-status="working"])').nth(before).count();
    for (const started = Date.now(); !(await ended()); ) {
      if (Date.now() - started > 120_000 * SLOW) throw new Error("The turn did not end.");
      await during?.();
      await new Promise((r) => setTimeout(r, 100));
    }
    const { items } = await invoke("conversation:get");
    return items.at(-1);
  };
  const labels = (item: { parts: { kind: string; activity?: { label: string; state: string } }[] }) =>
    item.parts.flatMap((p) => (p.kind === "activity" && p.activity ? [p.activity.label] : []));
  const problems = () => main((u) => [...u.agent.sessions.values()].flatMap((s: { problems: string[] }) => s.problems));
  const project = async () => (await invoke("projects:current")).path as string;

  beforeAll(async () => {
    // SPAKA_PACKAGED=1: in the packaged app (apps/desktop/dist), once `pnpm package` has run.
    // The replies stream at 4,000 tokens a second rather than 400: the first turn's 7,000 tokens took
    // some 17 s at the slower speed, and the page still shows long before the turn ends (the tools run for real).
    launched = await launchApp({
      env: { SPAKA_PI_REPLAY: fixture, SPAKA_AGENT_REPLAY_SPEED: "40" },
      packaged: process.env.SPAKA_PACKAGED === "1",
    });
    await launched.window.getByTestId("message-input").waitFor();
    // A stand-in key: the replies are played back, nothing reaches Google.
    await main((u) => u.piAccounts.setKey("gemini", "AIza-e2e-stand-in-not-a-key"));
    await until(async () => (await invoke("agent:status")).accounts.gemini, 10_000);
  }, 60_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
    if (fixture !== recorded) rmSync(dirname(fixture), { recursive: true, force: true });
  });

  test(
    "Gemini 4 Hydrogen builds the site: blocks placed, the page shown while it is written",
    async () => {
      let shownWhileWorking = 0;
      const item = await turn(
        "Un site d'une page pour un fleuriste à Nantes, Fleur de Loire : le thème et la page d'accueil avec trois sections.",
        { model: "gemini/gemini-4-hydrogen", effort: "medium" },
        async () => {
          const text = await main((u) =>
            u.preview.view.webContents.executeJavaScript("document.body?.innerText.length ?? 0").catch(() => 0),
          );
          shownWhileWorking = Math.max(shownWhileWorking, Number(text) || 0);
        },
      );
      expect(item, item.error).toMatchObject({ kind: "agent", status: "done" });
      expect(labels(item)).toContain("Placing blocks on pages/index.liquid");
      expect(shownWhileWorking).toBeGreaterThan(0);
      const path = await project();
      expect(existsSync(join(path, "theme.css"))).toBe(true);
      expect(readFileSync(join(path, "pages/index.liquid"), "utf8")).toMatch(/render/);
      expect(await problems()).toEqual([]);
      expect((await invoke("projects:current")).model).toBe("gemini/gemini-4-hydrogen");
      await launched.capture("pi-replay-first-turn");
    },
    150_000 * SLOW,
  );

  test(
    "a second message continues the conversation",
    async () => {
      const item = await turn("Mets le nom du fleuriste en titre de l'onglet, sans rien changer d'autre.");
      expect(item, item.error).toMatchObject({ kind: "agent", status: "done" });
      expect(readFileSync(join(await project(), "pages/index.liquid"), "utf8")).toMatch(/<title>[^<]*Fleur de Loire/);
    },
    150_000 * SLOW,
  );

  test(
    "the agent searches the web, a line says so, and it writes what it found",
    async () => {
      const item = await turn(
        "Le fleuriste est en face du Jardin des Plantes de Nantes : cherche sur le web les horaires d'ouverture du jardin en hiver, et ajoute-les dans le pied de page, sous « Le jardin d'en face ».",
      );
      if (item.status !== "done") {
        // What the session sent the model as the maker: Spaka's own notes among them.
        const sent = await main((u) =>
          [...u.agent.sessions.values()].flatMap(
            (session: { loop?: { state: { messages: { role: string; content: unknown }[] } } }) =>
              (session.loop?.state.messages ?? [])
                .filter((m) => m.role === "user")
                .map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)).slice(0, 400)),
          ),
        );
        console.warn(
          `the turn failed: ${JSON.stringify(await problems())}; sent as the maker: ${JSON.stringify(sent, null, 1)}`,
        );
      }
      expect(item, item.error).toMatchObject({ kind: "agent", status: "done" });
      expect(labels(item)).toContain("Searching the web");
      // What Google Search found, folded under the search's line, in the discreet style too (Q424, Q437).
      const grounded = launched.window.getByTestId("grounded-toggle");
      await grounded.waitFor();
      expect(await launched.window.getByTestId("search-suggestions").count()).toBe(0);
      await grounded.click();
      expect(await launched.window.getByTestId("grounded-text").textContent()).toMatch(/8h30 à 18h00[\s\S]*Sources:/);
      const suggestions = launched.window.getByTestId("search-suggestions");
      expect(await suggestions.getAttribute("srcdoc")).toContain('class="chip"');
      expect(await suggestions.getAttribute("sandbox")).toBe("allow-popups allow-popups-to-escape-sandbox");
      expect((await suggestions.boundingBox())?.height).toBeGreaterThan(40);
      await launched.capture("pi-search-suggestions");
      const path = await project();
      const footer = ["parts/footer.liquid", "pages/index.liquid"]
        .map((f) => (existsSync(join(path, f)) ? readFileSync(join(path, f), "utf8") : ""))
        .join("\n");
      expect(footer).toMatch(/jardin d.en face/i);
      expect(await problems()).toEqual([]);
    },
    150_000 * SLOW,
  );
});
