// Signing in to Antigravity and out (slice 4), with the CLI's own commands in
// Spaka's place for it (Q796), never inside a website's sandbox: they run no
// tool, and the sign-in must open the maker's browser and hear Google's answer
// on localhost.
//
// - `agy login` opens Google's page itself and prints its address, which
//   Spaka keeps for the maker if the browser did not open; it ends once the
//   browser came back to it (spike: "Waiting for sign-in to complete...").
// - `agy login --no-browser` prints Google's address with a redirect to
//   antigravity.google, whose page shows a code; the CLI waits for it on its
//   standard input. For a browser that cannot come back to this computer.
// - `agy logout` clears the token.
import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { ACP_ENV } from "./spawn";

export type AgyLoginState = {
  signingIn: boolean;
  /** Google's page, as the CLI printed it. */
  url?: string;
  /** The CLI waits for the code Google's page shows. */
  awaitingCode?: boolean;
  /** How it failed, in the CLI's words. */
  failed?: string;
};

export type AgyLoginOptions = {
  command: () => Promise<{ cmd: string; args: string[] }>;
  home: string;
  changed: () => void;
  log?: (line: string) => void;
};

const GOOGLE_PAGE = /https:\/\/accounts\.google\.com\/\S+/;

export class AgyLogin {
  private child: ChildProcessWithoutNullStreams | undefined;
  private cancelled = false;
  private current: AgyLoginState = { signingIn: false };

  constructor(private readonly o: AgyLoginOptions) {}

  state(): AgyLoginState {
    return this.current;
  }

  /** Signs in; true once the CLI says it is done. A second call while one runs waits for it. */
  async signIn({ code = false }: { code?: boolean } = {}): Promise<boolean> {
    if (this.child) return false;
    this.cancelled = false;
    this.set({ signingIn: true });
    let child: ChildProcessWithoutNullStreams;
    try {
      child = await this.run(code ? ["login", "--no-browser"] : ["login"]);
    } catch (e) {
      this.set({ signingIn: false, failed: (e as Error).message });
      return false;
    }
    this.child = child;
    let output = "";
    const read = (chunk: Buffer) => {
      output += chunk.toString();
      const url = GOOGLE_PAGE.exec(output)?.[0];
      if (url && url !== this.current.url) this.set({ ...this.current, url, ...(code ? { awaitingCode: true } : {}) });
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
    this.child = undefined;
    const ok = exit === 0 && !this.cancelled;
    const failed = ok || this.cancelled ? undefined : lastError(output);
    this.o.log?.(`login ${ok ? "done" : this.cancelled ? "cancelled" : `failed: ${failed}`}`);
    this.set({ signingIn: false, ...(failed ? { failed } : {}) });
    return ok;
  }

  /** The code Google's page showed, for `--no-browser`. */
  submitCode(code: string) {
    if (!this.child || !this.current.awaitingCode) return;
    this.child.stdin.write(`${code.trim()}\n`);
    this.set({ ...this.current, awaitingCode: false });
  }

  cancel() {
    if (!this.child) return;
    this.cancelled = true;
    this.child.kill();
  }

  /** Signs out: the CLI clears its token. */
  async signOut(): Promise<void> {
    this.cancel();
    const child = await this.run(["logout"]);
    child.stdin.end();
    await new Promise<void>((resolve) => {
      child.on("error", () => resolve());
      child.on("close", () => resolve());
    });
  }

  private async run(argv: string[]) {
    const { cmd, args } = await this.o.command();
    mkdirSync(this.o.home, { recursive: true });
    // Its home on every system: HOME, and USERPROFILE on Windows.
    const env = { ...process.env, HOME: this.o.home, USERPROFILE: this.o.home, ...ACP_ENV } as Record<string, string>;
    return spawn(cmd, [...args, ...argv], {
      cwd: this.o.home,
      env,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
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
