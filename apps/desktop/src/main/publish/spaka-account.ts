// The maker's Spaka account, for publishing at <name>.spaka.app (Q576, Q580):
// signing in by a link sent by e-mail, with no password. The app asks Spaka's
// hosting (get-spaka/hosting, its openapi.yaml) with the maker's address and
// the computer's name, then asks again every few seconds with the code it got
// until the maker confirms the e-mail's link, on this computer or another. The
// session it then gets is kept encrypted by the system keychain on this
// machine, as the management tokens are.
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Vault } from "../connectors/connectors";

/** The hosting's API, unless SPAKA_HOSTING_API points elsewhere (a local wrangler dev). */
export const HOSTING_API = "https://api.spaka.app";

/** Where the account stands, as the app shows it. */
export type AccountState =
  | { status: "signed-out"; error?: AccountError["code"] }
  | { status: "signing-in"; email: string; expires: string }
  | { status: "signed-in"; email: string; expires: string };

type Session = { session: string; email: string; expires: string };

/** Why the account could not do what was asked, by the code the app words. */
export class AccountError extends Error {
  constructor(
    readonly code:
      | "bad-email"
      | "too-many-sign-ins"
      | "sign-in-over"
      | "signed-out"
      | "unreachable"
      | "cancelled"
      | "failed",
    message: string,
  ) {
    super(message);
  }
}

export type AccountDeps = {
  userData: string;
  vault: Vault;
  /** The computer's name, shown in the e-mail. */
  device: () => string;
  api?: string;
  fetch?: typeof fetch;
  now?: () => number;
  /** Waits between two polls; the tests make it instant. */
  wait?: (ms: number, signal: AbortSignal) => Promise<void>;
  onChange?: (state: AccountState) => void;
};

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });

export class SpakaAccount {
  private readonly file: string;
  private readonly api: string;
  private signingIn: { email: string; expires: string; stop: AbortController } | undefined;
  private lastError: AccountError["code"] | undefined;

  constructor(private readonly deps: AccountDeps) {
    this.file = join(deps.userData, "spaka-account.bin");
    this.api = (deps.api ?? HOSTING_API).replace(/\/$/, "");
  }

  private now() {
    return (this.deps.now ?? Date.now)();
  }

  state(): AccountState {
    if (this.signingIn) return { status: "signing-in", email: this.signingIn.email, expires: this.signingIn.expires };
    const session = this.read();
    if (session) return { status: "signed-in", email: session.email, expires: session.expires };
    return { status: "signed-out", ...(this.lastError ? { error: this.lastError } : {}) };
  }

  /** The session to send to the hosting, if the maker is signed in. */
  session(): string | undefined {
    return this.read()?.session;
  }

  /**
   * Sends the e-mail, then waits for its link to be confirmed: resolves once
   * signed in, rejects when the sign-in is over, cancelled or failed. A new
   * sign-in replaces one still waiting.
   */
  async signIn(email: string): Promise<AccountState> {
    this.signingIn?.stop.abort();
    const stop = new AbortController();
    this.lastError = undefined;
    try {
      const started = await this.call<{ code: string; expires: string; interval: number }>("/auth/start", {
        email,
        device: this.deps.device(),
      });
      if (stop.signal.aborted) throw new AccountError("cancelled", "The sign-in was cancelled.");
      this.signingIn = { email: email.trim().toLowerCase(), expires: started.expires, stop };
      this.changed();
      const wait = this.deps.wait ?? sleep;
      const interval = Math.max(1, started.interval) * 1000;
      for (;;) {
        await wait(interval, stop.signal);
        if (stop.signal.aborted) throw new AccountError("cancelled", "The sign-in was cancelled.");
        if (this.now() > Date.parse(started.expires) + 30_000)
          throw new AccountError("sign-in-over", "The e-mail's link was not confirmed within 15 minutes.");
        let answer: { status: "waiting" } | ({ status: "signed-in" } & Session);
        try {
          answer = await this.call("/auth/poll", { code: started.code });
        } catch (error) {
          // A moment without the internet does not end the sign-in.
          if (error instanceof AccountError && error.code === "unreachable") continue;
          throw error;
        }
        if (stop.signal.aborted) throw new AccountError("cancelled", "The sign-in was cancelled.");
        if (answer.status === "signed-in") {
          this.write({ session: answer.session, email: answer.email, expires: answer.expires });
          break;
        }
      }
    } catch (error) {
      const failure =
        error instanceof AccountError ? error : new AccountError("failed", `The sign-in failed: ${String(error)}`);
      // A sign-in replaced or cancelled is no failure to show.
      if (failure.code !== "cancelled" && (this.signingIn?.stop === stop || !this.signingIn))
        this.lastError = failure.code;
      throw failure;
    } finally {
      if (this.signingIn?.stop === stop) this.signingIn = undefined;
      this.changed();
    }
    return this.state();
  }

  /** Stops waiting for the link; the e-mail's link then signs this computer in no more. */
  cancelSignIn() {
    if (!this.signingIn) return;
    this.signingIn.stop.abort();
    this.signingIn = undefined;
    this.lastError = undefined;
    this.changed();
  }

  /** Signs out here and ends the session at the hosting, if it answers. */
  async signOut() {
    const session = this.session();
    this.forget();
    if (session) await this.call("/auth/sign-out", undefined, session).catch(() => undefined);
  }

  /** The account as the hosting knows it, with its websites; a session it refuses signs the maker out. */
  async account() {
    const session = this.session();
    if (!session) throw new AccountError("signed-out", "Sign in to your Spaka account.");
    try {
      return await this.call<{
        account: { id: string; email: string; created: string };
        sites: { name: string; url: string }[];
      }>("/account", undefined, session);
    } catch (error) {
      if (error instanceof AccountError && error.code === "signed-out") this.forget();
      throw error;
    }
  }

  private forget() {
    rmSync(this.file, { force: true });
    this.lastError = undefined;
    this.changed();
  }

  private changed() {
    this.deps.onChange?.(this.state());
  }

  /** One call to the hosting's API; its errors by their code. */
  private async call<T>(path: string, body?: object, session?: string): Promise<T> {
    let response: Response;
    try {
      response = await (this.deps.fetch ?? fetch)(`${this.api}${path}`, {
        method: body || path === "/auth/sign-out" ? "POST" : "GET",
        headers: {
          ...(body ? { "content-type": "application/json" } : {}),
          ...(session ? { authorization: `Bearer ${session}` } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new AccountError("unreachable", "Spaka's hosting does not answer. Check the internet connection.");
    }
    if (response.status === 204) return undefined as T;
    const json = (await response.json().catch(() => undefined)) as
      | (T & { error?: { code?: string; message?: string } })
      | undefined;
    if (response.ok && json) return json;
    const code = json?.error?.code;
    const known = ["bad-email", "too-many-sign-ins", "sign-in-over", "signed-out"] as const;
    const message = json?.error?.message ?? `Spaka's hosting answered ${response.status}.`;
    throw new AccountError(known.find((k) => k === code) ?? "failed", message);
  }

  private read(): Session | undefined {
    if (!existsSync(this.file)) return undefined;
    try {
      const session = JSON.parse(this.deps.vault.decrypt(readFileSync(this.file))) as Session;
      if (!session.session || Date.parse(session.expires) <= this.now()) return undefined;
      return session;
    } catch {
      return undefined;
    }
  }

  private write(session: Session) {
    writeFileSync(`${this.file}.tmp`, this.deps.vault.encrypt(JSON.stringify(session)));
    renameSync(`${this.file}.tmp`, this.file);
  }
}

/** The computer's name as the maker knows it: the host name without its ".local". */
export const deviceName = (hostname: string) =>
  hostname.replace(/\.(local|lan|home)$/i, "").slice(0, 80) || "a computer";
