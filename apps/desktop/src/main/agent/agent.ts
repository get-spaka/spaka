// The app's side of the agent: one session per open project, on Claude or in
// Spaka's own harness after the project's model (ADR 0012), the
// conversations as shown (kept in the app's data, ADR 0001), the sign-ins and
// the models on offer.
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ModelInfo } from "@anthropic-ai/claude-agent-sdk";
import {
  type AgentQuestion,
  applyEvent,
  type ConversationEvent,
  type ConversationItem,
  type HeldConversation,
  type NoticeAction,
  type PageChoice,
  type QuestionAnswer,
  waitingFor,
} from "../../shared/conversation";
import {
  type AgentAccount,
  type AgentMode,
  type AgentStatus,
  accountOf,
  type Effort,
  type KeyAccount,
  type ModelChoice,
  orderedAccounts,
  type ProjectInfo,
  type SignInMethod,
} from "../../shared/ipc";
import { en } from "../../shared/strings/en";
import { errorText, log } from "../log";
import { replaceFile } from "../replace-file";
import {
  AccountTroubles,
  CHECKED_ACCOUNTS,
  type CheckedAccount,
  type CheckUrls,
  checkKey,
  type TurnOutcome,
  troubleOf,
} from "./account-trouble";
import type { AgyAccount } from "./acp/account";
import { agyChoices } from "./acp/models";
import { type AcpDeps, AcpSession, isAntigravity } from "./acp/session";
import { AGY_VERSION } from "./antigravity-cli";
import type { AgentAuth, AuthState } from "./auth";
import { CLAUDE_MODELS, claudeChoices } from "./claude-models";
import { handoverNote } from "./handover";
import { NAMING_INSTRUCTIONS, nameFromReply } from "./naming";
import type { PiAccounts } from "./pi/accounts";
import { lightestThinking, PI_MODELS, parseModelId, piEfforts, piModel, piModelId } from "./pi/models";
import type { PiReplay } from "./pi/replay";
import { type PiDeps, PiSession } from "./pi/session";
import { Waits } from "./questions";
import type { AgentRunner, PlanDecision } from "./runner";
import { AgentSession, type SessionDeps, type SessionHandlers, userMessage } from "./session";
import type { AgentEvent } from "./stream";

export type AgentOptions = {
  auth: AgentAuth;
  /** The session's dependencies; `env` is filled in from the sign-in. */
  session: Omit<SessionDeps, "env">;
  /** Spaka's own harness: its accounts, and what its sessions need besides them. */
  pi?: {
    accounts: PiAccounts;
    deps: Omit<PiDeps, "models" | "apiKey">;
    /** Recorded replies played back in place of the providers (pi/replay.ts). */
    replay?: PiReplay;
  };
  /** Google's Antigravity CLI over ACP, on the maker's Google sign-in (Q789-Q799). */
  acp?: AcpDeps;
  /** Antigravity's account: connected, its plan, its quota (Q796-Q801). */
  agy?: AgyAccount;
  /** The maker's order of the accounts, for a new website (Q802). */
  accountOrder?: () => readonly AgentAccount[];
  /** Where the models Claude offers are kept between launches. */
  modelsFile?: string;
  dataFor: (projectId: string) => string;
  /** `seq` numbers the event among the project's, from 1 at each launch. */
  emitConversation: (projectId: string, event: ConversationEvent, seq: number) => void;
  emitStatus: (status: AgentStatus) => void;
  /** Claude was signed in to, or given a key: not a sign-in found already made at launch. */
  onClaudeSignedIn?: (at: number) => void;
  /** Where the OpenAI and Gemini keys are checked (Q776); false checks none, as the checks do by default. */
  checkUrls?: CheckUrls | false;
  onAgentEvent?: (projectId: string, event: AgentEvent) => void;
  /**
   * How a new website is named (Q407): by default, a request of its own to the
   * model; the checks give a reply here, or none while the agent is replayed.
   */
  nameWith?: (model: string, description: string) => Promise<string | undefined>;
};

/** How long a website's name may take before the one from the first sentence is kept. */
const NAMING_TIMEOUT = 30_000;

/** How long a quota used up with no return time known blocks Antigravity's account (Q801). */
const QUOTA_UNKNOWN_MS = 10 * 60_000;

/** The troubles in the status only when there are some. */
function withTrouble(trouble: AgentStatus["trouble"]) {
  return trouble ? { trouble } : {};
}

export class Agent {
  private readonly sessions = new Map<string, AgentRunner>();
  /** What a new agent is told at its first message, after a switch between Claude and the harness (Q274). */
  private readonly handovers = new Map<string, string>();
  private readonly logs = new Map<string, ConversationItem[]>();
  /** The number of each project's last event (HeldConversation). */
  private readonly seqs = new Map<string, number>();
  private current: ProjectInfo | undefined;
  private authState: AuthState | undefined;
  /** When a sign-in was made, or a key given, that the binary has not confirmed yet. */
  private signInMadeAt: number | undefined;
  /** The binary's last answer was "signed out"; a check it left unanswered changes nothing here. */
  private signedOut = false;
  /** What went wrong with the accounts (Q776). */
  private quotaTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly troubles = new AccountTroubles(() => this.o.emitStatus(this.status()));
  /** ChatGPT's sign-in was under way at the last change of the accounts. */
  private chatgptSigningIn = false;
  /** The models Claude offers, as the binary last listed them. */
  private claudeModels: ModelChoice[] = [];
  /**
   * The cards of Spaka's own a turn waits on, whichever agent shows them, and
   * each project's: the pages of an adaptation (Q302), a package in the grey zone (Q536).
   */
  private readonly spakaWaits = new Waits<{ answer: QuestionAnswer; note?: string }>();
  private readonly spakaCards = new Map<string, Set<string>>();

  constructor(private readonly o: AgentOptions) {
    try {
      // What the binary offered last time, of the models listed now (Q398).
      if (o.modelsFile)
        this.claudeModels = (JSON.parse(readFileSync(o.modelsFile, "utf8")) as ModelChoice[]).flatMap((m) => {
          const listed = CLAUDE_MODELS.find((l) => l.id === m.id);
          return listed ? [{ ...m, name: listed.name }] : [];
        });
    } catch {}
    // A quota used up when Spaka quit stays so until its time (Q801); one past is forgotten.
    const until = o.agy?.status().quotaUntil;
    if (until && until > Date.now()) {
      this.troubles.set("antigravity", "quota");
      this.armQuota();
    } else o.agy?.clearQuota();
  }

  /** Antigravity's quota used up (Q801): its trouble, and when it comes back, asked of `agy usage --json`. */
  private agyQuota() {
    const agy = this.o.agy;
    if (!agy) return;
    this.troubles.set("antigravity", "quota");
    clearTimeout(this.quotaTimer);
    void agy
      .quotaUsedUp()
      .then((usedUp) => {
        // Cleared meanwhile (a turn done): the time it gave is not kept, nor brought back at the next launch.
        if (this.troubles.get("antigravity") !== "quota") return agy.clearQuota();
        // A limit of a moment, with every limit of the plan left: nothing to wait for.
        if (!usedUp) this.clearAgyQuota();
        else this.armQuota();
      })
      .catch((e) => {
        log("agent", "antigravity usage failed", { error: errorText(e) });
        if (this.troubles.get("antigravity") === "quota") this.armQuota();
      });
  }

  /** The quota's trouble goes at its time; with no time known, after a while, so that the next message tells. */
  private armQuota() {
    clearTimeout(this.quotaTimer);
    const until = this.o.agy?.status().quotaUntil;
    const wait = until ? until - Date.now() : QUOTA_UNKNOWN_MS;
    this.quotaTimer = setTimeout(() => this.clearAgyQuota(), Math.min(Math.max(0, wait), 2 ** 31 - 1));
    this.quotaTimer.unref?.();
  }

  private clearAgyQuota() {
    clearTimeout(this.quotaTimer);
    this.quotaTimer = undefined;
    this.o.agy?.clearQuota();
    if (this.troubles.get("antigravity") === "quota") this.troubles.set("antigravity", undefined);
  }

  /** The project shown; its agent starts now so that the first message does not wait. */
  open(project: ProjectInfo | undefined) {
    this.current = project;
    for (const [id, session] of this.sessions)
      if (id !== project?.id && !session.busy) {
        session.close();
        this.sessions.delete(id);
      }
    if (project) {
      const session = this.session(project);
      session.update(project);
      session.start();
      if (!this.modelsLoaded && session instanceof AgentSession) void this.loadModels(session);
    }
  }

  conversation(projectId: string): ConversationItem[] {
    let items = this.logs.get(projectId);
    if (!items) {
      items = readLog(this.logFile(projectId));
      this.logs.set(projectId, items);
    }
    return items;
  }

  /** The conversation with the number of the last event it holds, which the events after it go on from. */
  held(projectId: string): HeldConversation {
    return { projectId, items: this.conversation(projectId), seq: this.seqs.get(projectId) ?? 0 };
  }

  send(project: ProjectInfo, text: string, forAgent = text) {
    const handover = this.handovers.get(project.id);
    this.session(project).send(text, handover ? `${handover}\n\n${forAgent}` : forAgent);
    this.handovers.delete(project.id);
  }

  /** A name for a new website from the maker's description, by `model` (Q407); none if the request fails. */
  async nameWebsite(model: string, description: string): Promise<string | undefined> {
    const signal = AbortSignal.timeout(NAMING_TIMEOUT);
    try {
      if (this.o.nameWith) return nameFromReply(await this.o.nameWith(model, description));
      // Q799: Antigravity's models name websites through its CLI.
      if (accountOf(model) === "antigravity") {
        // Its quota used up: no name to ask for (Q801).
        if (!this.o.agy || this.troubles.get("antigravity") === "quota") return undefined;
        const reply = await this.o.agy.name(
          model.slice("antigravity/".length),
          NAMING_INSTRUCTIONS,
          description,
          NAMING_TIMEOUT,
        );
        return nameFromReply(reply);
      }
      const { account, model: id } = parseModelId(model);
      if (account === "claude") {
        const abortController = new AbortController();
        signal.addEventListener("abort", () => abortController.abort());
        const q = this.o.session.query({
          prompt: (async function* () {
            yield userMessage(description);
          })(),
          options: {
            pathToClaudeCodeExecutable: this.o.session.binary,
            env: this.o.auth.env(),
            cwd: tmpdir(),
            model,
            systemPrompt: NAMING_INSTRUCTIONS,
            tools: [],
            settingSources: [],
            maxTurns: 1,
            persistSession: false,
            abortController,
          },
        });
        for await (const m of q as AsyncIterable<{ type: string; subtype?: string; result?: string }>)
          if (m.type === "result") return m.subtype === "success" ? nameFromReply(m.result) : undefined;
        return undefined;
      }
      const pi = this.o.pi;
      const piM = piModel(account, id);
      if (!pi || !piM) return undefined;
      const level = lightestThinking(piM);
      const reply = await pi.accounts.models.completeSimple(
        piM,
        {
          systemPrompt: NAMING_INSTRUCTIONS,
          messages: [{ role: "user", content: description, timestamp: Date.now() }],
        },
        {
          apiKey: await pi.accounts.apiKey(account),
          identity: pi.deps.identity,
          signal,
          ...(level !== "off" ? { reasoning: level } : {}),
        },
      );
      if (reply.stopReason === "error" || reply.stopReason === "aborted") return undefined;
      return nameFromReply(reply.content.flatMap((c) => (c.type === "text" ? [c.text] : [])).join(""));
    } catch {
      return undefined;
    }
  }

  /** A line in the conversation from Spaka itself, with a button that sends a message to the agent (Q538). */
  notice(projectId: string, text: string, action?: NoticeAction) {
    this.record(projectId, {
      type: "notice",
      id: `${Date.now().toString(36)}-n${Math.random().toString(36).slice(2, 6)}`,
      text,
      at: Date.now(),
      ...(action ? { action } : {}),
    });
  }

  /** Skills or connectors may have changed: an idle agent starts again with them, a working one at its next message. */
  refreshExtensions() {
    for (const session of this.sessions.values()) session.refreshExtensions();
  }

  /** The open project's connectors as its agent's kit sees them. */
  async connectorStatus(projectId: string) {
    return (await this.sessions.get(projectId)?.connectorStatus()) ?? [];
  }

  /** Starts signing in to a connector of the open project; the address to open in the browser, if any. */
  async signInConnector(projectId: string, name: string) {
    const session = this.sessions.get(projectId);
    if (!session) throw new Error(en.connectors.signInNotReady);
    return session.signInConnector(name);
  }

  isWorking(projectId: string) {
    return !!this.sessions.get(projectId)?.busy;
  }

  /** What a project's agent waits for: a card of questions or a plan (Q283, Q286). */
  waitingFor(projectId: string) {
    return this.isWorking(projectId) ? waitingFor(this.conversation(projectId)) : undefined;
  }

  /** The websites whose agent waits for the maker (Q292). */
  waiting(): string[] {
    return [...this.sessions.keys()].filter((id) => this.waitingFor(id));
  }

  /**
   * Shows the card of pages of a template's adaptation in the turn under way
   * and waits for the maker's answer, or for the turn to end (Q302).
   */
  askPages(
    projectId: string,
    pages: PageChoice[],
    signal?: AbortSignal,
  ): Promise<{ answer: QuestionAnswer; note?: string } | undefined> {
    return this.askCard(projectId, "p", (id) => ({ type: "pages", card: { id, pages, state: "waiting" } }), signal);
  }

  /** Shows questions of Spaka's own in the turn under way, as the agent's are shown, and waits for the answer (Q536). */
  askQuestions(
    projectId: string,
    questions: AgentQuestion[],
    signal?: AbortSignal,
  ): Promise<{ answer: QuestionAnswer; note?: string } | undefined> {
    return this.askCard(
      projectId,
      "q",
      (id) => ({ type: "question", card: { id, questions, state: "waiting" } }),
      signal,
    );
  }

  private async askCard(
    projectId: string,
    kind: string,
    event: (id: string) => ConversationEvent,
    signal?: AbortSignal,
  ): Promise<{ answer: QuestionAnswer; note?: string } | undefined> {
    const id = `${Date.now().toString(36)}-${kind}${Math.random().toString(36).slice(2, 6)}`;
    const cards = this.spakaCards.get(projectId) ?? new Set<string>();
    cards.add(id);
    this.spakaCards.set(projectId, cards);
    this.record(projectId, event(id));
    const got = await this.spakaWaits.wait(id, signal);
    cards.delete(id);
    if (got)
      this.record(projectId, {
        type: "question-settled",
        id,
        state: got.answer.kind === "skipped" ? "skipped" : "answered",
        answer: got.answer,
      });
    return got;
  }

  /** Shows the card of a secret for the agent (Q559) and waits for the maker: given, or skipped. */
  askSecret(
    projectId: string,
    secret: { name: string; purpose: string; where?: string },
    signal?: AbortSignal,
  ): Promise<{ answer: QuestionAnswer; note?: string } | undefined> {
    return this.askCard(
      projectId,
      "s",
      (id) => ({ type: "secret", card: { id, ...secret, state: "waiting" } }),
      signal,
    );
  }

  /** Spaka's cards of a project no longer wait: its turn ended or stopped. */
  private endCards(projectId: string) {
    for (const id of this.spakaCards.get(projectId) ?? []) this.spakaWaits.settle(id, undefined);
  }

  /** The maker's answer to a card of questions or of pages; `note` says what they changed by hand meanwhile (Q294). */
  answer(projectId: string, cardId: string, answer: QuestionAnswer, note?: string) {
    if (this.spakaWaits.settle(cardId, { answer, ...(note ? { note } : {}) })) return;
    this.sessions.get(projectId)?.answer(cardId, answer, note);
  }

  /** Build, or the maker's changes to the plan the agent waits on (Q290). */
  settlePlan(projectId: string, cardId: string, decision: PlanDecision, note?: string) {
    this.sessions.get(projectId)?.settlePlan(cardId, decision, note);
  }

  async stop(projectId: string) {
    this.endCards(projectId);
    await this.sessions.get(projectId)?.stop();
  }

  startOver(project: ProjectInfo) {
    this.session(project).startOver();
  }

  /**
   * A model of the same layer is switched to in the same conversation; one of
   * the other layer starts with a fresh memory, told what was said so far (Q274).
   */
  async setModel(project: ProjectInfo, model: string) {
    const session = this.sessions.get(project.id);
    const layer = (m: string) => (isAntigravity(m) ? "acp" : accountOf(m) === "claude" ? "claude" : "pi");
    const before =
      session instanceof AcpSession ? "acp" : session instanceof PiSession ? "pi" : session ? "claude" : undefined;
    if (!session || before === layer(model)) return void (await session?.setModel(model));
    if (session.busy) await session.stop();
    session.close();
    this.sessions.delete(project.id);
    const next = this.session({ ...project, model });
    next.forget();
    const note = handoverNote(this.conversation(project.id));
    if (note) this.handovers.set(project.id, note);
    if (project.id === this.current?.id) next.start();
  }

  async setEffort(project: ProjectInfo, effort: Effort) {
    await this.sessions.get(project.id)?.setEffort(effort);
  }

  /** The Build / Plan selector (Q286, Q296), for the next message. */
  async setMode(project: ProjectInfo, mode: AgentMode) {
    const session = this.sessions.get(project.id);
    session?.update(project);
    await session?.setMode(mode);
  }

  status(): AgentStatus {
    const auth = this.o.auth;
    const connected = this.o.pi?.accounts.connected() ?? [];
    const chatgpt = this.o.pi?.accounts.chatgptState();
    const vertexGcloud = this.o.pi?.accounts.vertexGcloud();
    const agy = this.o.agy;
    const agyConnected = !!agy?.connected();
    const connectedTo = (a: AgentAccount) =>
      a === "claude" ? this.authState?.loggedIn !== false : a === "antigravity" ? agyConnected : connected.includes(a);
    // The models in the maker's order of the accounts (Q802): a new website takes the first connected.
    const order = orderedAccounts(this.o.accountOrder?.() ?? []);
    const models = [
      ...(this.authState?.loggedIn !== false ? this.claudeModels : []),
      ...piChoices(connected),
      ...(agyConnected ? agyChoices() : []),
    ].sort((a, b) => order.indexOf(a.account) - order.indexOf(b.account));
    return {
      auth: auth.signingIn
        ? "signing-in"
        : !this.authState
          ? "unknown"
          : this.authState.loggedIn
            ? "signed-in"
            : "signed-out",
      method: this.authState?.loggedIn ? this.authState.method : undefined,
      hasApiKey: auth.hasApiKey,
      signInUrl: auth.signInUrl,
      signInFailed: auth.signInFailed || undefined,
      accounts: {
        chatgpt: connected.includes("chatgpt"),
        antigravity: agyConnected,
        openai: connected.includes("openai"),
        gemini: connected.includes("gemini"),
        vertex: connected.includes("vertex"),
        openrouter: connected.includes("openrouter"),
        mistral: connected.includes("mistral"),
      },
      ...(vertexGcloud ? { vertexGcloud: { project: vertexGcloud.project, signedIn: vertexGcloud.signedIn } } : {}),
      chatgpt: { signingIn: !!chatgpt?.signingIn, ...(chatgpt?.failed ? { failed: chatgpt.failed } : {}) },
      antigravity: agy?.status() ?? { available: false, signingIn: false, version: AGY_VERSION },
      models,
      ...withTrouble(this.troubles.of(connectedTo)),
    };
  }

  /**
   * Checks the accounts again (Q776): the troubles of no answer are forgotten,
   * the OpenAI, Gemini, OpenRouter and Mistral keys tried, and Claude's sign-in asked for unless
   * the agent is played back.
   */
  async checkAccounts({ signIn = true } = {}) {
    this.troubles.forgetUnreachable();
    // A quota whose return time is unknown may be back: the next message tells.
    const agy = this.o.agy;
    if (this.troubles.get("antigravity") === "quota" && agy && !agy.asking && !agy.status().quotaUntil)
      this.clearAgyQuota();
    // gcloud's sign-in, made again in a terminal, is tried by the next message.
    if (this.troubles.get("vertex") === "ended" && this.o.pi?.accounts.vertexGcloud()?.signedIn)
      this.troubles.set("vertex", undefined);
    await Promise.all([signIn && this.checkSignIn(), ...CHECKED_ACCOUNTS.map((a) => this.checkKey(a))]);
    return this.status();
  }

  private async checkKey(account: CheckedAccount) {
    const key = this.o.pi?.accounts.apiKey(account);
    if (!key || this.o.checkUrls === false) return;
    const trouble = await checkKey(account, key, this.o.checkUrls);
    // The key may have changed meanwhile.
    if (this.o.pi?.accounts.apiKey(account) === key) this.troubles.set(account, trouble);
  }

  /** Spaka's own harness's accounts changed: a ChatGPT sign-in that finished clears its trouble. */
  piAccountsChanged() {
    const chatgpt = this.o.pi?.accounts.chatgptState();
    if (this.chatgptSigningIn && !chatgpt?.signingIn && !chatgpt?.failed) this.troubles.set("chatgpt", undefined);
    this.chatgptSigningIn = !!chatgpt?.signingIn;
  }

  /** How a turn ended for its account (Q776). */
  private turnAccount(account: AgentAccount, outcome: TurnOutcome) {
    const onKey =
      account === "claude"
        ? this.o.auth.hasApiKey
        : account !== "chatgpt" &&
          account !== "antigravity" &&
          (account !== "vertex" || !!this.o.pi?.accounts.hasVertexKey());
    // A turn done on Antigravity: its quota is back.
    if (account === "antigravity" && outcome === "ok") this.clearAgyQuota();
    this.troubles.set(account, troubleOf(outcome, onKey));
  }

  /** A key for Spaka's own harness (OpenAI, Gemini, Vertex AI, OpenRouter, Mistral); null removes it. A new key is tried at once (Q776). */
  setKey(account: KeyAccount, key: string | null) {
    this.o.pi?.accounts.setKey(account, key);
    this.troubles.set(account, undefined);
    if (key && account !== "vertex") void this.checkKey(account);
  }

  /** Vertex AI on gcloud's sign-in, for a project; null stops using it (Q280). */
  setVertexGcloud(project: string | null) {
    this.o.pi?.accounts.setVertexGcloud(project);
    this.troubles.set("vertex", undefined);
  }

  signInChatGPT() {
    void this.o.pi?.accounts.signInChatGPT();
  }

  cancelChatGPT() {
    this.o.pi?.accounts.cancelChatGPT();
  }

  async signOutChatGPT() {
    await this.o.pi?.accounts.signOutChatGPT();
  }

  /** Antigravity's Google sign-in (slice 4); a sign-in that finished clears its trouble. */
  async signInAntigravity(code = false) {
    const agy = this.o.agy;
    if (!agy) return;
    if (await agy.signIn({ code })) {
      // An idle CLI started on the sign-in that ended starts again on the new one.
      this.restartAcp();
      this.clearAgyQuota();
      this.troubles.set("antigravity", undefined);
      this.o.emitStatus(this.status());
    }
  }

  antigravityCode(code: string) {
    this.o.agy?.submitCode(code);
  }

  cancelAntigravity() {
    this.o.agy?.cancelSignIn();
  }

  /**
   * Antigravity's idle sessions start their CLI again, as `restartIdle` does: the
   * website shown at once, the others at their next message, each on its own
   * project (its model, mode and effort as they are now). After a sign-out,
   * none is left: the next message starts its CLI.
   */
  private restartAcp() {
    for (const [id, s] of this.sessions)
      if (s instanceof AcpSession && !s.busy) {
        s.close();
        if (id === this.current?.id) s.start();
      }
  }

  /** Closes all of Antigravity's sessions, those working stopped first. */
  private async closeAcp() {
    for (const [id, s] of [...this.sessions]) {
      if (!(s instanceof AcpSession)) continue;
      if (s.busy) await s.stop();
      s.close();
      this.sessions.delete(id);
    }
  }

  /** Signed out of Antigravity: its sessions end with it, and its trouble goes. */
  async signOutAntigravity() {
    const agy = this.o.agy;
    if (!agy) return;
    await this.closeAcp();
    await agy.signOut();
    // A message sent while the CLI signed out started one more.
    await this.closeAcp();
    this.clearAgyQuota();
    this.troubles.set("antigravity", undefined);
    this.o.emitStatus(this.status());
  }

  /** Asks the binary whether it is signed in, then tells the interface. */
  async checkSignIn() {
    const asked = Date.now();
    const state = await this.o.auth.status();
    this.authState = state;
    this.o.emitStatus(this.status());
    if (state.unsure) return state;
    // Signed out until now, or signed in to again over a sign-in that had ended.
    const signedInAt = state.loggedIn ? (this.signInMadeAt ?? (this.signedOut ? asked : undefined)) : undefined;
    // "Signed out" from a check asked before the sign-in says nothing of it.
    if (state.loggedIn || (this.signInMadeAt ?? 0) <= asked) this.signInMadeAt = undefined;
    this.signedOut = !state.loggedIn;
    if (signedInAt !== undefined) this.o.onClaudeSignedIn?.(signedInAt);
    return state;
  }

  signIn(method: SignInMethod) {
    this.o.auth.signIn(method);
  }

  cancelSignIn() {
    this.o.auth.cancelSignIn();
  }

  setApiKey(key: string | null) {
    this.o.auth.setApiKey(key);
    this.restartIdle();
  }

  /** The sign-in changed (signed in, key added or removed): idle agents start again with it. */
  async signInChanged(made = false) {
    if (made) this.signInMadeAt = Date.now();
    const before = this.authState?.loggedIn;
    this.troubles.set("claude", undefined);
    await this.checkSignIn();
    if (this.authState?.loggedIn && !before) this.restartIdle();
  }

  close() {
    for (const session of this.sessions.values()) session.close();
    this.sessions.clear();
    this.o.auth.cancelSignIn();
    // A sign-in left in the browser must not finish behind Spaka's back.
    this.o.agy?.close();
  }

  /** The agent's instructions changed (the reply style): idle agents start again with them. */
  instructionsChanged() {
    this.restartIdle();
  }

  private restartIdle() {
    for (const [id, session] of this.sessions)
      if (!session.busy) {
        session.close();
        if (id === this.current?.id) session.start();
      }
  }

  private session(project: ProjectInfo): AgentRunner {
    let session = this.sessions.get(project.id);
    if (session) return session;
    const id = project.id;
    const handlers: SessionHandlers = {
      onConversation: (event) => this.record(id, event),
      onAgentEvent: this.o.onAgentEvent && ((event) => this.o.onAgentEvent!(id, event)),
      onSignInNeeded: () => void this.checkSignIn(),
      onAccount: (account, outcome) => this.turnAccount(account, outcome),
      onIdle: () => {
        // An agent left working in a project that is no longer shown stops once its turn is over.
        if (id !== this.current?.id) {
          this.sessions.get(id)?.close();
          this.sessions.delete(id);
        }
      },
    };
    const pi = this.o.pi;
    if (isAntigravity(project.model) && this.o.acp) {
      const agy = this.o.agy;
      session = new AcpSession(
        project,
        this.o.dataFor(id),
        {
          ...this.o.acp,
          onPlan: (plan) => agy?.notePlan(plan),
          onQuota: () => this.agyQuota(),
          ...(agy ? { signedIn: () => agy.connected() } : {}),
        },
        handlers,
      );
      this.sessions.set(id, session);
      return session;
    }
    session =
      accountOf(project.model) !== "claude" && pi
        ? new PiSession(
            project,
            this.o.dataFor(id),
            {
              ...pi.deps,
              models: pi.replay?.models ?? pi.accounts.models,
              ...(pi.replay ? { search: pi.replay.search } : {}),
              apiKey: (account) => pi.accounts.apiKey(account),
              // On gcloud's sign-in, the maker signs in again in a terminal, not in Spaka.
              signInHelp: (account) =>
                account === "vertex" && pi.accounts.vertexGcloud() && !pi.accounts.hasVertexKey()
                  ? en.errors.gcloudSignInNeeded
                  : undefined,
            },
            handlers,
          )
        : new AgentSession(project, this.o.dataFor(id), { ...this.o.session, env: () => this.o.auth.env() }, handlers);
    this.sessions.set(id, session);
    return session;
  }

  private record(projectId: string, said: ConversationEvent) {
    const event = said.type === "turn-end" && said.status === "failed" ? { ...said, at: Date.now() } : said;
    if (event.type === "turn-end") this.endCards(projectId);
    // The app's log (Q778): a turn's start and end, never the maker's words.
    if (event.type === "turn-start") log("agent", "turn started", { project: projectId });
    if (event.type === "turn-end")
      log("agent", "turn ended", {
        project: projectId,
        status: event.status,
        ...(event.error ? { error: errorText(event.error).slice(0, 500) } : {}),
      });
    const items = applyEvent(this.conversation(projectId), event);
    this.logs.set(projectId, items);
    const seq = (this.seqs.get(projectId) ?? 0) + 1;
    this.seqs.set(projectId, seq);
    // Kept at the start and the end of each turn, not on every word.
    if (event.type !== "text" && event.type !== "thinking" && event.type !== "activity")
      writeLog(this.logFile(projectId), items);
    this.o.emitConversation(projectId, event, seq);
  }

  private modelsLoaded = false;

  private async loadModels(session: AgentSession) {
    this.modelsLoaded = true;
    const infos = await session.supportedModels().catch(() => undefined);
    if (!infos) {
      this.modelsLoaded = false;
      return;
    }
    this.claudeModels = modelChoices(infos);
    if (this.o.modelsFile) writeFileSync(this.o.modelsFile, JSON.stringify(this.claudeModels));
    this.o.emitStatus(this.status());
  }

  private logFile(projectId: string) {
    return join(this.o.dataFor(projectId), "conversation.json");
  }
}

/** The Claude models the maker can pick from: those listed (Q398) that the binary offers. */
export function modelChoices(infos: ModelInfo[]): ModelChoice[] {
  return claudeChoices(infos);
}

/** The models of Spaka's own harness for the accounts connected (Q270, Q275). */
export function piChoices(connected: string[]): ModelChoice[] {
  return PI_MODELS.filter((m) => connected.includes(m.account)).flatMap((m) => {
    const model = piModel(m.account, m.id);
    return model
      ? [
          {
            id: piModelId(m.account, m.id),
            name: m.name,
            efforts: piEfforts(model),
            account: m.account,
            ...(m.default ? { default: true } : {}),
            ...(model.input.includes("image") ? {} : { images: false as const }),
          },
        ]
      : [];
  });
}

/** A name for a project created from the maker's first message. */
/** Words that lead to what follows them, in English and French: a name does not end on one. */
const LEADING = new Set(
  "a an the and or of for with in on at to by from my our de du des la le les un une et ou pour avec en au aux à sur par mon ma mes notre nos".split(
    " ",
  ),
);

export function projectNameFrom(text: string): string {
  const first = text
    .trim()
    .split(/[\n.!?]/)[0]!
    .trim();
  // A clause cut short reads as a mistake: the words before a comma when they make a name,
  // never ending on a word that leads to the next ("Terra Lenta, a" → "Terra Lenta").
  const clause = first.split(/[,;:–—(]/)[0]!.trim();
  const words = (clause.split(/\s+/).length >= 2 ? clause : first).split(/\s+/).filter(Boolean).slice(0, 6);
  while (
    words.length > 1 &&
    LEADING.has(
      words
        .at(-1)!
        .toLowerCase()
        .replace(/[^\p{L}]/gu, ""),
    )
  )
    words.pop();
  const name = words.join(" ").replace(/[,;:–—-]+$/, "");
  const short = name.length > 40 ? `${name.slice(0, 39).trimEnd()}…` : name;
  return short ? short[0]!.toUpperCase() + short.slice(1) : "Untitled";
}

function readLog(file: string): ConversationItem[] {
  try {
    const items = JSON.parse(readFileSync(file, "utf8")) as ConversationItem[];
    if (!Array.isArray(items)) return [];
    // A turn under way when the app quit did not finish.
    return items.map((item) =>
      item.kind === "agent" && item.status === "working" ? { ...item, status: "stopped" as const } : item,
    );
  } catch {
    return [];
  }
}

function writeLog(file: string, items: ConversationItem[]) {
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(items));
  replaceFile(tmp, file);
}
