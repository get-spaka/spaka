// Signing in to Antigravity and out (slice 4), with the CLI's own commands in
// Spaka's place for it (Q796), under the sandbox its sessions run in, its home
// as their folder: the sessions write in that home, links included, which an
// unconfined login or logout would follow out of it. The sandbox lets the
// sign-in open the maker's browser and hear Google's answer on localhost.
//
// - `agy login` opens Google's page itself and prints its address, which
//   Spaka keeps for the maker if the browser did not open; it ends once the
//   browser came back to it (spike: "Waiting for sign-in to complete...").
// - `agy login --no-browser` prints Google's address with a redirect to
//   antigravity.google, whose page shows a code; the CLI waits for it on its
//   standard input. For a browser that cannot come back to this computer.
// - `agy logout` clears the token.
import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { type AgyCommand, type AgyWindows, NO_SANDBOX, sandboxMissing, spawnAgy } from "./spawn";

export type AgyLoginState = {
  signingIn: boolean;
  /** Google's page, as the CLI printed it. */
  url?: string;
  /** The CLI waits for the code Google's page shows. */
  awaitingCode?: boolean;
  /** The code given, the CLI checking it with Google. */
  checkingCode?: boolean;
  /** How it failed, in the CLI's words. */
  failed?: string;
  /** It failed on the code given: Google's page gives another. */
  codeRefused?: boolean;
};

export type AgyLoginOptions = {
  /** The CLI to run, downloaded the first time; `signal` stops a download a cancelled sign-in waited for. */
  command: (signal?: AbortSignal) => Promise<AgyCommand>;
  home: string;
  changed: () => void;
  log?: (line: string) => void;
  /**
   * Under Spaka's sandbox, as its sessions are: they write in its home, links
   * included, which `login` and `logout` would otherwise follow out of it.
   */
  sandbox?: boolean;
  /** On Windows, Spaka's sandbox (ADR 0019). */
  windows?: AgyWindows;
  /** How long `agy logout` may take; 15 s unless said. */
  logoutTimeoutMs?: number;
};

/** Google's page, whole: followed by the end of its line. */
const GOOGLE_PAGE = /https:\/\/accounts\.google\.com\/\S+(?=\s)/;

/** How long `agy logout` may take (it may try to reach Google) before it is ended. */
const LOGOUT_TIMEOUT = 15_000;

type Attempt = {
  code: boolean;
  cancelled: boolean;
  /** Stops the CLI's first download, if this sign-in is the last to wait for it. */
  stop: AbortController;
  child?: ChildProcessWithoutNullStreams;
  done?: Promise<boolean>;
};

/** Ends a process and, on Windows, the processes it started (as pi/shell.ts does). */
export function end(child: ChildProcessWithoutNullStreams) {
  // Ended already: its pid may be another process's by now.
  if (child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === "win32" && child.pid)
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true }).on("error", () => {});
  else child.kill();
}

export class AgyLogin {
  /** The sign-in under way, from its first moment (the CLI may still be downloading). */
  private attempt: Attempt | undefined;
  private logout: ChildProcessWithoutNullStreams | undefined;
  private signingOut: Promise<void> | undefined;
  private current: AgyLoginState = { signingIn: false };

  constructor(private readonly o: AgyLoginOptions) {}

  state(): AgyLoginState {
    return this.current;
  }

  /**
   * Signs in; true once the CLI says it is done. A second call of the same kind
   * while one runs waits for that one; of the other kind (a code instead of the
   * browser), it takes its place.
   */
  signIn({ code = false }: { code?: boolean } = {}): Promise<boolean> {
    if (this.attempt?.done && this.attempt.code === code) return this.attempt.done;
    this.cancel();
    const attempt: Attempt = { code, cancelled: false, stop: new AbortController() };
    this.attempt = attempt;
    attempt.done = this.run(attempt, code).finally(() => {
      if (this.attempt === attempt) this.attempt = undefined;
    });
    return attempt.done;
  }

  private async run(attempt: Attempt, code: boolean): Promise<boolean> {
    const mine = () => this.attempt === attempt;
    this.set({ signingIn: true });
    // A sign-out still under way would clear the new sign-in's token: it ends first.
    await this.signingOut?.catch(() => {});
    if (attempt.cancelled) return false;
    let child: ChildProcessWithoutNullStreams | undefined;
    try {
      // Cancelled while the CLI was being fetched: it is not started for nothing.
      child = await this.spawn(
        code ? ["login", "--no-browser"] : ["login"],
        () => !attempt.cancelled,
        attempt.stop.signal,
      );
    } catch (e) {
      if (mine() && !attempt.cancelled) this.set({ signingIn: false, failed: (e as Error).message });
      return false;
    }
    if (!child) return false;
    // Cancelled while it was being confined: ended at once, never left waiting.
    if (attempt.cancelled) {
      child.on("error", () => {});
      end(child);
      return false;
    }
    attempt.child = child;
    child.stdin.on("error", () => {});
    let output = "";
    const read = (chunk: Buffer) => {
      output += chunk.toString();
      const url = GOOGLE_PAGE.exec(output)?.[0];
      if (mine() && url && url !== this.current.url)
        this.set({ ...this.current, url, ...(code ? { awaitingCode: true, checkingCode: false } : {}) });
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    const exit = await new Promise<number | null>((resolve) => {
      child.on("error", (e) => {
        output += `\nError: ${e.message}`;
        resolve(null);
      });
      child.on("close", (c) => resolve(c));
    });
    // Done is done, even if Cancel came a moment after Google's answer.
    const ok = exit === 0;
    const failed = ok || attempt.cancelled ? undefined : lastError(output);
    // Refused for its code, in the CLI's words ("invalid authorization code"), not a lost connection.
    const codeRefused = !!failed && !!this.current.checkingCode && mine() && /code/i.test(failed);
    this.o.log?.(`login ${ok ? "done" : attempt.cancelled ? "cancelled" : `failed: ${failed}`}`);
    // A sign-in given up tells its end only if no other has begun since.
    if (mine() || (ok && !this.attempt))
      this.set({ signingIn: false, ...(failed ? { failed } : {}), ...(codeRefused ? { codeRefused } : {}) });
    return ok;
  }

  /** The code Google's page showed, for `--no-browser`. */
  submitCode(code: string) {
    const child = this.attempt?.child;
    if (!child || !this.current.awaitingCode) return;
    child.stdin.write(`${code.trim()}\n`);
    this.set({ ...this.current, awaitingCode: false, checkingCode: true });
  }

  /** Cancels the sign-in under way, at once: another may start right after. */
  cancel() {
    const attempt = this.attempt;
    if (!attempt) return;
    attempt.cancelled = true;
    attempt.stop.abort();
    if (attempt.child) end(attempt.child);
    this.attempt = undefined;
    this.set({ signingIn: false });
  }

  /** Ends whatever runs: the app quits. */
  close() {
    this.cancel();
    if (this.logout) end(this.logout);
  }

  /** Signs out: the CLI clears its token, given a moment to tell Google. */
  signOut(): Promise<void> {
    this.cancel();
    // A failure told before is no longer the account's.
    this.set({ signingIn: false });
    const out = this.runLogout().finally(() => {
      if (this.signingOut === out) this.signingOut = undefined;
    });
    this.signingOut = out;
    return out;
  }

  private async runLogout(): Promise<void> {
    const child = await this.spawn(["logout"]);
    this.logout = child;
    child.stdin.on("error", () => {});
    child.stdin.end();
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        end(child);
        resolve();
      }, this.o.logoutTimeoutMs ?? LOGOUT_TIMEOUT);
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      child.on("error", done);
      child.on("close", done);
    });
    this.logout = undefined;
  }

  private async spawn(argv: string[]): Promise<ChildProcessWithoutNullStreams>;
  private async spawn(
    argv: string[],
    wanted: () => boolean,
    signal: AbortSignal,
  ): Promise<ChildProcessWithoutNullStreams | undefined>;
  private async spawn(argv: string[], wanted = () => true, signal?: AbortSignal) {
    // Q795: the CLI runs nowhere outside Spaka's sandbox, its sign-in included; nothing is downloaded for nothing.
    if (sandboxMissing({ sandbox: !!this.o.sandbox, windows: this.o.windows })) throw new Error(NO_SANDBOX);
    const { cmd, args, readable } = await this.o.command(signal);
    if (!wanted()) return undefined;
    return spawnAgy({
      cmd,
      args: [...args, ...argv],
      cwd: this.o.home,
      home: this.o.home,
      sandbox: !!this.o.sandbox,
      windows: this.o.windows,
      readable,
      acp: false,
    });
  }

  private set(state: AgyLoginState) {
    this.current = state;
    this.o.changed();
  }
}

/** The CLI's last "Error: …" line, else its last line. */
function lastError(output: string): string {
  const lines = output
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const error = lines.filter((l) => l.startsWith("Error:")).at(-1);
  return (error ?? lines.at(-1) ?? "").replace(/^Error:\s*/, "") || "the sign-in did not finish";
}
