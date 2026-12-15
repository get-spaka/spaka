// One project's agent: a Claude Agent SDK session in streaming-input mode,
// started when the project opens and kept alive between messages, resumed
// from one launch of the app to the next. It turns the agent's stream into
// what the conversation shows, and passes the raw events on to whoever follows
// the files being written (the live preview).
import { readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Query, SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import type { ConversationEvent, QuestionAnswer } from "../../shared/conversation";
import type { AgentAccount, AgentMode, Effort, ProjectInfo } from "../../shared/ipc";
import { en } from "../../shared/strings/en";
import type { AssembledSkills } from "../skills/skills";
import { outcomeOf, type TurnOutcome } from "./account-trouble";
import { Activities } from "./activity";
import { confinement, grantedInSandbox, isShellTool, shellToolFor } from "./confinement";
import { SPAKA_INSTRUCTIONS } from "./instructions";
import type { ClaudeShell } from "./linux-sandbox";
import {
  ASK_TOOL,
  BAD_FORM,
  claudeAnswer,
  NOT_ANSWERED,
  NOT_PLANNING,
  PLAN_INSTRUCTIONS,
  PLAN_REFUSED,
  PLAN_TOOL,
  planChanges,
  readPlan,
  readQuestions,
  readsOnly,
  Waits,
} from "./questions";
import type { AgentRunner, PlanDecision } from "./runner";
import { type AgentEvent, StreamReader } from "./stream";

/**
 * The agent's tools. No MultiEdit: the live preview cannot follow it (ADR 0009).
 * The web's two for every project (Q257): trends for a template, a maker's own pages, a fact.
 * AskUserQuestion for its questions to the maker, whose answer its turn waits for (Q283);
 * ExitPlanMode to hand in its plan in plan mode (Q286).
 */
export const TOOLS = [
  "Read",
  "Write",
  "Edit",
  "Glob",
  "Grep",
  shellToolFor(),
  "WebSearch",
  "WebFetch",
  ASK_TOOL,
  PLAN_TOOL,
];

export const DENY_MESSAGE =
  "Spaka does not ask the maker for permissions. This action is refused: find another way or say what you could not do.";

export type QueryFn = (params: { prompt: AsyncIterable<SDKUserMessage>; options: Record<string, unknown> }) => Query;

export type SessionDeps = {
  binary: string;
  /** The agent's environment: cleaned, with its configuration folder and the `node` launcher on PATH. */
  env: () => Record<string, string>;
  /** Folders the sandboxed shell may read although they sit in a denied place. */
  readable: string[];
  /** On Windows and Linux, the agent's temporary folder of Spaka's own, which its sandbox may write (ADR 0019, ADR 0025). */
  tmpDir?: string;
  /** On Windows, grants Spaka's sandbox the project and its skills before the shell needs them. */
  sandboxGrant?: (grants: { write?: string[]; read?: string[] }) => Promise<void>;
  /** On Linux, the shell of Spaka's that confines the agent's commands (ADR 0025): without it, they are refused. */
  linuxShell?: ClaudeShell;
  query: QueryFn;
  /** Options added to each start: Spaka's own tool server. */
  extraOptions?: (project: { id: string; path: string }) => {
    mcpServers?: Record<string, unknown>;
    allowedTools?: string[];
    /** Hooks of the SDK's: what the agent is told after a tool call (Q170). */
    hooks?: Record<string, unknown>;
  };
  /** The connectors the agent is given, by server name, for the isolation check. */
  connectors?: string[];
  /** Which of Spaka's tools the agent is given (generate_image with an account for it, Q423): it starts again when that changes. */
  toolsKey?: (project: ProjectInfo) => string;
  /** The maker's connectors that are on for a project (ADR 0010), as the kit takes them. */
  connectorServers?: {
    servers(project: { id: string; path: string }): Record<string, unknown>;
    /** Changes when the connectors the agent would get change. */
    fingerprint(project: { id: string; path: string }): string;
  };
  /** Builds the agent's skills for a project into `outDir` (ADR 0010). */
  skills?: {
    assemble(projectDir: string, outDir: string): AssembledSkills;
    /** Changes when the skills the agent would get change. */
    fingerprint(projectDir: string): string;
  };
  /** The instructions a session starts with; Spaka's own when not given. */
  instructions?: () => string;
  /** Keeps the agent's stream, to play it back in checks (replay.ts). */
  recorder?: { turn(): void; message(m: unknown): void };
};

export type SessionHandlers = {
  onConversation: (event: ConversationEvent) => void;
  /** Every event of the agent's stream, for the live preview. */
  onAgentEvent?: (event: AgentEvent) => void;
  /** The agent found it is not signed in. */
  onSignInNeeded?: () => void;
  /** How a turn ended for the model's account (Q776). */
  onAccount?: (account: AgentAccount, outcome: TurnOutcome) => void;
  /** A turn ended (whatever the outcome). */
  onIdle?: () => void;
};

/** The kit's sign-in for a connector: present in the kit, not yet in its published types. */
type ConnectorSignIn = {
  mcpAuthenticate(serverName: string): Promise<{ authUrl?: string; requiresUserAction?: boolean } | undefined>;
};

export class AgentSession implements AgentRunner {
  private q: Query | undefined;
  private inbox: Inbox<SDKUserMessage> | undefined;
  private working = false;
  private stopping = false;
  /** The message of the turn under way, until the agent has started on it. */
  private pending: string | undefined;
  private started = false;
  private turnFailed: string | undefined;
  private readonly activities: Activities;
  private stderr = "";
  /** The skills the running agent was given, and their fingerprint at the time. */
  private skills: { assembled: AssembledSkills; fingerprint: string } | undefined;
  /** The maker's connectors the running agent was given, and their fingerprint at the time. */
  private connectors: { names: string[]; fingerprint: string } | undefined;
  /** Which of Spaka's tools the running agent was given (toolsKey). */
  private toolsKey: string | undefined;
  /** The connectors' state as the agent's kit last reported it. */
  private serverStatus: { name: string; status: string; error?: string }[] = [];
  /** The cards of questions the turn waits on (Q283). */
  private readonly waits = new Waits<QuestionAnswer>();
  /** The plans the turn waits on (Q290). */
  private readonly planWaits = new Waits<PlanDecision>();
  /** What the maker changed by hand while a question waited, told with its answer (Q294). */
  private answerNote: string | undefined;
  /** Build, or plan mode (Q286): the agent writes nothing until its plan is approved. */
  private mode: AgentMode;
  /** A mode chosen while the agent worked, for when its turn ends (Q436). */
  private nextMode: AgentMode | undefined;
  /** The permission mode the agent builds in (confinement.ts). */
  private buildMode: "acceptEdits" | "auto" = "acceptEdits";
  readonly problems: string[] = [];

  constructor(
    private project: ProjectInfo,
    private readonly dataDir: string,
    private readonly deps: SessionDeps,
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

  /** Starts the agent's process, so that the first message does not wait for it. */
  start() {
    if (this.q) return;
    const inbox = new Inbox<SDKUserMessage>();
    const resume = this.sessionId();
    const skills = this.assembleSkills();
    const extra = this.deps.extraOptions?.(this.project) ?? {};
    this.toolsKey = this.deps.toolsKey?.(this.project);
    const servers = this.deps.connectorServers?.servers(this.project) ?? {};
    this.connectors = {
      names: Object.keys(servers),
      fingerprint: this.deps.connectorServers?.fingerprint(this.project) ?? "",
    };
    const confined = confinement({
      projectDir: this.project.path,
      readable: this.deps.readable,
      skillsDir: skills?.dir,
      ...(this.deps.tmpDir ? { tmpDir: this.deps.tmpDir } : {}),
    });
    // Well before the agent's first command; one that fails says so in the command's own refusal.
    void this.deps.sandboxGrant?.({ write: [this.project.path], read: skills ? [skills.dir] : [] }).catch(() => {});
    this.buildMode = confined.permissionMode;
    const q = this.deps.query({
      prompt: inbox,
      options: {
        ...confined,
        // Plan mode (Q286): the agent reads, asks, then hands in its plan with ExitPlanMode.
        permissionMode: this.mode === "plan" ? "plan" : confined.permissionMode,
        planModeInstructions: PLAN_INSTRUCTIONS,
        pathToClaudeCodeExecutable: this.deps.binary,
        env: { ...this.deps.env(), ...this.deps.linuxShell?.env(this.project.id) },
        model: this.project.model,
        effort: this.project.effort,
        systemPrompt: { type: "custom", prompt: this.deps.instructions?.() ?? SPAKA_INSTRUCTIONS, snapshot: false },
        tools: skills?.enabled.length ? [...TOOLS, "Skill"] : TOOLS,
        // Only Spaka's skills: the ones built into the binary stay hidden.
        skills: skills?.enabled ?? [],
        ...(skills?.plugins.length ? { plugins: skills.plugins } : {}),
        includePartialMessages: true,
        ...(resume ? { resume } : {}),
        // A question's choices may show a block or an image of the site (Q291): `block:<id>` or its path.
        toolConfig: { askUserQuestion: { previewFormat: "markdown" } },
        ...extra,
        mcpServers: { ...servers, ...extra.mcpServers },
        hooks: withAnswerNote(
          withLinuxShell(
            withPlanGuard(extra.hooks, () => this.mode === "plan"),
            (command) => this.confinedCommand(command, skills?.dir),
            () => this.mode === "plan",
          ),
          () => {
            const note = this.answerNote;
            this.answerNote = undefined;
            return note;
          },
        ),
        stderr: (data: string) => {
          this.stderr = (this.stderr + data).slice(-4000);
        },
        canUseTool: (name: string, input: Record<string, unknown>, options: { signal: AbortSignal }) =>
          this.permission(name, input, options.signal),
      },
    });
    this.q = q;
    this.inbox = inbox;
    this.started = false;
    void this.run(q, !!resume);
  }

  /** `forAgent` is what the agent receives, when it differs from what the maker typed. */
  send(text: string, forAgent = text) {
    if (this.working) throw new Error("The agent is already working.");
    // Skills added, removed or written since the agent started: it starts
    // again with them, resuming the conversation (ADR 0010).
    if (this.q && this.extensionsChanged()) this.close();
    this.start();
    this.working = true;
    this.stopping = false;
    this.turnFailed = undefined;
    this.pending = forAgent;
    this.activities.clear();
    this.handlers.onConversation({ type: "turn-start", id: newId(), text, at: Date.now() });
    this.deps.recorder?.turn();
    this.inbox!.push(userMessage(forAgent));
  }

  async stop() {
    if (!this.working || !this.q) return;
    this.stopping = true;
    this.waits.cancelAll();
    this.planWaits.cancelAll();
    await this.q.interrupt().catch(() => {});
  }

  /**
   * What the agent asks for. Its questions and its plan are shown and wait
   * for the maker (Q283, Q290); in plan mode, what only reads is let through
   * (Q286); anything else is refused, the app never asking the maker for
   * permissions (ADR 0007).
   */
  private async permission(name: string, input: Record<string, unknown>, signal: AbortSignal) {
    const deny = (message: string) => ({ behavior: "deny" as const, message });
    if (!this.working) return deny(DENY_MESSAGE);
    if (name === ASK_TOOL) return this.askQuestions(input, signal);
    if (name === PLAN_TOOL) return this.proposePlan(input, signal);
    if (this.mode === "plan")
      return readsOnly(name) ? { behavior: "allow" as const, updatedInput: input } : deny(PLAN_REFUSED);
    // A shell command the sandbox confines, granted here too (Q221): one the binary
    // cannot read statically, a `for` loop over files, comes here without the
    // PermissionRequest hook seeing it.
    if (isShellTool(name) && grantedInSandbox(name, input)) return { behavior: "allow" as const, updatedInput: input };
    return deny(DENY_MESSAGE);
  }

  /** On Linux, a command as it must run: after the line that stops it outside Spaka's sandbox, just readied for it. */
  private async confinedCommand(command: string, skillsDir: string | undefined): Promise<string> {
    const shell = this.deps.linuxShell;
    if (!shell) throw new Error("this computer lacks it");
    const guard = await shell.prepare(this.project, skillsDir ? { read: [skillsDir] } : {});
    return `${guard}${command}`;
  }

  private async askQuestions(input: Record<string, unknown>, signal: AbortSignal) {
    const questions = readQuestions(input);
    if (!questions) return { behavior: "deny" as const, message: BAD_FORM };
    const id = newId();
    this.handlers.onConversation({ type: "question", card: { id, questions, state: "waiting" } });
    const answer = await this.waits.wait(id, signal);
    if (!answer) return { behavior: "deny" as const, message: NOT_ANSWERED };
    this.handlers.onConversation({
      type: "question-settled",
      id,
      state: answer.kind === "skipped" ? "skipped" : "answered",
      answer,
    });
    return { behavior: "allow" as const, updatedInput: claudeAnswer(questions, answer) };
  }

  /**
   * The agent's plan (Q290): Build lets the agent build in the same turn, the
   * maker's changes send it back to plan, in their words.
   */
  private async proposePlan(input: Record<string, unknown>, signal: AbortSignal) {
    if (this.mode !== "plan") return { behavior: "deny" as const, message: NOT_PLANNING };
    const text = readPlan(input);
    if (!text) return { behavior: "deny" as const, message: "ExitPlanMode needs the plan's text in `plan`." };
    const id = newId();
    this.handlers.onConversation({ type: "plan", card: { id, text, state: "proposed" } });
    const decision = await this.planWaits.wait(id, signal);
    if (!decision) return { behavior: "deny" as const, message: NOT_ANSWERED };
    if ("changes" in decision) {
      this.handlers.onConversation({ type: "plan-settled", id, state: "replaced", changes: decision.changes });
      const note = this.answerNote;
      this.answerNote = undefined;
      return { behavior: "deny" as const, message: planChanges(decision.changes, note) };
    }
    this.handlers.onConversation({ type: "plan-settled", id, state: "approved" });
    this.mode = "build";
    await this.q?.setPermissionMode(this.buildMode).catch(() => {});
    return { behavior: "allow" as const, updatedInput: input };
  }

  async setModel(model: string) {
    this.project = { ...this.project, model };
    await this.q?.setModel(model).catch(() => this.restart());
  }

  async setEffort(effort: Effort) {
    this.project = { ...this.project, effort };
    await this.q?.applyFlagSettings({ effortLevel: effort }).catch(() => this.restart());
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

  /**
   * The Build / Plan selector, for the next message (Q286, Q296): chosen
   * while the agent works, it takes effect when the turn ends (Q436).
   */
  async setMode(mode: AgentMode) {
    if (this.working) {
      this.nextMode = mode === this.mode ? undefined : mode;
      return;
    }
    this.nextMode = undefined;
    if (mode === this.mode) return;
    this.mode = mode;
    await this.q?.setPermissionMode(mode === "plan" ? "plan" : this.buildMode).catch(() => this.restart());
  }

  /** The models the agent offers, with the effort levels each accepts. Works before signing in. */
  supportedModels() {
    this.start();
    return this.q!.supportedModels();
  }

  /** Clears the agent's memory of the conversation; what is shown stays. */
  startOver() {
    this.close();
    rmSync(this.sessionFile(), { force: true });
    this.handlers.onConversation({ type: "notice", id: newId(), text: en.conversation.startOverDone, at: Date.now() });
    this.start();
  }

  forget() {
    this.close();
    rmSync(this.sessionFile(), { force: true });
  }

  /** The project's folder moved or its settings changed while closed. */
  update(project: ProjectInfo) {
    this.project = project;
  }

  close() {
    this.waits.cancelAll();
    this.planWaits.cancelAll();
    const q = this.q;
    this.q = undefined;
    this.inbox?.close();
    this.inbox = undefined;
    if (this.working) this.endTurn("stopped");
    q?.close();
  }

  /** Whether the skills or connectors changed since the agent started; restarts an idle agent with them. */
  refreshExtensions(): boolean {
    if (!this.q || !this.extensionsChanged()) return false;
    if (!this.working) this.restart();
    return true;
  }

  /** The maker's connectors as the agent's kit sees them now. */
  async connectorStatus(): Promise<{ name: string; status: string; error?: string }[]> {
    const q = this.q;
    if (q && this.started) {
      const live = await q.mcpServerStatus().catch(() => undefined);
      if (live) this.serverStatus = live.map((s) => ({ name: s.name, status: s.status, error: s.error }));
    }
    return this.serverStatus.filter((s) => this.connectors?.names.includes(s.name));
  }

  /**
   * Starts signing in to one of the maker's connectors that asks for it, by
   * the agent's kit's own sign-in (the official program keeps the token, in
   * the agent's data; Spaka never sees it). Answers the address the maker
   * opens in their browser, or nothing when no sign-in is needed any more.
   */
  async signInConnector(name: string): Promise<string | undefined> {
    const q = this.q as (Query & Partial<ConnectorSignIn>) | undefined;
    if (!q || !this.started) throw new Error(en.connectors.signInNotReady);
    if (!this.connectors?.names.includes(name)) throw new Error(en.connectors.signInUnknown);
    if (!q.mcpAuthenticate) throw new Error(en.connectors.signInUnsupported);
    const answer = await q.mcpAuthenticate(name);
    if (answer?.authUrl && /^https?:\/\//.test(answer.authUrl)) return answer.authUrl;
    await q.reconnectMcpServer(name).catch(() => undefined);
    return undefined;
  }

  private extensionsChanged() {
    const skills = this.deps.skills;
    const connectors = this.deps.connectorServers;
    return (
      (!!skills && skills.fingerprint(this.project.path) !== this.skills?.fingerprint) ||
      (!!connectors && connectors.fingerprint(this.project) !== this.connectors?.fingerprint) ||
      (!!this.deps.toolsKey && this.deps.toolsKey(this.project) !== this.toolsKey)
    );
  }

  private assembleSkills(): AssembledSkills | undefined {
    const deps = this.deps.skills;
    if (!deps) return undefined;
    const fingerprint = deps.fingerprint(this.project.path);
    const assembled = deps.assemble(this.project.path, join(this.dataDir, "skills"));
    // The agent sees real paths (/private/var rather than /var on macOS).
    const dir = realpathSync(assembled.dir);
    const real = {
      dir,
      enabled: assembled.enabled,
      plugins: assembled.plugins.map((p) => ({ ...p, path: p.path.replace(assembled.dir, dir) })),
    };
    this.skills = { assembled: real, fingerprint };
    return real;
  }

  private restart() {
    if (this.working) return;
    this.close();
    this.start();
  }

  private async run(q: Query, resumed: boolean) {
    const reader = new StreamReader((e) => this.onEvent(e));
    let failure: unknown;
    try {
      for await (const m of q) {
        if (this.q !== q) break;
        this.deps.recorder?.message(m);
        reader.read(m);
      }
    } catch (e) {
      failure = e;
    }
    if (this.q !== q) return;
    this.q = undefined;
    this.inbox = undefined;
    if (failure !== undefined) this.problems.push(`${String((failure as Error)?.message ?? failure)}\n${this.stderr}`);
    // A conversation that cannot be resumed (another machine, a cleared
    // folder) is started again from scratch, with the message under way.
    if (resumed && !this.started && this.working && this.pending !== undefined) {
      rmSync(this.sessionFile(), { force: true });
      const text = this.pending;
      this.start();
      this.inbox!.push(userMessage(text));
      return;
    }
    if (this.working) this.endTurn(this.stopping ? "stopped" : "failed", this.turnFailed ?? en.errors.agentStopped);
  }

  private onEvent(e: AgentEvent) {
    this.handlers.onAgentEvent?.(e);
    switch (e.kind) {
      case "init": {
        this.started = true;
        this.pending = undefined;
        this.saveSessionId(e.sessionId);
        this.serverStatus = e.mcpServers.map((s) => ({ name: s.name, status: s.status }));
        const problem = isolationProblem(
          e,
          [...(this.deps.connectors ?? []), ...(this.connectors?.names ?? [])],
          this.skills?.assembled,
        );
        if (problem) {
          this.problems.push(problem);
          this.turnFailed = en.errors.notIsolated;
          void this.q?.interrupt().catch(() => {});
        }
        return;
      }
      case "text":
        if (this.working) this.handlers.onConversation({ type: "text", text: e.text });
        return;
      case "thinking":
        if (this.working && e.text) this.handlers.onConversation({ type: "thinking", text: e.text });
        return;
      case "tool-start":
      case "tool-input":
      case "tool-input-end":
      case "tool-result":
      case "permission-denied":
        if (this.working) this.activities.handle(e);
        return;
      case "auth":
        this.turnFailed = en.errors.signInNeeded;
        this.handlers.onSignInNeeded?.();
        this.handlers.onAccount?.("claude", "denied");
        return;
      case "result": {
        if (!this.working) return;
        if (this.stopping) return this.endTurn("stopped");
        if (this.turnFailed) return this.endTurn("failed", this.turnFailed);
        if (e.subtype === "success" && !e.isError) {
          this.handlers.onAccount?.("claude", "ok");
          return this.endTurn("done");
        }
        if (e.subtype === "error_max_turns") return this.endTurn("failed", en.errors.agentLimit);
        if (/not logged in|log in|login|authenticat|api key/i.test(e.text)) {
          this.handlers.onSignInNeeded?.();
          this.handlers.onAccount?.("claude", "denied");
          return this.endTurn("failed", en.errors.signInNeeded);
        }
        if (outcomeOf(e.text) === "no-answer") {
          this.handlers.onAccount?.("claude", "no-answer");
          return this.endTurn("failed", en.errors.noAnswer);
        }
        this.problems.push(`result ${e.subtype}: ${e.text}`);
        return this.endTurn("failed", en.errors.agentStopped);
      }
    }
  }

  private endTurn(status: "done" | "stopped" | "failed", error?: string) {
    this.working = false;
    this.stopping = false;
    this.pending = undefined;
    if (this.nextMode) void this.setMode(this.nextMode);
    this.handlers.onConversation({ type: "turn-end", status, ...(status === "failed" ? { error } : {}) });
    this.handlers.onIdle?.();
  }

  private sessionFile() {
    return join(this.dataDir, "agent.json");
  }

  private sessionId(): string | undefined {
    try {
      const id = JSON.parse(readFileSync(this.sessionFile(), "utf8"))?.sessionId;
      return typeof id === "string" ? id : undefined;
    } catch {
      return undefined;
    }
  }

  private saveSessionId(sessionId: string) {
    if (this.sessionId() === sessionId) return;
    writeFileSync(this.sessionFile(), JSON.stringify({ sessionId }));
  }
}

/**
 * What would show that the agent did not start in Spaka's isolated setup
 * (ADR 0010): a tool or a connector Spaka did not give it.
 */
export function isolationProblem(
  init: Extract<AgentEvent, { kind: "init" }>,
  connectors: string[] = [],
  skills?: AssembledSkills,
): string | undefined {
  const tools = skills?.enabled.length ? [...TOOLS, "Skill"] : TOOLS;
  const extraTools = init.tools.filter(
    (t) => !tools.includes(t) && !connectors.some((c) => t.startsWith(`mcp__${c}__`)),
  );
  if (extraTools.length) return `unexpected tools: ${extraTools.join(", ")}`;
  const extraServers = init.mcpServers.filter((s) => !connectors.includes(s.name));
  if (extraServers.length) return `unexpected connectors: ${extraServers.map((s) => s.name).join(", ")}`;
  // The binary's own plugins are built in; any other must be one Spaka assembled.
  const ours = new Set(skills?.plugins.map((p) => p.path));
  const extraPlugins = init.plugins.filter((p) => p.path !== "builtin" && !ours.has(p.path));
  if (extraPlugins.length) return `unexpected plugins: ${extraPlugins.map((p) => p.name).join(", ")}`;
  return undefined;
}

type HookList = { matcher?: string; hooks: ((...args: never[]) => Promise<unknown>)[] }[];

/**
 * The project's hooks, those that grant what the agent would ask for (Q221)
 * standing aside in plan mode: there canUseTool alone decides (Q286).
 */
function withPlanGuard(hooks: Record<string, unknown> | undefined, planning: () => boolean) {
  const asks = hooks?.PermissionRequest as HookList | undefined;
  if (!asks) return hooks;
  return {
    ...hooks,
    PermissionRequest: asks.map((entry) => ({
      ...entry,
      hooks: entry.hooks.map(
        (hook) =>
          async (...args: never[]) =>
            planning() ? { continue: true } : hook(...args),
      ),
    })),
  };
}

/**
 * The project's hooks, plus, on Linux, one before each shell command, whoever
 * grants it: the command is confined, or refused (ADR 0025). In plan mode it is
 * refused (Q286), the binary's own list of commands that only read set aside.
 */
function withLinuxShell(
  hooks: Record<string, unknown> | undefined,
  confined: (command: string) => Promise<string>,
  planning: () => boolean,
  platform: NodeJS.Platform = process.platform,
) {
  if (platform !== "linux") return hooks;
  const before = (hooks?.PreToolUse as HookList | undefined) ?? [];
  const decide = async (input: { command?: unknown }) => {
    if (planning()) return { permissionDecision: "deny" as const, permissionDecisionReason: PLAN_REFUSED };
    try {
      const command = await confined(String(input.command ?? ""));
      return { updatedInput: { ...input, command } };
    } catch (error) {
      return {
        permissionDecision: "deny" as const,
        permissionDecisionReason: `Spaka's sandbox could not start: ${(error as Error).message}`,
      };
    }
  };
  return {
    ...hooks,
    PreToolUse: [
      ...before,
      {
        matcher: "Bash",
        hooks: [
          async (input: { tool_input?: { command?: unknown } }) => ({
            hookSpecificOutput: { hookEventName: "PreToolUse" as const, ...(await decide(input.tool_input ?? {})) },
          }),
        ],
      },
    ],
  };
}

/**
 * The project's hooks, plus one telling the agent, with a question's answer,
 * what the maker changed by hand while it waited (Q294).
 */
function withAnswerNote(hooks: Record<string, unknown> | undefined, take: () => string | undefined) {
  const after = (hooks?.PostToolUse as HookList | undefined) ?? [];
  return {
    ...hooks,
    PostToolUse: [
      ...after,
      {
        matcher: `${ASK_TOOL}|${PLAN_TOOL}`,
        hooks: [
          async () => {
            const note = take();
            return note
              ? { hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: note } }
              : { continue: true };
          },
        ],
      },
    ],
  };
}

export function userMessage(text: string): SDKUserMessage {
  return { type: "user", message: { role: "user", content: text }, parent_tool_use_id: null } as SDKUserMessage;
}

let counter = 0;
function newId() {
  return `${Date.now().toString(36)}-${(counter++).toString(36)}`;
}

/** An async queue: the agent's input, fed one message at a time. */
export class Inbox<T> implements AsyncIterable<T> {
  private readonly items: T[] = [];
  private wake: (() => void) | undefined;
  private closed = false;

  push(item: T) {
    if (this.closed) return;
    this.items.push(item);
    this.wake?.();
  }

  close() {
    this.closed = true;
    this.wake?.();
  }

  async *[Symbol.asyncIterator]() {
    for (;;) {
      while (this.items.length) yield this.items.shift()!;
      if (this.closed) return;
      await new Promise<void>((resolve) => {
        this.wake = resolve;
      });
      this.wake = undefined;
    }
  }
}
