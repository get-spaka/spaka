// Spaka's tools served to an ACP agent as an MCP server over Streamable
// HTTP on 127.0.0.1 (Q792), as spikes 4 and 6 did. JSON answers only, no
// event stream: the tools answer once. A secret in the path keeps other local
// programs out.
import { randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { ToolContent } from "../spaka-tools";

export type McpTool = {
  name: string;
  description: string;
  inputSchema: object;
  call(args: unknown, signal: AbortSignal): Promise<{ content: ToolContent[]; isError?: boolean }>;
};

export type McpHttp = { url: string; close(): void; setTools(tools: McpTool[]): void; abortAll(): void };

export async function serveMcp(tools: McpTool[], log?: (line: string) => void): Promise<McpHttp> {
  let current = tools;
  const secret = randomBytes(16).toString("hex");
  const sessionId = randomBytes(8).toString("hex");
  const running = new Set<AbortController>();
  const server: Server = createServer(async (req, res) => {
    if (req.url !== `/${secret}/mcp`) return void res.writeHead(404).end();
    if (req.method !== "POST") return void res.writeHead(405, { allow: "POST" }).end();
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    let body: unknown;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      return void res.writeHead(400).end();
    }
    const messages = Array.isArray(body) ? body : [body];
    const answers = (await Promise.all(messages.map(answer))).filter((a) => a !== undefined);
    if (answers.length === 0) return void res.writeHead(202).end();
    res.writeHead(200, { "content-type": "application/json", "mcp-session-id": sessionId });
    res.end(JSON.stringify(Array.isArray(body) ? answers : answers[0]));
  });

  // biome-ignore lint/suspicious/noExplicitAny: JSON-RPC from the agent
  async function answer(msg: any): Promise<object | undefined> {
    if (msg?.id === undefined) return undefined; // a notification
    const ok = (result: object) => ({ jsonrpc: "2.0", id: msg.id, result });
    const fail = (code: number, message: string) => ({ jsonrpc: "2.0", id: msg.id, error: { code, message } });
    switch (msg.method) {
      case "initialize":
        return ok({
          protocolVersion: msg.params?.protocolVersion ?? "2025-06-18",
          capabilities: { tools: {} },
          serverInfo: { name: "spaka", version: "1" },
        });
      case "ping":
        return ok({});
      case "tools/list":
        return ok({ tools: current.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
      case "tools/call": {
        const tool = current.find((t) => t.name === msg.params?.name);
        if (!tool) return fail(-32602, `unknown tool ${msg.params?.name}`);
        const abort = new AbortController();
        running.add(abort);
        const started = Date.now();
        try {
          const r = await tool.call(msg.params?.arguments ?? {}, abort.signal);
          log?.(`mcp ${tool.name} ${Date.now() - started} ms`);
          return ok(r);
        } catch (e) {
          log?.(`mcp ${tool.name} failed: ${(e as Error).message}`);
          return ok({ content: [{ type: "text", text: (e as Error).message }], isError: true });
        } finally {
          running.delete(abort);
        }
      }
      default:
        return fail(-32601, `not handled: ${msg.method}`);
    }
  }

  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/${secret}/mcp`,
    close: () => server.close(),
    setTools: (t) => {
      current = t;
    },
    abortAll: () => {
      for (const a of running) a.abort();
    },
  };
}
