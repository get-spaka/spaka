// node hello.mjs [auth <methodId>] — initialize, optionally authenticate, open a session, print what the agent offers.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { logTo, spakaLikeClient, startAgent } from "./acp.mjs";

const SPIKE = new URL("..", import.meta.url).pathname;
const cmd = process.env.AGY_CMD ?? join(SPIKE, "agy-acp-1.5.2/agy_acp_server.par");
const home = process.env.AGY_HOME ?? join(SPIKE, "home");
const project = join(SPIKE, "projects/hello");
mkdirSync(home, { recursive: true });
mkdirSync(project, { recursive: true });
const log = logTo(join(SPIKE, "hello.log"));

const agent = startAgent({
  cmd,
  args: (process.env.AGY_ARGS ?? "").split(" ").filter(Boolean),
  cwd: project,
  env: { HOME: home },
  log,
  onUpdate: (u, ms) => console.log(`update +${ms}ms`, JSON.stringify(u).slice(0, 300)),
  onRequest: spakaLikeClient(project, (r) => console.log("request", r.method)),
});

const init = await agent.request("initialize", {
  protocolVersion: 1,
  clientCapabilities: { fs: { readTextFile: true, writeTextFile: true }, terminal: false, elicitation: { form: {} } },
  clientInfo: { name: "spaka-spike-6", version: "0.0.0" },
});
console.log("INIT", JSON.stringify(init, null, 1));

if (process.argv[2] === "auth") {
  const methodId = process.argv[3] ?? "oauth-personal";
  console.log("authenticating with", methodId, "(sign in in the browser if it opens)");
  const r = await agent.request("authenticate", { methodId });
  console.log("AUTH", JSON.stringify(r));
}

try {
  const s = await agent.request("session/new", { cwd: project, mcpServers: [] });
  console.log("SESSION", JSON.stringify(s, null, 1));
} catch (e) {
  console.log("SESSION FAILED", e.message, JSON.stringify(e.rpc));
}
agent.close();
process.exit(0);
