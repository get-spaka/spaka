// Connecting a project to its git repository, and disconnecting it (Q720,
// Q721, Q731). What is kept is in Spaka's data, never in the project folder
// (Q723): `projects/<id>/git-sync.json` for the settings, `git-sync-token.bin`
// for the access token, encrypted by the vault, and `git/` for the local
// repository. A project also opens from its repository, keeping its
// identifier (Q730, Q731).
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { GitSyncCheck, GitSyncOutcome, GitSyncRequest } from "../../shared/ipc";
import { readProjectFile } from "../projects";
import { replaceFile } from "../replace-file";
import { openSealed, type Vault } from "../sealed";
import { blobId, checkBranch, type GitEngine, GitSyncError, type Identity, type Probe } from "./engine";
import { writablePath, writeIntoFolder } from "./into-folder";
import type { HttpAuth } from "./iso-git";
import { openEngine } from "./open";
import { synced, syncedFiles } from "./synced";
import { type FoundGit, findGit } from "./system-git";

// On Windows, a file git has just written stays held a moment (by the system's
// antivirus, among others), and a folder's removal is refused: it is tried
// again, without blocking the app, for a second and a half at most (each wait
// 100 ms longer than the last).
const AGAIN = { recursive: true, force: true, maxRetries: 5, retryDelay: 100 };

/** Removes a folder left after the work, without ever putting its failure in place of the work's answer. */
async function leave(folder: string): Promise<void> {
  await rm(folder, AGAIN).catch(() => {});
}

/** How a project is synced, as kept in Spaka's data. */
export type GitSyncSettings = {
  /** The repository's address, as the maker gave it. */
  url: string;
  /** The one branch the project is synced with (Q727). */
  branch: string;
  /** The git chosen when it was connected (Q722), kept: the maker's, or isomorphic-git. */
  engine: "system" | "isomorphic";
  /** For isomorphic-git: an access token kept in the vault, or the GitHub connection's. */
  signIn?: "token" | "github";
  /** For isomorphic-git: who the maker is in the commits, as they gave it once (Q726). */
  maker?: Identity;
  connectedAt: number;
  /** When the project and the repository were last in step. */
  lastSynced?: number;
  /** Connected again to a repository that holds the project in no state it was in: the next sync settles it (Q728). */
  diverged?: boolean;
};

export type ConnectRequest = GitSyncRequest;
export type ConnectOutcome = GitSyncOutcome;
export type { GitSyncCheck };

export type GitSyncDeps = {
  /** Spaka's folder for what belongs to a project but not to its folder. */
  dataFor(id: string): string;
  vault: Vault;
  /** The GitHub connection's token, for a repository on github.com (Q722). */
  githubToken?: () => Promise<string>;
  /** The maker's git, or null for none; looked for when left out. */
  git?: FoundGit | null;
  /** Who Spaka is in the commits; by the repository's host when left out (Q726, Q739). */
  spaka?: Identity;
  now?: () => number;
};

/** The message of the first commit Spaka makes in a repository. */
export const FIRST_COMMIT = "Start syncing with Spaka";

/** How many commits of the repository are looked through for the state the project is in. */
const LOOK_BACK = 200;

export class GitSync {
  /** One change at a time per project. */
  private readonly busy = new Map<string, Promise<unknown>>();

  constructor(private readonly deps: GitSyncDeps) {}

  private file(id: string) {
    return join(this.deps.dataFor(id), "git-sync.json");
  }

  private tokenFile(id: string) {
    return join(this.deps.dataFor(id), "git-sync-token.bin");
  }

  private gitDir(id: string) {
    return join(this.deps.dataFor(id), "git");
  }

  private now() {
    return (this.deps.now ?? Date.now)();
  }

  /** The project's Git sync, or undefined when it has none. */
  settings(id: string): GitSyncSettings | undefined {
    try {
      return JSON.parse(readFileSync(this.file(id), "utf8")) as GitSyncSettings;
    } catch {
      return undefined;
    }
  }

  /** Changes what is kept of a connected project's Git sync. */
  update(id: string, change: Partial<GitSyncSettings>): GitSyncSettings | undefined {
    const settings = this.settings(id);
    if (!settings) return undefined;
    const next = { ...settings, ...change };
    for (const key of Object.keys(next) as (keyof GitSyncSettings)[]) if (next[key] === undefined) delete next[key];
    this.save(id, next);
    return next;
  }

  private save(id: string, settings: GitSyncSettings) {
    writeFileSync(this.file(id), `${JSON.stringify(settings, null, 2)}\n`);
  }

  /** The engine of a connected project, signed in as it was connected. */
  async engine(project: { id: string; path: string }): Promise<GitEngine> {
    const settings = this.settings(project.id);
    if (!settings) throw new GitSyncError("failed", "This website or app isn't synced with a repository.");
    let git: FoundGit | null = null;
    if (settings.engine === "system") {
      git = this.found() ?? null;
      if (!git)
        throw new GitSyncError(
          "failed",
          "Spaka can't find git on this computer anymore. Install it again, or disconnect the repository and connect it again.",
        );
    }
    return openEngine({
      gitDir: this.gitDir(project.id),
      workTree: project.path,
      url: settings.url,
      auth: git ? undefined : await this.auth(project.id, settings),
      git,
    });
  }

  /** The maker's git, when this computer has one (Q722). */
  found(): FoundGit | undefined {
    return this.deps.git === undefined ? findGit() : (this.deps.git ?? undefined);
  }

  private async auth(id: string, settings: GitSyncSettings): Promise<HttpAuth | undefined> {
    if (settings.signIn === "github") return this.githubAuth();
    if (settings.signIn === "token" && existsSync(this.tokenFile(id)))
      return {
        username: tokenUser(settings.url),
        // Sealed again when its seal is stale, as a keyring installed since (Q820): whole, and only
        // over the very token read, so that a disconnection or a new token meanwhile stands.
        password: await (async () => {
          const file = this.tokenFile(id);
          const read = readFileSync(file);
          return openSealed(
            this.deps.vault,
            read,
            (token) =>
              void this.deps.vault
                .encrypt(token)
                .then((data) => {
                  if (!existsSync(file) || !readFileSync(file).equals(read)) return;
                  writeFileSync(`${file}.tmp`, data, { mode: 0o600 });
                  replaceFile(`${file}.tmp`, file);
                })
                .catch(() => {}),
          );
        })(),
      };
    return undefined;
  }

  private async githubAuth(): Promise<HttpAuth> {
    if (!this.deps.githubToken)
      throw new GitSyncError("refused", "Connect your GitHub account first, in the Publish dialog.");
    return { username: "x-access-token", password: await this.deps.githubToken() };
  }

  /**
   * What connecting would do, without doing it: the repository reached, empty
   * or holding this same project (Q721), and who the maker is when their git
   * says. Refused as connecting would be; nothing is kept.
   */
  check(project: { id: string; path: string }, request: ConnectRequest): Promise<GitSyncCheck> {
    return this.one(project.id, () => this.attempt(project, request, true));
  }

  /**
   * Connects a project to an empty repository, or to one that already holds
   * this same project (Q721). Nothing is kept when it fails.
   */
  async connect(project: { id: string; path: string }, request: ConnectRequest): Promise<ConnectOutcome> {
    return (await this.one(project.id, () => this.attempt(project, request, false))).outcome;
  }

  private async attempt(
    project: { id: string; path: string },
    request: ConnectRequest,
    dry: boolean,
  ): Promise<GitSyncCheck> {
    if (this.settings(project.id))
      throw new GitSyncError("connected", "This website or app is already synced with a repository.");
    const url = request.url.trim();
    if (!url) throw new GitSyncError("failed", "Give the repository's address.");
    const branch = checkBranch(request.branch?.trim() || "main");
    const git = this.found();
    const signIn = git ? undefined : request.github ? "github" : request.token ? "token" : undefined;
    if (signIn === "github" && !/^https:\/\/github\.com\//i.test(url))
      throw new GitSyncError("failed", "The GitHub connection only reaches repositories on github.com.");
    const auth =
      signIn === "github"
        ? await this.githubAuth()
        : signIn === "token"
          ? { username: tokenUser(url), password: request.token as string }
          : undefined;
    const gitDir = this.gitDir(project.id);
    await rm(gitDir, AGAIN);
    let kept = false;
    try {
      const engine = openEngine({ gitDir, workTree: project.path, url, auth, git: git ?? null });
      const probe = await engine.probe(url);
      const maker = request.maker ?? (await engine.identity());
      if (!maker && !dry) throw new GitSyncError("identity", "Give the name and e-mail your commits are signed with.");
      await engine.init(branch);
      const outcome = await this.start(engine, url, project, branch, probe, maker as Identity, dry);
      const found = { outcome, engine: engine.kind, ...(git ? { git: git.version } : {}), ...(maker ? { maker } : {}) };
      if (dry) return found;
      if (signIn === "token")
        writeFileSync(this.tokenFile(project.id), await this.deps.vault.encrypt(request.token as string), {
          mode: 0o600,
        });
      const now = this.now();
      this.save(project.id, {
        url,
        branch,
        engine: engine.kind,
        ...(signIn ? { signIn } : {}),
        // Who the maker is, when they said it, or when no git of theirs will say it again.
        ...(request.maker || engine.kind === "isomorphic" ? { maker } : {}),
        connectedAt: now,
        ...(outcome === "started" || outcome === "in-step" ? { lastSynced: now } : {}),
        ...(outcome === "diverged" ? { diverged: true } : {}),
      });
      kept = true;
      return found;
    } finally {
      if (!kept) await leave(gitDir);
    }
  }

  /** The repository's first commit, or this project found again in it. */
  private async start(
    engine: GitEngine,
    url: string,
    project: { id: string; path: string },
    branch: string,
    { branches, head }: Probe,
    maker: Identity,
    dry: boolean,
  ): Promise<ConnectOutcome> {
    const spaka = this.deps.spaka ?? spakaFor(url);
    const files = syncedFiles(project.path);
    const message = () => `${FIRST_COMMIT}\n\nCo-authored-by: ${maker.name} <${maker.email}>`;
    const first = async (): Promise<ConnectOutcome> => {
      if (dry) return "started";
      await engine.commit(files, message(), spaka, spaka);
      const pushed = await engine.push(branch);
      if (pushed.ok) return "started";
      if (pushed.reason === "behind")
        throw new GitSyncError("not-empty", "Someone pushed to this repository meanwhile. Try again.");
      throw new GitSyncError("rejected", pushed.message);
    };
    const names = Object.keys(branches);
    if (!names.length) return first();

    // Not empty: only this same project may be there (Q721, Q731).
    const which = branches[branch] ? branch : head && branches[head] ? head : (names.sort()[0] as string);
    const tip = await engine.fetch(which);
    const kept = tip ? await engine.read(tip, ".spaka/project.json") : undefined;
    let id: unknown;
    try {
      id = kept ? JSON.parse(kept.toString("utf8"))?.id : undefined;
    } catch {}
    if (id !== project.id)
      throw new GitSyncError(
        id ? "other-project" : "not-empty",
        id
          ? "This repository holds another website or app. Give the address of an empty repository."
          : "This repository isn't empty. Give the address of an empty repository, or of one this website or app was synced with.",
      );
    if (!readProjectFile(project.path)) throw new GitSyncError("failed", "This folder is no longer a project.");

    // The state the project is in, looked for among the repository's last commits.
    const current = new Map(files.map((f) => [f, blobId(readFileSync(join(project.path, f)))]));
    let base: string | undefined;
    for (const commit of await engine.log(which, LOOK_BACK))
      if (same(syncedOnly(await engine.files(commit)), current)) {
        base = commit;
        break;
      }
    if (which !== branch) {
      // A branch it doesn't have yet: made from the project as it is (Q727), on the state it was found in, or else the branch looked at.
      if (!dry) await engine.adopt(base ?? (tip as string));
      return first();
    }
    if (dry) return !base ? "diverged" : base === tip ? "in-step" : "behind";
    if (!base) {
      // The project's own state, on no common commit: the next sync takes the conflict's way (Q728).
      await engine.commit(files, message(), spaka, spaka);
      return "diverged";
    }
    await engine.adopt(base);
    return base === tip ? "in-step" : "behind";
  }

  /** Stops syncing: the repository and the project stay as they are; the local repository, the settings and the token are forgotten (Q721). */
  /**
   * A project opened from its repository (Q730, Q731): the Spaka project it
   * holds, its files written into the folder `place` gives for it (which
   * refuses a project already on this computer), then connected as any
   * project, found in step. A repository without one is refused.
   */
  async clone(
    request: ConnectRequest,
    place: (found: { id: string; name: string }) => string,
  ): Promise<{ id: string; name: string; path: string }> {
    const url = request.url.trim();
    if (!url) throw new GitSyncError("failed", "Give the repository's address.");
    const git = this.found();
    if (!git && request.github && !/^https:\/\/github\.com\//i.test(url))
      throw new GitSyncError("failed", "The GitHub connection only reaches repositories on github.com.");
    const auth = git
      ? undefined
      : request.github
        ? await this.githubAuth()
        : request.token
          ? { username: tokenUser(url), password: request.token }
          : undefined;
    const temp = mkdtempSync(join(tmpdir(), "spaka-clone-"));
    let made: string | undefined;
    try {
      mkdirSync(join(temp, "tree"));
      const engine = openEngine({
        gitDir: join(temp, "git"),
        workTree: join(temp, "tree"),
        url,
        auth,
        git: git ?? null,
      });
      const { branches, head } = await engine.probe(url);
      const names = Object.keys(branches).sort();
      const asked = request.branch?.trim();
      const branch =
        asked && branches[asked] ? asked : head && branches[head] ? head : branches.main ? "main" : names[0];
      const none = () => new GitSyncError("no-project", "This repository doesn't hold a Spaka website or app.");
      if (!branch) throw none();
      await engine.init(branch);
      const tip = await engine.fetch(branch);
      const kept = tip ? await engine.read(tip, ".spaka/project.json") : undefined;
      let found: { id?: unknown; name?: unknown } | undefined;
      try {
        found = kept ? JSON.parse(kept.toString("utf8")) : undefined;
      } catch {}
      if (!tip || typeof found?.id !== "string" || !found.id) throw none();
      const id = found.id;
      const name = typeof found.name === "string" && found.name.trim() ? found.name.trim() : "Untitled";
      const path = place({ id, name });
      // The connection of a folder no longer on this computer is forgotten.
      if (this.settings(id)) await this.disconnect(id);
      mkdirSync(path, { recursive: true });
      made = path;
      for (const file of (await engine.files(tip)).keys()) {
        if (!writablePath(file)) continue;
        const content = await engine.read(tip, file);
        if (!content) continue;
        writeIntoFolder(path, file, content);
      }
      await this.connect({ id, path }, { ...request, url, branch });
      made = undefined;
      return { id, name, path };
    } finally {
      await leave(temp);
      if (made) await leave(made);
    }
  }

  /** The repository's branches, by name (Q727). */
  async branches(project: { id: string; path: string }): Promise<string[]> {
    const settings = this.settings(project.id);
    if (!settings) throw new GitSyncError("failed", "This website or app isn't synced with a repository.");
    const engine = await this.engine(project);
    return Object.keys((await engine.probe(settings.url)).branches).sort();
  }

  disconnect(id: string): Promise<void> {
    return this.one(id, async () => {
      // A local repository left behind is removed by the next connection.
      await leave(this.gitDir(id));
      rmSync(this.tokenFile(id), { force: true });
      rmSync(this.file(id), { force: true });
    });
  }

  private one<T>(id: string, work: () => Promise<T>): Promise<T> {
    const before = this.busy.get(id) ?? Promise.resolve();
    const next = before.catch(() => {}).then(work);
    this.busy.set(id, next);
    void next
      .catch(() => {})
      .finally(() => {
        if (this.busy.get(id) === next) this.busy.delete(id);
      });
    return next;
  }
}

/** A commit's files that Spaka syncs: the repository's own (a `.github`, say) don't tell the project's state. */
function syncedOnly(files: Map<string, string>): Map<string, string> {
  return new Map([...files].filter(([path]) => synced(path)));
}

function same(a: Map<string, string>, b: Map<string, string>): boolean {
  if (a.size !== b.size) return false;
  for (const [path, id] of a) if (b.get(path) !== id) return false;
  return true;
}

/** The Spaka Publish app's bot on GitHub, whose avatar GitHub shows on the commits signed with its address (Q739). */
export const SPAKA_ON_GITHUB: Identity = {
  name: "Spaka",
  email: "363476366+spaka-publish[bot]@users.noreply.github.com",
};
/** Spaka on any other host (Q739). */
export const SPAKA: Identity = { name: "Spaka", email: "noreply@spaka.app" };

/** Who Spaka is in the commits of a repository, by its host (Q739). */
export function spakaFor(url: string): Identity {
  return host(url) === "github.com" ? SPAKA_ON_GITHUB : SPAKA;
}

/** The host of a repository's address, HTTPS or SSH, in lower case. */
function host(url: string): string {
  const scp = /^[\w.-]+@([^:/]+):/.exec(url);
  if (scp) return scp[1]!.toLowerCase();
  return /^[a-z+]+:\/\/(?:[^@/]*@)?([^/:]+)/i.exec(url)?.[1]?.toLowerCase() ?? "";
}

/** The user name a host takes with an access token over HTTPS: the token is what signs in. */
export function tokenUser(url: string): string {
  const name = host(url);
  if (name === "bitbucket.org") return "x-token-auth";
  if (name === "gitlab.com" || name.startsWith("gitlab.")) return "oauth2";
  return "x-access-token";
}
