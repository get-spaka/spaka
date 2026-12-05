// A connected project's Git sync at work, while it is open (Q725-Q729):
// each snapshot becomes a commit, pushed at once; the repository is checked
// at the opening, every 5 minutes and on Sync; what comes back is merged
// between two turns of the agent, as a snapshot of its own. A conflict, or a
// push the repository refuses, sends the project's version to `spaka-sync`
// and the project takes the repository's (Q728). A file too large for the
// host stops the sync, naming it (Q729). One thing at a time, in order.
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { GitSyncStatus } from "../../shared/ipc";
import type { Snapshot } from "../history/history";
import { blobId, checkBranch, type GitEngine, GitSyncError, type Identity } from "./engine";
import { type GitSync, type GitSyncSettings, spakaFor } from "./git-sync";
import { syncedFiles } from "./synced";

export type SyncerDeps = {
  project: { id: string; path: string };
  gitSync: GitSync;
  /** The project's history: what comes back from the repository is a snapshot of its own. */
  history: { snapshot(kind: "sync" | "outside", label: string): Snapshot | undefined; list(): Snapshot[] };
  /** Whether the agent is in a turn: what comes back waits for its end (Q725). */
  busy: () => boolean;
  onStatus: (status: GitSyncStatus) => void;
  /** Files came back from the repository and are in the folder now. */
  onReceived: (changed: string[]) => void;
  /** Who Spaka is in the commits; by the repository's host when left out (Q739). */
  spaka?: Identity;
  /** How often the repository is checked while the project is open: 5 minutes (Q725). */
  every?: number;
  /** How long before sending again, out of reach, after so many tries. */
  retry?: (tries: number) => number;
  now?: () => number;
};

/** The words of each kind of snapshot's commit (Q726). */
export const COMMIT_WORDS = {
  agent: "Changes by the agent",
  hand: "Edited by hand in Spaka",
  outside: "Changes made outside Spaka",
  restored: (label: string) => `Restored "${label}"`,
  restoredStart: "Restored the first version",
  merge: "Merge the repository's changes",
  conflict: "The repository's version",
  branch: (name: string) => `The branch ${name}`,
};

/** GitHub refuses a file over 100 MB (Q729); other hosts say theirs when they refuse a push. */
const GITHUB_LIMIT = 100 * 1024 * 1024;

const RETRIES = [15_000, 30_000, 60_000, 120_000, 300_000];

/** A commit's message for a snapshot: its title, the maker's message in its body, the maker as co-author (Q726). */
export function commitMessage(snapshot: Snapshot, maker: Identity): string | undefined {
  const words = COMMIT_WORDS;
  let title: string;
  let body = "";
  switch (snapshot.kind) {
    case "sync":
      return undefined;
    case "turn":
      title = firstLine(snapshot.title ?? "") || firstLine(snapshot.label) || words.agent;
      if (snapshot.label.trim() && snapshot.label.trim() !== title) body = snapshot.label.trim();
      break;
    case "hand":
      title = words.hand;
      body = snapshot.label.trim();
      break;
    case "restore":
      title = snapshot.label.trim() ? words.restored(firstLine(snapshot.label, 60)) : words.restoredStart;
      break;
    default:
      title = words.outside;
  }
  return [title, body, `Co-authored-by: ${maker.name} <${maker.email}>`].filter(Boolean).join("\n\n");
}

/** The first line of a text, cut to a commit title's length. */
function firstLine(text: string, max = 72): string {
  const line = text.trim().split("\n")[0]?.trim() ?? "";
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

/** The file a host's refusal names as too large, when it does. */
export function tooLarge(words: string): string | undefined {
  if (!/large file|file size limit|exceeds .*limit|too large|GH001/i.test(words)) return undefined;
  return (
    /File (\S+) is [\d.]+ ?[KMG]B/i.exec(words)?.[1] ??
    /\b([\w./-]+\.\w+)\b.*(?:exceeds|too large)/i.exec(words)?.[1] ??
    ""
  );
}

export class Syncer {
  private chain: Promise<unknown> = Promise.resolve();
  private engine: GitEngine | undefined;
  private maker: Identity | undefined;
  private state: GitSyncStatus["state"] = "in-step";
  private conflict: GitSyncStatus["conflict"];
  private stopped: GitSyncStatus["stopped"];
  /** What came back waits for the end of the agent's turn. */
  private pending = false;
  private tries = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private again: ReturnType<typeof setTimeout> | undefined;
  private closed = false;
  private last: GitSyncStatus | undefined;

  constructor(private readonly deps: SyncerDeps) {
    const settings = this.settings();
    this.last = {
      projectId: deps.project.id,
      url: settings.url,
      branch: settings.branch,
      state: "in-step",
      ...(settings.lastSynced ? { lastSynced: new Date(settings.lastSynced).toISOString() } : {}),
      waiting: 0,
      recent: [],
    };
  }

  /** Checks the repository now, then every 5 minutes (Q725). */
  start(): void {
    this.sync();
    this.timer = setInterval(() => this.sync(), this.deps.every ?? 5 * 60_000);
    this.timer.unref?.();
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearInterval(this.timer);
    if (this.again) clearTimeout(this.again);
  }

  /** The state as last told. */
  status(): GitSyncStatus | undefined {
    return this.last;
  }

  /** Waits for what was asked so far. */
  idle(): Promise<void> {
    return this.chain.then(() => undefined);
  }

  /** A new snapshot: a commit, sent at once (Q725). */
  committed(snapshot: Snapshot): void {
    if (snapshot.kind === "sync") return;
    this.queue(async () => {
      if (!(await this.commit(snapshot))) return;
      await this.send(false);
    });
  }

  /** Checks the repository, brings back what's there, sends what waits. With `asked`, the maker's Sync: a stopped sync tries again. */
  sync(asked = false): Promise<void> {
    return this.queue(() => this.receive(asked));
  }

  /** The agent's turn ended: what came back meanwhile comes in now. */
  turnEnded(): void {
    if (this.pending) void this.sync();
  }

  /**
   * Another branch of the repository (Q727), never during the agent's turn:
   * what waits is sent first; then the folder takes the branch's version, as a
   * snapshot of its own, or a branch the repository doesn't have starts from
   * the project as it is. The version left stays in the history.
   */
  switchTo(name: string): Promise<"switched" | "created" | "same"> {
    const work = this.chain.then(async () => {
      const branch = checkBranch(name.trim());
      const settings = this.settings();
      if (branch === settings.branch) return "same" as const;
      if (this.deps.busy())
        throw new GitSyncError("busy", "The agent is at work: switch branch once its turn is over.");
      const engine = await this.open();
      // What waits goes first, and what came back comes in.
      await this.receive(true);
      if (this.state === "stopped" || ((await engine.head()) && (await engine.ahead(settings.branch)) > 0))
        throw new GitSyncError("unsent", this.stopped?.message ?? "");
      const tip = await engine.fetch(branch);
      let outcome: "switched" | "created";
      if (tip) {
        const changed = await this.write(tip);
        await engine.branchTo(branch, tip);
        this.deps.history.snapshot("sync", COMMIT_WORDS.branch(branch));
        this.deps.onReceived(changed);
        outcome = "switched";
      } else {
        const head = await engine.head();
        if (!head) throw new GitSyncError("failed", "Nothing to start the branch from.");
        await engine.branchTo(branch, head);
        const pushed = await engine.push(branch);
        if (!pushed.ok) throw new GitSyncError("rejected", "message" in pushed ? pushed.message : "");
        outcome = "created";
      }
      this.deps.gitSync.update(this.deps.project.id, { branch, diverged: undefined, lastSynced: this.now() });
      this.conflict = undefined;
      this.pending = false;
      this.state = "in-step";
      return outcome;
    });
    this.chain = work.catch(() => undefined).then(() => this.tell().catch(() => undefined));
    return work;
  }

  /** The conflict's notice put away (Q737). */
  dismiss(): void {
    this.conflict = undefined;
    if (this.state === "conflict") this.state = "in-step";
    void this.queue(() => this.tell());
  }

  private queue(work: () => Promise<void>): Promise<void> {
    const next = this.chain.then(async () => {
      if (this.closed) return;
      try {
        await work();
      } catch (error) {
        this.failed(error);
      }
      await this.tell().catch(() => undefined);
    });
    this.chain = next;
    return next;
  }

  private settings(): GitSyncSettings {
    const settings = this.deps.gitSync.settings(this.deps.project.id);
    if (!settings) throw new GitSyncError("failed", "This website or app isn't synced with a repository anymore.");
    return settings;
  }

  private async open(): Promise<GitEngine> {
    this.engine ??= await this.deps.gitSync.engine(this.deps.project);
    return this.engine;
  }

  private async who(): Promise<Identity> {
    if (!this.maker) {
      const settings = this.settings();
      this.maker = settings.maker ??
        (await (await this.open()).identity()) ?? { name: "Spaka", email: "noreply@spaka.app" };
    }
    return this.maker;
  }

  private spaka(): Identity {
    return this.deps.spaka ?? spakaFor(this.settings().url);
  }

  private now() {
    return (this.deps.now ?? Date.now)();
  }

  /** Commits the folder as it is; false when the sync is stopped by a file too large. */
  private async commit(snapshot: Snapshot): Promise<boolean> {
    const message = commitMessage(snapshot, await this.who());
    if (!message) return false;
    return this.commitFiles(message);
  }

  private async commitFiles(message: string): Promise<boolean> {
    const files = syncedFiles(this.deps.project.path);
    if (/^https:\/\/github\.com\/|^git@github\.com:|^ssh:\/\/git@github\.com\//i.test(this.settings().url)) {
      const big = files.find((f) => statSync(join(this.deps.project.path, f)).size > GITHUB_LIMIT);
      if (big) {
        this.stop("too-large", "", big);
        return false;
      }
    }
    if (this.stopped?.reason === "too-large") this.stopped = undefined;
    await (await this.open()).commit(files, message, this.spaka(), this.spaka());
    return true;
  }

  /** Pushes what waits; a repository that moved on is brought back first. */
  private async send(asked: boolean): Promise<void> {
    if (this.stopped && !asked) return;
    const engine = await this.open();
    const { branch } = this.settings();
    if (!(await engine.head())) return;
    if ((await engine.ahead(branch)) === 0 && (await engine.behind(branch)) === 0) return this.inStep();
    this.state = "syncing";
    await this.tell();
    const pushed = await engine.push(branch);
    if (pushed.ok) return this.inStep();
    if (pushed.reason === "behind") return this.receive(asked);
    const file = tooLarge(pushed.message);
    if (file !== undefined) return this.stop("too-large", pushed.message, file || undefined);
    await this.takeTheirs(pushed.message);
  }

  private async receive(asked: boolean): Promise<void> {
    if (this.stopped && !asked) return;
    if (asked) this.stopped = undefined;
    const engine = await this.open();
    const settings = this.settings();
    this.state = "syncing";
    await this.tell();
    // What changed in the folder since the last snapshot is the project's too.
    this.deps.history.snapshot("outside", "");
    if (
      !(await this.commitFiles(
        `${COMMIT_WORDS.outside}\n\nCo-authored-by: ${(await this.who()).name} <${(await this.who()).email}>`,
      ))
    )
      return;
    const tip = await engine.fetch(settings.branch);
    if (!tip) return this.send(asked);
    if (settings.diverged) {
      if (this.deps.busy()) return this.wait();
      return this.takeTheirs();
    }
    if ((await engine.behind(settings.branch)) === 0) return this.send(asked);
    if (this.deps.busy()) return this.wait();
    this.pending = false;
    const before = await engine.head();
    const incoming = await engine.recent(1, settings.branch);
    const merged = await engine.merge(settings.branch, COMMIT_WORDS.merge, this.spaka());
    if (merged.kind === "conflict") return this.takeTheirs();
    if (merged.kind !== "up-to-date") {
      const changed = await this.changed(before, merged.head);
      this.deps.history.snapshot("sync", incoming[0]?.title ?? "");
      this.deps.onReceived(changed);
    }
    await this.send(asked);
  }

  /** The agent is at work: what came back comes in at the end of its turn. */
  private async wait(): Promise<void> {
    this.pending = true;
    this.state = "in-step";
  }

  /**
   * Q728: the project's version goes to `spaka-sync` (or `spaka-sync-<date>`
   * when that branch holds someone else's commits), and the folder takes the
   * repository's, as a snapshot of its own; the one before stays in the history.
   */
  private async takeTheirs(refused?: string): Promise<void> {
    const engine = await this.open();
    const { branch } = this.settings();
    const mine = this.deps.history.list().at(-1)?.id;
    const day = new Date(this.now()).toISOString().slice(0, 10);
    const time = new Date(this.now()).toISOString().slice(11, 16).replace(":", "");
    let saved: string | undefined;
    for (const name of ["spaka-sync", `spaka-sync-${day}`, `spaka-sync-${day}-${time}`]) {
      const pushed = await engine.push(branch, name);
      if (pushed.ok) {
        saved = name;
        break;
      }
      if (pushed.reason === "refused") return this.stop("refused", refused ?? pushed.message);
    }
    if (!saved) return this.stop("failed", refused ?? "");
    const tip = await engine.fetch(branch);
    if (!tip) return this.stop("refused", refused ?? "");
    const changed = await this.write(tip);
    await engine.adopt(tip);
    this.deps.history.snapshot("sync", COMMIT_WORDS.conflict);
    this.deps.gitSync.update(this.deps.project.id, { diverged: undefined, lastSynced: this.now() });
    this.pending = false;
    this.state = "conflict";
    this.conflict = { branch: saved, ...(mine ? { mine } : {}), ...(refused ? { refused } : {}) };
    this.deps.onReceived(changed);
  }

  /** Writes a commit's files in the folder, and takes out those it doesn't have; the paths changed. */
  private async write(commit: string): Promise<string[]> {
    const engine = await this.open();
    const root = this.deps.project.path;
    const theirs = await engine.files(commit);
    const changed: string[] = [];
    for (const path of syncedFiles(root))
      if (!theirs.has(path)) {
        rmSync(join(root, path), { force: true });
        changed.push(path);
      }
    for (const [path, id] of theirs) {
      let now: string | undefined;
      try {
        now = blobId(readFileSync(join(root, path)));
      } catch {}
      if (now === id) continue;
      const content = await engine.read(commit, path);
      if (!content) continue;
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), content);
      changed.push(path);
    }
    return changed;
  }

  /** The paths two commits differ in. */
  private async changed(before: string | undefined, after: string): Promise<string[]> {
    const engine = await this.open();
    const a = before ? await engine.files(before) : new Map<string, string>();
    const b = await engine.files(after);
    return [...new Set([...a.keys(), ...b.keys()])].filter((p) => a.get(p) !== b.get(p)).sort();
  }

  private inStep(): void {
    this.tries = 0;
    if (this.again) clearTimeout(this.again);
    this.again = undefined;
    if (this.stopped?.reason !== "too-large") this.stopped = undefined;
    if (this.state !== "conflict") this.state = "in-step";
    this.deps.gitSync.update(this.deps.project.id, { lastSynced: this.now() });
  }

  private stop(reason: "too-large" | "refused" | "failed", message: string, file?: string): void {
    this.state = "stopped";
    this.stopped = { reason, message, ...(file ? { file } : {}) };
  }

  private failed(error: unknown): void {
    const kind = error instanceof GitSyncError ? error.kind : "failed";
    const message = error instanceof Error ? error.message : String(error);
    if (kind === "unreachable") {
      // Out of reach: what waits is sent again later, sooner first.
      this.state = "waiting";
      const delay = (this.deps.retry ?? ((n) => RETRIES[Math.min(n, RETRIES.length - 1)] as number))(this.tries);
      this.tries += 1;
      if (this.again) clearTimeout(this.again);
      this.again = setTimeout(() => void this.sync(), delay);
      this.again.unref?.();
      return;
    }
    this.stop(kind === "refused" ? "refused" : "failed", message);
  }

  private async tell(): Promise<void> {
    if (this.closed) return;
    const settings = this.deps.gitSync.settings(this.deps.project.id);
    if (!settings) return;
    const engine = await this.open();
    const [waiting, recent] = await Promise.all([
      engine.head().then((h) => (h ? engine.ahead(settings.branch) : 0)),
      engine.recent(3),
    ]).catch(() => [0, []] as const);
    const state = this.state === "in-step" && waiting > 0 ? "waiting" : this.state;
    this.last = {
      projectId: this.deps.project.id,
      url: settings.url,
      branch: settings.branch,
      state,
      ...(settings.lastSynced ? { lastSynced: new Date(settings.lastSynced).toISOString() } : {}),
      waiting,
      ...(this.conflict ? { conflict: this.conflict } : {}),
      ...(this.stopped ? { stopped: this.stopped } : {}),
      recent: [...recent],
    };
    this.deps.onStatus(this.last);
  }
}
