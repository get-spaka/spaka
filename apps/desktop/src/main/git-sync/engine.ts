// The git a Git sync works with (ADR 0023):
// the maker's own when there is one, else isomorphic-git, behind this one
// interface. The local repository is in Spaka's data (its git dir), the
// project folder its work tree (Q723). Neither engine writes conflict
// markers: a merge succeeds, or is undone and says which files clash (Q728).

/** Who a commit is by. */
export type Identity = { name: string; email: string };

/** A repository as its address shows it, before Spaka works with it. */
export type Probe = {
  /** Its branches, by name, with the commit each points to. None: the repository is empty. */
  branches: Record<string, string>;
  /** The branch it opens on, when it says. */
  head?: string;
};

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
  /** Makes the local repository, its remote `origin` at the engine's address. */
  init(): Promise<void>;
  /** The local branch's commit, or undefined before the first. */
  head(): Promise<string | undefined>;
  /**
   * Commits the work tree's `files` (with `/`, all those that go to the
   * repository, and nothing else) on the local branch. Undefined when they
   * are as the last commit has them.
   */
  commit(files: string[], message: string, author: Identity, committer: Identity): Promise<string | undefined>;
  /** Fetches a branch of the repository; its commit, or undefined when the repository has no such branch. */
  fetch(branch: string): Promise<string | undefined>;
  /** Merges the fetched branch into the local one, and the work tree with it. */
  merge(branch: string, message: string, identity: Identity): Promise<MergeOutcome>;
  /** Pushes the local branch to a branch of the repository (by default, the same). Never forced. */
  push(branch: string, remoteBranch?: string): Promise<PushOutcome>;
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

/** The kind of a failure, from what git or the host said. */
export function errorKind(text: string): GitSyncErrorKind {
  if (/repository not found|not found|does not appear to be a git repository|does not exist|404/i.test(text))
    return "not-found";
  if (
    /authentication failed|permission denied|could not read (username|password)|access denied|401|403|terminal prompts disabled|invalid credentials/i.test(
      text,
    )
  )
    return "refused";
  if (
    /could not resolve host|connection refused|timed out|network is unreachable|failed to connect|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN/i.test(
      text,
    )
  )
    return "unreachable";
  return "failed";
}
