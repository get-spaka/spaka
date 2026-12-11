// isomorphic-git, when there is no git on this computer (Q722, ADR 0023):
// HTTPS only, with an access token, or the GitHub connection for github.com,
// that the caller hands over as `auth`. Never asks for anything itself.
import fs from "node:fs";
import git, { type AuthCallback } from "isomorphic-git";
import http from "isomorphic-git/http/node";
import {
  type CommitInfo,
  checkBranch,
  coAuthors,
  errorKind,
  type GitEngine,
  GitSyncError,
  type Identity,
  isSshAddress,
  type MergeOutcome,
  type Probe,
  type PushOutcome,
} from "./engine";
import { synced } from "./synced";

/** How isomorphic-git signs in to the repository's host over HTTPS. */
export type HttpAuth = { username: string; password: string };

export class IsoGit implements GitEngine {
  readonly kind = "isomorphic";

  constructor(
    private readonly gitDir: string,
    private readonly workTree: string,
    private readonly url: string,
    private readonly auth?: HttpAuth,
  ) {}

  private get where() {
    return { fs, dir: this.workTree, gitdir: this.gitDir };
  }

  private get remote() {
    // A wrong token is refused once, never asked again.
    const onAuth: AuthCallback = () => this.auth ?? { cancel: true };
    return { http, onAuth, onAuthFailure: () => ({ cancel: true }) };
  }

  async probe(url: string): Promise<Probe> {
    if (isSshAddress(url)) throw new GitSyncError("ssh-without-git", sshWithoutGit);
    try {
      const refs = await git.listServerRefs({ ...this.remote, url, prefix: "refs/heads/", symrefs: true });
      const branches: Record<string, string> = {};
      for (const ref of refs) if (/^refs\/heads\//.test(ref.ref) && ref.oid) branches[ref.ref.slice(11)] = ref.oid;
      const all = await git.listServerRefs({ ...this.remote, url, prefix: "HEAD", symrefs: true }).catch(() => []);
      const head = all.find((r) => r.ref === "HEAD")?.target?.replace(/^refs\/heads\//, "");
      return head && branches[head] ? { branches, head } : { branches };
    } catch (error) {
      throw translate(error);
    }
  }

  async init(branch = "main"): Promise<void> {
    checkBranch(branch);
    if (isSshAddress(this.url)) throw new GitSyncError("ssh-without-git", sshWithoutGit);
    await git.init({ ...this.where, defaultBranch: branch });
    await git.addRemote({ ...this.where, remote: "origin", url: this.url, force: true });
  }

  async identity(): Promise<Identity | undefined> {
    return undefined;
  }

  async head(): Promise<string | undefined> {
    try {
      return await git.resolveRef({ ...this.where, ref: "HEAD" });
    } catch {
      return undefined;
    }
  }

  async commit(files: string[], message: string, author: Identity, committer: Identity): Promise<string | undefined> {
    const wanted = new Set(files);
    const staged = await git.listFiles({ ...this.where });
    // What the repository has that Spaka doesn't send (a workflow, a hidden file) stays as it is.
    for (const filepath of staged)
      if (!wanted.has(filepath) && synced(filepath)) await git.remove({ ...this.where, filepath });
    // force: the maker's .gitignore in the folder decides nothing (ADR 0023).
    if (files.length) await git.add({ ...this.where, filepath: files, force: true });
    const head = await this.head();
    if (head ? !(await this.stagedDiffers()) : files.length === 0) return undefined;
    return git.commit({ ...this.where, message, author, committer });
  }

  /** Whether the index differs from the last commit. */
  private async stagedDiffers(): Promise<boolean> {
    const changes = await git.walk({
      ...this.where,
      trees: [git.TREE({ ref: "HEAD" }), git.STAGE()],
      map: async (path, [head, stage]) => {
        if (path === ".") return undefined;
        const [a, b] = [await head?.type(), await stage?.type()];
        if (a === "tree" || b === "tree") return a === b ? undefined : true;
        const [x, y] = [await head?.oid(), await stage?.oid()];
        return x === y ? undefined : true;
      },
    });
    return (changes as unknown[]).some(Boolean);
  }

  async fetch(branch: string): Promise<string | undefined> {
    checkBranch(branch);
    try {
      const refs = await git.listServerRefs({ ...this.remote, url: this.url, prefix: `refs/heads/${branch}` });
      if (!refs.some((r) => r.ref === `refs/heads/${branch}`)) return undefined;
      await git.fetch({
        ...this.where,
        ...this.remote,
        remote: "origin",
        ref: branch,
        singleBranch: true,
        tags: false,
      });
      return await git.resolveRef({ ...this.where, ref: `refs/remotes/origin/${branch}` });
    } catch (error) {
      throw translate(error);
    }
  }

  async merge(branch: string, message: string, identity: Identity): Promise<MergeOutcome> {
    checkBranch(branch);
    let theirs: string;
    try {
      theirs = await git.resolveRef({ ...this.where, ref: `refs/remotes/origin/${branch}` });
    } catch {
      return { kind: "up-to-date" };
    }
    const before = await this.head();
    try {
      const result = await git.merge({
        ...this.where,
        ours: branch,
        theirs: `refs/remotes/origin/${branch}`,
        message,
        author: identity,
        committer: identity,
        abortOnConflict: true,
      });
      if (result.alreadyMerged || !result.oid || result.oid === before) return { kind: "up-to-date" };
      // The merge moved the branch; the work tree follows it.
      await git.checkout({ ...this.where, ref: branch });
      return { kind: result.oid === theirs ? "fast-forward" : "merged", head: result.oid };
    } catch (error) {
      if (error instanceof git.Errors.MergeConflictError) return { kind: "conflict", files: error.data.filepaths };
      throw translate(error);
    }
  }

  async log(branch: string, max: number): Promise<string[]> {
    checkBranch(branch);
    try {
      const commits = await git.log({ ...this.where, ref: `refs/remotes/origin/${branch}`, depth: max });
      return commits.map((c) => c.oid);
    } catch {
      return [];
    }
  }

  async files(commit: string): Promise<Map<string, string>> {
    const files = new Map<string, string>();
    await git.walk({
      ...this.where,
      trees: [git.TREE({ ref: commit })],
      map: async (path, [entry]) => {
        if (path !== "." && (await entry?.type()) === "blob") files.set(path, (await entry?.oid()) as string);
        return true;
      },
    });
    return files;
  }

  async read(commit: string, path: string): Promise<Buffer | undefined> {
    try {
      const { blob } = await git.readBlob({ ...this.where, oid: commit, filepath: path });
      return Buffer.from(blob);
    } catch {
      return undefined;
    }
  }

  async adopt(commit: string): Promise<void> {
    const branch = await git.currentBranch({ ...this.where, fullname: true });
    if (!branch) throw new GitSyncError("failed", "The local repository is on no branch.");
    await git.writeRef({ ...this.where, ref: branch, value: commit, force: true });
    // The index only, path by path: the work tree stays as it is.
    const paths = new Set([...(await git.listFiles({ ...this.where })), ...(await this.files(commit)).keys()]);
    for (const filepath of paths) await git.resetIndex({ ...this.where, filepath, ref: commit });
  }

  async branchTo(branch: string, commit: string): Promise<void> {
    checkBranch(branch);
    await git.writeRef({ ...this.where, ref: "HEAD", value: `refs/heads/${branch}`, symbolic: true, force: true });
    await this.adopt(commit);
  }

  async ahead(branch: string): Promise<number> {
    checkBranch(branch);
    const head = await this.head();
    if (!head) return 0;
    let theirs: string | undefined;
    try {
      theirs = await git.resolveRef({ ...this.where, ref: `refs/remotes/origin/${branch}` });
    } catch {}
    let count = 0;
    for (const commit of await git.log({ ...this.where, ref: "HEAD", depth: 1000 })) {
      if (commit.oid === theirs) break;
      if (theirs && (await git.isDescendent({ ...this.where, oid: theirs, ancestor: commit.oid, depth: -1 }))) break;
      count += 1;
    }
    return count;
  }

  async behind(branch: string): Promise<number> {
    checkBranch(branch);
    let theirs: string;
    try {
      theirs = await git.resolveRef({ ...this.where, ref: `refs/remotes/origin/${branch}` });
    } catch {
      return 0;
    }
    const head = await this.head();
    let count = 0;
    for (const commit of await git.log({ ...this.where, ref: theirs, depth: 1000 })) {
      if (head && commit.oid === head) break;
      if (head && (await git.isDescendent({ ...this.where, oid: head, ancestor: commit.oid, depth: -1 }))) break;
      count += 1;
    }
    return count;
  }

  async recent(max: number, branch?: string): Promise<CommitInfo[]> {
    let ref: string;
    try {
      ref = await git.resolveRef({
        ...this.where,
        ref: branch ? `refs/remotes/origin/${checkBranch(branch)}` : "HEAD",
      });
    } catch {
      return [];
    }
    return (await git.log({ ...this.where, ref, depth: max })).map(({ oid, commit }) => ({
      id: oid,
      title: commit.message.split("\n")[0] ?? "",
      author: commit.author.name,
      coAuthors: coAuthors(commit.message),
      at: commit.author.timestamp * 1000,
    }));
  }

  async push(branch: string, remoteBranch = branch): Promise<PushOutcome> {
    checkBranch(branch);
    checkBranch(remoteBranch);
    // What the host says while it refuses (a hook's words, GitHub's on a file too large).
    const said: string[] = [];
    const words = (fallback: string) => [...said.map((l) => l.trim()).filter(Boolean), fallback].join("\n");
    try {
      const result = await git.push({
        ...this.where,
        ...this.remote,
        onMessage: (line) => void said.push(line),
        remote: "origin",
        ref: branch,
        remoteRef: remoteBranch,
      });
      const status = result.refs[`refs/heads/${remoteBranch}`];
      if (result.ok && (!status || status.ok)) return { ok: true };
      return {
        ok: false,
        reason: "refused",
        message: words(status?.error || result.error || "The repository refused the commits."),
      };
    } catch (error) {
      if (error instanceof git.Errors.PushRejectedError) return { ok: false, reason: "behind" };
      if (error instanceof git.Errors.GitPushError)
        return {
          ok: false,
          reason: "refused",
          message: words(error.message.replace(/^One or more branches were not updated:\s*/i, "")),
        };
      throw pushFailure(error);
    }
  }
}

/**
 * A push that failed. The fetch before it reached the host, so a connection it
 * closed while the commits were on their way is no network gone: a host does
 * that to a push too large for it, and sending it again would never end. It stops.
 */
export function pushFailure(error: unknown): GitSyncError {
  const said = error instanceof Error ? `${(error as { code?: string }).code ?? ""} ${error.message}` : String(error);
  if (/ECONNRESET|ECONNABORTED|EPIPE|socket hang up/i.test(said))
    return new GitSyncError(
      "failed",
      "The repository's host closed the connection while Spaka sent the commits, as a host does with a push too large for it.",
    );
  return translate(error);
}

const sshWithoutGit = "This is an SSH address, and there's no git on this computer to reach it with.";

function translate(error: unknown): GitSyncError {
  if (error instanceof GitSyncError) return error;
  if (error instanceof git.Errors.HttpError) {
    const { statusCode, statusMessage } = error.data;
    const kind = statusCode === 401 || statusCode === 403 ? "refused" : statusCode === 404 ? "not-found" : "failed";
    return new GitSyncError(kind, `${statusCode} ${statusMessage}`);
  }
  if (error instanceof git.Errors.UrlParseError || error instanceof git.Errors.UnknownTransportError)
    return new GitSyncError("failed", "Spaka can only reach this address over https://.");
  if (error instanceof git.Errors.UserCanceledError)
    return new GitSyncError("refused", "The repository's host refused the access token.");
  const message =
    error instanceof Error ? `${(error as { code?: string }).code ?? ""} ${error.message}`.trim() : String(error);
  return new GitSyncError(errorKind(message), message);
}
