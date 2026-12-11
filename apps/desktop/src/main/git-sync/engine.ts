// The git a Git sync works with (ADR 0023):
// the maker's own when there is one, else isomorphic-git, behind this one
// interface. The local repository is in Spaka's data (its git dir), the
// project folder its work tree (Q723). Neither engine writes conflict
// markers: a merge succeeds, or is undone and says which files clash (Q728).

import { createHash } from "node:crypto";

/** Who a commit is by. */
export type Identity = { name: string; email: string };

/** A repository as its address shows it, before Spaka works with it. */
export type Probe = {
  /** Its branches, by name, with the commit each points to. None: the repository is empty. */
  branches: Record<string, string>;
  /** The branch it opens on, when it says. */
  head?: string;
};

/** A commit as the Git sync's popover shows it (Q736). */
export type CommitInfo = {
  id: string;
  /** Its title, the first line of its message. */
  title: string;
  author: string;
  /** Its `Co-authored-by`, by name. */
  coAuthors: string[];
  /** When it was made, in milliseconds. */
  at: number;
};

/** A commit's co-authors, by name, from its message's trailers. */
export function coAuthors(message: string): string[] {
  return [...message.matchAll(/^Co-authored-by:\s*(.+?)\s*<[^>]*>\s*$/gim)].map((m) => m[1] as string);
}

export type MergeOutcome =
  | { kind: "up-to-date" }
  | { kind: "fast-forward" | "merged"; head: string }
  /** Nothing changed: the merge was undone. */
  | { kind: "conflict"; files: string[] };

export type PushOutcome =
  | { ok: true }
  /** The branch moved on the repository since the last fetch. */
  | { ok: false; reason: "behind" }
  /** The repository refused the commits: a protected branch, a hook, a file too large. Its words. */
  | { ok: false; reason: "refused"; message: string };

/** Why the repository could not be worked with. */
export type GitSyncErrorKind =
  /** No such repository, or none this account can see. */
  | "not-found"
  /** Its host refused the credentials, or asked for some there were none of. */
  | "refused"
  /** Its host did not answer. */
  | "unreachable"
  /** An SSH address, and no git on this computer to reach it with (Q722). */
  | "ssh-without-git"
  /** Connecting: the repository holds something other than this project (Q721). */
  | "not-empty"
  /** Connecting: it holds another Spaka project. */
  | "other-project"
  /** Connecting: who the maker is in the commits, which their git doesn't say (Q726). */
  | "identity"
  /** The repository refused the commits: a protected branch, a hook, a file too large. Its words. */
  | "rejected"
  /** Connecting: the project is already synced. */
  | "connected"
  /** Opening from a repository: it holds no Spaka project (Q730). */
  | "no-project"
  /** Opening from a repository: its project is on this computer already, at the path given as the message (Q731). */
  | "here"
  /** Switching branch during the agent's turn (Q727). */
  | "busy"
  /** Switching branch: what waits couldn't be sent first (Q727). */
  | "unsent"
  | "failed";

export class GitSyncError extends Error {
  constructor(
    readonly kind: GitSyncErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "GitSyncError";
  }
}

export interface GitEngine {
  readonly kind: "system" | "isomorphic";
  /** The repository at an address: its branches, none when it is empty. Reads, never writes. */
  probe(url: string): Promise<Probe>;
  /** Makes the local repository, on `branch` (by default `main`), its remote `origin` at the engine's address. */
  init(branch?: string): Promise<void>;
  /** The maker's name and e-mail as their own git knows them; isomorphic-git knows nothing of them. */
  identity(): Promise<Identity | undefined>;
  /** The local branch's commit, or undefined before the first. */
  head(): Promise<string | undefined>;
  /**
   * Commits the work tree's `files` (with `/`, all those that go to the
   * repository) on the local branch; what the repository has that Spaka
   * doesn't send (`synced`) stays as it is. Undefined when they are as the
   * last commit has them.
   */
  commit(files: string[], message: string, author: Identity, committer: Identity): Promise<string | undefined>;
  /** Fetches a branch of the repository; its commit, or undefined when the repository has no such branch. */
  fetch(branch: string): Promise<string | undefined>;
  /** Merges the fetched branch into the local one, and the work tree with it. */
  merge(branch: string, message: string, identity: Identity): Promise<MergeOutcome>;
  /** The commits of a fetched branch, newest first, at most `max`. */
  log(branch: string, max: number): Promise<string[]>;
  /** The files of a commit, with `/`, and the id of each one's content. */
  files(commit: string): Promise<Map<string, string>>;
  /** A file of a commit, or undefined when it has none at that path. */
  read(commit: string, path: string): Promise<Buffer | undefined>;
  /**
   * Points the local branch at a commit, and what git has staged at its
   * files. The work tree is left as it is: what differs from the commit is
   * the next commit's.
   */
  adopt(commit: string): Promise<void>;
  /** Puts the local repository on another branch, at a commit, as `adopt` does: the work tree is left as it is. */
  branchTo(branch: string, commit: string): Promise<void>;
  /** How many local commits a fetched branch doesn't have yet: all of them when it has none. */
  ahead(branch: string): Promise<number>;
  /** How many commits of a fetched branch the local one doesn't have yet. */
  behind(branch: string): Promise<number>;
  /** The last commits of the local branch, or of a fetched one, newest first. */
  recent(max: number, branch?: string): Promise<CommitInfo[]>;
  /** Pushes the local branch to a branch of the repository (by default, the same). Never forced. */
  push(branch: string, remoteBranch?: string): Promise<PushOutcome>;
}

/** The id git gives a file's content (a blob, SHA-1), without a repository. */
export function blobId(content: Buffer): string {
  return createHash("sha1").update(`blob ${content.length}\0`).update(content).digest("hex");
}

/** Whether an address is reached by SSH, which only a git of the maker's can do (Q722). */
export function isSshAddress(url: string): boolean {
  return /^ssh:\/\//i.test(url) || /^git:\/\//i.test(url) || /^[\w.-]+@[\w.-]+:/.test(url);
}

/** A branch name git takes, plain enough to be written in a ref. */
export function checkBranch(branch: string): string {
  if (!/^[\w.-]+(?:\/[\w.-]+)*$/.test(branch) || branch.includes("..") || branch.endsWith(".lock"))
    throw new GitSyncError("failed", `"${branch}" isn't a branch name git takes.`);
  return branch;
}

/**
 * The kind of a failure, from what git or the host said. A key or a sign-in
 * refused comes first, then out of reach: a connection that failed carries no
 * HTTP status, and its numbers (a port, "after 403 ms", an address) are none.
 * Then an HTTP status counts only as a number of its own: "127.0.0.1:49401",
 * "git.lan:403/site.git" and "[fd00::404]" hold none; "403: Forbidden" does.
 */
export function errorKind(text: string): GitSyncErrorKind {
  if (
    /authentication failed|permission denied \(publickey|could not read (username|password)|terminal prompts disabled|invalid credentials/i.test(
      text,
    )
  )
    return "refused";
  if (
    /could not resolve host|connection refused|timed out|timeout|network is unreachable|failed to connect|couldn't connect to server|socket hang up|ENOTFOUND|ECONNREFUSED|ECONNRESET|ECONNABORTED|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EPIPE|EAI_AGAIN/i.test(
      text,
    )
  )
    return "unreachable";
  if (
    /repository not found|not found|does not appear to be a git repository|does not exist|(?<![\w.:])404(?!\w|[.:]\w)/i.test(
      text,
    )
  )
    return "not-found";
  if (/permission denied|access denied|(?<![\w.:])40[13](?!\w|[.:]\w)/i.test(text)) return "refused";
  return "failed";
}
