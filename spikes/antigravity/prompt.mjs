// node prompt.mjs <name> <model> <effort> [mode] "<prompt>" — one turn, every update timed, in runs/<name>/.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { logTo, spakaLikeClient, startAgent } from "./acp.mjs";

const [name, model, effort, mode = "default", text, appendFile] = process.argv.slice(2);
const SPIKE = new URL("..", import.meta.url).pathname;
const cmd = process.env.AGY_CMD ?? join(SPIKE, "agy-acp-1.5.2/agy_acp_server.par");
const home = process.env.AGY_HOME ?? join(SPIKE, "home");
const run = join(SPIKE, "runs", name);
const project = join(run, "project");
rmSync(run, { recursive: true, force: true });
mkdirSync(project, { recursive: true });
const log = logTo(join(run, "acp.log"));
const events = [];
const t = () => Date.now() - started;
let started = Date.now();
const counts = { permission: 0, read: 0, write: 0 };
let firstWrite = null;
let firstText = null;

const agent = startAgent({
  cmd,
  args: (process.env.AGY_ARGS ?? "").split(" ").filter(Boolean),
  cwd: project,
  env: { HOME: home },
  log,
  onUpdate: (u) => {
    const up = u.update;
    events.push({ t: t(), ...up });
    if (up.sessionUpdate === "agent_message_chunk" && firstText === null) firstText = t();
  },
  onRequest: spakaLikeClient(project, (r) => {
    events.push({
      t: t(),
      request: r.method,
      path: r.params?.path,
      bytes: r.params?.content?.length,
      options: r.params?.options?.map((o) => o.kind),
      call: r.params?.toolCall?.title,
    });
    if (r.method === "session/request_permission") counts.permission++;
    if (r.method === "fs/read_text_file") counts.read++;
    if (r.method === "fs/write_text_file") {
      counts.write++;
      if (firstWrite === null) firstWrite = t();
    }
  }),
});

await agent.request("initialize", {
  protocolVersion: 1,
  clientCapabilities: { fs: { readTextFile: true, writeTextFile: true }, terminal: false },
  clientInfo: { name: "spaka-spike-6", version: "0.0.0" },
});
const meta = appendFile
  ? { antigravity: { systemPrompt: { append: (await import("node:fs")).readFileSync(appendFile, "utf8") } } }
  : undefined;
const s = await agent.request("session/new", { cwd: project, mcpServers: [], ...(meta ? { _meta: meta } : {}) });
const sessionId = s.sessionId;
await agent.request("session/set_config_option", { sessionId, configId: "model", value: model });
await agent.request("session/set_config_option", { sessionId, configId: "thinking_level", value: effort });
if (mode !== "default") await agent.request("session/set_mode", { sessionId, modeId: mode });

started = Date.now();
let result;
try {
  result = await agent.request("session/prompt", { sessionId, prompt: [{ type: "text", text }] });
} catch (e) {
  result = { error: e.message, rpc: e.rpc };
}
const total = t();
const kinds = {};
for (const e of events) {
  const k = e.sessionUpdate ?? e.request;
  kinds[k] = (kinds[k] ?? 0) + 1;
}
const summary = { name, model, effort, mode, firstText, firstWrite, total, result, counts, kinds };
writeFileSync(join(run, "events.json"), JSON.stringify(events, null, 1));
writeFileSync(join(run, "summary.json"), JSON.stringify(summary, null, 1));
console.log(JSON.stringify(summary, null, 1));
agent.close();
process.exit(0);
