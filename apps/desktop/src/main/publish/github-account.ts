// The maker's GitHub account, for publishing on GitHub Pages (Q587, Q589):
// connected in two steps through the Spaka Publish GitHub App, which only
// changes the repositories it creates. First a code the maker enters on
// github.com (the device flow: the app holds the Client ID only, no secret);
// then the app's install on the maker's account, without which GitHub refuses
// everything (spike 5). The token lasts 8 hours and is renewed for 6 months,
// a new refresh token each time; both are kept encrypted by the system
// keychain on this machine, as the Spaka account's session is.
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { GitHubAccountError, GitHubAccountState } from "../../shared/ipc";
import type { Vault } from "../connectors/connectors";

/** The Spaka Publish GitHub App, registered under get-spaka (slice 9, step 0). */
export const GITHUB_APP = { clientId: "Iv23li1hPXUxVGfByEho", slug: "spaka-publish" };
export const GITHUB_WEB = "https://github.com";
export const GITHUB_API = "https://api.github.com";

/** Why the account could not do what was asked, by the code the app words. */
export class GitHubError extends Error {
  constructor(
    readonly code: GitHubAccountError,
    message: string,
  ) {
    super(message);
  }
}

export type GitHubDeps = {
  userData: string;
  vault: Vault;
  /** github.com and api.github.com, unless a check's fake stands for them. */
  web?: string;
  api?: string;
  app?: { clientId: string; slug: string };
  fetch?: typeof fetch;
  now?: () => number;
  /** Waits between two polls; the tests make it instant. */
  wait?: (ms: number, signal: AbortSignal) => Promise<void>;
  onChange?: (state: GitHubAccountState) => void;
};

/** What is kept: the token and its renewal, the account, and the app's install once found. */
type Kept = {
  token: string;
  tokenExpires: number;
  refresh: string;
  refreshExpires: number;
  login: string;
  install?: { id: number; selection: "all" | "selected" };
};

type DeviceCode = {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
};
type TokenAnswer = {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  refresh_token_expires_in?: number;
  error?: string;
  error_description?: string;
};

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });

/** How often the app's install is looked for while the maker is on GitHub's page. */
const INSTALL_POLL = 3_000;
/** A token renewed this long before it ends, so that no call meets it ended. */
const RENEW_BEFORE = 5 * 60_000;

export class GitHubAccount {
  private readonly file: string;
  private readonly web: string;
  private readonly api: string;
  private readonly app: { clientId: string; slug: string };
  /** The connection under way: the code shown, or the install waited for. */
  private connecting: { stop: AbortController; code?: { code: string; url: string; expires: string } } | undefined;
  private lastError: GitHubAccountError | undefined;
  private renewing: Promise<Kept> | undefined;

  constructor(private readonly deps: GitHubDeps) {
    this.file = join(deps.userData, "github-account.bin");
    this.web = (deps.web ?? GITHUB_WEB).replace(/\/$/, "");
    this.api = (deps.api ?? GITHUB_API).replace(/\/$/, "");
    this.app = deps.app ?? GITHUB_APP;
  }

  private now() {
    return (this.deps.now ?? Date.now)();
  }

  /** A page of github.com (a repository's), or the fake's in the checks. */
  webUrl(path: string): string {
    return `${this.web}/${path.replace(/^\//, "")}`;
  }

  /** GitHub's page that installs the app on the maker's account (Q589, step 2). */
  installUrl(): string {
    return `${this.web}/apps/${this.app.slug}/installations/new`;
  }

  /** The app's install on the account, once found: its repositories are read through it (Q590). */
  installId(): number | undefined {
    return this.read()?.install?.id;
  }

  /** GitHub's page of the app's install, where the maker changes or removes it. */
  manageUrl(): string | undefined {
    const install = this.read()?.install;
    return install ? `${this.web}/settings/installations/${install.id}` : undefined;
  }

  /** The page where the code is entered, and the code, while step 1 waits. */
  codePage(): { code: string; url: string } | undefined {
    return this.connecting?.code;
  }

  state(): GitHubAccountState {
    const kept = this.read();
    if (this.connecting?.code)
      return { status: "code", code: this.connecting.code.code, expires: this.connecting.code.expires };
    if (kept?.install) return { status: "connected", login: kept.login, installed: kept.install.selection };
    if (kept) return { status: "install", login: kept.login, waiting: !!this.connecting };
    return { status: "signed-out", ...(this.lastError ? { error: this.lastError } : {}) };
  }

  /**
   * Connects the account: the code, then the app's install, each waited for.
   * Resolves once connected, rejects when it is over, cancelled or failed. A
   * new connection replaces one still waiting. With a token kept and only the
   * install missing, it waits for the install alone.
   */
  async connect(): Promise<GitHubAccountState> {
    this.connecting?.stop.abort();
    const stop = new AbortController();
    const mine = { stop } as NonNullable<typeof this.connecting>;
    this.connecting = mine;
    this.lastError = undefined;
    try {
      if (!this.read()) await this.enterCode(mine);
      await this.waitForInstall(stop.signal);
    } catch (error) {
      const failure =
        error instanceof GitHubError ? error : new GitHubError("failed", `Connecting GitHub failed: ${String(error)}`);
      if (failure.code !== "cancelled" && this.connecting === mine) this.lastError = failure.code;
      throw failure;
    } finally {
      if (this.connecting === mine) this.connecting = undefined;
      this.changed();
    }
    return this.state();
  }

  /** Step 1: the device flow, its code shown until the maker enters it on GitHub. */
  private async enterCode(mine: NonNullable<typeof this.connecting>) {
    const { signal } = mine.stop;
    const device = await this.post<DeviceCode & { error?: string }>("/login/device/code", {
      client_id: this.app.clientId,
    });
    if (!device.device_code) throw new GitHubError("failed", `GitHub gave no code (${device.error ?? "no answer"}).`);
    if (signal.aborted) throw cancelled();
    const ends = this.now() + device.expires_in * 1000;
    mine.code = { code: device.user_code, url: device.verification_uri, expires: new Date(ends).toISOString() };
    this.changed();
    let interval = Math.max(5, device.interval) * 1000;
    const wait = this.deps.wait ?? sleep;
    for (;;) {
      await wait(interval, signal);
      if (signal.aborted) throw cancelled();
      if (this.now() > ends) throw new GitHubError("code-over", "The code was not entered within 15 minutes.");
      let answer: TokenAnswer;
      try {
        answer = await this.post<TokenAnswer>("/login/oauth/access_token", {
          client_id: this.app.clientId,
          device_code: device.device_code,
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        });
      } catch (error) {
        // A moment without the internet does not end the connection.
        if (error instanceof GitHubError && error.code === "unreachable") continue;
        throw error;
      }
      if (signal.aborted) throw cancelled();
      if (answer.error === "authorization_pending") continue;
      if (answer.error === "slow_down") {
        interval += 5_000;
        continue;
      }
      if (answer.error === "expired_token") throw new GitHubError("code-over", "The code was not entered in time.");
      if (answer.error === "access_denied") throw new GitHubError("denied", "Spaka was not allowed on GitHub.");
      if (!answer.access_token)
        throw new GitHubError("failed", answer.error_description ?? `GitHub answered ${answer.error ?? "nothing"}.`);
      const token = this.kept(answer, "");
      const user = await this.get<{ login: string }>("/user", token.token);
      this.write({ ...token, login: user.login });
      // Said by the install's step: ticked at once when the app is installed already (Q589).
      mine.code = undefined;
      return;
    }
  }

  /** Step 2: the app's install on the maker's account, looked for until found. */
  private async waitForInstall(signal: AbortSignal) {
    const wait = this.deps.wait ?? sleep;
    for (let first = true; ; first = false) {
      if (signal.aborted) throw cancelled();
      try {
        if (await this.findInstall()) return;
      } catch (error) {
        if (!(error instanceof GitHubError && error.code === "unreachable")) throw error;
      }
      if (first) this.changed();
      await wait(INSTALL_POLL, signal);
    }
  }

  /**
   * Reads the app's install on the maker's account again, keeping what it
   * finds: false when the maker has none (never installed, or removed since).
   */
  async findInstall(): Promise<boolean> {
    const kept = await this.fresh();
    const answer = await this.get<{
      installations: { id: number; repository_selection: "all" | "selected"; account?: { login?: string } }[];
    }>("/user/installations", kept.token);
    const found =
      answer.installations.find((i) => i.account?.login?.toLowerCase() === kept.login.toLowerCase()) ??
      answer.installations[0];
    const now = this.read();
    if (!now) return false;
    const install = found ? { id: found.id, selection: found.repository_selection } : undefined;
    if (install?.id !== now.install?.id || install?.selection !== now.install?.selection) {
      const { install: _, ...rest } = now;
      this.write(install ? { ...rest, install } : rest);
      this.changed();
    }
    return !!install;
  }

  /** Stops the connection under way; a token got at step 1 is forgotten too. */
  cancel() {
    if (!this.connecting) return;
    this.connecting.stop.abort();
    this.connecting = undefined;
    this.lastError = undefined;
    if (!this.read()?.install) rmSync(this.file, { force: true });
    this.changed();
  }

  /**
   * Forgets the account on this computer. Without a secret, the app cannot
   * revoke GitHub's token itself: it ends within 8 hours; the install stays
   * until the maker removes it on GitHub (Manage on GitHub).
   */
  disconnect() {
    this.connecting?.stop.abort();
    this.connecting = undefined;
    rmSync(this.file, { force: true });
    this.lastError = undefined;
    this.changed();
  }

  /** The account's name, once connected. */
  login(): string | undefined {
    return this.read()?.login;
  }

  /**
   * A token to call GitHub's API with, renewed first when it ends soon. A
   * renewal GitHub refuses (6 months gone, the app's access revoked) forgets
   * the account: the maker connects again.
   */
  async token(): Promise<string> {
    return (await this.fresh()).token;
  }

  /** One call to GitHub's API as the maker, through the app; a refused token is renewed once. */
  async request(path: string, init: { method?: string; body?: unknown } = {}): Promise<Response> {
    const send = async (token: string) => {
      try {
        return await (this.deps.fetch ?? fetch)(`${this.api}${path}`, {
          method: init.method ?? "GET",
          headers: {
            authorization: `Bearer ${token}`,
            accept: "application/vnd.github+json",
            "x-github-api-version": "2022-11-28",
            ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
          },
          ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
          signal: AbortSignal.timeout(30_000),
        });
      } catch {
        throw new GitHubError("unreachable", "GitHub does not answer. Check the internet connection.");
      }
    };
    const first = await send(await this.token());
    if (first.status !== 401) return first;
    return send((await this.renew()).token);
  }

  private async fresh(): Promise<Kept> {
    const kept = this.read();
    if (!kept) throw new GitHubError("signed-out", "Connect your GitHub account.");
    if (kept.tokenExpires - this.now() > RENEW_BEFORE) return kept;
    return this.renew();
  }

  private renew(): Promise<Kept> {
    this.renewing ??= (async () => {
      const kept = this.read();
      if (!kept) throw new GitHubError("signed-out", "Connect your GitHub account.");
      if (kept.refreshExpires <= this.now()) return this.forgotten();
      const answer = await this.post<TokenAnswer>("/login/oauth/access_token", {
        client_id: this.app.clientId,
        grant_type: "refresh_token",
        refresh_token: kept.refresh,
      });
      if (!answer.access_token) return this.forgotten();
      const next = { ...kept, ...this.kept(answer, kept.refresh) };
      this.write(next);
      return next;
    })().finally(() => {
      this.renewing = undefined;
    });
    return this.renewing;
  }

  /** GitHub refused to renew the token: the account is forgotten, and the maker connects again. */
  private forgotten(): never {
    rmSync(this.file, { force: true });
    this.lastError = "signed-out";
    this.changed();
    throw new GitHubError("signed-out", "GitHub no longer lets Spaka publish: connect your GitHub account again.");
  }

  /** The token and its renewal from GitHub's answer; each renewal gives a new refresh token (spike 5). */
  private kept(answer: TokenAnswer, refresh: string): Omit<Kept, "login" | "install"> {
    const now = this.now();
    return {
      token: answer.access_token!,
      tokenExpires: now + (answer.expires_in ?? 8 * 3600) * 1000,
      refresh: answer.refresh_token ?? refresh,
      refreshExpires: now + (answer.refresh_token_expires_in ?? 182 * 86400) * 1000,
    };
  }

  private changed() {
    this.deps.onChange?.(this.state());
  }

  /** A form to github.com (the device flow, the token): GitHub answers its errors with a 200 and an error field. */
  private async post<T>(path: string, body: object): Promise<T> {
    let response: Response;
    try {
      response = await (this.deps.fetch ?? fetch)(`${this.web}${path}`, {
        method: "POST",
        headers: { accept: "application/json", "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new GitHubError("unreachable", "GitHub does not answer. Check the internet connection.");
    }
    const json = (await response.json().catch(() => undefined)) as T | undefined;
    if (!json) throw new GitHubError("failed", `GitHub answered ${response.status}.`);
    return json;
  }

  private async get<T>(path: string, token: string): Promise<T> {
    let response: Response;
    try {
      response = await (this.deps.fetch ?? fetch)(`${this.api}${path}`, {
        headers: {
          authorization: `Bearer ${token}`,
          accept: "application/vnd.github+json",
          "x-github-api-version": "2022-11-28",
        },
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new GitHubError("unreachable", "GitHub does not answer. Check the internet connection.");
    }
    if (response.status === 401) throw new GitHubError("signed-out", "GitHub refused the token.");
    if (!response.ok) throw new GitHubError("failed", `GitHub answered ${response.status} to ${path}.`);
    return (await response.json()) as T;
  }

  private read(): Kept | undefined {
    if (!existsSync(this.file)) return undefined;
    try {
      const kept = JSON.parse(this.deps.vault.decrypt(readFileSync(this.file))) as Kept;
      return kept.token && kept.login ? kept : undefined;
    } catch {
      return undefined;
    }
  }

  private write(kept: Kept) {
    writeFileSync(`${this.file}.tmp`, this.deps.vault.encrypt(JSON.stringify(kept)));
    renameSync(`${this.file}.tmp`, this.file);
  }
}

const cancelled = () => new GitHubError("cancelled", "Connecting GitHub was cancelled.");
