import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { logTo, spakaLikeClient, startAgent } from "./acp.mjs";

const SPIKE = new URL("..", import.meta.url).pathname;
const project = join(SPIKE, "projects/usage");
mkdirSync(project, { recursive: true });
let text = "";
const agent = startAgent({
  cmd: join(SPIKE, "agy-acp-1.5.2/agy_acp_server.par"),
  cwd: project,
  env: { HOME: process.env.AGY_HOME ?? join(SPIKE, "home") },
  log: logTo(join(SPIKE, "usage.log")),
  onUpdate: (u) => {
    const c = u.update?.content;
    if (c?.type === "text") text += c.text;
  },
  onRequest: spakaLikeClient(project),
});
await agent.request("initialize", {
  protocolVersion: 1,
  clientCapabilities: { fs: { readTextFile: true, writeTextFile: true } },
});
const s = await agent.request("session/new", { cwd: project, mcpServers: [] });
const r = await agent.request("session/prompt", { sessionId: s.sessionId, prompt: [{ type: "text", text: "/usage" }] });
console.log(text || JSON.stringify(r));
agent.close();
process.exit(0);
