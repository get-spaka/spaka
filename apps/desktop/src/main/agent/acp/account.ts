// Antigravity's account on the maker's Google AI plan (Q789-Q802): what Spaka
// knows of it without running the CLI. It is connected when the CLI's token
// is in Spaka's own place for it (Q796), kept in a file (Q795). Its plan's name
// is what a session last said of it (`_meta.antigravity.tier`), kept beside.
// A plan's quota used up is its own trouble (Q801), with the time Google
// gives for its return in `agy usage --json`, kept until then.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import type { AntigravityStatus } from "../../../shared/ipc";
import { AGY_VERSION, type AgyDownload } from "../antigravity-cli";
import { ownFile } from "./brain-file";
import { AgyLogin, end } from "./login";
import { agyOneShot } from "./one-shot";
import { type AgyCommand, type AgyWindows, spawnAgy } from "./spawn";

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
  /** Counts the sign-outs: what a usage begun before one says is not kept. */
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

  /** `agy usage` is being asked. */
  get asking() {
    return !!this.usage;
  }

  /**
   * The quota is used up (Q801): when it comes back, asked of the CLI's
   * `agy usage --json`, once for every website that met it at the same time.
   * False when it shows every limit of the Gemini models left.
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
      reset = usageReset(await readUsage({ ...this.o, command: () => this.command() }));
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
    // A usage asked before is not the next sign-in's.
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
 * The plan's quota, as `agy usage --json` prints it (CLI 1.5.28): no model's
 * turn, the CLI asks Google. Its `/usage` is the TUI's alone: sent over ACP, it
 * reaches the model as a message (slice 11's real check).
 */
export type AgyUsage = {
  command?: {
    data?: {
      groups?: {
        name?: string;
        buckets?: { id?: string; window?: string; remaining_fraction?: number; reset_time?: string }[];
      }[];
    };
  };
};

/** Asks the CLI for the plan's quota, under Spaka's sandbox as its sign-in: `agy usage --json`. */
export async function readUsage(o: {
  command: () => Promise<AgyCommand>;
  home: string;
  sandbox: boolean;
  windows?: AgyWindows;
  timeoutMs?: number;
}): Promise<AgyUsage> {
  const { cmd, args, readable } = await o.command();
  const child = await spawnAgy({
    cmd,
    args: [...args, "usage", "--json"],
    cwd: o.home,
    home: o.home,
    sandbox: o.sandbox,
    windows: o.windows,
    readable,
    acp: false,
  });
  child.stdin.on("error", () => {});
  child.stdin.end();
  let out = "";
  let err = "";
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (d: string) => (out += d));
  child.stderr.on("data", (d: string) => (err += d));
  const code = await new Promise<number | null>((resolve, reject) => {
    const timer = setTimeout(() => {
      // On Windows, the launcher and the CLI under it.
      end(child);
      reject(new Error("Antigravity took too long to give its usage."));
    }, o.timeoutMs ?? 30_000);
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (c) => {
      clearTimeout(timer);
      resolve(c);
    });
  });
  if (code !== 0) throw new Error(`agy usage ended with ${code}: ${(err || out).trim().slice(-300)}`);
  // Its JSON, the last line that is one: a notice the CLI might print before it is not.
  const json = out
    .split(/\r?\n/)
    .reverse()
    .find((l) => l.trimStart().startsWith("{"));
  if (!json) throw new Error(`agy usage printed no JSON: ${out.trim().slice(-300)}`);
  return JSON.parse(json) as AgyUsage;
}

/** Below this fraction left, a limit counts as used up: Google may keep a crumb while it refuses turns. */
const EMPTY = 0.001;

/**
 * Whether the Gemini models' quota is used up and when it comes back: the
 * latest reset of their limits with nothing left. None empty: not used up. No
 * limit read: used up, as the CLI said, with no time.
 *
 * The CLI leaves out a field that holds nothing (a limit untouched has no
 * reset time): a limit with a reset time and no fraction is taken as used
 * up, one with neither as untouched.
 */
export function usageReset(usage: AgyUsage): UsageReset {
  const group = usage.command?.data?.groups?.find(
    (g) => /gemini/i.test(g.name ?? "") || (g.buckets ?? []).some((b) => /^gemini-/.test(b.id ?? "")),
  );
  const limits = (group?.buckets ?? []).flatMap((b) => {
    const left = typeof b.remaining_fraction === "number" ? b.remaining_fraction : b.reset_time ? 0 : undefined;
    return left === undefined ? [] : [{ left, at: Date.parse(b.reset_time ?? "") }];
  });
  if (!limits.length) return { usedUp: true };
  const empty = limits.filter((l) => l.left < EMPTY).map((l) => l.at);
  if (!empty.length) return { usedUp: false };
  const known = empty.filter((at) => !Number.isNaN(at));
  return known.length ? { usedUp: true, until: Math.max(...known) } : { usedUp: true };
}
