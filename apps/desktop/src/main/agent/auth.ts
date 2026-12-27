// Signing the agent in (ADR 0002). Spaka never handles a Claude credential:
// it runs the official binary's own sign-in, which opens the maker's browser
// and keeps what it gets in the agent's configuration folder. The one secret
// Spaka keeps is an API key the maker types in, encrypted by the system.
import { type ChildProcess, execFile, spawn } from "node:child_process";
import type { SignInMethod } from "../../shared/ipc";
import { Sealed, type Vault } from "../sealed";

/** What the binary says about its sign-in (`auth status --json`); `unsure` when it gave no answer, taken as signed out. */
export type AuthState = { loggedIn: boolean; method: string; unsure?: true };

export type { Vault };

export class AgentAuth {
  private login: ChildProcess | undefined;
  /** The page to open when the browser did not open by itself. */
  signInUrl: string | undefined;
  signInFailed = false;
  private readonly key: Sealed<string>;

  constructor(
    private readonly deps: {
      binary: string;
      /** The agent's environment without the API key. */
      env: () => Record<string, string>;
      keyFile: string;
      vault: Vault;
      /** `made`: a sign-in just finished, or a key was given. */
      onChange: (made?: boolean) => void;
    },
  ) {
    // The key is kept as its text alone.
    this.key = new Sealed(deps.keyFile, deps.vault, { parse: (t) => t, format: (t) => t });
  }

  /** Reads the API key: once, before anything else. */
  load(): Promise<void> {
    return this.key.load();
  }

  /** Resolves once the key changed is written. */
  saved(): Promise<void> {
    return this.key.saved();
  }

  get signingIn() {
    return !!this.login;
  }

  /** The environment the agent runs with: its own, plus the maker's API key if there is one. */
  env(): Record<string, string> {
    const key = this.apiKey();
    return { ...this.deps.env(), ...(key ? { ANTHROPIC_API_KEY: key } : {}) };
  }

  status(): Promise<AuthState> {
    return new Promise((resolve) => {
      execFile(
        this.deps.binary,
        ["auth", "status", "--json"],
        { env: this.env(), timeout: 20_000 },
        (_error, stdout) => {
          resolve(parseAuthStatus(stdout));
        },
      );
    });
  }

  /** Starts the binary's own sign-in, which opens the maker's browser. */
  signIn(method: SignInMethod) {
    if (this.login) return;
    this.signInUrl = undefined;
    this.signInFailed = false;
    const child = spawn(this.deps.binary, ["auth", "login", method === "console" ? "--console" : "--claudeai"], {
      env: this.deps.env(),
      stdio: ["ignore", "pipe", "pipe"],
    });
    this.login = child;
    let output = "";
    const read = (chunk: Buffer) => {
      output = (output + chunk.toString()).slice(-8000);
      const url = findSignInUrl(output);
      if (url && url !== this.signInUrl) {
        this.signInUrl = url;
        this.deps.onChange();
      }
    };
    child.stdout?.on("data", read);
    child.stderr?.on("data", read);
    child.on("exit", (code, signal) => {
      if (this.login !== child) return;
      this.login = undefined;
      this.signInUrl = undefined;
      this.signInFailed = code !== 0 && signal !== "SIGTERM";
      this.deps.onChange(code === 0);
    });
    this.deps.onChange();
  }

  cancelSignIn() {
    const child = this.login;
    if (!child) return;
    this.login = undefined;
    this.signInUrl = undefined;
    child.kill("SIGTERM");
    this.deps.onChange();
  }

  get hasApiKey() {
    return !!this.apiKey();
  }

  setApiKey(key: string | null) {
    this.key.set(key?.trim() || undefined);
    this.deps.onChange(this.hasApiKey);
  }

  private apiKey(): string | undefined {
    return this.key.get() || undefined;
  }
}

export function parseAuthStatus(stdout: string): AuthState {
  try {
    const raw = JSON.parse(stdout);
    return { loggedIn: raw?.loggedIn === true, method: typeof raw?.authMethod === "string" ? raw.authMethod : "none" };
  } catch {
    return { loggedIn: false, method: "none", unsure: true };
  }
}

/** The sign-in page the binary prints, for when the browser did not open. */
export function findSignInUrl(output: string): string | undefined {
  const urls = output.match(/https:\/\/[^\s"'<>]+/g);
  return urls?.find((u) => /oauth|authorize|login/i.test(u)) ?? urls?.[0];
}
