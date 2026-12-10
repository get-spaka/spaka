// Spike 6: one project's agent as Google's Antigravity, driven unmodified over
// ACP on the maker's Google sign-in (Q789-Q793). Antigravity keeps its own
// tools and its loop; Spaka serves its own tools over MCP, answers the
// permissions and the file requests itself, and turns the updates into the
// events the conversation and the live preview already follow (stream.ts).
// Antigravity writes each file whole (spike 4, Q790): the preview shows it at
// once, as soon as the call that writes it is known.
import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { z } from "zod";
import type { AgentQuestion, ConversationEvent, QuestionAnswer } from "../../../shared/conversation";
import type { AgentMode, Effort, ProjectInfo } from "../../../shared/ipc";
import { en } from "../../../shared/strings/en";
import { type AssembledSkills, readSkill } from "../../skills/skills";
import { Activities } from "../activity";
import type { InstructionsFamily, SkillListing } from "../instructions";
import { confinedProfile, sandboxAvailable } from "../pi/shell";
import { type Answered, type HarnessTool, piAskTool, piPlanTool } from "../pi/tools";
import { NOT_PLANNING, PLAN_APPROVED, PLAN_TOOL, PLAN_WRITERS, planChanges, planMessage, Waits } from "../questions";
import type { AgentKit, AgentRunner, PlanDecision } from "../runner";
import type { SessionDeps, SessionHandlers } from "../session";
import { spakaToolName, spakaTools } from "../spaka-tools";
import type { AgentEvent } from "../stream";
import { type AcpConnection, connect, rpcError } from "./connection";
import { type McpHttp, type McpTool, serveMcp } from "./mcp-http";

export type AcpDeps = {
  /** Antigravity's ACP server: the maker's `agy acp`, or Google's pinned download (Q791). */
  command(): { cmd: string; args: string[] };
  /** Antigravity's home (its sign-in, settings and conversations), in Spaka's data. */
  home: string;
  kit(project: ProjectInfo): AgentKit;
  instructions(family: InstructionsFamily, skills: SkillListing[], search: boolean): string;
  skills?: SessionDeps["skills"];
  /** How Spaka's instructions reach Antigravity: its `systemPrompt.append`, or a rules file in the project. */
  instructionsBy: "append" | "rules" | "none";
  /** Antigravity's whole process under Spaka's sandbox profile, on macOS. */
  sandbox: boolean;
  /** Folders it may read besides the project and its own home. */
  readable: string[];
  log?: (line: string) => void;
};

/** Spike 6's retest: questions through ACP's elicitation, Spaka's tools loaded eagerly. */
const ELICIT = !!process.env.SPAKA_AGY_ELICIT;
const EAGER = !!process.env.SPAKA_AGY_EAGER;

const EFFORT: Record<Effort, string> = { low: "low", medium: "medium", high: "high", xhigh: "xhigh", max: "xhigh" };

/** An Antigravity model id: "antigravity/gemini-4-neon". */
export const ANTIGRAVITY = "antigravity";
export const isAntigravity = (model: string) => model.startsWith(`${ANTIGRAVITY}/`);

type Call = { id: string; name: string; path?: string; shown: boolean };

export class AcpSession implements AgentRunner {
  private conn: AcpConnection | undefined;
  private child: ChildProcessWithoutNullStreams | undefined;
  private mcp: McpHttp | undefined;
  private sessionId: string | undefined;
  private ready: Promise<void> | undefined;
  private working = false;
  private stopping = false;
  private turnStart = 0;
  private readonly calls = new Map<string, Call>();
  private readonly activities: Activities;
  private readonly waits = new Waits<QuestionAnswer>();
  private readonly planWaits = new Waits<PlanDecision>();
  private mode: AgentMode;
  private answerNote: string | undefined;
  private skillsDir: string | undefined;
  /** What the spike counts, per turn. */
  stats = {
    permissions: 0,
    reads: 0,
    writes: 0,
    questions: 0,
    firstWriteMs: 0,
    firstTextMs: 0,
    usage: undefined as unknown,
  };
  readonly problems: string[] = [];

  constructor(
    private project: ProjectInfo,
    private readonly dataDir: string,
    private readonly deps: AcpDeps,
    private readonly handlers: SessionHandlers,
  ) {
    this.mode = project.mode ?? "build";
    this.activities = new Activities(
      () => this.project.path,
      (event) => this.handlers.onConversation(event),
    );
  }

  get projectId() {
    return this.project.id;
  }
  get busy() {
    return this.working;
  }

  private log(line: string) {
    this.deps.log?.(line);
    try {
      appendFileSync(join(this.dataDir, "acp.log"), `${new Date().toISOString()} ${line}\n`);
    } catch {}
  }

  private modelId() {
    return this.project.model.slice(ANTIGRAVITY.length + 1);
  }

  start() {
    this.ready ??= this.boot().catch((e) => {
      this.problems.push(`antigravity: ${(e as Error).message}`);
      this.log(`boot failed: ${(e as Error).message}`);
      this.ready = undefined;
      throw e;
    });
  }

  private async boot() {
    mkdirSync(this.deps.home, { recursive: true });
    mkdirSync(this.dataDir, { recursive: true });
    const kit = this.deps.kit(this.project);
    const skills = this.assembleSkills();
    this.mcp = await serveMcp(this.mcpTools(kit), (l) => this.log(l));
    const { cmd, args } = this.deps.command();
    const env = {
      ...process.env,
      HOME: this.deps.home,
      AGY_CLI_DISABLE_AUTO_UPDATE: "true",
      // The CLI's token in a file of Antigravity's home, never the macOS keychain (its dialog, spike 6).
      AGY_CLI_FORCE_FILE_TOKEN_STORAGE: "1",
    } as Record<string, string>;
    const [file, argv] =
      this.deps.sandbox && sandboxAvailable()
        ? [
            "/usr/bin/sandbox-exec",
            [
              "-p",
              confinedProfile({
                readable: [
                  this.project.path,
                  this.deps.home,
                  dirname(cmd),
                  ...this.deps.readable,
                  ...(skills ? [skills.dir] : []),
                ],
                // Its terminal opens a pseudo-terminal (spike 6: "failed to create PTY" without it).
                writable: [
                  this.project.path,
                  this.deps.home,
                  "/private/tmp",
                  "/private/var/folders",
                  "/tmp",
                  "/dev/ptmx",
                ],
              }),
              cmd,
              ...args,
            ],
          ]
        : [cmd, args];
    this.child = spawn(file, argv, { cwd: this.project.path, env, stdio: ["pipe", "pipe", "pipe"] });
    this.conn = connect(this.child, {
      onUpdate: (p) => this.onUpdate(p),
      onRequest: (m, p) => this.onRequest(m, p),
      log: (l) => this.log(l),
    });
    void this.conn.exited.then((code) => {
      this.log(`exited ${code}`);
      if (this.working) this.endTurn("failed", `Antigravity stopped (${code}).`);
      this.conn = undefined;
      this.ready = undefined;
    });
    await this.conn.request("initialize", {
      protocolVersion: 1,
      clientCapabilities: {
        fs: { readTextFile: true, writeTextFile: true },
        terminal: false,
        // Antigravity's own questions reach Spaka's cards with no time limit (the CLI only, spike 6).
        ...(ELICIT ? { elicitation: { form: {} } } : {}),
      },
      clientInfo: { name: "Spaka", version: "spike-6" },
    });
    const instructions =
      this.deps.instructions("antigravity", skills?.listing ?? [], true) +
      (ELICIT
        ? "\n\nAsk the maker your questions with your own question tool, ask_question, which Spaka shows as its question cards: Spaka's AskUserQuestion is not served to you."
        : "");
    if (this.deps.instructionsBy === "rules") writeFileSync(join(this.project.path, "AGENTS.md"), instructions);
    const newSession = () =>
      this.conn!.request<{ sessionId: string }>("session/new", {
        cwd: this.project.path,
        mcpServers: [{ type: "http", name: "spaka", url: this.mcp!.url, headers: [] }],
        _meta: {
          antigravity: {
            ...(this.deps.instructionsBy === "append" ? { systemPrompt: { append: instructions } } : {}),
            // The CLI loads a client's MCP tools lazily since 1.5.26; Spaka's are wanted from the start.
            ...(EAGER ? { forceAllToolsEager: true } : {}),
          },
        },
      });
    let session: { sessionId: string };
    try {
      session = await newSession();
    } catch (e) {
      // Not signed in: Google's own sign-in, in the maker's browser.
      this.log(`session/new: ${(e as Error).message}; signing in`);
      await this.conn.request("authenticate", { methodId: "oauth-personal" });
      session = await newSession();
    }
    this.sessionId = session.sessionId;
    await this.applyModel();
  }

  private async applyModel() {
    if (!this.conn || !this.sessionId) return;
    await this.conn.request("session/set_config_option", {
      sessionId: this.sessionId,
      configId: "model",
      value: this.modelId(),
    });
    await this.conn.request("session/set_config_option", {
      sessionId: this.sessionId,
      configId: "thinking_level",
      value: EFFORT[this.project.effort ?? "medium"],
    });
  }

  /** Spaka's tools, its questions and its plans, as an MCP server's (Q792). */
  private mcpTools(kit: AgentKit): McpTool[] {
    const fromHarness = (t: HarnessTool): McpTool => ({
      name: t.name,
      description: t.description,
      inputSchema: t.parameters as object,
      call: async (args, signal) => {
        const id = `mcp-${Date.now().toString(36)}`;
        const r = await t.execute(id, args, signal);
        return { content: r.content as never };
      },
    });
    const spaka: McpTool[] = spakaTools(kit.tools).map((def) => ({
      name: def.name,
      description: def.description,
      inputSchema: z.toJSONSchema(z.object(def.shape), { io: "input" }) as object,
      call: async (args, signal) => {
        if (this.mode === "plan" && PLAN_WRITERS.has(spakaToolName(def.name)))
          return { content: [{ type: "text", text: en.errors.agentStopped }], isError: true };
        const content = await def.run(this.parseArgs(def.name, z.object(def.shape), args), signal);
        const note = kit.checks.afterTool(spakaToolName(def.name), args as Record<string, unknown>);
        return { content: note ? [...content, { type: "text", text: note }] : content };
      },
    }));
    return [
      ...spaka,
      ...(ELICIT ? [] : [fromHarness(piAskTool((callId, questions, signal) => this.ask(callId, questions, signal)))]),
      fromHarness(piPlanTool((callId, plan, signal) => this.proposePlan(callId, plan, signal))),
    ];
  }

  /**
   * Spike 6: Gemini through Antigravity sometimes sends an object or a list as
   * its JSON in a string; such a field is read as what it holds before failing.
   */
  private parseArgs(name: string, schema: z.ZodType, args: unknown) {
    const first = schema.safeParse(args);
    if (first.success) return first.data;
    if (args && typeof args === "object") {
      const fixed = Object.fromEntries(
        Object.entries(args).map(([k, v]) => {
          if (typeof v !== "string" || !/^\s*[[{]/.test(v)) return [k, v];
          try {
            return [k, JSON.parse(v)];
          } catch {
            return [k, v];
          }
        }),
      );
      const second = schema.safeParse(fixed);
      if (second.success) {
        this.log(`mcp ${name}: a field sent as JSON in a string, read`);
        return second.data;
      }
    }
    this.log(`mcp ${name} refused: ${JSON.stringify(args).slice(0, 600)}`);
    throw first.error;
  }

  send(text: string, forAgent = text) {
    if (this.working) throw new Error("The agent is already working.");
    this.working = true;
    this.stopping = false;
    this.calls.clear();
    this.activities.clear();
    this.stats = {
      permissions: 0,
      reads: 0,
      writes: 0,
      questions: 0,
      firstWriteMs: 0,
      firstTextMs: 0,
      usage: undefined,
    };
    this.turnStart = Date.now();
    this.handlers.onConversation({ type: "turn-start", id: newId(), text, at: Date.now() });
    void this.run(this.mode === "plan" ? planMessage(forAgent) : forAgent);
  }

  private async run(text: string) {
    try {
      this.start();
      await this.ready;
      this.emit({ kind: "request-start" });
      const result = await this.conn!.request<{ stopReason: string; usage?: unknown }>("session/prompt", {
        sessionId: this.sessionId,
        prompt: [{ type: "text", text }],
      });
      this.stats.usage = result.usage;
      this.log(`turn ${result.stopReason} ${Date.now() - this.turnStart} ms ${JSON.stringify(this.stats)}`);
      const stopped = result.stopReason === "cancelled" || this.stopping;
      this.emit({
        kind: "result",
        subtype: result.stopReason,
        isError: false,
        text: "",
        durationMs: Date.now() - this.turnStart,
      });
      this.endTurn(stopped ? "stopped" : "done");
    } catch (e) {
      const message = (e as Error).message;
      this.problems.push(message);
      this.log(`turn failed: ${message}`);
      this.emit({
        kind: "result",
        subtype: "error",
        isError: true,
        text: message,
        durationMs: Date.now() - this.turnStart,
      });
      this.endTurn(this.stopping ? "stopped" : "failed", message);
    }
  }

  // biome-ignore lint/suspicious/noExplicitAny: ACP updates, read defensively
  private onUpdate(params: any) {
    const u = params?.update;
    if (!u || params.sessionId !== this.sessionId) return;
    const at = Date.now() - this.turnStart;
    switch (u.sessionUpdate) {
      case "agent_message_chunk":
        if (u.content?.type === "text" && u.content.text) {
          if (!this.stats.firstTextMs) this.stats.firstTextMs = at;
          this.emit({ kind: "text", text: u.content.text });
          if (this.working) this.handlers.onConversation({ type: "text", text: u.content.text });
        }
        return;
      case "agent_thought_chunk":
        if (u.content?.type === "text" && u.content.text) {
          this.emit({ kind: "thinking", text: u.content.text });
          if (this.working) this.handlers.onConversation({ type: "thinking", text: u.content.text });
        }
        return;
      case "tool_call":
      case "tool_call_update":
        return this.onToolCall(u);
    }
  }

  /** A call of Antigravity's own tools, or of Spaka's through MCP, under the names the app knows. */
  // biome-ignore lint/suspicious/noExplicitAny: ACP tool calls
  private onToolCall(u: any) {
    let call = this.calls.get(u.toolCallId);
    if (!call) {
      const name = canonical(u);
      if (!name) return;
      call = { id: u.toolCallId, name, shown: false };
      this.log(`call +${Date.now() - this.turnStart}ms ${name} (${u.title ?? ""})`);
      this.calls.set(call.id, call);
      this.emit({ kind: "tool-start", id: call.id, name });
    }
    const fields = fieldsOf(call.name, u, this.project.path);
    if (fields && !call.shown) {
      call.path = fields.file_path;
      const done = Object.fromEntries(Object.keys(fields).map((k) => [k, true]));
      this.emit({ kind: "tool-input", id: call.id, name: call.name, json: JSON.stringify(fields), fields, done });
      this.emit({ kind: "tool-input-end", id: call.id, name: call.name, input: fields });
      call.shown = true;
    }
    if (u.status === "completed" || u.status === "failed") {
      const out = u.rawOutput;
      const text = typeof out === "string" ? out : (out?.combinedOutput ?? out?.formatted_output ?? "");
      this.emit({
        kind: "tool-result",
        id: call.id,
        name: call.name,
        isError: u.status === "failed",
        text: String(text).slice(0, 4000),
      });
      this.calls.delete(call.id);
    }
  }

  // biome-ignore lint/suspicious/noExplicitAny: ACP requests
  private async onRequest(method: string, p: any): Promise<unknown> {
    if (method === "elicitation/create") return this.elicit(p);
    if (method === "session/request_permission") {
      this.stats.permissions++;
      const opts: { optionId: string; kind: string }[] = p.options ?? [];
      const writes = p.toolCall?.kind === "edit" || p.toolCall?.kind === "delete" || p.toolCall?.kind === "move";
      // Plan mode (Q286): what changes the project waits for the plan.
      const refuse = this.mode === "plan" && writes;
      // A write outside the project is refused (ADR 0007), as the file requests below.
      const paths: string[] = writes
        ? [
            ...(p.toolCall?.content ?? []).flatMap((c: { path?: string }) => (c.path ? [c.path] : [])),
            ...(p.toolCall?.locations ?? []).flatMap((c: { path?: string }) => (c.path ? [c.path] : [])),
          ]
        : [];
      const outside = paths.some((x) => !this.inside(x));
      const pick =
        refuse || outside
          ? (opts.find((o) => o.kind === "reject_once") ?? opts.find((o) => o.kind.startsWith("reject")))
          : (opts.find((o) => o.kind === "allow_always") ?? opts.find((o) => o.kind === "allow_once"));
      if (pick?.kind.startsWith("reject"))
        this.log(`permission refused (${refuse ? "plan" : "outside"}): ${JSON.stringify(p.toolCall).slice(0, 800)}`);
      if (pick?.kind.startsWith("reject") && p.toolCall?.toolCallId) {
        const call = this.calls.get(p.toolCall.toolCallId);
        if (call) this.emit({ kind: "permission-denied", id: call.id, name: call.name, message: "refused" });
      }
      return pick
        ? { outcome: { outcome: "selected", optionId: pick.optionId } }
        : { outcome: { outcome: "cancelled" } };
    }
    if (method === "fs/read_text_file") {
      this.stats.reads++;
      const file = this.readablePath(p.path);
      if (!file) throw rpcError(-32602, "Outside the project.");
      try {
        const text = readFileSync(file, "utf8");
        if (p.line || p.limit) {
          const lines = text.split("\n");
          const from = Math.max(0, (p.line ?? 1) - 1);
          return { content: lines.slice(from, p.limit ? from + p.limit : undefined).join("\n") };
        }
        return { content: text };
      } catch {
        throw rpcError(-32002, "Resource not found");
      }
    }
    if (method === "fs/write_text_file") {
      this.stats.writes++;
      if (!this.stats.firstWriteMs) this.stats.firstWriteMs = Date.now() - this.turnStart;
      if (!this.inside(p.path)) throw rpcError(-32602, "Outside the project.");
      const file = this.abs(p.path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, p.content);
      return {};
    }
    throw rpcError(-32601, `Not handled: ${method}`);
  }

  private abs(p: string) {
    return isAbsolute(p) ? p : resolve(this.project.path, p);
  }
  /** Within the project, compared as real paths: the CLI names /var/folders as /private/var/folders. */
  private inside(p: string) {
    const real = (x: string): string => {
      try {
        return realpathSync(x);
      } catch {
        return join(real(dirname(x)), basename(x));
      }
    };
    const rel = relative(real(this.project.path), real(this.abs(p)));
    return !rel.startsWith("..") && !isAbsolute(rel);
  }
  private readablePath(p: string) {
    const file = this.abs(p);
    if (this.inside(file)) return file;
    if (this.skillsDir && !relative(this.skillsDir, file).startsWith("..")) return file;
    return undefined;
  }

  private async ask(callId: string, questions: AgentQuestion[], signal?: AbortSignal): Promise<Answered | undefined> {
    if (!this.working) return undefined;
    const id = newId();
    this.handlers.onConversation({ type: "question", card: { id, questions, state: "waiting" } });
    const answer = await this.waits.wait(id, signal);
    if (!answer) return undefined;
    this.handlers.onConversation({
      type: "question-settled",
      id,
      state: answer.kind === "skipped" ? "skipped" : "answered",
      answer,
    });
    const note = this.answerNote;
    this.answerNote = undefined;
    void callId;
    return { answer, ...(note ? { note } : {}) };
  }

  /**
   * Antigravity's question as ACP's form elicitation (the CLI's 1.5.28): each
   * question a field qN whose choices are a oneOf, with qN_other for the
   * maker's own words. Shown as Spaka's card; no time limit.
   */
  private async elicit(p: any): Promise<unknown> {
    this.stats.questions++;
    const props: Record<string, any> = p?.requestedSchema?.properties ?? {};
    const keys = Object.keys(props).filter((k) => !k.endsWith("_other"));
    const choicesOf = (s: any): { const: string; title: string }[] =>
      (s.oneOf ?? s.items?.oneOf ?? (s.enum ?? s.items?.enum ?? []).map((e: string) => ({ const: e, title: e }))).map(
        (o: any) => ({ const: String(o.const), title: String(o.title ?? o.const) }),
      );
    const first = (k: string) => {
      const c = choicesOf(props[k])[0]?.const;
      return props[k].type === "array" ? (c ? [c] : []) : (c ?? "");
    };
    this.log(`elicitation ${JSON.stringify(p).slice(0, 600)}`);
    if (process.env.SPAKA_AGY_AUTOANSWER) {
      const content = Object.fromEntries(keys.map((k) => [k, first(k)]));
      this.log(`elicitation answered by the check: ${JSON.stringify(content)}`);
      return { action: "accept", content };
    }
    const questions: AgentQuestion[] = keys.map((k) => ({
      question: String(props[k].title ?? p.message ?? k),
      header: "Question",
      options: choicesOf(props[k]).map((c) => ({ label: c.title, description: "" })),
      multiSelect: props[k].type === "array",
    }));
    const answered = await this.ask(p.toolCallId ?? "elicitation", questions);
    if (!answered || answered.answer.kind === "skipped") return { action: "decline" };
    const content: Record<string, unknown> = {};
    if (answered.answer.kind === "words") {
      for (const k of keys) content[k] = first(k);
      if (keys[0]) content[`${keys[0]}_other`] = answered.answer.text;
    } else if (answered.answer.kind === "choices") {
      const picks = answered.answer.answers;
      keys.forEach((k, i) => {
        const picked = picks[questions[i]?.question ?? ""];
        const labels = Array.isArray(picked) ? picked : picked ? [picked] : [];
        const consts = labels.map((l) => choicesOf(props[k]).find((c) => c.title === l)?.const);
        const own = labels.filter((_, j) => !consts[j]);
        const known = consts.filter((c): c is string => !!c);
        content[k] = props[k].type === "array" ? known : (known[0] ?? first(k));
        if (own.length) content[`${k}_other`] = own.join(", ");
      });
    }
    return { action: "accept", content };
  }

  private async proposePlan(_callId: string, text: string, signal?: AbortSignal): Promise<string | undefined> {
    if (!this.working) return undefined;
    if (this.mode !== "plan") return NOT_PLANNING;
    const id = newId();
    this.handlers.onConversation({ type: "plan", card: { id, text, state: "proposed" } });
    const decision = await this.planWaits.wait(id, signal);
    if (!decision) return undefined;
    if ("changes" in decision) {
      this.handlers.onConversation({ type: "plan-settled", id, state: "replaced", changes: decision.changes });
      return planChanges(decision.changes, this.answerNote);
    }
    this.handlers.onConversation({ type: "plan-settled", id, state: "approved" });
    this.mode = "build";
    return PLAN_APPROVED;
  }

  async stop() {
    if (!this.working) return;
    this.stopping = true;
    this.waits.cancelAll();
    this.planWaits.cancelAll();
    this.mcp?.abortAll();
    if (this.sessionId) this.conn?.notify("session/cancel", { sessionId: this.sessionId });
  }

  answer(cardId: string, answer: QuestionAnswer, note?: string) {
    if (!this.waits.has(cardId)) return;
    this.answerNote = note;
    this.waits.settle(cardId, answer);
  }

  settlePlan(cardId: string, decision: PlanDecision, note?: string) {
    if (!this.planWaits.has(cardId)) return;
    this.answerNote = note;
    this.planWaits.settle(cardId, decision);
  }

  async setModel(model: string) {
    this.project = { ...this.project, model };
    await this.ready?.catch(() => undefined);
    await this.applyModel();
  }

  async setEffort(effort: Effort) {
    this.project = { ...this.project, effort };
    await this.ready?.catch(() => undefined);
    await this.applyModel();
  }

  async setMode(mode: AgentMode) {
    this.mode = mode;
  }

  startOver() {
    this.close();
    this.handlers.onConversation({ type: "notice", id: newId(), text: en.conversation.startOverDone, at: Date.now() });
  }

  forget() {
    this.close();
  }

  update(project: ProjectInfo) {
    this.project = project;
  }

  close() {
    this.waits.cancelAll();
    this.planWaits.cancelAll();
    if (this.working) this.endTurn("stopped");
    this.conn?.close();
    this.conn = undefined;
    this.child = undefined;
    this.mcp?.close();
    this.mcp = undefined;
    this.sessionId = undefined;
    this.ready = undefined;
  }

  refreshExtensions() {
    return false;
  }
  async connectorStatus() {
    return [];
  }
  async signInConnector(): Promise<string | undefined> {
    return undefined;
  }

  private emit(e: AgentEvent) {
    this.handlers.onAgentEvent?.(e);
    if (this.working && "id" in e) this.activities.handle(e);
  }

  private endTurn(status: "done" | "stopped" | "failed", error?: string) {
    this.working = false;
    this.stopping = false;
    this.handlers.onConversation({
      type: "turn-end",
      status,
      ...(status === "failed" ? { error } : {}),
    } as ConversationEvent);
    this.handlers.onIdle?.();
  }

  private assembleSkills(): { dir: string; listing: SkillListing[] } | undefined {
    const deps = this.deps.skills;
    if (!deps) return undefined;
    const assembled: AssembledSkills = deps.assemble(this.project.path, join(this.dataDir, "skills"));
    const listing: SkillListing[] = [];
    for (const name of assembled.enabled) {
      const [origin, skill] = name.split(":") as [string, string];
      const folder = join(assembled.dir, origin, "skills", skill);
      const read = readSkill(folder);
      if ("problem" in read) continue;
      listing.push({ name: skill, description: read.description, file: join(folder, "SKILL.md") });
    }
    this.skillsDir = assembled.dir;
    return { dir: assembled.dir, listing };
  }
}

/** The app's name for a call: Write, Edit, Read, Bash, Spaka's own, or Antigravity's own as it says. */
// biome-ignore lint/suspicious/noExplicitAny: ACP tool calls
function canonical(u: any): string | undefined {
  const title: string = u.title ?? "";
  // Antigravity names a tool of an MCP server "<server>_<tool>".
  const spaka =
    /^(?:Run(?:ning)?\s+)?(?:spaka_|mcp__spaka__)([A-Za-z_]+)\??$/.exec(title.trim()) ??
    // The CLI's 1.5.28 says "MCP Tool <name>"; Spaka's server is the only one it is given.
    /^MCP Tool\s+([A-Za-z_]+)$/.exec(title.trim());
  if (spaka) {
    const tool = spaka[1] as string;
    if (tool === "AskUserQuestion") return "AskUserQuestion";
    if (tool === PLAN_TOOL) return PLAN_TOOL;
    return spakaToolName(tool);
  }
  switch (u.kind) {
    case "edit":
      return "Write";
    case "execute":
      return "Bash";
    case "read":
      return "Read";
    case "search":
      return "Grep";
    case "fetch":
      return "WebFetch";
  }
  const name = title
    .replace(/^(Run|Running)\s+/, "")
    .replace(/\?$/, "")
    .trim();
  return name || undefined;
}

/** What the preview and the activity line need of a call: the file and its whole content, or the command. */
// biome-ignore lint/suspicious/noExplicitAny: ACP tool calls
function fieldsOf(name: string, u: any, root: string): Record<string, string> | undefined {
  if (name === "Write") {
    const c = (u.content ?? []).find(
      (x: { path?: string; newText?: string }) => x?.path && typeof x.newText === "string",
    );
    const raw = u.rawInput ?? {};
    // The registry's 1.5.2 sends the content as a diff and target_file; the CLI's 1.5.28, Path and Content.
    const path = c?.path ?? raw.target_file ?? raw.TargetFile ?? raw.Path;
    const content = c?.newText ?? raw.code_content ?? raw.CodeContent ?? raw.Content;
    if (!path || typeof content !== "string") return undefined;
    return { file_path: relative(root, isAbsolute(path) ? path : resolve(root, path)), content };
  }
  if (name === "Bash") {
    const raw = u.rawInput ?? {};
    const command = raw.CommandLine ?? raw.command_line;
    return command ? { command } : undefined;
  }
  if (name === "Read") {
    const path = u.locations?.[0]?.path ?? u.rawInput?.absolute_path;
    return path ? { file_path: relative(root, path) } : undefined;
  }
  return undefined;
}

let counter = 0;
function newId() {
  return `${Date.now().toString(36)}-a${(counter++).toString(36)}`;
}
