import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { until } from "../test-wait";
import { ReplayHolds, relocated, replayHolds, replayQuery, withShellTool } from "./replay";

test("a recording waits at its holds until the check lets it go, and a stop ends the wait (Q818)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "spaka-replay-"));
  try {
    const file = join(dir, "held.jsonl");
    const say = (text: string, hold?: string) => ({ t: 1, ...(hold ? { hold } : {}), m: { type: "assistant", text } });
    const end = { t: 2, m: { type: "result", subtype: "success" } };
    const turn = [say("one"), say("two", "middle"), end];
    writeFileSync(file, [...turn, ...turn].map((line) => JSON.stringify(line)).join("\n"));
    const prompt = async function* () {
      yield { message: { content: "Hi" } };
      yield { message: { content: "Again" } };
    };
    const query = replayQuery(file)({ prompt: prompt() as never, options: { cwd: dir } });
    const seen: string[] = [];
    const reading = (async () => {
      for await (const m of query as AsyncIterable<{ type: string; text?: string; subtype?: string }>)
        seen.push(m.text ?? `${m.type}:${m.subtype}`);
    })();
    await until(() => replayHolds.at === "middle");
    expect(seen).toEqual(["one"]);
    replayHolds.release();
    await until(() => seen.length === 4 && replayHolds.at === "middle");
    expect(seen).toEqual(["one", "two", "result:success", "one"]);
    await query.interrupt();
    await reading;
    expect(seen.at(-1)).toBe("result:error_during_execution");
    expect(replayHolds.at).toBeUndefined();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a hold let go before the playback comes to it does not stop it (Q818)", async () => {
  const holds = new ReplayHolds();
  holds.release("later");
  await holds.wait("later");
  expect(holds.at).toBeUndefined();
  // Once: the next time, it waits again.
  const waiting = holds.wait("later");
  expect(holds.at).toBe("later");
  holds.release("later");
  await waiting;
  holds.release();
  expect(holds.at).toBeUndefined();
});

test("a recording's folder becomes this check's in every text, a Windows folder too", () => {
  const recorded = {
    type: "assistant",
    message: { content: [{ type: "tool_use", input: { file_path: "/private/var/rec/site/pages/index.liquid" } }] },
    cwd: "/private/var/rec/site",
    n: 3,
  };
  expect(relocated(recorded, "/private/var/rec/site", "C:\\Users\\x\\site")).toEqual({
    type: "assistant",
    message: { content: [{ type: "tool_use", input: { file_path: "C:\\Users\\x\\site/pages/index.liquid" } }] },
    cwd: "C:\\Users\\x\\site",
    n: 3,
  });
});

test("in a streamed tool input, JSON text, a Windows folder is escaped: the input still reads", () => {
  const input = { file_path: "/private/var/rec/site/pages/work.liquid", content: "<h1>Work</h1>" };
  const event = {
    type: "stream_event",
    event: { delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } },
  };
  const moved = relocated(event, "/private/var/rec/site", "C:\\Users\\x\\site") as typeof event;
  expect(JSON.parse(moved.event.delta.partial_json)).toEqual({
    ...input,
    file_path: "C:\\Users\\x\\site/pages/work.liquid",
  });
});

test("a recording's shell tool becomes the one this check's agent was given (ADR 0019)", () => {
  const init = { type: "system", subtype: "init", tools: ["Read", "Write", "Bash"] };
  expect(withShellTool(init, ["Read", "Write", "PowerShell"]).tools).toEqual(["Read", "Write", "PowerShell"]);
  expect(withShellTool(init, ["Read", "Write", "Bash"])).toBe(init);
  const onWindows = { type: "system", subtype: "init", tools: ["Read", "PowerShell"] };
  expect(withShellTool(onWindows, ["Read", "Bash"]).tools).toEqual(["Read", "Bash"]);
  const other = { type: "assistant", tools: ["Bash"] };
  expect(withShellTool(other, ["PowerShell"])).toBe(other);
});
