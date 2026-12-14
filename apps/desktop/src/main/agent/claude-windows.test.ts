// Claude's real binary on Windows with Spaka's confinement (ADR 0019, Q606,
// Q607): its PowerShell tool, through the stand-ins first on its PATH, runs
// under Spaka's sandbox, and Spaka grants the command. A local server plays
// the Messages API: it asks for one command and keeps what it printed. No
// key, no model.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { slow } from "../test-wait";
import { agentBinary, cleanEnv, confinement, grantedInSandbox, withPathFirst } from "./confinement";
import { builtSandbox } from "./sandbox-for-tests";
import { longPath, standInEnv, windowsConfine } from "./windows-sandbox";

/** A Messages API that asks for `command` with `tool`, then keeps the tool's result. */
function fakeApi(tool: string, command: string) {
  const seen: { result?: string } = {};
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c: Buffer) => (body += c));
    req.on("end", () => {
      if (req.method !== "POST" || !req.url?.startsWith("/v1/messages")) return void res.writeHead(404).end("{}");
      if (req.url.includes("count_tokens"))
        return void res.writeHead(200, { "content-type": "application/json" }).end('{"input_tokens":1}');
      const json = JSON.parse(body) as {
        model: string;
        stream?: boolean;
        tools?: { name: string }[];
        messages: { content: unknown }[];
      };
      const last = json.messages.at(-1)?.content;
      const results = Array.isArray(last)
        ? (last as { type: string; content: unknown }[]).filter((c) => c.type === "tool_result")
        : [];
      let block: Record<string, unknown>;
      if (results.length) {
        seen.result = results
          .map((r) =>
            typeof r.content === "string" ? r.content : (r.content as { text?: string }[]).map((c) => c.text).join(""),
          )
          .join("\n");
        block = { type: "text", text: "done" };
      } else if (json.tools?.some((t) => t.name === tool))
        block = { type: "tool_use", id: `toolu_${Date.now()}`, name: tool, input: { command } };
      else block = { type: "text", text: "ok" };
      const stop = block.type === "tool_use" ? "tool_use" : "end_turn";
      const message = {
        id: `msg_${Date.now()}`,
        type: "message",
        role: "assistant",
        model: json.model,
        content: [] as unknown[],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      };
      if (!json.stream)
        return void res
          .writeHead(200, { "content-type": "application/json" })
          .end(JSON.stringify({ ...message, content: [block], stop_reason: stop }));
      res.writeHead(200, { "content-type": "text/event-stream" });
      const send = (type: string, data: object) =>
        res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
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
  return { server, seen };
}

describe.runIf(process.platform === "win32")("Claude's PowerShell tool under Spaka's sandbox (Q606, Q607)", () => {
  let base: string;
  let server: Server | undefined;

  beforeAll(() => {
    // By its long name, as the app gives its folders: the runner's temporary folder comes as a short one.
    base = longPath(mkdtempSync(join(tmpdir(), "claude-windows-")));
  });
  afterAll(() => {
    server?.close();
    if (base) rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });

  test(
    "writes in the project, reads none of the maker's files, and runs node",
    async () => {
      const sandbox = builtSandbox();
      const project = join(base, "site");
      const tmp = join(base, "agent-tmp");
      for (const dir of [project, tmp]) mkdirSync(dir);
      writeFileSync(join(base, "secret.txt"), "the maker's file");
      const confine = windowsConfine(sandbox, homedir(), { write: [project, tmp], read: [sandbox.shellDir] });
      await confine.ready;

      const probe = [
        'function t($n, [scriptblock]$b) { try { $null = & $b; "$n=yes" } catch { "$n=no" } }',
        "$ErrorActionPreference = 'Stop'",
        "t write_project { Set-Content -Path written.txt -Value a }",
        `t write_outside { Set-Content -Path '${join(base, "outside.txt")}' -Value a }`,
        `t read_secret { Get-Content -Path '${join(base, "secret.txt")}' }`,
        `t list_home { Get-ChildItem -Path '${homedir()}' }`,
        't node { node -e "process.exit(0)"; if ($LASTEXITCODE) { throw "node" } }',
      ].join("\n");
      const api = fakeApi("PowerShell", probe);
      server = api.server;
      await new Promise<void>((done) => api.server.listen(0, "127.0.0.1", done));
      const port = (api.server.address() as AddressInfo).port;

      const env = {
        ...withPathFirst(cleanEnv(), sandbox.shellDir, "win32"),
        ...standInEnv(),
        CLAUDE_CODE_USE_POWERSHELL_TOOL: "1",
        TEMP: tmp,
        TMP: tmp,
        CLAUDE_CONFIG_DIR: join(base, "config"),
        ANTHROPIC_API_KEY: "sk-ant-not-a-key",
        ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`,
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      };
      const options = confinement({ projectDir: project, readable: [], tmpDir: tmp, platform: "win32" });
      const q = query({
        prompt: "Run the probe.",
        options: {
          ...options,
          pathToClaudeCodeExecutable: agentBinary(),
          env,
          model: "claude-sonnet-4-5",
          tools: ["PowerShell"],
          canUseTool: async (name, input) =>
            grantedInSandbox(name, input)
              ? { behavior: "allow" as const, updatedInput: input }
              : { behavior: "deny" as const, message: "refused" },
        },
      });
      for await (const _ of q) {
        // The conversation goes to its end: the command, then the fake API's "done".
      }
      expect(api.seen.result, api.seen.result).toMatch(/write_project=yes/);
      expect(api.seen.result).toMatch(/write_outside=no/);
      expect(api.seen.result).toMatch(/read_secret=no/);
      expect(api.seen.result).toMatch(/list_home=no/);
      expect(api.seen.result).toMatch(/node=yes/);
    },
    slow(180_000),
  );
});
