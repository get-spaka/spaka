import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { logTo, spakaLikeClient, startAgent } from "./acp.mjs";

const S = new URL("..", import.meta.url).pathname;
const P = join(S, "runs/ask/project");
mkdirSync(P, { recursive: true });
const DELAY = Number(process.env.DELAY ?? 240000);
const t0 = Date.now();
const at = () => `${Math.round((Date.now() - t0) / 1000)}s`;
let text = "";
const base = spakaLikeClient(P);
const pick = (s) =>
  s?.enum?.[0] ?? s?.oneOf?.[0]?.const ?? (s?.items ? [pick(s.items)] : s?.type === "boolean" ? true : "the first one");
const agent = startAgent({
  cmd: process.env.AGY_CMD,
  args: (process.env.AGY_ARGS ?? "").split(" ").filter(Boolean),
  cwd: P,
  env: { HOME: process.env.AGY_HOME },
  log: logTo(join(S, "runs/ask/acp.log")),
  onUpdate: (u) => {
    const x = u.update;
    if (x.content?.type === "text") text += x.content.text;
    if (x.sessionUpdate === "tool_call") console.log(at(), "tool_call", x.title);
  },
  onRequest: async (method, params) => {
    if (method !== "elicitation/create") return base(method, params);
    console.log(at(), "ELICITATION", JSON.stringify(params).slice(0, 1500));
    await new Promise((r) => setTimeout(r, DELAY));
    const content = Object.fromEntries(
      Object.entries(params.requestedSchema?.properties ?? {}).map(([k, s]) => [k, pick(s)]),
    );
    console.log(at(), "answering", JSON.stringify(content));
    return { action: "accept", content };
  },
});
const init = await agent.request("initialize", {
  protocolVersion: 1,
  clientCapabilities: { fs: { readTextFile: true, writeTextFile: true }, elicitation: { form: {} } },
});
console.log("agent caps", JSON.stringify(init.agentCapabilities ?? {}).slice(0, 400));
const s = await agent.request("session/new", { cwd: P, mcpServers: [] });
await agent.request("session/set_config_option", { sessionId: s.sessionId, configId: "model", value: "gemini-4-neon" });
await agent.request("session/set_config_option", { sessionId: s.sessionId, configId: "thinking_level", value: "low" });
const r = await agent.request("session/prompt", {
  sessionId: s.sessionId,
  prompt: [
    {
      type: "text",
      text: "Before doing anything, use your question tool to ask me one multiple-choice question: which color I prefer, red, green or blue. Then reply with one sentence naming the color I chose. Do nothing else.",
    },
  ],
});
console.log(at(), "STOP", r.stopReason, "REPLY:", text.slice(-400));
agent.close();
process.exit(0);
