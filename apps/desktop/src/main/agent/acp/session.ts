// One project's agent as Google's Antigravity CLI, driven unmodified over ACP
// on the maker's Google sign-in (Q789-Q799, spike 6). Antigravity keeps its
// own tools and its loop (Q792); Spaka serves its own tools over MCP, gives its
// instructions through `systemPrompt.append` (Q794), puts Antigravity's
// questions on its cards (ACP's elicitation), and turns the updates into the
// events the conversation and the live preview already follow (stream.ts).
// The CLI writes each file whole (Q790): the preview shows it as soon as the
// call that writes it is known.
import {
  appendFileSync,
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { z } from "zod";
import type { AgentQuestion, ConversationEvent, QuestionAnswer } from "../../../shared/conversation";
import type { AgentMode, Effort, ProjectInfo } from "../../../shared/ipc";
import { en } from "../../../shared/strings/en";
import { listedAs } from "../../skills/front-matter";
import { type AssembledSkills, readSkill } from "../../skills/skills";
import { outcomeOf } from "../account-trouble";
import { Activities } from "../activity";
import type { InstructionsFamily, SkillListing } from "../instructions";
import { seesMore } from "../linux-sandbox";
import { ASK_TOOL, PLAN_APPROVED, PLAN_REFUSED, PLAN_WRITERS, Waits } from "../questions";
import type { AgentKit, AgentRunner, PlanDecision } from "../runner";
import type { SessionDeps, SessionHandlers } from "../session";
import { GENERATE_IMAGE_TOOL, spakaToolName, spakaTools } from "../spaka-tools";
import type { AgentEvent } from "../stream";
import { readBrainFile } from "./brain-file";
import { type AcpConnection, connect, rpcError } from "./connection";
import { keepImageTool } from "./keep-image";
import { type McpHttp, type McpTool, serveMcp } from "./mcp-http";
import { type AgyCommand, type AgyPlace, ensureHome, NO_SANDBOX, real, sandboxMissing, spawnAgy } from "./spawn";

const hasGenerateImage = (kit: AgentKit) => spakaTools(kit.tools).some((d) => d.name === "generate_image");

export type AcpDeps = {
  /** The CLI to run, before the ACP arguments Spaka adds: Spaka's pinned copy (Q800), downloaded at first use. */
  command(): AgyCommand | Promise<AgyCommand>;
  /** Antigravity's own place in Spaka's data: its settings, its sign-in and its conversations (Q796). */
  home: string;
  kit(project: ProjectInfo): AgentKit;
  instructions(family: InstructionsFamily, skills: SkillListing[], search: boolean, ownImages?: boolean): string;
  skills?: SessionDeps["skills"];
  /** Antigravity's whole process under Spaka's sandbox (Q795): its profile on macOS, its token on Windows. */
  sandbox: boolean;
  /** On Windows, Spaka's sandbox (ADR 0019). */
  place?: AgyPlace;
  /** Folders it may read besides the project, its own place and its install. */
  readable: string[];
  log?: (line: string) => void;
  /** The maker's plan as a session names it ("Google AI Pro"). */
  onPlan?: (plan: string) => void;
  /** The plan's quota is used up (Q801). */
  onQuota?: () => void;
  /** Whether Spaka's place holds a sign-in: with none, the CLI is not started for nothing. */
  signedIn?: () => boolean;
};

export { ACP_ARGS, ACP_ENV } from "./spawn";

const EFFORT: Record<Effort, string> = { low: "low", medium: "medium", high: "high", xhigh: "xhigh", max: "xhigh" };

/** An Antigravity model id: "antigravity/gemini-4-neon". */
export const ANTIGRAVITY = "antigravity";
export const isAntigravity = (model: string) => model.startsWith(`${ANTIGRAVITY}/`);

/** The file, in the project's data, that keeps Antigravity's conversation for the next launch. */
const SAVED = "antigravity-session.json";

type Call = {
  id: string;
  name: string;
  started: boolean;
  shown: boolean;
  hidden: boolean;
  /** Its arguments, gathered from all its updates: one may carry some, another the rest, or none. */
  args: Record<string, unknown>;
  /** Its file and its content as the CLI also gives them, `locations` and a diff, kept for the updates without. */
  locations?: unknown[];
  content?: unknown[];
};

/**
 * A plan's quota used up, in the CLI's own words (its strings: "Quota exhausted",
 * "Quota limit reached"); never a limit of a moment (429, RESOURCE_EXHAUSTED).
 */
const QUOTA = /quota (exhausted|limit reached)/i;

/** Antigravity's own tools whose writes Spaka checks, as Pi's harness does after each call. */
const OWN_CHECKED = new Set(["Write", "Edit", "Bash"]);

/** How many times Spaka's checks send one turn back to work, the plan's rounds aside. */
const SEND_BACKS = 2;

/**
 * Plan mode (Q286, Q290) as Antigravity has it: its own plan mode, which ends
 * its turn with its implementation plan. Spaka's plan instructions, under
 * Antigravity's names: the plan is written for the maker, who reads no code.
 */
export function acpPlanMessage(text: string): string {
  return [
    "[Spaka: plan mode. The maker wants a plan before you build. Write nothing in the project until they approve it.",
    "Read what helps: the project's files, the gallery with find_blocks and find_images. Make no image before they approve. When a choice is the maker's and costly to guess, ask it.",
    "Then write your implementation plan for the maker, who reads no code, in their language: the pages and their sections, each named by what it shows (no addresses, file names, block ids or datasources), the style (colors, fonts, mood), and what you will invent because the maker did not say it.",
    "Once they approve it, you build it.]",
    "",
    text,
  ].join("\n");
}

/** The maker's changes to Antigravity's plan. */
export function acpPlanChanges(words: string, note?: string): string {
  return `The maker wants changes to the plan: ${words}\n\nWrite a new implementation plan for them.${note ? `\n\n${note}` : ""}`;
}

/**
 * The plan Antigravity wrote during this turn, in its own place
 * (`brain/<session>/implementation_plan.md`), its links to files read as
 * their names. An older plan, from a prompt before, is not this one's.
 */
export async function readPlan(
  home: string,
  sessionId: string,
  since: number,
  place?: AgyPlace,
): Promise<string | undefined> {
  const file = join(home, ".gemini", "antigravity-cli", "brain", sessionId, "implementation_plan.md");
  // Read as keep_image reads: no link on its path to a file of the maker's elsewhere.
  const read = await readBrainFile(home, file, 1024 * 1024, place).catch(() => undefined);
  if (!read) return undefined;
  if ("problem" in read || read.mtimeMs < since - 1000) return undefined;
  const text = read.bytes
    .toString("utf8")
    .replace(/\[([^\]]*)\]\(file:\/\/[^)]*\)/g, "$1")
    .trim();
  return text || undefined;
}

/**
 * On Linux, the website's node_modules as it is when the CLI starts. The
 * sandbox keeps that folder read-only, not its path (ADR 0025): made again
 * while the CLI runs, the new one would be writable. It is held open, so that
 * its number is given to no other folder.
 */
class PackagesFolder {
  private readonly path: string;
  private readonly fd: number | undefined;

  constructor(project: string) {
    this.path = join(project, "node_modules");
    try {
      this.fd = openSync(this.path, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
    } catch {
      this.fd = undefined;
    }
  }

  /** Whether what is there now is not that folder. */
  replaced(): boolean {
    const now = lstatSync(this.path, { throwIfNoEntry: false });
    // There was none: only when the CLI runs without the sandbox, which makes it (checks).
    if (this.fd === undefined) return !!now;
    const held = fstatSync(this.fd);
    return !now || now.dev !== held.dev || now.ino !== held.ino;
  }

  close() {
    if (this.fd !== undefined) closeSync(this.fd);
  }
}

/** The calls whose line and preview wait for their file's path: one outside the website is Antigravity's own, not shown. */
const FILE_TOOLS = new Set(["Write", "Edit", "Read"]);

// biome-ignore lint/suspicious/noExplicitAny: ACP messages, read defensively
type Loose = any;

export class AcpSession implements AgentRunner {
  private conn: AcpConnection | undefined;
  private mcp: McpHttp | undefined;
  private sessionId: string | undefined;
  private ready: Promise<void> | undefined;
  private working = false;
  /** Each turn's number: a turn's code that outlived it (Stop, Start over) touches nothing of the next. */
  private turn = 0;
  private stopping = false;
  private turnStart = 0;
  private promptStart = 0;
  private readonly calls = new Map<string, Call>();
  private readonly activities: Activities;
  private readonly waits = new Waits<QuestionAnswer>();
  private mode: AgentMode;
  /** The mode the CLI was last set to, and a mode asked for during a turn, applied from the next message (Q436). */
  private appliedMode: AgentMode | undefined;
  private nextMode: AgentMode | undefined;
  /** Each start of the CLI; closing makes the starts under way give up. */
  private generation = 0;
  private answerNote: string | undefined;
  /** The plans the turn waits on (Q290). */
  private readonly planWaits = new Waits<PlanDecision>();
  private kit: AgentKit | undefined;
  /** What Spaka's checks said of Antigravity's own writes during a prompt, sent back when it ends. */
  private notes: string[] = [];
  /** How many times this turn was sent back to work: Spaka's checks (Q217-Q246), at most SEND_BACKS. */
  private sentBack = 0;
  /** The checks before stopping already sent this turn back: the next ones are its last (`again`). */
  private stopChecked = false;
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

  /** On Linux, the website's node_modules the CLI was started with. */
  private packages: PackagesFolder | undefined;
  /** On Linux, the places emptied for it when it started. */
  private hidden: string[] | undefined;

  private modelId() {
    return this.project.model.slice(ANTIGRAVITY.length + 1);
  }

  start() {
    if (this.ready) return;
    const generation = ++this.generation;
    const ready = this.boot(generation).catch((e) => {
      if (generation === this.generation) {
        this.problems.push(`antigravity: ${(e as Error).message}`);
        this.log(`boot failed: ${(e as Error).message}`);
        this.teardown();
      }
      throw e;
    });
    // Whoever does not wait on it (a start ahead of the first message) is not told it failed.
    ready.catch(() => undefined);
    this.ready = ready;
  }

  private async boot(generation: number) {
    const alive = () => generation === this.generation;
    const gone = () => new Error("Antigravity was closed while it started.");
    const step = async <T>(p: Promise<T>) => {
      const r = await p;
      if (!alive()) throw gone();
      return r;
    };
    // Q795: --dangerously-skip-permissions is only safe inside Spaka's sandbox.
    if (sandboxMissing(this.deps)) throw new Error(NO_SANDBOX);
    // As the CLI says it (1.5.28), so that the account's trouble follows (Q776).
    if (this.deps.signedIn && !this.deps.signedIn()) throw new Error("Authentication required");
    ensureHome(this.deps.home);
    mkdirSync(this.dataDir, { recursive: true });
    const kit = this.deps.kit(this.project);
    this.kit = kit;
    const skills = this.assembleSkills();
    const mcp = await serveMcp(this.mcpTools(kit), (l) => this.log(l));
    if (!alive()) {
      mcp.close();
      throw gone();
    }
    this.mcp = mcp;
    const { cmd, args, readable } = await step(Promise.resolve(this.deps.command()));
    // Before it starts: a project opened meanwhile starts it again, for nothing at worst.
    this.hidden = this.deps.place?.hidden?.();
    const child = await spawnAgy({
      cmd,
      args,
      cwd: this.project.path,
      home: this.deps.home,
      sandbox: this.deps.sandbox,
      place: this.deps.place,
      readable: [...this.deps.readable, ...(readable ?? []), ...(skills ? [skills.dir] : [])],
    });
    if (!alive()) {
      child.kill();
      mcp.close();
      throw gone();
    }
    if (process.platform === "linux") this.packages = new PackagesFolder(this.project.path);
    const conn = connect(child, {
      onUpdate: (p) => this.onUpdate(p),
      onRequest: (m, p) => this.onRequest(m, p),
      log: (l) => this.log(l),
    });
    this.conn = conn;
    void conn.exited.then((code) => {
      this.log(`exited ${code}`);
      if (this.conn !== conn) return;
      if (this.working) this.endTurn(this.stopping ? "stopped" : "failed", en.errors.agentStopped);
      this.teardown();
    });
    await step(
      conn.request("initialize", {
        protocolVersion: 1,
        // Antigravity's own questions reach Spaka's cards, with no time limit (Q795).
        clientCapabilities: { elicitation: { form: {} } },
        clientInfo: { name: "Spaka", version: "1" },
      }),
    );
    const params = {
      cwd: this.project.path,
      mcpServers: [{ type: "http", name: "spaka", url: mcp.url, headers: [] }],
      _meta: {
        antigravity: {
          systemPrompt: {
            append: this.deps.instructions("antigravity", skills?.listing ?? [], true, !hasGenerateImage(kit)),
          },
          // The CLI loads a client's MCP tools on demand since 1.5.26; Spaka's are wanted from the start (Q795).
          forceAllToolsEager: true,
        },
      },
    };
    const saved = this.saved();
    let sessionId: string | undefined;
    if (saved) {
      try {
        this.notePlan(await step(conn.request<Loose>("session/resume", { sessionId: saved, ...params })));
        sessionId = saved;
      } catch (e) {
        if (!alive()) throw e;
        this.log(`session/resume ${saved}: ${(e as Error).message}; a new session`);
      }
    }
    if (!sessionId) {
      // Not signed in, or its sign-in ended ("Authentication required"): the turn fails and the
      // account's trouble says so (Q776); the maker signs in again from Spaka's screens (acp/login.ts),
      // never in the middle of a message.
      const created = await step(conn.request<{ sessionId: string; _meta?: unknown }>("session/new", params));
      sessionId = created.sessionId;
      this.notePlan(created);
      this.save(sessionId);
    }
    this.sessionId = sessionId;
    await step(this.applyModel());
    await step(this.applyMode());
  }

  /** The plan's name a session's answer gives (`_meta.antigravity.tier.name`). */
  private notePlan(answer: Loose) {
    const plan = answer?._meta?.antigravity?.tier?.name;
    if (typeof plan === "string" && plan) this.deps.onPlan?.(plan);
  }

  private saved(): string | undefined {
    try {
      const id = JSON.parse(readFileSync(join(this.dataDir, SAVED), "utf8")).sessionId;
      return typeof id === "string" ? id : undefined;
    } catch {
      return undefined;
    }
  }
  private save(sessionId: string | undefined) {
    const file = join(this.dataDir, SAVED);
    if (sessionId) writeFileSync(file, JSON.stringify({ sessionId }));
    else rmSync(file, { force: true });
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

  /** Plan mode is the CLI's own, which writes nothing of the project; its plan becomes Spaka's card (planned()). */
  private async applyMode() {
    if (!this.conn || !this.sessionId) return;
    const mode = this.mode;
    await this.conn.request("session/set_mode", {
      sessionId: this.sessionId,
      modeId: mode === "plan" ? "plan" : "default",
    });
    this.appliedMode = mode;
  }

  /** Spaka's tools as an MCP server's (Q792). Its questions are Antigravity's own, through the elicitation. */
  private mcpTools(kit: AgentKit): McpTool[] {
    // No generate_image of Spaka's: the CLI's own makes images, and keep_image brings them in (Q798).
    const defs = hasGenerateImage(kit)
      ? spakaTools(kit.tools)
      : [...spakaTools(kit.tools), keepImageTool(this.deps.home, this.project.path, undefined, this.deps.place)];
    return defs.map((def) => ({
      name: def.name,
      description: def.description,
      inputSchema: z.toJSONSchema(z.object(def.shape), { io: "input" }) as object,
      call: async (args, signal) => {
        if (this.mode === "plan" && PLAN_WRITERS.has(spakaToolName(def.name)))
          return { content: [{ type: "text", text: PLAN_REFUSED }], isError: true };
        const content = await def.run(this.parseArgs(def.name, z.object(def.shape), args), signal);
        const note = kit.checks.afterTool(spakaToolName(def.name), args as Record<string, unknown>);
        return { content: note ? [...content, { type: "text", text: note }] : content };
      },
    }));
  }

  /**
   * Gemini through Antigravity sometimes sends an object or a list as its JSON
   * in a string (spike 6): such a field is read as what it holds before the
   * tool's error is given.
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
    const turn = ++this.turn;
    this.stopping = false;
    if (this.nextMode) {
      this.mode = this.nextMode;
      this.nextMode = undefined;
    }
    this.calls.clear();
    this.activities.clear();
    this.notes = [];
    this.sentBack = 0;
    this.stopChecked = false;
    this.turnStart = Date.now();
    this.handlers.onConversation({ type: "turn-start", id: newId(), text, at: Date.now() });
    void this.run(forAgent, turn);
  }

  private async run(text: string, turn: number) {
    const mine = () => this.working && this.turn === turn;
    // Stopped while the CLI was starting or its mode was set: nothing is sent.
    const stopped = () => {
      if (mine() && !this.stopping) return false;
      if (mine()) this.endTurn("stopped");
      return true;
    };
    try {
      if (this.packages?.replaced()) {
        this.log("the website's node_modules was replaced: the CLI starts again");
        this.teardown();
      }
      const hidden = this.ready && this.hidden && this.deps.place?.hidden?.();
      if (hidden && seesMore(this.hidden!, hidden, this.project.path)) {
        this.log("another project was opened, which the CLI would see: it starts again");
        this.teardown();
      }
      this.start();
      await this.ready;
      if (stopped()) return;
      if (this.appliedMode !== this.mode) await this.applyMode();
      if (stopped()) return;
      // One turn of the maker's may be several prompts of the CLI's: its plan settled, Spaka's checks sent back.
      let prompt: string | undefined = this.mode === "plan" ? acpPlanMessage(text) : text;
      let stopReason = "end_turn";
      while (prompt !== undefined) {
        this.emit({ kind: "request-start" });
        this.notes = [];
        this.promptStart = Date.now();
        const result = await this.conn!.request<{ stopReason: string; usage?: unknown }>("session/prompt", {
          sessionId: this.sessionId,
          prompt: [{ type: "text", text: prompt }],
        });
        this.log(`prompt ${result.stopReason} ${Date.now() - this.turnStart} ms ${JSON.stringify(result.usage ?? {})}`);
        stopReason = result.stopReason;
        if (stopReason !== "end_turn") break;
        prompt = await this.next(mine);
        if (stopped()) return;
        if (prompt !== undefined && this.appliedMode !== this.mode) await this.applyMode();
        if (stopped()) return;
      }
      if (!mine()) return;
      this.emit({
        kind: "result",
        subtype: stopReason,
        isError: false,
        text: "",
        durationMs: Date.now() - this.turnStart,
      });
      const done = stopReason !== "cancelled" && !this.stopping;
      if (done) this.handlers.onAccount?.(ANTIGRAVITY, "ok");
      this.endTurn(done ? "done" : "stopped");
    } catch (e) {
      const raw = (e as Error).message;
      // What it says of the account (Q776, Q801), in the maker's words; the CLI's own reason stays in the log.
      let message = raw;
      if ((e as { exited?: boolean }).exited) message = en.errors.agentStopped;
      else if (QUOTA.test(raw)) {
        this.deps.onQuota?.();
        message = en.errors.agyQuota;
      } else {
        const outcome = outcomeOf(raw);
        if (outcome) this.handlers.onAccount?.(ANTIGRAVITY, outcome);
        if (outcome === "denied") message = en.errors.accountNeeded;
        if (outcome === "no-answer") message = en.errors.noAnswer;
      }
      this.problems.push((e as Error).message);
      this.log(`turn failed: ${(e as Error).message}`);
      if (!mine()) return;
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

  /**
   * What the CLI is told next in the same turn, if anything. In plan mode,
   * its plan as Spaka's card, then Build or the maker's changes (Q290). Else
   * what Spaka's checks found: its own writes' notes, then the checks
   * before stopping (Q217-Q246), as Pi's harness sends it back.
   */
  private async next(mine: () => boolean): Promise<string | undefined> {
    if (!mine() || this.stopping) return undefined;
    if (this.mode === "plan") return this.planned();
    // Run at each stop, as Pi's harness does (records named, what it placed forgotten); `again` once they sent it back.
    const first = !this.stopChecked;
    const before = await this.kit?.checks.beforeStop(this.stopChecked);
    if (before) this.stopChecked = true;
    const notes = [...this.notes, ...(before ? [before] : [])];
    // The checks before stopping get their one round even when the writes' notes spent the others.
    const capped = this.sentBack >= SEND_BACKS && !(before && first);
    if (!notes.length || !mine() || capped) return undefined;
    this.sentBack++;
    this.log(`sent back: ${notes.join(" / ").slice(0, 300)}`);
    return notes.join("\n\n");
  }

  /** Antigravity's plan, written this turn in its own place, on Spaka's card; the maker's Build or changes. */
  private async planned(): Promise<string | undefined> {
    const text = this.sessionId
      ? await readPlan(this.deps.home, this.sessionId, this.promptStart, this.deps.place)
      : undefined;
    // No plan: it asked something in words, or answered a question; the turn ends.
    if (!text) return undefined;
    const id = newId();
    this.handlers.onConversation({ type: "plan", card: { id, text, state: "proposed" } });
    const decision = await this.planWaits.wait(id);
    if (!decision) return undefined;
    const note = this.answerNote;
    this.answerNote = undefined;
    if ("changes" in decision) {
      this.handlers.onConversation({ type: "plan-settled", id, state: "replaced", changes: decision.changes });
      return acpPlanChanges(decision.changes, note);
    }
    this.handlers.onConversation({ type: "plan-settled", id, state: "approved" });
    this.mode = "build";
    return PLAN_APPROVED + (note ? `\n\n${note}` : "");
  }

  private onUpdate(params: Loose) {
    const u = params?.update;
    if (!u || params.sessionId !== this.sessionId || !this.working) return;
    switch (u.sessionUpdate) {
      case "agent_message_chunk":
        if (u.content?.type === "text" && u.content.text) {
          this.emit({ kind: "text", text: u.content.text });
          this.handlers.onConversation({ type: "text", text: u.content.text });
        }
        return;
      case "agent_thought_chunk":
        if (u.content?.type === "text" && u.content.text) {
          this.emit({ kind: "thinking", text: u.content.text });
          this.handlers.onConversation({ type: "thinking", text: u.content.text });
        }
        return;
      case "tool_call":
      case "tool_call_update":
        return this.onToolCall(u);
    }
  }

  /** A call of Antigravity's own tools, or of Spaka's through MCP, under the names the app knows. */
  private onToolCall(u: Loose) {
    let call = this.calls.get(u.toolCallId);
    if (!call) {
      const name = canonical(u);
      if (!name) return;
      call = { id: u.toolCallId, name, started: false, shown: false, hidden: false, args: {} };
      this.calls.set(call.id, call);
    }
    const finished = u.status === "completed" || u.status === "failed";
    call.args = { ...call.args, ...argsOf(u) };
    if (Array.isArray(u.locations) && u.locations.length) call.locations = u.locations;
    // Its diffs only: a later text (the CLI's "Created") does not take their place.
    const diffs = Array.isArray(u.content) ? u.content.filter((x: Loose) => x?.type === "diff") : [];
    if (diffs.length) call.content = diffs;
    // This update, with what all the call's updates said so far.
    const whole = { ...u, args: call.args, locations: call.locations, content: call.content };
    const fields = fieldsOf(call.name, whole, this.project.path);
    // A file's call waits for its path: Antigravity's own files (its plan, its MCP schemas, in its own place) are not the website's.
    const path = FILE_TOOLS.has(call.name) ? pathOf(whole) : undefined;
    if (!call.started && !call.hidden && (path !== undefined || !FILE_TOOLS.has(call.name) || finished)) {
      call.hidden = path !== undefined && !this.inside(path);
      this.log(`call +${Date.now() - this.turnStart}ms ${call.name} (${u.title ?? ""})${call.hidden ? " hidden" : ""}`);
      if (!call.hidden) {
        this.emit({ kind: "tool-start", id: call.id, name: call.name });
        call.started = true;
      }
    }
    if (call.hidden || !call.started) {
      if (finished) this.calls.delete(call.id);
      return;
    }
    if (!call.shown) {
      const input = inputOf(whole);
      if (fields) {
        const done = Object.fromEntries(Object.keys(fields).map((k) => [k, true]));
        this.emit({ kind: "tool-input", id: call.id, name: call.name, json: JSON.stringify(fields), fields, done });
      }
      // A file written or edited is shown once what it writes is known (or the call ends).
      const waiting =
        !finished && ((call.name === "Write" && !fields) || (call.name === "Edit" && fields?.old_string === undefined));
      if ((fields || input) && !waiting) {
        this.emit({ kind: "tool-input-end", id: call.id, name: call.name, input: { ...input, ...fields } });
        call.shown = true;
      }
    }
    if (finished) {
      // Spaka's checks of what Antigravity's own tools wrote, sent back when its prompt ends (next()).
      if (u.status !== "failed" && OWN_CHECKED.has(call.name)) {
        const note = this.kit?.checks.afterTool(call.name, { ...inputOf(whole), ...fields });
        if (note) this.notes.push(note);
      }
      this.emit({
        kind: "tool-result",
        id: call.id,
        name: call.name,
        isError: u.status === "failed",
        text: outputOf(u).slice(0, 4000),
      });
      this.calls.delete(call.id);
    }
  }

  private async onRequest(method: string, p: Loose): Promise<unknown> {
    if (method === "elicitation/create") return this.elicit(p);
    if (method === "session/request_permission") {
      // With --dangerously-skip-permissions none should come (Q795). Should one come, a
      // change outside the project is refused, which ends the CLI's turn.
      const opts: { optionId: string; kind: string }[] = p?.options ?? [];
      const paths: string[] = [
        ...(p?.toolCall?.locations ?? []).flatMap((c: { path?: string }) => (c.path ? [c.path] : [])),
        ...(p?.toolCall?.content ?? []).flatMap((c: { path?: string }) => (c.path ? [c.path] : [])),
      ];
      const outside = paths.some((x) => !this.inside(x));
      this.log(`permission asked${outside ? ", outside the project: refused" : ""}: ${p?.toolCall?.title ?? ""}`);
      const pick = outside
        ? opts.find((o) => o.kind.startsWith("reject"))
        : (opts.find((o) => o.kind === "allow_once") ?? opts.find((o) => o.kind.startsWith("allow")));
      return pick
        ? { outcome: { outcome: "selected", optionId: pick.optionId } }
        : { outcome: { outcome: "cancelled" } };
    }
    throw rpcError(-32601, `Not handled: ${method}`);
  }

  private abs(p: string) {
    return isAbsolute(p) ? p : resolve(this.project.path, p);
  }
  /** Within the project, compared as real paths: the CLI names /var/folders as /private/var/folders. */
  private inside(p: string) {
    const rel = relative(real(this.project.path), real(this.abs(p)));
    return !rel.startsWith("..") && !isAbsolute(rel);
  }

  /**
   * Antigravity's question as ACP's form elicitation (Q795): each question a
   * field qN whose choices are a oneOf (an array's items for several answers),
   * with qN_other for the maker's own words. Shown as Spaka's card, with no
   * time limit; skipped, it is declined; left at the end of a turn, cancelled.
   */
  private async elicit(p: Loose): Promise<unknown> {
    if (!this.working) return { action: "cancel" };
    const props: Record<string, Loose> = p?.requestedSchema?.properties ?? {};
    const keys = Object.keys(props).filter((k) => !k.endsWith("_other"));
    const texts = questionTexts(String(p?.message ?? ""), props, keys);
    const questions: AgentQuestion[] = keys.map((k, i) => ({
      question: texts[i] as string,
      // The elicitation has no short label: the card numbers its questions instead.
      header: "",
      options: choicesOf(props[k]).map((c) => ({ label: c.title, description: "" })),
      multiSelect: props[k]?.type === "array",
    }));
    const id = newId();
    this.handlers.onConversation({ type: "question", card: { id, questions, state: "waiting" } });
    const answer = await this.waits.wait(id);
    if (!answer) return { action: "cancel" };
    this.handlers.onConversation({
      type: "question-settled",
      id,
      state: answer.kind === "skipped" ? "skipped" : "answered",
      answer,
    });
    const note = this.answerNote;
    this.answerNote = undefined;
    return elicitationAnswer(props, keys, questions, answer, note);
  }

  async stop() {
    if (!this.working) return;
    this.stopping = true;
    this.waits.cancelAll();
    this.planWaits.cancelAll();
    this.mcp?.abortAll();
    if (this.sessionId && this.conn) this.conn.notify("session/cancel", { sessionId: this.sessionId });
    // Still starting: the start is given up.
    else this.close();
  }

  answer(cardId: string, answer: QuestionAnswer, note?: string) {
    if (!this.waits.has(cardId)) return;
    this.answerNote = note;
    this.waits.settle(cardId, answer);
  }

  /** Build or the maker's changes, for the plan card the turn waits on (planned()). */
  settlePlan(cardId: string, decision: PlanDecision, note?: string) {
    if (!this.planWaits.has(cardId)) return;
    this.answerNote = note;
    this.planWaits.settle(cardId, decision);
  }

  // While the CLI starts, its start applies the model it reads then.
  async setModel(model: string) {
    this.project = { ...this.project, model };
    await this.applyModel();
  }

  async setEffort(effort: Effort) {
    this.project = { ...this.project, effort };
    await this.applyModel();
  }

  async setMode(mode: AgentMode) {
    // During a turn, from the next message (Q436), as Spaka's other agents do.
    if (this.working) {
      // Chosen back to the mode it runs in: nothing left for the next message (as Pi's harness).
      this.nextMode = mode === this.mode ? undefined : mode;
      return;
    }
    this.mode = mode;
    this.nextMode = undefined;
    await this.applyMode();
  }

  startOver() {
    this.forget();
    this.handlers.onConversation({ type: "notice", id: newId(), text: en.conversation.startOverDone, at: Date.now() });
  }

  forget() {
    this.close();
    this.save(undefined);
  }

  update(project: ProjectInfo) {
    this.project = project;
  }

  close() {
    this.waits.cancelAll();
    if (this.working) this.endTurn("stopped");
    this.teardown();
  }

  /** Ends the CLI and its MCP server, and gives up any start under way; the turn is the caller's to end. */
  private teardown() {
    this.generation++;
    this.waits.cancelAll();
    this.planWaits.cancelAll();
    this.packages?.close();
    this.packages = undefined;
    const conn = this.conn;
    this.conn = undefined;
    conn?.close();
    this.mcp?.close();
    this.mcp = undefined;
    this.sessionId = undefined;
    this.appliedMode = undefined;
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
    // A card left open when its turn ends is answered "cancel".
    this.waits.cancelAll();
    this.planWaits.cancelAll();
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
      listing.push({ name: skill, description: listedAs(read), file: join(folder, "SKILL.md") });
    }
    return { dir: assembled.dir, listing };
  }
}

/** A call's arguments: the CLI sends them as `args` (and `rawInput`). */
const argsOf = (u: Loose): Record<string, Loose> => u?.args ?? u?.rawInput ?? {};

/** The CLI's own tools, by the name it gives each call, under the names Spaka's conversation and preview know. */
const OWN_TOOLS: Record<string, string> = {
  write_file: "Write",
  edit_file: "Edit",
  read_file: "Read",
  view_file: "Read",
  run_command: "Bash",
  grep_search: "Grep",
  find_by_name: "Glob",
  list_dir: "LS",
  search_web: "WebSearch",
  read_url_content: "WebFetch",
  ask_question: ASK_TOOL,
  // Its own image tool (Q798), shown as Spaka's image generation.
  generate_image: GENERATE_IMAGE_TOOL,
};

/** The app's name for a call: Spaka's own through MCP, the CLI's own as Write, Edit, Read, Bash…, or as it says. */
export function canonical(u: Loose): string | undefined {
  const args = argsOf(u);
  if (u?.name === "call_mcp_tool" && typeof args.ToolName === "string")
    return args.ServerName === "spaka" ? spakaToolName(args.ToolName) : args.ToolName;
  // A tool of an MCP server called by its own name, as the CLI shows it: "MCP Tool <name>".
  const mcp = /^MCP Tool\s+([A-Za-z_]+)$/.exec(String(u?.title ?? "").trim());
  if (mcp?.[1]) return spakaToolName(mcp[1]);
  if (typeof u?.name === "string" && OWN_TOOLS[u.name]) return OWN_TOOLS[u.name];
  // The CLI's own image tool comes with no name over ACP: its title says it, "Running generate_image".
  // Its other tools keep their kind's name, which the preview and the activity know them by.
  if (/^(?:Run|Running)\s+generate_image$/.test(String(u?.title ?? "").trim())) return GENERATE_IMAGE_TOOL;
  switch (u?.kind) {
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
  const name = String(u?.name ?? u?.title ?? "")
    .replace(/^(Run|Running)\s+/, "")
    .trim();
  return name || undefined;
}

/** What the preview and the activity line need of a call: the file and its whole content, an edit, or the command. */
/** The file a call names, as the CLI gives it. */
function pathOf(u: Loose): string | undefined {
  const args = argsOf(u);
  const diff = (u?.content ?? []).find((x: Loose) => x?.type === "diff" && typeof x.path === "string");
  const path = args.Path ?? args.AbsolutePath ?? u?.locations?.[0]?.path ?? diff?.path;
  return typeof path === "string" ? path : undefined;
}

export function fieldsOf(name: string, u: Loose, root: string): Record<string, string> | undefined {
  const args = argsOf(u);
  // The project's paths as Spaka's preview and checks name them, with "/" on Windows too.
  const rel = (p: string) =>
    relative(real(root), real(isAbsolute(p) ? p : resolve(root, p)))
      .split(sep)
      .join("/");
  const diff = (u?.content ?? []).find((x: Loose) => x?.type === "diff" && typeof x.newText === "string");
  const path = args.Path ?? args.AbsolutePath ?? u?.locations?.[0]?.path ?? diff?.path;
  if (name === "Write") {
    const file = path;
    const content = typeof args.Content === "string" ? args.Content : diff?.newText;
    if (!file || typeof content !== "string") return undefined;
    return { file_path: rel(file), content };
  }
  if (name === "Edit") {
    if (!path) return undefined;
    if (typeof args.Target === "string" && typeof args.Replacement === "string")
      return { file_path: rel(path), old_string: args.Target, new_string: args.Replacement };
    // A diff of the CLI's says the same.
    if (diff && typeof diff.oldText === "string")
      return { file_path: rel(path), old_string: diff.oldText, new_string: diff.newText };
    return { file_path: rel(path) };
  }
  if (name === "Read") return path ? { file_path: rel(path) } : undefined;
  if (name === GENERATE_IMAGE_TOOL) {
    const prompt = args.Prompt ?? args.prompt;
    if (typeof prompt !== "string") return undefined;
    const imageName = args.ImageName ?? args.image_name;
    const aspect = args.AspectRatio ?? args.aspect_ratio;
    return {
      prompt,
      ...(typeof imageName === "string" ? { name: imageName } : {}),
      ...(typeof aspect === "string" ? { aspect } : {}),
    };
  }
  if (name === "Bash") {
    const command = args.CommandLine ?? args.command;
    return typeof command === "string" ? { command } : undefined;
  }
  return undefined;
}

/** A call's input for the conversation: an MCP tool's own arguments, or the CLI's. */
function inputOf(u: Loose): Record<string, unknown> | undefined {
  const args = argsOf(u);
  if (u?.name === "call_mcp_tool") return typeof args.Arguments === "object" ? args.Arguments : undefined;
  return Object.keys(args).length ? args : undefined;
}

/** A finished call's output, as text: the CLI's `rawOutput` (a string, or its `output`), or its content. */
export function outputOf(u: Loose): string {
  const out = u?.rawOutput;
  if (typeof out === "string") return out;
  if (typeof out?.output === "string") return out.output;
  const texts = (u?.content ?? [])
    .map((c: Loose) => (c?.type === "content" && c.content?.type === "text" ? c.content.text : undefined))
    .filter((t: unknown): t is string => typeof t === "string");
  return texts.join("\n");
}

/** A question field's choices: its oneOf, an array's items' oneOf, or an enum. */
function choicesOf(s: Loose): { const: string; title: string }[] {
  const list = s?.oneOf ?? s?.items?.oneOf ?? (s?.enum ?? s?.items?.enum ?? []).map((e: string) => ({ const: e }));
  return list.map((o: Loose) => ({ const: String(o.const), title: String(o.title ?? o.const) }));
}

/** A choice's title and the maker's words compared as a person reads them: case and spaces aside. */
const same = (a: string, b: string) => {
  const norm = (x: string) => x.trim().replace(/\s+/g, " ").toLowerCase();
  return norm(a) !== "" && norm(a) === norm(b);
};

/** The one choice the maker's words name: its exact title first (a click), else the title read as a person reads it. */
function match<C extends { title: string }>(choices: C[], words: string): C | undefined {
  return choices.find((c) => c.title === words) ?? choices.find((c) => same(c.title, words));
}

/**
 * Each field's question on the card: its title, or the elicitation's message.
 * The card and its answers are keyed by these words, so a text met twice gets
 * a number.
 */
export function questionTexts(message: string, props: Record<string, Loose>, keys: string[]): string[] {
  const used = new Set<string>();
  return keys.map((k) => {
    const base = String(props[k]?.title || message || "Question");
    let text = base;
    for (let n = 2; used.has(text); n++) text = `${base} (${n})`;
    used.add(text);
    return text;
  });
}

/**
 * The maker's answer to a card, as the elicitation's content. A question
 * skipped among others gets no field, never a choice made for the maker. The
 * maker's own words go to the question's `qN_other`, or to the question itself
 * when it is free text (a list when it is a list). What the maker changed by
 * hand while the card waited (Q294) goes only to the `qN_other` of a question
 * they answered, never into an answer. When any of their words has nowhere to
 * go, the whole card declines rather than lose them.
 */
export function elicitationAnswer(
  props: Record<string, Loose>,
  keys: string[],
  questions: AgentQuestion[],
  answer: QuestionAnswer,
  note?: string,
): { action: "accept" | "decline"; content?: Record<string, unknown> } {
  if (answer.kind !== "choices" && answer.kind !== "words") return { action: "decline" };
  const content: Record<string, unknown> = {};
  const list = (k: string) => props[k]?.type === "array";
  const answered: string[] = [];
  let lost = false;
  const ownWords = (k: string, text: string) => {
    if (props[`${k}_other`]) content[`${k}_other`] = text;
    else if (!choicesOf(props[k]).length) content[k] = list(k) ? [text] : text;
    else lost = true;
  };
  if (answer.kind === "words") {
    const k = keys[0];
    if (k) {
      // Words that are one of the choices pick it.
      const choice = match(choicesOf(props[k]), answer.text);
      if (choice) content[k] = list(k) ? [choice.const] : choice.const;
      else ownWords(k, answer.text);
      answered.push(k);
    }
  } else {
    keys.forEach((k, i) => {
      const picked = answer.answers[questions[i]?.question ?? ""];
      if (picked === undefined) return;
      answered.push(k);
      const labels = Array.isArray(picked) ? picked : [picked];
      const choices = choicesOf(props[k]);
      const known = labels.flatMap((l) => {
        const c = match(choices, l);
        return c ? [c.const] : [];
      });
      const own = labels.filter((l) => !match(choices, l));
      if (choices.length && list(k)) content[k] = known;
      else if (known[0] !== undefined) content[k] = known[0];
      if (own.length) ownWords(k, own.join(", "));
    });
  }
  if (lost || !Object.keys(content).length) return { action: "decline" };
  const other = answered.map((k) => `${k}_other`).find((k) => props[k]);
  if (note && other) content[other] = content[other] ? `${content[other]}\n\n${note}` : note;
  return { action: "accept", content };
}

let counter = 0;
function newId() {
  return `${Date.now().toString(36)}-a${(counter++).toString(36)}`;
}
