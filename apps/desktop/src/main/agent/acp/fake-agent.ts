// A fake Antigravity CLI for the tests: speaks ACP on its standard input and
// output as `agy acp` 1.5.28 does (spike 6's recorded turns), and plays the
// turns of a script. Written to a file and run with Node.

/** One step of a scripted turn. */
export type FakeStep =
  /** A session update, as the CLI sends it (its `sessionId` is added). */
  | { update: Record<string, unknown> }
  /** A file the CLI writes itself, relative to the project. */
  | { write: { path: string; content: string } }
  /** Its implementation plan, written in its own place as plan mode does. */
  | { plan: string }
  /** A request to Spaka (elicitation/create, session/request_permission), its answer logged. */
  | { ask: { method: string; params: Record<string, unknown> } }
  /** A call of Spaka's MCP server, its answer logged. */
  | { mcp: { tool: string; arguments: Record<string, unknown> } }
  /** Waits for session/cancel, then ends the turn as cancelled. */
  | { waitCancel: true }
  /** The process ends in the middle of the turn. */
  | { exit: number }
  /** The prompt fails with this error, as the CLI answers one Google refused. */
  | { fail: string }
  /** The turn ends now, for this reason ("max_tokens", "refusal"). */
  | { stop: string }
  /**
   * Tries to read one file and write another, as a tool of the CLI's would, and
   * says how each went in its message: "read: ok" or "read: refused (EPERM)".
   */
  | { probe: { read: string; write: string } };

export type FakeScript = {
  /** session/new refuses: no sign-in in Spaka's place, or one that ended. */
  signedOut?: boolean;
  /** The first session/new never answers: a start that takes its time. */
  newHangs?: boolean;
  /** `session/set_mode` answers after this many milliseconds. */
  slowModeMs?: number;
  /** The model is refused. */
  modelRefused?: boolean;
  /** The ids session/resume accepts. */
  resumable?: string[];
  /** The plan the sessions name, as `_meta.antigravity.tier.name`. */
  plan?: string;
  /**
   * The answer of a session with none of Spaka's tools (a one-shot request, such as
   * a website's name): given, such a prompt answers it, and is not one of `turns`.
   */
  oneShot?: string;
  /** What `agy usage --json` prints: run with \`usage\`, the fake prints it and ends. */
  usage?: unknown;
  turns: FakeStep[][];
};

/** What the fake logs, one JSON object per line: what it received, and the answers to its own requests. */
export type FakeLogLine =
  | { start: { argv: string[]; env: Record<string, string | undefined> } }
  | { received: { method: string; params?: Record<string, unknown> } }
  | { answered: { method: string; result: unknown } };

export const FAKE_AGENT = String.raw`
const { appendFileSync, mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { dirname, join } = require("node:path");
const { createInterface } = require("node:readline");
const script = JSON.parse(readFileSync(process.env.FAKE_ACP_SCRIPT, "utf8"));
const logFile = process.env.FAKE_ACP_LOG;
const log = (o) => appendFileSync(logFile, JSON.stringify(o) + "\n");
// How many requests of a method the fakes received, across their restarts.
const count = (method) => readFileSync(logFile, "utf8").split("\n").filter((l) => l.includes('"method":"' + method + '"')).length;
log({ start: { argv: process.argv.slice(2), env: { HOME: process.env.HOME, AGY_CLI_FORCE_FILE_TOKEN_STORAGE: process.env.AGY_CLI_FORCE_FILE_TOKEN_STORAGE, AGY_CLI_DISABLE_AUTO_UPDATE: process.env.AGY_CLI_DISABLE_AUTO_UPDATE } } });
if (process.argv.slice(2).includes("usage")) { process.stdout.write(JSON.stringify(script.usage ?? {})); process.exit(0); }
const send = (o) => process.stdout.write(JSON.stringify(o) + "\n");
let signedIn = !script.signedOut, nextId = 1000, cancelled, onCancel, cwd, mcpUrl, sessionId;
const waiting = new Map();
const tier = script.plan ? { _meta: { antigravity: { tier: { name: script.plan, id: "g1-pro-tier" } } } } : {};
const ask = (method, params) => new Promise((resolve) => { const id = nextId++; waiting.set(id, resolve); send({ jsonrpc: "2.0", id, method, params }); });
async function play(steps) {
  for (const step of steps) {
    if (step.update) send({ jsonrpc: "2.0", method: "session/update", params: { sessionId, update: step.update } });
    else if (step.plan !== undefined) { const f = join(process.env.HOME, ".gemini", "antigravity-cli", "brain", sessionId, "implementation_plan.md"); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, step.plan); }
    else if (step.write) { const f = join(cwd, step.write.path); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, step.write.content); }
    else if (step.ask) { const r = await ask(step.ask.method, { sessionId, ...step.ask.params }); log({ answered: { method: step.ask.method, result: r } }); }
    else if (step.mcp) {
      const res = await fetch(mcpUrl, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: step.mcp.tool, arguments: step.mcp.arguments } }) });
      log({ answered: { method: "tools/call", result: (await res.json()).result } });
    }
    else if (step.waitCancel) { if (!cancelled) await new Promise((r) => { onCancel = r; }); return "cancelled"; }
    else if (step.exit !== undefined) process.exit(step.exit);
    else if (step.fail !== undefined) return { error: step.fail };
    else if (step.stop !== undefined) return step.stop;
    else if (step.probe) {
      const tried = (f) => { try { f(); return "ok"; } catch (e) { return "refused (" + (e.code ?? e.message) + ")"; } };
      const read = tried(() => readFileSync(step.probe.read));
      const write = tried(() => writeFileSync(step.probe.write, "written by the agent"));
      send({ jsonrpc: "2.0", method: "session/update", params: { sessionId, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "read: " + read + ", write: " + write } } } });
    }
  }
  return "end_turn";
}
createInterface({ input: process.stdin }).on("line", async (line) => {
  const msg = JSON.parse(line);
  if (msg.id !== undefined && !msg.method) { const r = waiting.get(msg.id); waiting.delete(msg.id); return r && r(msg.result ?? { error: msg.error }); }
  // A one-shot request's prompt is logged apart: not one of the turns.
  const oneShot = msg.method === "session/prompt" && script.oneShot !== undefined && !mcpUrl;
  log({ received: { method: oneShot ? "one-shot/prompt" : msg.method, params: msg.params } });
  const ok = (result) => send({ jsonrpc: "2.0", id: msg.id, result });
  const fail = (code, message) => send({ jsonrpc: "2.0", id: msg.id, error: { code, message } });
  switch (msg.method) {
    case "initialize": return ok({ protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} }, mcpCapabilities: { http: true } }, authMethods: [{ id: "oauth-personal", name: "Log in with Google" }] });
    case "authenticate": signedIn = true; return ok({});
    case "session/new":
      if (!signedIn) return fail(-32000, "Authentication required");
      if (script.newHangs && count("session/new") === 1) return;
      cwd = msg.params.cwd; mcpUrl = msg.params.mcpServers?.[0]?.url; sessionId = "s-new";
      return ok({ sessionId, ...tier });
    case "session/resume":
      if (!(script.resumable ?? []).includes(msg.params.sessionId)) return fail(-32002, "Resource not found");
      cwd = msg.params.cwd; mcpUrl = msg.params.mcpServers?.[0]?.url; sessionId = msg.params.sessionId;
      return ok({ ...tier });
    case "session/set_config_option": if (script.modelRefused && msg.params.configId === "model") return fail(-32602, "Unknown model " + msg.params.value); return ok({});
    case "session/set_mode": if (script.slowModeMs) await new Promise((r) => setTimeout(r, script.slowModeMs)); return ok({});
    case "session/cancel": cancelled = true; if (onCancel) onCancel(); return;
    case "session/prompt": {
      if (oneShot) {
        send({ jsonrpc: "2.0", method: "session/update", params: { sessionId, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: script.oneShot } } } });
        return ok({ stopReason: "end_turn" });
      }
      // The turns are counted across the fake's restarts, from its log.
      const turn = count("session/prompt") - 1;
      cancelled = false;
      const stopReason = await play(script.turns[turn] ?? []);
      if (stopReason.error) return fail(-32603, stopReason.error);
      return ok({ stopReason });
    }
    default: if (msg.id !== undefined) fail(-32601, "Method not found: " + msg.method);
  }
});
`;
