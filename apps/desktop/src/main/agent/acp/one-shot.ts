// One short use of Antigravity's CLI, apart from any website: its quota
// (`/usage`, Q801), and later the websites' names (Q799). A session of its
// own in an empty folder of Spaka's data, under the sandbox as always, with
// no MCP server and no tool of Spaka's; closed after the answer.
import { mkdirSync } from "node:fs";
import type { Effort } from "../../../shared/ipc";
import { sandboxAvailable } from "../pi/shell";
import { connect } from "./connection";
import { spawnAgy } from "./spawn";

export type OneShot = {
  command: () => { cmd: string; args: string[] } | Promise<{ cmd: string; args: string[] }>;
  home: string;
  sandbox: boolean;
  /** The empty folder it works in. */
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

/** What the CLI answered in words, and the maker's plan as it named it. */
export type OneShotAnswer = { text: string; plan?: string };

export async function agyOneShot(o: OneShot): Promise<OneShotAnswer> {
  // Q795: the CLI runs nowhere outside Spaka's sandbox.
  if (o.sandbox && !sandboxAvailable())
    throw new Error("Antigravity needs Spaka's sandbox, which this computer lacks.");
  mkdirSync(o.dir, { recursive: true });
  const { cmd, args } = await o.command();
  const child = spawnAgy({ cmd, args, cwd: o.dir, home: o.home, sandbox: o.sandbox });
  let text = "";
  const conn = connect(child, {
    // biome-ignore lint/suspicious/noExplicitAny: ACP messages, read defensively
    onUpdate: (p: any) => {
      const c = p?.update?.content;
      if (p?.update?.sessionUpdate === "agent_message_chunk" && c?.type === "text") text += c.text;
    },
    // Nothing to ask the maker here: any request of the CLI's is declined.
    onRequest: async () => ({ action: "decline" }),
    log: o.log,
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Antigravity took too long to answer.")), o.timeoutMs ?? 60_000);
  });
  try {
    return await Promise.race([talk(), late]);
  } finally {
    clearTimeout(timer);
    conn.close();
    // A CLI that does not end when asked, within a moment to write its files, is ended.
    let grace: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([conn.exited, new Promise((r) => (grace = setTimeout(r, 2_000)))]);
    clearTimeout(grace);
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  }

  async function talk(): Promise<OneShotAnswer> {
    await conn.request("initialize", {
      protocolVersion: 1,
      clientCapabilities: {},
      clientInfo: { name: "Spaka", version: "1" },
    });
    const created = await conn.request<{ sessionId: string; _meta?: { antigravity?: { tier?: { name?: unknown } } } }>(
      "session/new",
      {
        cwd: o.dir,
        mcpServers: [],
        ...(o.systemPrompt ? { _meta: { antigravity: { systemPrompt: { append: o.systemPrompt } } } } : {}),
      },
    );
    const sessionId = created.sessionId;
    if (o.model) await conn.request("session/set_config_option", { sessionId, configId: "model", value: o.model });
    if (o.effort)
      await conn.request("session/set_config_option", {
        sessionId,
        configId: "thinking_level",
        value: o.effort === "max" ? "xhigh" : o.effort,
      });
    await conn.request("session/prompt", { sessionId, prompt: [{ type: "text", text: o.prompt }] });
    const plan = created._meta?.antigravity?.tier?.name;
    return { text, ...(typeof plan === "string" && plan ? { plan } : {}) };
  }
}
