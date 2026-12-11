// One short use of Antigravity's CLI, apart from any website: its quota
// (`/usage`, Q801), and later the websites' names (Q799). A session of its
// own in an empty folder of Spaka's data, under the sandbox as always, with
// no MCP server and no tool of Spaka's; closed after the answer.
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Effort } from "../../../shared/ipc";
import { connect } from "./connection";
import { type AgyCommand, type AgyWindows, ensureHome, NO_SANDBOX, sandboxMissing, spawnAgy } from "./spawn";

export type OneShot = {
  command: () => AgyCommand | Promise<AgyCommand>;
  home: string;
  sandbox: boolean;
  /** On Windows, Spaka's sandbox (ADR 0019). */
  windows?: AgyWindows;
  /** Where its empty folder is made for each run, removed afterward. */
  dir: string;
  prompt: string;
  /** Added to the CLI's own instructions (Q794). */
  systemPrompt?: string;
  /** The CLI's model id ("gemini-4-hydrogen") and effort; the CLI's own when not given. */
  model?: string;
  effort?: Effort;
  timeoutMs?: number;
  log?: (line: string) => void;
};

/**
 * What the CLI answered in words after its last tool call, if any, how its
 * turn ended, and the maker's plan as it named it.
 */
export type OneShotAnswer = { text: string; stopReason: string; plan?: string };

/** A run's folder older than this was left by an app that quit during it. */
const STALE_MS = 10 * 60_000;

/** The folders of the runs going on now: never swept, even after the computer slept. */
const live = new Set<string>();

/** Removes the folders of runs an app quit during; never one of a run going on now. */
function sweep(parent: string) {
  let names: string[];
  try {
    names = readdirSync(parent);
  } catch {
    return;
  }
  for (const name of names) {
    const path = join(parent, name);
    if (!name.startsWith("run-") || live.has(path)) continue;
    try {
      if (Date.now() - statSync(path).mtimeMs > STALE_MS) rmSync(path, { recursive: true, force: true });
    } catch {}
  }
}

export async function agyOneShot(o: OneShot): Promise<OneShotAnswer> {
  // Q795: the CLI runs nowhere outside Spaka's sandbox.
  if (sandboxMissing(o)) throw new Error(NO_SANDBOX);
  // Its own empty folder each time, removed afterward: nothing a run leaves is the next one's.
  ensureHome(o.home);
  mkdirSync(o.dir, { recursive: true });
  sweep(o.dir);
  const dir = mkdtempSync(join(o.dir, "run-"));
  live.add(dir);
  let settled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // The time given covers fetching the CLI too.
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Antigravity took too long to answer.")), o.timeoutMs ?? 60_000);
  });
  let child: Awaited<ReturnType<typeof spawnAgy>> | undefined;
  let conn: ReturnType<typeof connect> | undefined;
  let text = "";
  try {
    return await Promise.race([talk(), late]);
  } finally {
    settled = true;
    clearTimeout(timer);
    if (conn && child) {
      conn.close();
      // A CLI that does not end when asked, within a moment to write its files, is ended.
      let grace: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([conn.exited, new Promise((r) => (grace = setTimeout(r, 2_000)))]);
      clearTimeout(grace);
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    }
    live.delete(dir);
    // A folder the CLI still holds stays, swept by a later run; the answer stands.
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    } catch (e) {
      o.log?.(`one-shot folder kept: ${(e as Error).message}`);
    }
  }

  async function talk(): Promise<OneShotAnswer> {
    const { cmd, args, readable } = await o.command();
    // Past its time while the CLI was fetched: it is not started for nothing.
    if (settled) throw new Error("Antigravity took too long to answer.");
    child = await spawnAgy({ cmd, args, cwd: dir, home: o.home, sandbox: o.sandbox, windows: o.windows, readable });
    // Past its time while it was confined: ended at once.
    if (settled) child.kill();
    const c = connect(child, {
      // biome-ignore lint/suspicious/noExplicitAny: ACP messages, read defensively
      onUpdate: (p: any) => {
        const u = p?.update;
        // What it says before a tool call is not its answer: "Let me look at the folder."
        if (u?.sessionUpdate === "tool_call") text = "";
        if (u?.sessionUpdate === "agent_message_chunk" && u.content?.type === "text") text += u.content.text;
      },
      // Nothing to ask the maker here: any request of the CLI's is declined.
      onRequest: async () => ({ action: "decline" }),
      log: o.log,
    });
    conn = c;
    await c.request("initialize", {
      protocolVersion: 1,
      clientCapabilities: {},
      clientInfo: { name: "Spaka", version: "1" },
    });
    const created = await c.request<{ sessionId: string; _meta?: { antigravity?: { tier?: { name?: unknown } } } }>(
      "session/new",
      {
        cwd: dir,
        mcpServers: [],
        ...(o.systemPrompt ? { _meta: { antigravity: { systemPrompt: { append: o.systemPrompt } } } } : {}),
      },
    );
    const sessionId = created.sessionId;
    if (o.model) await c.request("session/set_config_option", { sessionId, configId: "model", value: o.model });
    if (o.effort)
      await c.request("session/set_config_option", {
        sessionId,
        configId: "thinking_level",
        value: o.effort === "max" ? "xhigh" : o.effort,
      });
    const ended = await c.request<{ stopReason?: string }>("session/prompt", {
      sessionId,
      prompt: [{ type: "text", text: o.prompt }],
    });
    const plan = created._meta?.antigravity?.tier?.name;
    return {
      text,
      stopReason: ended?.stopReason ?? "end_turn",
      ...(typeof plan === "string" && plan ? { plan } : {}),
    };
  }
}
