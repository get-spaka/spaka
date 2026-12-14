// For the checks with Claude's real binary (claude-skills.test.ts and its
// like, one for each system's sandbox): a local server that plays the Messages API, asks for
// commands and keeps what they printed. No key, no model.
import { createServer } from "node:http";

/** One call: a command, or its whole input; of another tool when it names one. */
export type FakeCall = string | Record<string, unknown> | { use: string; input: Record<string, unknown> };

/** A Messages API that asks for each of `commands` with `tool`, one after the other, then keeps what the tool answered. */
export function fakeApi(tool: string, ...commands: FakeCall[]) {
  const seen: { result?: string; results: string[]; messages: unknown[] } = { results: [], messages: [] };
  let asked = 0;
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
      // The conversation as last sent, whole.
      if (json.tools?.some((t) => t.name === tool)) seen.messages = json.messages;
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
        seen.results.push(seen.result);
      }
      const command = json.tools?.some((t) => t.name === tool) ? commands[asked] : undefined;
      if (command !== undefined) {
        asked++;
        const other = typeof command === "object" && "use" in command ? command : undefined;
        const input = other ? other.input : typeof command === "string" ? { command } : command;
        block = { type: "tool_use", id: `toolu_${Date.now()}_${asked}`, name: other?.use ?? tool, input };
      } else if (results.length) block = { type: "text", text: "done" };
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
