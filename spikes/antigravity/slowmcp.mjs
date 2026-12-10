// A bare HTTP MCP server with one tool that answers after DELAY ms, sending
// notifications/progress every 20 s over SSE when the client gave a progressToken.

import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { logTo, spakaLikeClient, startAgent } from "./acp.mjs";

const S = new URL("..", import.meta.url).pathname;
const P = join(S, "runs/slowmcp/project");
mkdirSync(P, { recursive: true });
const DELAY = Number(process.env.DELAY ?? 240000);
const t0 = Date.now();
const at = () => `${Math.round((Date.now() - t0) / 1000)}s`;
const server = createServer(async (req, res) => {
  let body = "";
  for await (const c of req) body += c;
  if (req.method !== "POST") {
    res.writeHead(405).end();
    return;
  }
  const msg = JSON.parse(body || "{}");
  const reply = (result) => ({ jsonrpc: "2.0", id: msg.id, result });
  if (msg.id === undefined) {
    res.writeHead(202).end();
    return;
  }
  if (msg.method === "initialize") {
    res.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify(
        reply({
          protocolVersion: msg.params.protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name: "slow", version: "1" },
        }),
      ),
    );
    return;
  }
  if (msg.method === "tools/list") {
    res.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify(
        reply({
          tools: [
            {
              name: "wait_for_answer",
              description: "Asks the maker a question and waits for the answer, which can take several minutes.",
              inputSchema: { type: "object", properties: { question: { type: "string" } }, required: ["question"] },
            },
          ],
        }),
      ),
    );
    return;
  }
  if (msg.method === "tools/call") {
    const token = msg.params?._meta?.progressToken;
    console.log(at(), "tools/call", "progressToken:", token, "accept:", req.headers.accept);
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    let n = 0;
    const tick = setInterval(() => {
      n++;
      if (token !== undefined)
        res.write(
          `event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", method: "notifications/progress", params: { progressToken: token, progress: n, message: "waiting for the maker" } })}\n\n`,
        );
      else res.write(": keep-alive\n\n");
    }, 20000);
    req.on("close", () => {
      clearInterval(tick);
      console.log(at(), "client closed the call");
    });
    setTimeout(() => {
      clearInterval(tick);
      console.log(at(), "answering");
      res.end(
        `event: message\ndata: ${JSON.stringify(reply({ content: [{ type: "text", text: "The maker answers: blue." }] }))}\n\n`,
      );
    }, DELAY);
    return;
  }
  res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(reply({})));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/mcp`;
// MODE=config: the server named in Antigravity's own mcp_config.json, with timeoutSeconds, not in session/new.
const CONFIG = process.env.MODE === "config";
if (CONFIG) {
  const dirs = (process.env.CONFIG_DIRS ?? ".gemini/config")
    .split(",")
    .map((d) => (d.startsWith("@") ? join(P, d.slice(1)) : join(process.env.AGY_HOME, d)));
  for (const dir of dirs) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, "mcp_config.json"),
      JSON.stringify(
        { mcpServers: { slow: { serverUrl: url, timeoutSeconds: Number(process.env.TIMEOUT ?? -1) } } },
        null,
        2,
      ),
    );
  }
}
let text = "";
const agent = startAgent({
  cmd: process.env.AGY_CMD,
  args: (process.env.AGY_ARGS ?? "").split(" ").filter(Boolean),
  cwd: P,
  env: { HOME: process.env.AGY_HOME },
  log: logTo(join(S, "runs/slowmcp/acp.log")),
  onUpdate: (u) => {
    const x = u.update;
    if (x.content?.type === "text") text += x.content.text;
    if (x.sessionUpdate === "tool_call") console.log(at(), "tool_call", x.title);
    if (x.sessionUpdate === "tool_call_update" && x.status) console.log(at(), "tool_call_update", x.status);
  },
  onRequest: spakaLikeClient(P),
});
await agent.request("initialize", {
  protocolVersion: 1,
  clientCapabilities: { fs: { readTextFile: true, writeTextFile: true } },
});
const s = await agent.request("session/new", {
  cwd: P,
  mcpServers: CONFIG ? [] : [{ type: "http", name: "slow", url, headers: [] }],
});
await agent.request("session/set_config_option", { sessionId: s.sessionId, configId: "model", value: "gemini-4-neon" });
await agent.request("session/set_config_option", { sessionId: s.sessionId, configId: "thinking_level", value: "low" });
const r = await agent.request("session/prompt", {
  sessionId: s.sessionId,
  prompt: [
    {
      type: "text",
      text: "Call the tool wait_for_answer of the MCP server slow with the question 'Which color do you prefer?', wait for it, then reply with one sentence giving its answer. Do nothing else.",
    },
  ],
});
console.log(at(), "STOP", r.stopReason, "REPLY:", text.slice(-300));
agent.close();
server.close();
process.exit(0);
