// Antigravity's account on the maker's Google AI plan (Q789-Q802): what Spaka
// knows of it without running the CLI. It is connected when the CLI's token
// is in Spaka's own place for it (Q796), kept in a file (Q795). Its plan's name
// is what a session last said of it (`_meta.antigravity.tier`), kept beside.
// A plan's quota used up is its own trouble (Q801), with the time Google
// gives for its return in `/usage`, kept until then.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AntigravityStatus } from "../../../shared/ipc";
import { AGY_VERSION, type AgyDownload } from "../antigravity-cli";
import { agyOneShot } from "./one-shot";

/** Where the CLI keeps its sign-in under its home, with its token in a file. */
export const tokenFile = (home: string) => join(home, ".gemini", "antigravity-cli", "antigravity-oauth-token");

type Kept = { plan?: string; quotaUntil?: number };

export type AgyAccountOptions = {
  /** Antigravity's own place in Spaka's data: its home. */
  home: string;
  /** Spaka's copy of the CLI, downloaded the first time, its progress told. */
  command: (onProgress: (progress: AgyDownload) => void) => Promise<{ cmd: string; args: string[] }>;
  sandbox: boolean;
  /** Told when anything the screens show changes. */
  changed: () => void;
  log?: (line: string) => void;
};

export class AgyAccount {
  private download: AgyDownload | undefined;
  private kept: Kept;
  private readonly keptFile: string;

  constructor(private readonly o: AgyAccountOptions) {
    this.keptFile = join(o.home, "spaka-account.json");
    this.kept = readKept(this.keptFile);
  }

  get home() {
    return this.o.home;
  }

  connected(): boolean {
    return existsSync(tokenFile(this.o.home));
  }

  status(): AntigravityStatus {
    return {
      signingIn: false,
      version: AGY_VERSION,
      ...(this.download ? { download: this.download } : {}),
      ...(this.kept.plan ? { plan: this.kept.plan } : {}),
      ...(this.kept.quotaUntil ? { quotaUntil: this.kept.quotaUntil } : {}),
    };
  }

  /** The CLI to run, Spaka's copy, downloaded the first time with its progress shown (Q800). */
  async command(): Promise<{ cmd: string; args: string[] }> {
    try {
      return await this.o.command((progress) => {
        this.download = progress;
        this.o.changed();
      });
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

  /** The quota is used up (Q801): when it comes back, asked of the CLI's `/usage`. */
  async quotaUsedUp(): Promise<void> {
    let until: number | undefined;
    try {
      const { text, plan } = await agyOneShot({
        command: () => this.command(),
        home: this.o.home,
        sandbox: this.o.sandbox,
        dir: join(this.o.home, "spaka-usage"),
        prompt: "/usage",
        timeoutMs: 30_000,
        log: this.o.log,
      });
      until = usageReset(text);
      this.notePlan(plan);
    } catch (e) {
      this.o.log?.(`usage: ${(e as Error).message}`);
    }
    this.keep({ ...this.kept, quotaUntil: until });
  }

  /** Whether a quota used up came back by now; true when no time was known, so that a new try may tell. */
  quotaBack(now = Date.now()): boolean {
    return !this.kept.quotaUntil || now >= this.kept.quotaUntil;
  }

  clearQuota() {
    if (this.kept.quotaUntil === undefined) return;
    this.keep({ ...this.kept, quotaUntil: undefined });
  }

  /** Signed out: the plan is forgotten with the sign-in. */
  forget() {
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

/**
 * When the Gemini models' quota comes back, from `/usage`'s words (spike 6):
 * the reset of a limit at 0% remaining, else the earliest of the group's.
 *
 *     - **Gemini Models**
 *       - **Weekly Limit Remaining:** 92% remaining (resets Dec 17, 2026, 16:46 UTC)
 *       - **Five Hour Limit Remaining:** 0% remaining (resets Dec 10, 2026, 21:46 UTC)
 */
export function usageReset(text: string): number | undefined {
  const group = /Gemini Models[\s\S]*?(?=\n- \*\*|$)/.exec(text)?.[0] ?? text;
  const limits = [...group.matchAll(/(\d+)% remaining \(resets ([^)]+)\)/g)].flatMap((m) => {
    const at = Date.parse((m[2] ?? "").replace(/(\d{4}),/, "$1"));
    return Number.isNaN(at) ? [] : [{ left: Number(m[1]), at }];
  });
  if (!limits.length) return undefined;
  // Every limit at 0% must come back: the latest of them; none at 0%, the first to.
  const empty = limits.filter((l) => l.left === 0).map((l) => l.at);
  return empty.length ? Math.max(...empty) : Math.min(...limits.map((l) => l.at));
}
