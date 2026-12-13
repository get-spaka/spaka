// Claude's real binary against a fake Messages API that asks for one command and keeps what it printed. No key, no model.
// Two ways: the binary's own sandbox with Spaka's bwrap first on its PATH; its sandbox off, its shell a stand-in
// that starts bash under Spaka's bwrap.
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { bwrapArgs } from "./app/confine.mjs";
import { env as base, bin, data, end, filter, here, OURS, probeArgs, project, tmp } from "./setting.mjs";

const require = createRequire(join(here, "../../apps/desktop/package.json"));
const sdk = require.resolve("@anthropic-ai/claude-agent-sdk");
const { query } = await import(pathToFileURL(sdk).href);
const binary = createRequire(sdk).resolve(`@anthropic-ai/claude-agent-sdk-linux-${process.arch}/claude`);

function fakeApi(command) {
  const seen = {};
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      if (req.method !== "POST" || !req.url.startsWith("/v1/messages")) return void res.writeHead(404).end("{}");
      if (req.url.includes("count_tokens"))
        return void res.writeHead(200, { "content-type": "application/json" }).end('{"input_tokens":1}');
      const json = JSON.parse(body);
      const last = json.messages.at(-1)?.content;
      const results = Array.isArray(last) ? last.filter((c) => c.type === "tool_result") : [];
      let block;
      if (results.length) {
        seen.result = results
          .map((r) => (typeof r.content === "string" ? r.content : r.content.map((c) => c.text).join("")))
          .join("\n");
        block = { type: "text", text: "done" };
      } else if (json.tools?.some((t) => t.name === "Bash"))
        block = { type: "tool_use", id: `toolu_${Date.now()}`, name: "Bash", input: { command } };
      else block = { type: "text", text: "ok" };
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
      if (!json.stream)
        return void res
          .writeHead(200, { "content-type": "application/json" })
          .end(JSON.stringify({ ...message, content: [block], stop_reason: stop }));
      res.writeHead(200, { "content-type": "text/event-stream" });
      const send = (type, d) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
      send("message_start", { message });
      const tool = block.type === "tool_use";
      send("content_block_start", {
        index: 0,
        content_block: tool ? { ...block, input: {} } : { type: "text", text: "" },
      });
      send("content_block_delta", {
        index: 0,
        delta: tool
          ? { type: "input_json_delta", partial_json: JSON.stringify(block.input) }
          : { type: "text_delta", text: block.text },
      });
      send("content_block_stop", { index: 0 });
      send("message_delta", { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 1 } });
      send("message_stop", {});
      res.end();
    });
  });
  return { server, seen };
}

const quote = (s) => `'${String(s).replace(/'/g, "'\\''")}'`;
const command = ["bash", ...probeArgs].map(quote).join(" ");

async function turn(title, { env = {}, sandbox }) {
  const api = fakeApi(command);
  await new Promise((r) => api.server.listen(0, "127.0.0.1", r));
  const config = join(data, "claude");
  rmSync(config, { recursive: true, force: true });
  mkdirSync(join(config, "shell-snapshots"), { recursive: true });
  // As Claude keeps its sign-in there on Linux: the shell must not read it.
  writeFileSync(join(config, ".credentials.json"), "{}");
  let stderr = "";
  let error = "";
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 150_000);
  try {
    const q = query({
      prompt: "Run the probe.",
      options: {
        cwd: project,
        additionalDirectories: [tmp],
        permissionMode: "acceptEdits",
        settingSources: [],
        strictMcpConfig: true,
        settings: { sandbox },
        pathToClaudeCodeExecutable: binary,
        model: "claude-sonnet-4-5",
        tools: ["Bash"],
        abortController: abort,
        stderr: (s) => (stderr += s),
        env: {
          ...base,
          CLAUDE_CONFIG_DIR: config,
          ANTHROPIC_API_KEY: "sk-ant-not-a-key",
          ANTHROPIC_BASE_URL: `http://127.0.0.1:${api.server.address().port}`,
          CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
          CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR: "1",
          ...env,
        },
        canUseTool: async (_name, input) => ({ behavior: "allow", updatedInput: input }),
      },
    });
    for await (const m of q)
      if (m.type === "result" && m.subtype !== "success") error += JSON.stringify(m).slice(0, 600);
  } catch (e) {
    error += String(e);
  }
  clearTimeout(timer);
  api.server.close();
  api.server.closeAllConnections();
  console.log(`\n===== ${title}\n${api.seen.result ?? "(no result)"}`);
  if (error) console.log("error:", error);
  if (stderr.trim()) console.log("stderr:", stderr.trim().slice(-1500));
}

const own = {
  enabled: true,
  failIfUnavailable: true,
  autoAllowBashIfSandboxed: true,
  allowUnsandboxedCommands: false,
  filesystem: {
    allowWrite: [tmp],
    denyRead: ["/home", "/root", "/media", "/mnt", "/run"],
    allowRead: [project, here, bin, tmp],
    denyWrite: [join(project, "node_modules")],
  },
  network: { allowedDomains: ["*"] },
};
await turn("Claude's own sandbox, the system's bwrap", { sandbox: own, env: {} });
await turn("Claude's own sandbox, Unix sockets allowed, the system's bwrap", {
  sandbox: { ...own, network: { allowedDomains: ["*"], allowAllUnixSockets: true } },
});
await turn("Claude's own sandbox, Spaka's bwrap first on the PATH", {
  sandbox: own,
  env: { PATH: `${join(OURS, "..")}:${base.PATH}` },
});

// The stand-in: Claude takes its shell from SHELL, when its name is bash or zsh.
const shellDir = join(data, "shell");
mkdirSync(shellDir, { recursive: true });
const log = join(data, "stand-in.log");
const argsFile = join(data, "bwrap.args");
// Claude's snapshot of the shell sits in its configuration folder, read by each command; nothing else of it.
const snapshots = join(data, "claude", "shell-snapshots");
mkdirSync(snapshots, { recursive: true });
const args = bwrapArgs({
  write: [project, snapshots],
  read: [bin, here],
  readOnly: [join(project, "node_modules")],
  tmp,
  cwd: project,
});
writeFileSync(
  argsFile,
  args
    .slice(0, -1)
    .map((a) => `${a}\0`)
    .join(""),
);
writeFileSync(
  join(shellDir, "bash"),
  `#!/bin/bash\nprintf '%q ' "$@" >> ${quote(log)}; echo >> ${quote(log)}\nexec 8<${quote(argsFile)} 9<${quote(filter)}\nexec ${OURS} --args 8 --seccomp 9 -- /bin/bash "$@"\n`,
);
chmodSync(join(shellDir, "bash"), 0o755);
appendFileSync(log, "");
await turn("Claude's shell a stand-in under Spaka's bwrap", {
  sandbox: { enabled: false },
  env: {
    SHELL: join(shellDir, "bash"),
    CLAUDE_CODE_SHELL: join(shellDir, "bash"),
    TMPDIR: tmp,
    CLAUDE_CODE_TMPDIR: tmp,
  },
});
console.log(
  "\nwhat the stand-in was given:\n",
  existsSync(log)
    ? readFileSync(log, "utf8")
        .split("\n")
        .map((l) => `${l.slice(0, 300)} … ${l.slice(-900)}`)
        .join("\n")
    : "(never called)",
);
end();
