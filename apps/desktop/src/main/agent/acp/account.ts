// Antigravity's account on the maker's Google AI plan (Q789-Q802): what Spaka
// knows of it without running the CLI. It is connected when the CLI's token
// is in Spaka's own place for it (Q796), kept in a file (Q795). Its plan's name
// is what a session last said of it (`_meta.antigravity.tier`), kept beside.
// A plan's quota used up is its own trouble (Q801), with the time Google
// gives for its return in `/usage`, kept until then.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import type { AntigravityStatus } from "../../../shared/ipc";
import { AGY_VERSION, type AgyDownload } from "../antigravity-cli";
import { ownFile } from "./brain-file";
import { AgyLogin } from "./login";
import { agyOneShot } from "./one-shot";
import type { AgyCommand, AgyWindows } from "./spawn";

/** Where the CLI keeps its sign-in under its home, with its token in a file. */
export const tokenFile = (home: string) => join(home, ".gemini", "antigravity-cli", "antigravity-oauth-token");

/**
 * Files and folders beside the CLI's home in Spaka's data. Spaka's own file
 * ("antigravity-account.json") is out of the CLI's reach, which writes in its
 * home, links included. The folders of its runs ("antigravity-runs/names") and
 * its temporary folder ("antigravity-tmp") are its to write in, one at a time,
 * and never replaceable by it: their parent is not.
 */
export const besideHome = (home: string, name: string, ...rest: string[]) =>
  join(dirname(resolve(home)), `${basename(resolve(home))}-${name}`, ...rest);

type Kept = { plan?: string; quotaUntil?: number };

export type AgyAccountOptions = {
  /** Offered on this system: wherever Spaka's sandbox runs the CLI (macOS, Windows). */
  available?: boolean;
  /** Antigravity's own place in Spaka's data: its home. */
  home: string;
  /** Spaka's copy of the CLI, downloaded the first time, its progress told. */
  command: (onProgress: (progress: AgyDownload) => void, signal?: AbortSignal) => Promise<AgyCommand>;
  sandbox: boolean;
  /** On Windows, Spaka's sandbox (ADR 0019). */
  windows?: AgyWindows;
  /** Whether the CLI is on disk already: signing out downloads nothing. */
  installed?: () => boolean;
  /** Told when anything the screens show changes. */
  changed: () => void;
  log?: (line: string) => void;
};

export class AgyAccount {
  private download: AgyDownload | undefined;
  private told = 0;
  private usage: Promise<boolean> | undefined;
  private readonly login: AgyLogin;
  /** Counts the sign-outs: what a `/usage` begun before one says is not kept. */
  private era = 0;
  private kept: Kept;
  private readonly keptFile: string;

  constructor(private readonly o: AgyAccountOptions) {
    // Beside its home, not in it: the CLI writes in its home, links too, and Spaka writes this file.
    this.keptFile = besideHome(o.home, "account.json");
    this.kept = readKept(this.keptFile);
    this.login = new AgyLogin({
      command: (signal) => this.command(signal),
      home: o.home,
      sandbox: o.sandbox,
      windows: o.windows,
      changed: o.changed,
      log: o.log,
    });
  }

  /**
   * Google's sign-in (slice 4): in the maker's browser, which comes back to the
   * CLI on this computer; or, with `code`, a code Google's page shows, given
   * with `submitCode`. True once signed in.
   */
  signIn(options: { code?: boolean } = {}): Promise<boolean> {
    return this.login.signIn(options);
  }

  submitCode(code: string) {
    this.login.submitCode(code);
  }

  cancelSignIn() {
    this.login.cancel();
  }

  /** Ends what runs: the app quits. */
  close() {
    this.login.close();
  }

  /** Signed out: the CLI clears its token, and the plan is forgotten with it. */
  async signOut() {
    try {
      if (this.o.installed?.() ?? true) await this.login.signOut();
      else this.login.cancel();
    } catch (e) {
      this.o.log?.(`logout: ${(e as Error).message}`);
    }
    // The token goes even if the CLI could not run.
    // Its own token only: never one a link in its home leads to.
    if (ownFile(this.o.home, tokenFile(this.o.home))) rmSync(tokenFile(this.o.home), { force: true });
    this.forget();
  }

  get home() {
    return this.o.home;
  }

  connected(): boolean {
    return existsSync(tokenFile(this.o.home)) && ownFile(this.o.home, tokenFile(this.o.home));
  }

  status(): AntigravityStatus {
    const login = this.login.state();
    return {
      available: this.o.available ?? true,
      signingIn: login.signingIn,
      ...(login.url ? { signInUrl: login.url } : {}),
      ...(login.awaitingCode ? { awaitingCode: true } : {}),
      ...(login.checkingCode ? { checkingCode: true } : {}),
      ...(login.failed ? { failed: login.failed } : {}),
      ...(login.codeRefused ? { codeRefused: true } : {}),
      version: AGY_VERSION,
      ...(this.download ? { download: this.download } : {}),
      ...(this.kept.plan ? { plan: this.kept.plan } : {}),
      ...(this.kept.quotaUntil ? { quotaUntil: this.kept.quotaUntil } : {}),
    };
  }

  /** The CLI to run, Spaka's copy, downloaded the first time with its progress shown (Q800). */
  async command(signal?: AbortSignal): Promise<AgyCommand> {
    try {
      return await this.o.command((progress) => {
        this.download = progress;
        // The screens hear of it four times a second at most, and at its end.
        const now = Date.now();
        if (now - this.told < 250 && progress.received < progress.total) return;
        this.told = now;
        this.o.changed();
      }, signal);
    } finally {
      if (this.download) {
        this.download = undefined;
        this.o.changed();
      }
    }
  }

  /** The plan's name, as a session told it. */
  notePlan(plan: string | undefined) {
    if (!plan || plan === this.kept.plan) return;
    this.keep({ ...this.kept, plan });
  }

  /**
   * A website's name (Q799): asked of the CLI in a session of its own, in an
   * empty folder, with no MCP server, on `model` (Hydrogen by default) at low
   * effort; about 3 s, start-up included, on Matt's plan.
   */
  async name(model: string, instructions: string, description: string, timeoutMs: number): Promise<string> {
    // A name downloads no CLI: the website's own session does, or the next sign-in.
    if (!(this.o.installed?.() ?? true)) throw new Error("Antigravity's CLI is not downloaded yet.");
    const { text, stopReason } = await agyOneShot({
      command: () => this.command(),
      home: this.o.home,
      sandbox: this.o.sandbox,
      windows: this.o.windows,
      dir: besideHome(this.o.home, "runs", "names"),
      prompt: description,
      systemPrompt: instructions,
      model,
      effort: "low",
      timeoutMs,
      log: this.o.log,
    });
    // A turn cut short (its tokens, a refusal) gives no name.
    return stopReason === "end_turn" ? text : "";
  }

  /** `/usage` is being asked. */
  get asking() {
    return !!this.usage;
  }

  /**
   * The quota is used up (Q801): when it comes back, asked of the CLI's
   * `/usage`, once for every website that met it at the same time. False when
   * `/usage` shows every limit of the Gemini models left.
   */
  quotaUsedUp(): Promise<boolean> {
    if (this.usage) return this.usage;
    const usage: Promise<boolean> = this.askUsage().finally(() => {
      if (this.usage === usage) this.usage = undefined;
    });
    this.usage = usage;
    return usage;
  }

  private async askUsage(): Promise<boolean> {
    this.keep({ ...this.kept, quotaUntil: undefined });
    const era = this.era;
    let reset: UsageReset = { usedUp: true };
    try {
      const { text, plan } = await agyOneShot({
        command: () => this.command(),
        home: this.o.home,
        sandbox: this.o.sandbox,
        windows: this.o.windows,
        dir: besideHome(this.o.home, "runs", "usage"),
        prompt: "/usage",
        timeoutMs: 30_000,
        log: this.o.log,
      });
      reset = usageReset(text);
      if (era === this.era) this.notePlan(plan);
    } catch (e) {
      // No answer: the CLI's words stand, with no time known.
      this.o.log?.(`usage: ${(e as Error).message}`);
    }
    // Signed out meanwhile: nothing of it is kept.
    if (era !== this.era) return false;
    if (reset.usedUp) this.keep({ ...this.kept, quotaUntil: reset.until });
    return reset.usedUp;
  }

  clearQuota() {
    if (this.kept.quotaUntil === undefined) return;
    this.keep({ ...this.kept, quotaUntil: undefined });
  }

  /** Signed out: the plan is forgotten with the sign-in. */
  forget() {
    this.era++;
    // A /usage begun before is not the next sign-in's.
    this.usage = undefined;
    this.keep({});
  }

  private keep(kept: Kept) {
    this.kept = kept;
    try {
      mkdirSync(this.o.home, { recursive: true });
      writeFileSync(this.keptFile, JSON.stringify(kept));
    } catch {}
    this.o.changed();
  }
}

function readKept(file: string): Kept {
  try {
    const d = JSON.parse(readFileSync(file, "utf8"));
    return {
      ...(typeof d.plan === "string" ? { plan: d.plan } : {}),
      ...(typeof d.quotaUntil === "number" ? { quotaUntil: d.quotaUntil } : {}),
    };
  } catch {
    return {};
  }
}

export type UsageReset = { usedUp: boolean; until?: number };

/**
 * Whether the Gemini models' quota is used up and when it comes back, from
 * `/usage`'s words (spike 6): the latest reset of the limits at 0% remaining.
 * None at 0%: not used up. No limit read: used up, as the CLI said, with no time.
 *
 *     - **Gemini Models**
 *       - **Weekly Limit Remaining:** 92% remaining (resets Dec 17, 2026, 16:46 UTC)
 *       - **Five Hour Limit Remaining:** 0% remaining (resets Dec 10, 2026, 21:46 UTC)
 */
export function usageReset(text: string): UsageReset {
  const group = /Gemini Models[\s\S]*?(?=\n- \*\*|$)/.exec(text)?.[0] ?? text;
  const limits = [...group.matchAll(/(\d+)% remaining \(resets ([^)]+)\)/g)].flatMap((m) => {
    const at = Date.parse((m[2] ?? "").replace(/(\d{4}),/, "$1"));
    return Number.isNaN(at) ? [] : [{ left: Number(m[1]), at }];
  });
  if (!limits.length) return { usedUp: true };
  const empty = limits.filter((l) => l.left === 0).map((l) => l.at);
  return empty.length ? { usedUp: true, until: Math.max(...empty) } : { usedUp: false };
}
