import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { applyEvent, type ConversationEvent, type ConversationItem } from "../../../shared/conversation";
import type { ProjectInfo } from "../../../shared/ipc";
import { en } from "../../../shared/strings/en";
import { PLAN_APPROVED, PLAN_REFUSED } from "../questions";
import type { SpakaTools } from "../spaka-tools";
import type { AgentEvent } from "../stream";
import type { TurnChecks } from "../turn-checks";
import { FAKE_AGENT, type FakeLogLine, type FakeScript, type FakeStep } from "./fake-agent";
import {
  ACP_ARGS,
  ACP_ENV,
  AcpSession,
  canonical,
  elicitationAnswer,
  fieldsOf,
  outputOf,
  questionTexts,
  readPlan,
} from "./session";
import type { AgyPlace } from "./spawn";

let dir: string;
let project: ProjectInfo;
let dataDir: string;
let home: string;
let agentFile: string;
let scriptFile: string;
let logFile: string;
const open: AcpSession[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "spaka-acp-"));
  project = { id: "p1", name: "Fleur", path: join(dir, "site"), model: "antigravity/gemini-4-neon", effort: "max" };
  dataDir = join(dir, "data");
  home = join(dir, "antigravity");
  for (const d of [project.path, dataDir]) mkdirSync(d, { recursive: true });
  agentFile = join(dir, "fake-agy.cjs");
  writeFileSync(agentFile, FAKE_AGENT);
  scriptFile = join(dir, "script.json");
  logFile = join(dir, "agent.log");
  process.env.FAKE_ACP_SCRIPT = scriptFile;
  process.env.FAKE_ACP_LOG = logFile;
});
afterEach(() => {
  for (const s of open.splice(0)) s.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

const found: string[] = [];
const tools: SpakaTools = {
  look: async () => ({ route: "/", errors: [], notes: [] }),
  findBlocks: (wanted) => {
    found.push(JSON.stringify(wanted));
    return [];
  },
  findImages: async () => "",
  useImage: async () => "",
  useBlocks: () => "",
  choosePages: async () => "",
  addPackage: async () => "",
  removePackage: async () => "",
  askSecret: async () => "",
  savePalette: async () => "",
  resetDatabase: async () => "",
  runTask: async () => "",
  kit: { get: () => "daisyui" as const, set: async () => "" },
};

const checks = { placed: () => {}, afterTool: () => undefined, beforeStop: () => undefined } as unknown as TurnChecks;

function script(s: FakeScript) {
  writeFileSync(scriptFile, JSON.stringify(s));
}

function agentLog(): FakeLogLine[] {
  if (!existsSync(logFile)) return [];
  return readFileSync(logFile, "utf8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l));
}
const received = (method: string) =>
  agentLog().flatMap((l) => ("received" in l && l.received.method === method ? [l.received.params ?? {}] : []));
const answered = (method: string) =>
  agentLog().flatMap((l) => ("answered" in l && l.answered.method === method ? [l.answered.result] : []));

/** The question card the turn waits on, in the conversation's last item. */
const questionCard = (items: ConversationItem[]) => {
  const last = items.at(-1);
  const part = last?.kind === "agent" ? last.parts.find((p) => p.kind === "question") : undefined;
  return part?.kind === "question" ? part.card : undefined;
};

function session(
  command = () => ({ cmd: process.execPath, args: [agentFile] }),
  turnChecks: TurnChecks = checks,
  place?: AgyPlace,
) {
  let items: ConversationItem[] = [];
  const events: ConversationEvent[] = [];
  const agentEvents: AgentEvent[] = [];
  let ended: (() => void) | undefined;
  const s = new AcpSession(
    project,
    dataDir,
    {
      command,
      home,
      kit: () => ({ tools, checks: turnChecks }),
      instructions: (family) => `Spaka's instructions for ${family}.`,
      sandbox: false,
      place,
      readable: [],
    },
    {
      onConversation: (e) => {
        events.push(e);
        items = applyEvent(items, e);
        if (e.type === "turn-end") ended?.();
      },
      onAgentEvent: (e) => agentEvents.push(e),
    },
  );
  open.push(s);
  const turn = (text: string) =>
    new Promise<void>((resolve) => {
      ended = resolve;
      s.send(text);
    });
  const until = async (test: () => boolean) => {
    // Under the test's own 5 s, so that a wait that fails says so.
    for (let i = 0; i < 160 && !test(); i++) await new Promise((r) => setTimeout(r, 25));
    expect(test()).toBe(true);
  };
  return { s, turn, events, agentEvents, items: () => items, until };
}

const P = () => project.path;
const writeCall = (id: string, path: string, content: string, status = "in_progress"): FakeStep => ({
  update: {
    sessionUpdate: status === "in_progress" ? "tool_call" : "tool_call_update",
    toolCallId: id,
    name: "write_file",
    args: { Content: content, Overwrite: true, Path: join(P(), path) },
    status,
    kind: "edit",
    title: `File ${path}`,
    locations: [{ path: join(P(), path) }],
  },
});

test("it starts the CLI as Q795 says: its ACP arguments, its own place, its token in a file, no update of itself", async () => {
  script({ turns: [[]] });
  const { turn } = session();
  await turn("Bonjour");
  const start = agentLog().find((l) => "start" in l);
  expect(start && "start" in start && start.start).toEqual({
    argv: ACP_ARGS,
    env: { HOME: home, ...ACP_ENV },
  });
});

test("the session: the elicitation declared, Spaka's tools over MCP from the start, its instructions appended, the model and effort set", async () => {
  script({ turns: [[]] });
  const { turn } = session();
  await turn("Bonjour");
  expect(received("initialize")[0]).toMatchObject({ clientCapabilities: { elicitation: { form: {} } } });
  const created = received("session/new")[0] as Record<string, unknown>;
  expect(created).toMatchObject({
    cwd: project.path,
    mcpServers: [{ type: "http", name: "spaka" }],
    _meta: {
      antigravity: { systemPrompt: { append: "Spaka's instructions for antigravity." }, forceAllToolsEager: true },
    },
  });
  expect(received("session/set_config_option")).toEqual([
    { sessionId: "s-new", configId: "model", value: "gemini-4-neon" },
    { sessionId: "s-new", configId: "thinking_level", value: "xhigh" },
  ]);
  expect(received("session/set_mode")).toEqual([{ sessionId: "s-new", modeId: "default" }]);
});

test("a build: each file whole in the preview as the CLI writes it, an edit, a command, Spaka's tool through MCP, the agent's words", async () => {
  const page = "<h1>Fleur de Loire</h1>\n<p>Bouquets du jour</p>\n";
  script({
    turns: [
      [
        { update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Je construis le site." } } },
        {
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "m1",
            name: "call_mcp_tool",
            args: { ServerName: "spaka", ToolName: "find_blocks", Arguments: { sections: [{ query: "a hero" }] } },
            status: "in_progress",
            kind: "execute",
            title: "MCP Tool find_blocks",
          },
        },
        { mcp: { tool: "find_blocks", arguments: { sections: [{ query: "a hero" }] } } },
        {
          update: {
            sessionUpdate: "tool_call_update",
            toolCallId: "m1",
            name: "call_mcp_tool",
            status: "completed",
            content: [{ type: "content", content: { type: "text", text: "hero-split" } }],
          },
        },
        writeCall("w1", "pages/index.liquid", page),
        { write: { path: "pages/index.liquid", content: page } },
        writeCall("w1", "pages/index.liquid", page, "completed"),
        {
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "e1",
            name: "edit_file",
            args: {
              Path: join(P(), "pages/index.liquid"),
              Target: "Bouquets du jour",
              Replacement: "Bouquets de saison",
            },
            status: "in_progress",
            kind: "edit",
            title: "File pages/index.liquid",
          },
        },
        {
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "c1",
            name: "run_command",
            args: { CommandLine: "ls pages", WaitMsBeforeAsync: 5000 },
            status: "in_progress",
            kind: "execute",
            title: "ls pages",
          },
        },
        {
          update: {
            sessionUpdate: "tool_call_update",
            toolCallId: "c1",
            name: "run_command",
            status: "completed",
            rawOutput: { output: "index.liquid\n", exit_code: 0 },
          },
        },
        { update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: " Voilà." } } },
      ],
    ],
  });
  const { turn, agentEvents, events } = session();
  await turn("Un site pour un fleuriste");
  const inputs = agentEvents.flatMap((e) => (e.kind === "tool-input" ? [[e.name, e.fields] as const] : []));
  expect(inputs).toEqual([
    ["Write", { file_path: "pages/index.liquid", content: page }],
    ["Edit", { file_path: "pages/index.liquid", old_string: "Bouquets du jour", new_string: "Bouquets de saison" }],
    ["Bash", { command: "ls pages" }],
  ]);
  const started = agentEvents.flatMap((e) => (e.kind === "tool-start" ? [e.name] : []));
  expect(started).toEqual(["mcp__spaka__find_blocks", "Write", "Edit", "Bash"]);
  expect(found).toHaveLength(1);
  expect(answered("tools/call")[0]).toMatchObject({ content: [{ type: "text" }] });
  const results = agentEvents.flatMap((e) => (e.kind === "tool-result" ? [[e.name, e.text] as const] : []));
  expect(results).toContainEqual(["Bash", "index.liquid\n"]);
  expect(events.filter((e) => e.type === "text").map((e) => e.type === "text" && e.text)).toEqual([
    "Je construis le site.",
    " Voilà.",
  ]);
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "done" });
});

test("Antigravity's own files, outside the website (its plan, its MCP schemas), are not shown", async () => {
  script({
    turns: [
      [
        {
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "p1",
            name: "write_file",
            args: { Content: "# Plan", Path: join(home, ".gemini/antigravity-cli/brain/s/implementation_plan.md") },
            status: "in_progress",
            kind: "edit",
          },
        },
        {
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "r1",
            name: "read_file",
            args: { Path: join(home, ".gemini/antigravity-cli/mcp/spaka/find_blocks.json") },
            status: "in_progress",
            kind: "read",
          },
        },
      ],
    ],
  });
  const { turn, agentEvents } = session();
  await turn("Un plan");
  expect(agentEvents.filter((e) => e.kind === "tool-start")).toEqual([]);
});

test("a question: Antigravity's own, on Spaka's card with no time limit, the maker's choice sent back as the elicitation's answer", async () => {
  script({
    turns: [
      [
        {
          ask: {
            method: "elicitation/create",
            params: {
              mode: "form",
              message: "The agent has a question.",
              requestedSchema: {
                type: "object",
                properties: {
                  q1: {
                    type: "string",
                    title: "French or English?",
                    oneOf: [
                      { const: "1", title: "French" },
                      { const: "2", title: "English" },
                    ],
                  },
                  q1_other: { type: "string", title: "Other" },
                },
              },
            },
          },
        },
      ],
    ],
  });
  const { s, turn, items, until } = session();
  const done = turn("Un site");
  await until(() => !!questionCard(items()));
  const card = questionCard(items());
  expect(card?.questions).toEqual([
    {
      question: "French or English?",
      header: "",
      options: [
        { label: "French", description: "" },
        { label: "English", description: "" },
      ],
      multiSelect: false,
    },
  ]);
  if (card) s.answer(card.id, { kind: "choices", answers: { "French or English?": "English" } });
  await done;
  expect(answered("elicitation/create")).toEqual([{ action: "accept", content: { q1: "2" } }]);
});

test("the elicitation's answer: several choices, the maker's own words, a skipped card", () => {
  const props = {
    q1: {
      type: "array",
      title: "Pages?",
      items: {
        oneOf: [
          { const: "1", title: "Home" },
          { const: "2", title: "Menu" },
        ],
      },
    },
    // As the CLI sends them (spike 6): each question's free field beside it.
    q1_other: { type: "string", title: "Other" },
    q2: {
      type: "string",
      title: "Tone?",
      oneOf: [
        { const: "1", title: "Warm" },
        { const: "2", title: "Plain" },
      ],
    },
    q2_other: { type: "string", title: "Other" },
  };
  const keys = ["q1", "q2"];
  const questions = [
    { question: "Pages?", header: "", options: [], multiSelect: true },
    { question: "Tone?", header: "", options: [], multiSelect: false },
  ];
  expect(
    elicitationAnswer(props, keys, questions, {
      kind: "choices",
      answers: { "Pages?": ["Home", "Menu", "Blog"], "Tone?": "Plain" },
    }),
  ).toEqual({ action: "accept", content: { q1: ["1", "2"], q1_other: "Blog", q2: "2" } });
  expect(elicitationAnswer(props, keys, questions, { kind: "words", text: "Only a home page" })).toEqual({
    action: "accept",
    content: { q1_other: "Only a home page" },
  });
  // A question skipped among others (Q388) gets no field: no choice is made for the maker.
  expect(elicitationAnswer(props, keys, questions, { kind: "choices", answers: { "Tone?": "Warm" } })).toEqual({
    action: "accept",
    content: { q2: "1" },
  });
  // What the maker changed by hand meanwhile (Q294) goes with the answer.
  expect(
    elicitationAnswer(
      props,
      keys,
      questions,
      { kind: "choices", answers: { "Tone?": "Warm" } },
      "The maker edited pages/index.liquid.",
    ),
  ).toEqual({ action: "accept", content: { q2: "1", q2_other: "The maker edited pages/index.liquid." } });
  expect(elicitationAnswer(props, keys, questions, { kind: "skipped" })).toEqual({ action: "decline" });
});

test("Stop: the CLI is told to cancel, a waiting question is cancelled, the turn ends as stopped", async () => {
  script({
    turns: [
      [
        {
          ask: {
            method: "elicitation/create",
            params: {
              mode: "form",
              requestedSchema: { type: "object", properties: { q1: { type: "string", title: "?" } } },
            },
          },
        },
        { waitCancel: true },
      ],
    ],
  });
  const { s, turn, items, events, until } = session();
  const done = turn("Un site");
  await until(() => !!questionCard(items()));
  await s.stop();
  await done;
  expect(received("session/cancel")).toEqual([{ sessionId: "s-new" }]);
  expect(answered("elicitation/create")).toEqual([{ action: "cancel" }]);
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "stopped" });
});

test("a failed tool is shown as failed; the CLI ending in the middle of a turn fails the turn", async () => {
  script({
    turns: [
      [
        {
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "c1",
            name: "run_command",
            args: { CommandLine: "false" },
            status: "in_progress",
            kind: "execute",
          },
        },
        {
          update: {
            sessionUpdate: "tool_call_update",
            toolCallId: "c1",
            name: "run_command",
            status: "failed",
            rawOutput: { output: "exit 1", exit_code: 1 },
          },
        },
        { exit: 3 },
      ],
    ],
  });
  const { turn, agentEvents, events } = session();
  await turn("Un site");
  expect(agentEvents).toContainEqual({ kind: "tool-result", id: "c1", name: "Bash", isError: true, text: "exit 1" });
  // In the maker's words; the CLI's own reason goes to the log.
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "failed", error: en.errors.agentStopped });
});

test("a project opened where the CLI would see it starts it again at the next message, and no other does", async () => {
  script({ resumable: ["s-new"], turns: [[], [], [], [], []] });
  const emptied = ["1:1:/home/x"];
  const place: AgyPlace = { confine: async (file, args) => [file, args], tmp: dir, emptied: () => [...emptied] };
  const { turn } = session(undefined, undefined, place);
  await turn("First");
  await turn("Second");
  expect(received("initialize")).toHaveLength(1);
  emptied.push("1:2:/srv/web/b");
  await turn("Third");
  expect(received("initialize")).toHaveLength(2);
  await turn("Fourth");
  expect(received("initialize")).toHaveLength(2);
  expect(received("session/resume")).toMatchObject([{ sessionId: "s-new" }]);
  // What cannot be compared starts it again too, rather than fail each message.
  place.emptied = () => {
    place.emptied = () => [...emptied];
    throw new Error("ENOENT");
  };
  await turn("Fifth");
  expect(received("initialize")).toHaveLength(3);
});

// The sandbox keeps the folder it was started with read-only, not its path (ADR 0025).
test.runIf(process.platform === "linux")(
  "a website's node_modules replaced since the CLI started: the next message starts it again, its conversation resumed",
  async () => {
    const packages = join(project.path, "node_modules");
    mkdirSync(packages);
    script({ resumable: ["s-new"], turns: [[], [], []] });
    const { turn } = session();
    await turn("First");
    await turn("Second");
    expect(received("initialize")).toHaveLength(1);
    // Removed and made again at once, as by hand: the new one would be given the old one's number.
    rmSync(packages, { recursive: true });
    mkdirSync(packages);
    await turn("Third");
    expect(received("initialize")).toHaveLength(2);
    expect(received("session/resume")).toMatchObject([{ sessionId: "s-new" }]);
  },
);

test("after a restart the conversation is resumed; started over, a new one begins; one the CLI no longer knows, too", async () => {
  script({ resumable: ["s-new"], turns: [[], [], []] });
  const first = session();
  await first.turn("Bonjour");
  first.s.close();
  expect(JSON.parse(readFileSync(join(dataDir, "antigravity-session.json"), "utf8"))).toEqual({ sessionId: "s-new" });

  const second = session();
  await second.turn("Encore");
  expect(received("session/resume")).toMatchObject([{ sessionId: "s-new", cwd: project.path }]);
  expect(received("session/new")).toHaveLength(1);

  second.s.startOver();
  expect(existsSync(join(dataDir, "antigravity-session.json"))).toBe(false);
  const third = session();
  await third.turn("De zéro");
  expect(received("session/new")).toHaveLength(2);

  writeFileSync(join(dataDir, "antigravity-session.json"), JSON.stringify({ sessionId: "gone" }));
  third.s.close();
  const fourth = session();
  await fourth.turn("Encore");
  expect(received("session/new")).toHaveLength(3);
});

test("not signed in: the turn fails and says so, with no sign-in opened in the middle of a message", async () => {
  script({ signedOut: true, turns: [[]] });
  const { turn, events } = session();
  await turn("Bonjour");
  expect(received("authenticate")).toEqual([]);
  expect(received("session/prompt")).toEqual([]);
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "failed", error: en.errors.accountNeeded });
});

test("plan mode is the CLI's own", async () => {
  script({ turns: [[]] });
  const { s, turn } = session();
  await turn("Bonjour");
  await s.setMode("plan");
  expect(received("session/set_mode").at(-1)).toEqual({ sessionId: "s-new", modeId: "plan" });
});

test("the names of the CLI's calls and their output, as spike 6 recorded them", () => {
  const root = "/site";
  const mcp = {
    name: "call_mcp_tool",
    kind: "execute",
    title: "MCP Tool find_blocks",
    args: { ServerName: "spaka", ToolName: "find_blocks", Arguments: {} },
  };
  expect(canonical(mcp)).toBe("mcp__spaka__find_blocks");
  expect(canonical({ title: "MCP Tool use_image", kind: "execute" })).toBe("mcp__spaka__use_image");
  expect(canonical({ name: "ask_question", kind: "other", title: "Run ask_question" })).toBe("AskUserQuestion");
  expect(canonical({ name: "write_file", kind: "edit" })).toBe("Write");
  expect(canonical({ name: "read_file", kind: "read" })).toBe("Read");
  expect(canonical({ name: "something_new", kind: "execute" })).toBe("Bash");
  expect(fieldsOf("Read", { args: { Path: "/site/pages/index.liquid" } }, root)).toEqual({
    file_path: "pages/index.liquid",
  });
  expect(outputOf({ rawOutput: "file text" })).toBe("file text");
  expect(outputOf({ content: [{ type: "content", content: { type: "text", text: "hero-split" } }] })).toBe(
    "hero-split",
  );
});

test("Stop while the CLI starts its session: the start is given up, nothing is sent, the turn ends as stopped", async () => {
  script({ newHangs: true, turns: [[]] });
  const { s, turn, events, until } = session();
  const done = turn("Bonjour");
  await until(() => received("session/new").length === 1);
  await s.stop();
  await done;
  expect(received("session/prompt")).toEqual([]);
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "stopped" });
  expect(s.busy).toBe(false);
});

test("a start that fails fails the turn, with its reason", async () => {
  script({ modelRefused: true, turns: [[]] });
  const { turn, events } = session();
  await turn("Bonjour");
  expect(events.at(-1)).toMatchObject({
    type: "turn-end",
    status: "failed",
    error: expect.stringContaining("Unknown model"),
  });
});

test("a CLI that cannot start fails the turn", async () => {
  const { turn, events } = session(() => ({ cmd: join(dir, "no-such-agy"), args: [] }));
  await turn("Bonjour");
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "failed" });
});

test("after the CLI ended in a turn, the next message starts it again, with a new session if it cannot resume", async () => {
  script({ turns: [[{ exit: 3 }], []] });
  const { turn, events } = session();
  await turn("Un site");
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "failed" });
  await turn("Encore");
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "done" });
  expect(received("session/new")).toHaveLength(2);
});

test("a mode chosen during a turn applies from the next message (Q436)", async () => {
  script({
    turns: [
      [
        {
          ask: {
            method: "elicitation/create",
            params: {
              mode: "form",
              requestedSchema: { type: "object", properties: { q1: { type: "string", title: "?" } } },
            },
          },
        },
      ],
      [],
    ],
  });
  const { s, turn, items, until } = session();
  const done = turn("Un site");
  await until(() => !!questionCard(items()));
  await s.setMode("plan");
  expect(received("session/set_mode")).toEqual([{ sessionId: "s-new", modeId: "default" }]);
  const card = questionCard(items());
  if (card) s.answer(card.id, { kind: "skipped" });
  await done;
  await turn("Un plan");
  expect(received("session/set_mode").at(-1)).toEqual({ sessionId: "s-new", modeId: "plan" });
});

test("a call whose path comes later, outside the website, is never shown; a path given as it really is (/private/var) is the website's", async () => {
  const realPage = join(realpathSync(project.path), "pages/index.liquid");
  script({
    turns: [
      [
        {
          update: { sessionUpdate: "tool_call", toolCallId: "p1", name: "write_file", status: "pending", kind: "edit" },
        },
        {
          update: {
            sessionUpdate: "tool_call_update",
            toolCallId: "p1",
            name: "write_file",
            args: { Content: "# Plan", Path: join(home, ".gemini/antigravity-cli/brain/s/implementation_plan.md") },
            status: "in_progress",
            kind: "edit",
          },
        },
        {
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "w1",
            name: "write_file",
            args: { Content: "<h1>Fleur</h1>", Path: realPage },
            status: "in_progress",
            kind: "edit",
          },
        },
      ],
    ],
  });
  const { turn, agentEvents } = session();
  await turn("Un site");
  expect(agentEvents.filter((e) => e.kind === "tool-start")).toEqual([{ kind: "tool-start", id: "w1", name: "Write" }]);
  expect(agentEvents).toContainEqual(
    expect.objectContaining({
      kind: "tool-input",
      fields: { file_path: "pages/index.liquid", content: "<h1>Fleur</h1>" },
    }),
  );
});

test("a message sent right after Stop during the start is not ended by the start given up", async () => {
  script({
    newHangs: true,
    turns: [[{ update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Bonjour" } } }]],
  });
  const { s, turn, events, until } = session();
  const first = turn("Bonjour");
  await until(() => received("session/new").length === 1);
  await s.stop();
  await first;
  await turn("Encore");
  // The first start's end, once its process exits, must touch nothing of this turn.
  await new Promise((r) => setTimeout(r, 300));
  expect(events.filter((e) => e.type === "turn-end").map((e) => (e as { status: string }).status)).toEqual([
    "stopped",
    "done",
  ]);
  expect(received("session/prompt")).toHaveLength(1);
});

test("a mode chosen during a turn, then changed back while idle, keeps the last choice", async () => {
  script({
    turns: [
      [
        {
          ask: {
            method: "elicitation/create",
            params: {
              mode: "form",
              requestedSchema: { type: "object", properties: { q1: { type: "string", title: "?" } } },
            },
          },
        },
      ],
      [],
    ],
  });
  const { s, turn, items, until } = session();
  const done = turn("Un site");
  await until(() => !!questionCard(items()));
  await s.setMode("plan");
  const card = questionCard(items());
  if (card) s.answer(card.id, { kind: "skipped" });
  await done;
  await s.setMode("build");
  await turn("Encore");
  expect(received("session/set_mode").map((p) => (p as { modeId: string }).modeId)).toEqual(["default", "default"]);
});

test("Stop while the mode is being set before a message: the message is not sent", async () => {
  const ask = {
    ask: {
      method: "elicitation/create",
      params: { mode: "form", requestedSchema: { type: "object", properties: { q1: { type: "string", title: "?" } } } },
    },
  };
  script({ slowModeMs: 300, turns: [[ask], []] });
  const { s, turn, items, events, until } = session();
  const first = turn("Un site");
  await until(() => !!questionCard(items()));
  // Chosen during the turn: set from the next message, before it is sent (Q436).
  await s.setMode("plan");
  const card = questionCard(items());
  if (card) s.answer(card.id, { kind: "skipped" });
  await first;
  const second = turn("Un plan");
  await until(() => received("session/set_mode").length === 2);
  await s.stop();
  await second;
  expect(received("session/prompt")).toHaveLength(1);
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "stopped" });
});

test("an answer in the maker's own words: in the question's own field when it is free text, never the note; declined when it has nowhere to go", () => {
  const q = (question: string) => ({ question, header: "", options: [], multiSelect: false });
  const name = { q1: { type: "string", title: "Business name?" } };
  expect(
    elicitationAnswer(
      name,
      ["q1"],
      [q("Business name?")],
      { kind: "words", text: "Bloom" },
      "The maker edited a page.",
    ),
  ).toEqual({
    action: "accept",
    content: { q1: "Bloom" },
  });
  const tags = { q1: { type: "array", title: "Tags?", items: { type: "string" } } };
  expect(elicitationAnswer(tags, ["q1"], [q("Tags?")], { kind: "words", text: "flowers" })).toEqual({
    action: "accept",
    content: { q1: ["flowers"] },
  });
  const tone = { q1: { type: "string", title: "Tone?", oneOf: [{ const: "1", title: "Warm" }] } };
  expect(elicitationAnswer(tone, ["q1"], [q("Tone?")], { kind: "words", text: "Playful" })).toEqual({
    action: "decline",
  });
  // Typed words that are one of the choices pick it.
  expect(elicitationAnswer(tone, ["q1"], [q("Tone?")], { kind: "words", text: "warm" })).toEqual({
    action: "accept",
    content: { q1: "1" },
  });
  // A free-text question answered through the card, and a note with only a skipped question's free field: left out.
  expect(
    elicitationAnswer(
      { ...name, q2: { ...tone.q1, title: "Tone?" }, q2_other: { type: "string" } },
      ["q1", "q2"],
      [q("Business name?"), q("Tone?")],
      { kind: "choices", answers: { "Business name?": "Bloom" } },
      "The maker edited a page.",
    ),
  ).toEqual({ action: "accept", content: { q1: "Bloom" } });
  expect(elicitationAnswer(tone, ["q1"], [q("Tone?")], { kind: "choices", answers: { "Tone?": "Playful" } })).toEqual({
    action: "decline",
  });
  // A list with choices and no free field: a word of the maker's that fits none declines the card, even beside a choice.
  const pages = { q1: { type: "array", title: "Pages?", items: { oneOf: [{ const: "1", title: "Blog" }] } } };
  expect(
    elicitationAnswer(pages, ["q1"], [q("Pages?")], { kind: "choices", answers: { "Pages?": ["Blog", "Shop"] } }),
  ).toEqual({
    action: "decline",
  });
  // One question's lost words decline the whole card, not that question alone.
  expect(
    elicitationAnswer({ ...name, q2: tone.q1 }, ["q1", "q2"], [q("Business name?"), q("Tone?")], {
      kind: "choices",
      answers: { "Business name?": "Bloom", "Tone?": "Playful" },
    }),
  ).toEqual({ action: "decline" });
});

test("each question on the card has its own words, since its answer is keyed by them", () => {
  const free = { type: "string" };
  expect(questionTexts("Pick", { q1: free, q2: free }, ["q1", "q2"])).toEqual(["Pick", "Pick (2)"]);
  expect(questionTexts("Choose", { q1: free, q2: { ...free, title: "Tone?" } }, ["q1", "q2"])).toEqual([
    "Choose",
    "Tone?",
  ]);
  expect(
    questionTexts(
      "Pick",
      { q1: { ...free, title: "Which?" }, q2: { ...free, title: "Which?" }, q3: { ...free, title: "" } },
      ["q1", "q2", "q3"],
    ),
  ).toEqual(["Which?", "Which? (2)", "Pick"]);
  // The same words pick the same choice, typed in the message box or in the card's own field.
  const tone = { q1: { type: "string", title: "Tone?", oneOf: [{ const: "1", title: "Warm tone" }] } };
  const q = [{ question: "Tone?", header: "", options: [], multiSelect: false }];
  expect(elicitationAnswer(tone, ["q1"], q, { kind: "words", text: " warm  TONE" })).toEqual({
    action: "accept",
    content: { q1: "1" },
  });
  expect(elicitationAnswer(tone, ["q1"], q, { kind: "choices", answers: { "Tone?": "warm tone" } })).toEqual({
    action: "accept",
    content: { q1: "1" },
  });
  // Two titles alike but for their case: a click picks the one clicked, and only it.
  const alike = {
    q1: {
      type: "array",
      title: "Tone?",
      items: {
        oneOf: [
          { const: "a", title: "Warm tone" },
          { const: "b", title: "warm tone" },
        ],
      },
    },
  };
  expect(elicitationAnswer(alike, ["q1"], q, { kind: "choices", answers: { "Tone?": ["warm tone"] } })).toEqual({
    action: "accept",
    content: { q1: ["b"] },
  });
});

/** The plan card the turn waits on, in the conversation's last item. */
const planCard = (items: ConversationItem[]) => {
  const last = items.at(-1);
  const part = last?.kind === "agent" ? last.parts.find((p) => p.kind === "plan") : undefined;
  return part?.kind === "plan" ? part.card : undefined;
};
const prompts = () =>
  received("session/prompt").map((p) => (p as { prompt: { text: string }[] }).prompt[0]?.text ?? "");

test("plan mode: Antigravity's plan on Spaka's card; Build sets the CLI to build and sends it on, in the same turn (Q290)", async () => {
  script({ turns: [[{ plan: "## The plan\n- A home page with [hero.liquid](file:///x/parts/hero.liquid)" }], []] });
  const { s, turn, items, events, until } = session();
  await s.setMode("plan");
  const done = turn("Un site pour une fleuriste");
  await until(() => !!planCard(items()));
  expect(planCard(items())).toMatchObject({ text: "## The plan\n- A home page with hero.liquid", state: "proposed" });
  expect(prompts()[0]).toContain("[Spaka: plan mode.");
  expect(prompts()[0]).toContain("Un site pour une fleuriste");
  s.settlePlan(planCard(items())!.id, { approved: true }, "The maker edited pages/index.liquid.");
  await done;
  expect(received("session/set_mode").map((p) => (p as { modeId: string }).modeId)).toEqual(["plan", "default"]);
  expect(prompts()[1]).toBe(`${PLAN_APPROVED}\n\nThe maker edited pages/index.liquid.`);
  expect(events.filter((e) => e.type === "turn-start")).toHaveLength(1);
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "done" });
  expect(items().at(-1)).toMatchObject({ kind: "agent" });
});

test("plan mode: the maker's changes go back in plan mode, a new plan comes; Stop on its card ends the turn as stopped", async () => {
  script({ turns: [[{ plan: "Plan A" }], [{ plan: "Plan B" }]] });
  const { s, turn, items, events, until } = session();
  await s.setMode("plan");
  const done = turn("Un site");
  await until(() => planCard(items())?.text === "Plan A");
  s.settlePlan(planCard(items())!.id, { changes: "Ajoute une page de contact" });
  await until(() => events.some((e) => e.type === "plan" && e.card.text === "Plan B"));
  expect(prompts()[1]).toContain("The maker wants changes to the plan: Ajoute une page de contact");
  expect(received("session/set_mode").map((p) => (p as { modeId: string }).modeId)).toEqual(["plan"]);
  await s.stop();
  await done;
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "stopped" });
  expect(prompts()).toHaveLength(2);
});

test("plan mode without a plan (it asked in words): the turn ends, no card", async () => {
  script({
    turns: [[{ update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Which colors?" } } }]],
  });
  const { s, turn, items, events } = session();
  await s.setMode("plan");
  await turn("Un site");
  expect(planCard(items())).toBeUndefined();
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "done" });
});

test("Spaka's checks: a note on Antigravity's own write and the checks before stopping send it back once, unseen by the maker", async () => {
  script({
    turns: [
      [
        {
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "w1",
            name: "write_file",
            args: { Path: join(project.path, "data/menu/menu.json"), Content: "{" },
            status: "completed",
            kind: "edit",
          },
        },
      ],
      [],
      [],
    ],
  });
  let stops = 0;
  const watching = {
    placed: () => {},
    afterTool: (tool: string, input: { file_path?: string }) =>
      tool === "Write" && input.file_path === "data/menu/menu.json" ? "menu.json is not valid JSON." : undefined,
    beforeStop: async (again: boolean) => {
      stops++;
      return again ? undefined : "Two samples were left as they came.";
    },
  } as unknown as TurnChecks;
  const { turn, events } = session(undefined, watching);
  await turn("Un site");
  expect(prompts()).toHaveLength(2);
  expect(prompts()[1]).toBe("menu.json is not valid JSON.\n\nTwo samples were left as they came.");
  expect(stops).toBe(2);
  expect(events.filter((e) => e.type === "turn-start")).toHaveLength(1);
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "done" });
});

test("a plan from a prompt before is not this one's", async () => {
  const sessionDir = join(home, ".gemini/antigravity-cli/brain/s1");
  mkdirSync(sessionDir, { recursive: true });
  writeFileSync(join(sessionDir, "implementation_plan.md"), "Old plan");
  expect(await readPlan(home, "s1", Date.now() + 5000)).toBeUndefined();
  expect(await readPlan(home, "s1", Date.now() - 5000)).toBe("Old plan");
  expect(await readPlan(home, "other", 0)).toBeUndefined();
});

// Making a link needs rights Windows gives few.
test.skipIf(process.platform === "win32")("a plan that is a link to a file of the maker's is not read", async () => {
  const secret = join(project.path, "..", "secret.txt");
  writeFileSync(secret, "not for the card");
  const sessionDir = join(home, ".gemini/antigravity-cli/brain/s2");
  mkdirSync(sessionDir, { recursive: true });
  symlinkSync(secret, join(sessionDir, "implementation_plan.md"));
  expect(await readPlan(home, "s2", 0)).toBeUndefined();
});

test("after Build, the checks run in the same turn; a write's arguments seen early are those checked; the checks run at every stop, sent back twice at most", async () => {
  const data = join(project.path, "data/menu/menu.json");
  script({
    turns: [
      [{ plan: "Plan" }],
      [
        {
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "w1",
            name: "write_file",
            args: { Path: data, Content: "{" },
            status: "in_progress",
            kind: "edit",
          },
        },
        // The update that ends it carries no arguments.
        { update: { sessionUpdate: "tool_call_update", toolCallId: "w1", status: "completed" } },
      ],
      [],
      [],
      [],
    ],
  });
  const agains: boolean[] = [];
  const watching = {
    placed: () => {},
    afterTool: (tool: string, input: { file_path?: string }) =>
      tool === "Write" && input.file_path === "data/menu/menu.json" ? "menu.json is not valid JSON." : undefined,
    beforeStop: async (again: boolean) => {
      agains.push(again);
      return "Samples left.";
    },
  } as unknown as TurnChecks;
  const { s, turn, items, events, until } = session(undefined, watching);
  await s.setMode("plan");
  const done = turn("Un site");
  await until(() => !!planCard(items()));
  s.settlePlan(planCard(items())!.id, { approved: true });
  await done;
  // The plan, Build, then two send-backs; the checks ran at each of the last three stops.
  expect(prompts()).toHaveLength(4);
  expect(prompts()[2]).toBe("menu.json is not valid JSON.\n\nSamples left.");
  expect(prompts()[3]).toBe("Samples left.");
  expect(agains).toEqual([false, true, true]);
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "done" });
});

test("started over while a plan waits: the card is left unanswered, the turn stopped, the next one runs", async () => {
  script({ turns: [[{ plan: "Plan" }], []] });
  const { s, turn, items, events, until } = session();
  await s.setMode("plan");
  const done = turn("Un site");
  await until(() => !!planCard(items()));
  s.startOver();
  await done;
  // Start over adds its notice after the turn's item.
  const card = items()
    .flatMap((i) => (i.kind === "agent" ? i.parts : []))
    .find((p) => p.kind === "plan");
  expect(card?.kind === "plan" && card.card.state).toBe("unanswered");
  expect(events.filter((e) => e.type === "turn-end").at(-1)).toMatchObject({ status: "stopped" });
  await s.setMode("build");
  await turn("Encore");
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "done" });
});

test("the selector set to Build then Plan again while a plan waits: once approved, the next message is built, not planned", async () => {
  script({ turns: [[{ plan: "Plan" }], [], []] });
  const { s, turn, items, until } = session();
  await s.setMode("plan");
  const done = turn("Un site");
  await until(() => !!planCard(items()));
  await s.setMode("build");
  await s.setMode("plan");
  s.settlePlan(planCard(items())!.id, { approved: true });
  await done;
  await turn("Encore");
  expect(prompts()[2]).toBe("Encore");
});

test("a write's notes alone send it back: the checks before stopping keep their first round, even past the cap; arguments in two updates are checked whole", async () => {
  const data = join(project.path, "data/menu/menu.json");
  const bad = (id: string): FakeStep[] => [
    {
      update: {
        sessionUpdate: "tool_call",
        toolCallId: id,
        name: "write_file",
        args: { Path: data },
        status: "pending",
        kind: "edit",
      },
    },
    {
      update: {
        sessionUpdate: "tool_call_update",
        toolCallId: id,
        name: "write_file",
        args: { Content: "{" },
        status: "completed",
        kind: "edit",
      },
    },
  ];
  script({ turns: [bad("w1"), bad("w2"), [], [], []] });
  const agains: boolean[] = [];
  const watching = {
    placed: () => {},
    afterTool: (tool: string, input: { file_path?: string; content?: string }) =>
      tool === "Write" && input.file_path === "data/menu/menu.json" && input.content === "{"
        ? "menu.json is not valid JSON."
        : undefined,
    // Samples are left only from the third stop on.
    beforeStop: async (again: boolean) => {
      agains.push(again);
      return !again && agains.length >= 3 ? "Samples left." : undefined;
    },
  } as unknown as TurnChecks;
  const { turn, events } = session(undefined, watching);
  await turn("Un site");
  // Two send-backs for the writes, then the checks' own round past the cap, then the end.
  expect(prompts().slice(1)).toEqual(["menu.json is not valid JSON.", "menu.json is not valid JSON.", "Samples left."]);
  expect(agains).toEqual([false, false, false, true]);
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "done" });
});

test("a write named by its location and its diff, then ended bare: shown whole once known, and checked", async () => {
  const data = join(project.path, "data/menu/menu.json");
  script({
    turns: [
      [
        {
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "w1",
            name: "write_file",
            status: "pending",
            kind: "edit",
            locations: [{ path: data }],
          },
        },
        {
          update: {
            sessionUpdate: "tool_call_update",
            toolCallId: "w1",
            status: "in_progress",
            content: [{ type: "diff", path: data, oldText: null, newText: "{" }],
          },
        },
        { update: { sessionUpdate: "tool_call_update", toolCallId: "w1", status: "completed" } },
      ],
      [],
    ],
  });
  const watching = {
    placed: () => {},
    afterTool: (tool: string, input: { file_path?: string; content?: string }) =>
      tool === "Write" && input.file_path === "data/menu/menu.json" && input.content === "{"
        ? "menu.json is not valid JSON."
        : undefined,
    beforeStop: async () => undefined,
  } as unknown as TurnChecks;
  const { turn, agentEvents } = session(undefined, watching);
  await turn("Un site");
  expect(agentEvents.filter((e) => e.kind === "tool-input-end")).toEqual([
    { kind: "tool-input-end", id: "w1", name: "Write", input: { file_path: "data/menu/menu.json", content: "{" } },
  ]);
  expect(prompts()[1]).toBe("menu.json is not valid JSON.");
});

test("an edit named by its location, then its arguments, or by a diff alone: shown with what it replaces; a later text keeps the diff", async () => {
  const page = join(project.path, "pages/index.liquid");
  script({
    turns: [
      [
        {
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "e1",
            name: "edit_file",
            status: "pending",
            kind: "edit",
            locations: [{ path: page }],
          },
        },
        {
          update: {
            sessionUpdate: "tool_call_update",
            toolCallId: "e1",
            name: "edit_file",
            args: { Target: "Hello", Replacement: "Bonjour" },
            status: "completed",
            kind: "edit",
          },
        },
        {
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "e2",
            name: "edit_file",
            status: "in_progress",
            kind: "edit",
            content: [{ type: "diff", path: page, oldText: "Bonjour", newText: "Salut" }],
          },
        },
        {
          update: {
            sessionUpdate: "tool_call_update",
            toolCallId: "e2",
            status: "completed",
            content: [{ type: "content", content: { type: "text", text: "Edited" } }],
          },
        },
      ],
    ],
  });
  const checked: unknown[] = [];
  const watching = {
    placed: () => {},
    afterTool: (_tool: string, input: unknown) => {
      checked.push(input);
      return undefined;
    },
    beforeStop: async () => undefined,
  } as unknown as TurnChecks;
  const { turn, agentEvents } = session(undefined, watching);
  await turn("Un site");
  const ends = agentEvents.filter((e) => e.kind === "tool-input-end").map((e) => ("input" in e ? e.input : undefined));
  expect(ends).toEqual([
    expect.objectContaining({ file_path: "pages/index.liquid", old_string: "Hello", new_string: "Bonjour" }),
    expect.objectContaining({ file_path: "pages/index.liquid", old_string: "Bonjour", new_string: "Salut" }),
  ]);
  expect(checked).toEqual([
    expect.objectContaining({ file_path: "pages/index.liquid", old_string: "Hello" }),
    expect.objectContaining({ file_path: "pages/index.liquid", old_string: "Bonjour" }),
  ]);
});

test("the plan's name from the session, and what a failed turn says of the account: its quota, its sign-in", async () => {
  script({
    plan: "Google AI Pro",
    turns: [[{ fail: "Quota exhausted for Gemini Models" }], [{ fail: "401 Unauthorized" }], []],
  });
  const plans: string[] = [];
  let quotas = 0;
  const outcomes: string[] = [];
  let items: ConversationItem[] = [];
  const events: ConversationEvent[] = [];
  let ended: (() => void) | undefined;
  const s = new AcpSession(
    project,
    dataDir,
    {
      command: () => ({ cmd: process.execPath, args: [agentFile] }),
      home,
      kit: () => ({ tools, checks }),
      instructions: () => "",
      sandbox: false,
      readable: [],
      onPlan: (p) => plans.push(p),
      onQuota: () => quotas++,
    },
    {
      onConversation: (e) => {
        events.push(e);
        items = applyEvent(items, e);
        if (e.type === "turn-end") ended?.();
      },
      onAccount: (_account, outcome) => outcomes.push(outcome),
    },
  );
  open.push(s);
  const turn = (text: string) =>
    new Promise<void>((resolve) => {
      ended = resolve;
      s.send(text);
    });
  await turn("Un site");
  expect(plans).toEqual(["Google AI Pro"]);
  expect(quotas).toBe(1);
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "failed", error: en.errors.agyQuota });
  await turn("Encore");
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "failed", error: en.errors.accountNeeded });
  await turn("Encore");
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "done" });
  expect(outcomes).toEqual(["denied", "ok"]);
});

test("with no sign-in in Spaka's place, the CLI is not started: the turn says the account is needed", async () => {
  script({ turns: [[]] });
  let items: ConversationItem[] = [];
  const events: ConversationEvent[] = [];
  let ended: (() => void) | undefined;
  const s = new AcpSession(
    project,
    dataDir,
    {
      command: () => ({ cmd: process.execPath, args: [agentFile] }),
      home,
      kit: () => ({ tools, checks }),
      instructions: () => "",
      sandbox: false,
      readable: [],
      signedIn: () => false,
    },
    {
      onConversation: (e) => {
        events.push(e);
        items = applyEvent(items, e);
        if (e.type === "turn-end") ended?.();
      },
    },
  );
  open.push(s);
  await new Promise<void>((resolve) => {
    ended = resolve;
    s.send("Bonjour");
  });
  expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "failed", error: en.errors.accountNeeded });
  expect(received("initialize")).toEqual([]);
});

test("a session closed then started again (after a sign-in) runs a new CLI and resumes its conversation", async () => {
  script({ resumable: ["s-new"], turns: [[], []] });
  const { s, turn } = session();
  await turn("Bonjour");
  s.close();
  s.start();
  await turn("Encore");
  expect(received("initialize")).toHaveLength(2);
  expect(received("session/resume")).toMatchObject([{ sessionId: "s-new" }]);
});

test("with no generate_image of Spaka's, an image the CLI's own made is brought into media/ by keep_image (Q798)", async () => {
  const sharp = (await import("sharp")).default;
  const saved = join(home, ".gemini", "antigravity-cli", "brain", "s-new", "bowl_1.jpg");
  mkdirSync(join(saved, ".."), { recursive: true });
  writeFileSync(
    saved,
    await sharp({ create: { width: 40, height: 30, channels: 3, background: "#c96" } })
      .jpeg()
      .toBuffer(),
  );
  script({
    turns: [
      [
        {
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "g1",
            title: "Running generate_image",
            kind: "other",
            status: "in_progress",
            rawInput: { prompt: "A ceramic bowl", image_name: "bowl", aspect_ratio: "4:3" },
          },
        },
        {
          mcp: {
            tool: "keep_image",
            arguments: { path: saved, prompt: "A ceramic bowl", name: "bowl", alt: "Un bol en céramique" },
          },
        },
      ],
    ],
  });
  const { turn } = session();
  await turn("Un site");
  expect(answered("tools/call")[0]).toMatchObject({ content: [{ text: expect.stringContaining("/media/bowl.webp") }] });
  const info = JSON.parse(readFileSync(join(project.path, "media", "bowl.json"), "utf8"));
  expect(info).toMatchObject({
    alt: "Un bol en céramique",
    generated: { model: "Antigravity", prompt: "A ceramic bowl" },
  });
});

test("the CLI's own generate_image shows as Spaka's image generation, with its prompt", () => {
  const u = {
    title: "Running generate_image",
    kind: "other",
    rawInput: { prompt: "A bowl", image_name: "bowl", aspect_ratio: "4:3" },
  };
  expect(canonical(u)).toBe("mcp__spaka__generate_image");
  expect(fieldsOf("mcp__spaka__generate_image", u, "/site")).toEqual({ prompt: "A bowl", name: "bowl", aspect: "4:3" });
  expect(
    fieldsOf("mcp__spaka__generate_image", { args: { Prompt: "A bowl", ImageName: "b", AspectRatio: "3:4" } }, "/site"),
  ).toEqual({ prompt: "A bowl", name: "b", aspect: "3:4" });
});

test("in plan mode, keep_image is refused and nothing goes into media/ (Q436)", async () => {
  const sharp = (await import("sharp")).default;
  const saved = join(home, ".gemini", "antigravity-cli", "brain", "s-new", "bowl_1.png");
  mkdirSync(join(saved, ".."), { recursive: true });
  writeFileSync(
    saved,
    await sharp({ create: { width: 4, height: 3, channels: 3, background: "#c96" } })
      .png()
      .toBuffer(),
  );
  script({
    turns: [
      [{ mcp: { tool: "keep_image", arguments: { path: saved, prompt: "A bowl", name: "bowl", alt: "Un bol" } } }],
    ],
  });
  const { s, turn } = session();
  await s.setMode("plan");
  await turn("Un plan");
  expect(answered("tools/call")[0]).toMatchObject({ isError: true, content: [{ text: PLAN_REFUSED }] });
  expect(existsSync(join(project.path, "media", "bowl.webp"))).toBe(false);
});

test("only the CLI's image tool is known by its title: its other tools keep their kind's name", () => {
  expect(canonical({ title: "Running generate_image", kind: "other" })).toBe("mcp__spaka__generate_image");
  expect(canonical({ title: "list_dir", kind: "read" })).toBe("Read");
  expect(canonical({ title: "Running edit_file", kind: "edit" })).toBe("Write");
  expect(canonical({ title: "File pages/x", kind: "edit" })).toBe("Write");
});
