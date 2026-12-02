// Spike: Claude's real binary with a confined shell, against a fake Messages API
// that asks for one command and records what it printed. No key, no model.
// node probe-claude.mjs <sandbox.exe> <claude.exe> <busybox.exe>
import { spawn } from "node:child_process";
import { appendFileSync, copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const [sandbox, claude, busyboxSrc] = process.argv.slice(2);
const home = homedir();
const fwd = (p) => p.replaceAll("\\", "/");
const project = join(home, "Documents", "Spaka", "probe-site");
const agentTmp = join(tmpdir(), "spaka-agent");
const app = join(home, "AppData", "Local", "Programs", "SpakaProbe");
const busybox = join(app, "busybox.exe");
copyFileSync(busyboxSrc, busybox);
// The stand-ins, each in a folder of its own.
const bashDir = join(app, "bash-standin");
const psDir = join(app, "ps-standin");
for (const d of [bashDir, psDir]) mkdirSync(d, { recursive: true });
copyFileSync(sandbox, join(bashDir, "bash.exe"));
copyFileSync(sandbox, join(psDir, "powershell.exe"));
copyFileSync(sandbox, join(psDir, "pwsh.exe"));
const realPowershell = "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";

const report = [];
const say = (line) => {
  console.log(line);
  report.push(line);
};

let scenario;
const outputs = {};
const requests = [];
const server = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    requests.push(`${req.method} ${req.url}`);
    if (req.method !== "POST" || !req.url.startsWith("/v1/messages")) {
      res.writeHead(404).end("{}");
      return;
    }
    if (req.url.includes("count_tokens")) {
      res.writeHead(200, { "content-type": "application/json" }).end('{"input_tokens":1}');
      return;
    }
    const json = JSON.parse(body);
    const last = json.messages.at(-1);
    const results = Array.isArray(last?.content) ? last.content.filter((c) => c.type === "tool_result") : [];
    let block;
    if (results.length) {
      outputs[scenario.name] = results
        .map((r) => (typeof r.content === "string" ? r.content : r.content.map((c) => c.text ?? "").join("")))
        .join("\n");
      block = { type: "text", text: "done" };
    } else if (json.tools?.some((t) => t.name === scenario.tool)) {
      block = {
        type: "tool_use",
        id: `toolu_${Date.now()}`,
        name: scenario.tool,
        input: { command: scenario.command },
      };
    } else block = { type: "text", text: "ok" };
    const stop = block.type === "tool_use" ? "tool_use" : "end_turn";
    const message = {
      id: `msg_${Date.now()}`,
      type: "message",
      role: "assistant",
      model: json.model,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 1, output_tokens: 1 },
    };
    if (!json.stream) {
      res
        .writeHead(200, { "content-type": "application/json" })
        .end(JSON.stringify({ ...message, content: [block], stop_reason: stop }));
      return;
    }
    res.writeHead(200, { "content-type": "text/event-stream" });
    const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    send("message_start", { message });
    if (block.type === "tool_use") {
      send("content_block_start", { index: 0, content_block: { ...block, input: {} } });
      send("content_block_delta", {
        index: 0,
        delta: { type: "input_json_delta", partial_json: JSON.stringify(block.input) },
      });
    } else {
      send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      send("content_block_delta", { index: 0, delta: { type: "text_delta", text: block.text } });
    }
    send("content_block_stop", { index: 0 });
    send("message_delta", { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 1 } });
    send("message_stop", {});
    res.end();
  });
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;

const base = {
  ...process.env,
  ANTHROPIC_API_KEY: "sk-ant-fake",
  ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`,
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
  CLAUDE_CONFIG_DIR: join(agentTmp, "claude-config"),
  TEMP: agentTmp,
  TMP: agentTmp,
  P: fwd(project),
  OUT: fwd(join(home, "probe-outside")),
  ROOTD: "C:/probe-root",
  T: fwd(agentTmp),
  ST: fwd(tmpdir()),
  SECRET: fwd(join(home, "probe-secret.txt")),
  H: fwd(home),
  WINI: "C:/Windows/win.ini",
};
delete base.PATH;
const pathOf = (...dirs) => [...dirs, app, process.env.Path ?? process.env.PATH].join(";");

const scenarios = [
  {
    name: "claude + git bash, unconfined",
    tool: "Bash",
    command: "sh probe.sh",
    env: { CLAUDE_CODE_GIT_BASH_PATH: "C:\\Program Files\\Git\\bin\\bash.exe", Path: pathOf() },
  },
  {
    name: "claude + busybox stand-in, restricted",
    tool: "Bash",
    command: "sh probe.sh; echo cwd=$(pwd)",
    env: {
      CLAUDE_CODE_GIT_BASH_PATH: join(bashDir, "bash.exe"),
      SPAKA_SANDBOX_FOR_BASH: `${busybox}|sh`,
      SPAKA_SANDBOX_MODE: "restricted",
      Path: pathOf(),
    },
  },
  {
    name: "claude + powershell stand-in, restricted",
    tool: "PowerShell",
    command: 'powershell -NoProfile -ExecutionPolicy Bypass -File probe.ps1; "cwd=$((Get-Location).Path)"',
    env: {
      CLAUDE_CODE_USE_POWERSHELL_TOOL: "1",
      CLAUDE_CODE_GIT_BASH_PATH: join(bashDir, "bash.exe"),
      SPAKA_SANDBOX_FOR_BASH: `${busybox}|sh`,
      SPAKA_SANDBOX_FOR_POWERSHELL: `${realPowershell}|`,
      SPAKA_SANDBOX_FOR_PWSH: `${realPowershell}|`,
      SPAKA_SANDBOX_MODE: "restricted",
      Path: pathOf(psDir),
    },
  },
];

for (const s of scenarios) {
  scenario = s;
  requests.length = 0;
  const start = Date.now();
  const child = spawn(
    claude,
    [
      "-p",
      "Run the probe.",
      "--output-format",
      "text",
      "--model",
      "claude-sonnet-4-5",
      "--permission-mode",
      "bypassPermissions",
    ],
    { cwd: project, env: { ...base, ...s.env }, stdio: ["ignore", "pipe", "pipe"], windowsHide: true },
  );
  let out = "";
  child.stdout.on("data", (c) => (out += c));
  child.stderr.on("data", (c) => (out += c));
  const timer = setTimeout(() => child.kill(), 120_000);
  const code = await new Promise((resolve) => child.on("close", resolve));
  clearTimeout(timer);
  say(`### ${s.name}: exit ${code} in ${Date.now() - start} ms`);
  say(`requests: ${[...new Set(requests)].join(", ")}`);
  say(`claude printed: ${out.trim().slice(0, 800)}`);
  say(`tool output:\n\`\`\`\n${(outputs[s.name] ?? "(none)").slice(0, 3000)}\n\`\`\``);
}
server.close();
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report.join("\n\n")}\n`);
writeFileSync(join(agentTmp, "claude-report.md"), report.join("\n\n"));
