// The maker's own git (Q722, ADR 0023). Their SSH keys, keychain and
// credential helpers work as in a terminal, and Spaka never sees a
// credential. Nothing else of their configuration decides how Spaka's
// commits and merges are made: every call names what matters with `-c`, and
// their hooks never run on Spaka's repository.
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import {
  type CommitInfo,
  checkBranch,
  coAuthors,
  errorKind,
  type GitEngine,
  GitSyncError,
  type Identity,
  type MergeOutcome,
  type Probe,
  type PushOutcome,
} from "./engine";
import { synced } from "./synced";

/** A git found on this computer. */
export type FoundGit = { path: string; version: string };

/**
 * The maker's git, or undefined. An app opened from the Finder gets a short
 * PATH, so the usual places are looked at too. On macOS, /usr/bin/git is a
 * stand-in that asks to install the developer tools when they are missing:
 * it counts only when they are there.
 */
export function findGit(platform = process.platform, env = process.env): FoundGit | undefined {
  const pathKey = Object.keys(env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
  const dirs = (env[pathKey] ?? "").split(platform === "win32" ? ";" : ":").filter(Boolean);
  const name = platform === "win32" ? "git.exe" : "git";
  const extra =
    platform === "darwin"
      ? ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"]
      : platform === "win32"
        ? [
            join(env.ProgramFiles ?? "C:\\Program Files", "Git", "cmd"),
            join(env.LOCALAPPDATA ?? "", "Programs", "Git", "cmd"),
          ]
        : ["/usr/bin", "/usr/local/bin"];
  for (const dir of [...dirs, ...extra]) {
    const path = join(dir, name);
    if (!existsSync(path)) continue;
    if (platform === "darwin" && path === "/usr/bin/git" && !developerTools()) continue;
    try {
      const out = execFileSync(path, ["--version"], {
        encoding: "utf8",
        timeout: 5000,
        stdio: ["ignore", "pipe", "ignore"],
      });
      const version = /git version (\S+)/.exec(out)?.[1];
      if (version) return { path, version };
    } catch {
      // Not a working git: the next place.
    }
  }
  return undefined;
}

function developerTools(): boolean {
  try {
    execFileSync("/usr/bin/xcode-select", ["-p"], { stdio: "ignore", timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

type Run = { stdout: string; stderr: string; code: number /** stdout as it came, when asked for. */; data?: Buffer };

/**
 * What git reads to find a repository other than the one it is told
 * (`git rev-parse --local-env-vars`). Spaka run from a terminal inside a
 * repository, or a check run from a git hook, inherits some of them: they
 * would send its commands to that repository instead of the project's.
 */
const REPOSITORY_ENV = [
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_CONFIG",
  "GIT_CONFIG_PARAMETERS",
  "GIT_CONFIG_COUNT",
  "GIT_OBJECT_DIRECTORY",
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_IMPLICIT_WORK_TREE",
  "GIT_GRAFT_FILE",
  "GIT_INDEX_FILE",
  "GIT_NO_REPLACE_OBJECTS",
  "GIT_REPLACE_REF_BASE",
  "GIT_PREFIX",
  "GIT_SHALLOW_FILE",
  "GIT_COMMON_DIR",
  "GIT_QUARANTINE_PATH",
];

/** An environment without what would point git at another repository. */
export function withoutRepositoryEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const out = { ...env };
  for (const key of Object.keys(out))
    if (REPOSITORY_ENV.includes(key) || /^GIT_CONFIG_(KEY|VALUE)_\d+$/.test(key)) delete out[key];
  return out;
}

export class SystemGit implements GitEngine {
  readonly kind = "system";

  constructor(
    private readonly git: FoundGit,
    private readonly gitDir: string,
    private readonly workTree: string,
    private readonly url: string,
  ) {}

  async probe(url: string): Promise<Probe> {
    const out = await this.run(["ls-remote", "--symref", url], { local: false });
    if (out.code !== 0) throw failure(out);
    const branches: Record<string, string> = {};
    let head: string | undefined;
    for (const line of out.stdout.split("\n")) {
      const symref = /^ref: refs\/heads\/(\S+)\tHEAD$/.exec(line);
      if (symref) head = symref[1];
      const ref = /^([0-9a-f]{40,64})\trefs\/heads\/(\S+)$/.exec(line);
      if (ref) branches[ref[2]!] = ref[1]!;
    }
    return head && branches[head] ? { branches, head } : { branches };
  }

  async init(branch = "main"): Promise<void> {
    checkBranch(branch);
    mkdirSync(this.gitDir, { recursive: true });
    await this.ok(["init", "-q"]);
    // Not init's --initial-branch, which a git older than 2.28 doesn't know.
    if (!(await this.head())) await this.ok(["symbolic-ref", "HEAD", `refs/heads/${branch}`]);
    const remote = await this.run(["remote", "get-url", "origin"]);
    await this.ok(
      remote.code === 0 ? ["remote", "set-url", "origin", this.url] : ["remote", "add", "origin", this.url],
    );
  }

  async identity(): Promise<Identity | undefined> {
    const get = async (key: string) => {
      const out = await this.run(["config", "--get", key]);
      return out.code === 0 ? out.stdout.trim() : "";
    };
    const [name, email] = [await get("user.name"), await get("user.email")];
    return name && email ? { name, email } : undefined;
  }

  async head(): Promise<string | undefined> {
    const out = await this.run(["rev-parse", "-q", "--verify", "HEAD"]);
    return out.code === 0 ? out.stdout.trim() : undefined;
  }

  async commit(files: string[], message: string, author: Identity, committer: Identity): Promise<string | undefined> {
    const wanted = new Set(files);
    const staged = (await this.ok(["ls-files", "-z"])).stdout.split("\0").filter(Boolean);
    // What the repository has that Spaka doesn't send (a workflow, a hidden file) stays as it is.
    const gone = staged.filter((f) => !wanted.has(f) && synced(f));
    if (gone.length)
      await this.ok(
        ["rm", "--cached", "-q", "--ignore-unmatch", "--pathspec-from-file=-", "--pathspec-file-nul"],
        nul(gone),
      );
    // -f: the maker's .gitignore in the folder decides nothing (ADR 0023).
    if (files.length) await this.ok(["add", "-f", "-A", "--pathspec-from-file=-", "--pathspec-file-nul"], nul(files));
    const head = await this.head();
    const diff = await this.run(["diff", "--cached", "--quiet"]);
    if (diff.code === 0 && (head || files.length === 0)) return undefined;
    await this.ok(
      ["commit", "-q", "--no-verify", "--allow-empty-message", "-F", "-"],
      message,
      identityEnv(author, committer),
    );
    return this.head();
  }

  async fetch(branch: string): Promise<string | undefined> {
    checkBranch(branch);
    const out = await this.run([
      "fetch",
      "-q",
      "--no-tags",
      "origin",
      `+refs/heads/${branch}:refs/remotes/origin/${branch}`,
    ]);
    if (out.code !== 0) {
      if (/couldn't find remote ref/i.test(out.stderr)) return undefined;
      throw failure(out);
    }
    const tip = await this.run(["rev-parse", "-q", "--verify", `refs/remotes/origin/${branch}`]);
    return tip.code === 0 ? tip.stdout.trim() : undefined;
  }

  async merge(branch: string, message: string, identity: Identity): Promise<MergeOutcome> {
    checkBranch(branch);
    const theirs = await this.run(["rev-parse", "-q", "--verify", `refs/remotes/origin/${branch}`]);
    if (theirs.code !== 0) return { kind: "up-to-date" };
    const before = await this.head();
    const out = await this.run(
      ["merge", "-q", "--no-edit", "--no-verify", "-m", message, `refs/remotes/origin/${branch}`],
      {
        env: identityEnv(identity, identity),
      },
    );
    if (out.code !== 0) {
      const clash = (await this.run(["diff", "--name-only", "-z", "--diff-filter=U"])).stdout
        .split("\0")
        .filter(Boolean);
      if (clash.length) {
        await this.ok(["merge", "--abort"]);
        return { kind: "conflict", files: clash };
      }
      throw failure(out);
    }
    const after = await this.head();
    if (!after || after === before) return { kind: "up-to-date" };
    return { kind: after === theirs.stdout.trim() ? "fast-forward" : "merged", head: after };
  }

  async log(branch: string, max: number): Promise<string[]> {
    checkBranch(branch);
    const out = await this.run(["rev-list", `--max-count=${max}`, `refs/remotes/origin/${branch}`, "--"]);
    return out.code === 0 ? out.stdout.split("\n").filter(Boolean) : [];
  }

  async files(commit: string): Promise<Map<string, string>> {
    const out = await this.ok(["ls-tree", "-r", "-z", "--full-tree", commit]);
    const files = new Map<string, string>();
    for (const entry of out.stdout.split("\0")) {
      const line = /^\d+ blob ([0-9a-f]+)\t(.+)$/s.exec(entry);
      if (line) files.set(line[2]!, line[1]!);
    }
    return files;
  }

  async read(commit: string, path: string): Promise<Buffer | undefined> {
    const out = await this.run(["cat-file", "blob", `${commit}:${path}`], { buffer: true });
    return out.code === 0 ? out.data : undefined;
  }

  async adopt(commit: string): Promise<void> {
    await this.ok(["update-ref", "HEAD", commit]);
    // The index only: the work tree stays as it is.
    await this.ok(["read-tree", commit]);
  }

  async branchTo(branch: string, commit: string): Promise<void> {
    checkBranch(branch);
    await this.ok(["symbolic-ref", "HEAD", `refs/heads/${branch}`]);
    await this.adopt(commit);
  }

  async ahead(branch: string): Promise<number> {
    checkBranch(branch);
    if (!(await this.head())) return 0;
    const theirs = await this.run(["rev-parse", "-q", "--verify", `refs/remotes/origin/${branch}`]);
    const range = theirs.code === 0 ? `refs/remotes/origin/${branch}..HEAD` : "HEAD";
    return Number.parseInt((await this.ok(["rev-list", "--count", range, "--"])).stdout.trim(), 10) || 0;
  }

  async behind(branch: string): Promise<number> {
    checkBranch(branch);
    const theirs = await this.run(["rev-parse", "-q", "--verify", `refs/remotes/origin/${branch}`]);
    if (theirs.code !== 0) return 0;
    const range = (await this.head()) ? `HEAD..refs/remotes/origin/${branch}` : `refs/remotes/origin/${branch}`;
    return Number.parseInt((await this.ok(["rev-list", "--count", range, "--"])).stdout.trim(), 10) || 0;
  }

  async recent(max: number, branch?: string): Promise<CommitInfo[]> {
    const ref = branch ? `refs/remotes/origin/${checkBranch(branch)}` : "HEAD";
    if ((await this.run(["rev-parse", "-q", "--verify", ref])).code !== 0) return [];
    const out = await this.ok(["log", `-n${max}`, "-z", "--format=%H%x1f%an%x1f%at%x1f%B", ref, "--"]);
    return out.stdout
      .split("\0")
      .filter(Boolean)
      .map((entry) => {
        const [id, author, at, message] = entry.split("\x1f") as [string, string, string, string];
        return {
          id,
          title: message.split("\n")[0] ?? "",
          author,
          coAuthors: coAuthors(message),
          at: Number(at) * 1000,
        };
      });
  }

  async push(branch: string, remoteBranch = branch): Promise<PushOutcome> {
    checkBranch(branch);
    checkBranch(remoteBranch);
    const out = await this.run([
      "push",
      "--porcelain",
      "--no-verify",
      "origin",
      `refs/heads/${branch}:refs/heads/${remoteBranch}`,
    ]);
    if (out.code === 0) return { ok: true };
    const said = `${out.stdout}\n${out.stderr}`;
    if (/\[rejected\].*\((fetch first|non-fast-forward)\)/.test(said) || /^!\t.*\t\[rejected\]/m.test(said))
      return { ok: false, reason: "behind" };
    if (
      /\[remote rejected\]|remote: error|pre-receive hook declined|protected branch|exceeds .* file size limit/i.test(
        said,
      )
    )
      return { ok: false, reason: "refused", message: remoteWords(said) };
    throw failure(out);
  }

  private async ok(args: string[], input?: string, env?: NodeJS.ProcessEnv): Promise<Run> {
    const out = await this.run(args, { input, env });
    if (out.code !== 0) throw failure(out);
    return out;
  }

  private run(
    args: string[],
    options: { input?: string; env?: NodeJS.ProcessEnv; local?: boolean; buffer?: boolean } = {},
  ): Promise<Run> {
    const local = options.local ?? true;
    const hooks = join(this.gitDir, "spaka-no-hooks");
    const settings = [
      "-c",
      "core.autocrlf=false",
      "-c",
      "core.safecrlf=false",
      "-c",
      "core.fsmonitor=false",
      "-c",
      "core.quotepath=off",
      "-c",
      "core.longpaths=true",
      "-c",
      `core.hooksPath=${hooks}`,
      "-c",
      "commit.gpgsign=false",
      "-c",
      "init.defaultBranch=main",
      "-c",
      "merge.ff=true",
      "-c",
      "merge.autoStash=false",
      "-c",
      "advice.detachedHead=false",
    ];
    const where = local ? [`--git-dir=${this.gitDir}`, `--work-tree=${this.workTree}`] : [];
    return new Promise((resolve) => {
      const child = execFile(
        this.git.path,
        [...where, ...settings, ...args],
        {
          cwd: local && existsSync(this.workTree) ? this.workTree : undefined,
          encoding: "buffer",
          maxBuffer: 64 * 1024 * 1024,
          timeout: 5 * 60_000,
          env: {
            ...withoutRepositoryEnv(process.env),
            ...options.env,
            LC_ALL: "C",
            LANG: "C",
            GIT_TERMINAL_PROMPT: "0",
            GIT_OPTIONAL_LOCKS: "0",
            GCM_INTERACTIVE: "never",
          },
        },
        (error, stdout, stderr) => {
          const code = error ? (typeof error.code === "number" ? error.code : 1) : 0;
          resolve({
            stdout: stdout.toString("utf8"),
            stderr: stderr.toString("utf8"),
            code,
            ...(options.buffer ? { data: stdout } : {}),
          });
        },
      );
      // git may end before it reads what it is given (a refusal, a failure): its answer says so, not a broken pipe.
      child.stdin?.on("error", () => {});
      if (options.input === undefined) child.stdin?.end();
      else child.stdin?.end(options.input);
    });
  }
}

const nul = (paths: string[]) => `${paths.join("\0")}\0`;

function identityEnv(author: Identity, committer: Identity): NodeJS.ProcessEnv {
  return {
    GIT_AUTHOR_NAME: author.name,
    GIT_AUTHOR_EMAIL: author.email,
    GIT_COMMITTER_NAME: committer.name,
    GIT_COMMITTER_EMAIL: committer.email,
  };
}

/** What the repository's host said, without git's own lines. */
function remoteWords(text: string): string {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^remote:/.test(l))
    .map((l) => l.replace(/^remote:\s*/, ""))
    .filter(Boolean);
  if (lines.length) return lines.join("\n");
  return /\[remote rejected\][^\n]*/.exec(text)?.[0] ?? text.trim();
}

function failure(out: Run): GitSyncError {
  const said = (out.stderr || out.stdout).trim().replace(/^fatal:\s*/m, "");
  return new GitSyncError(errorKind(said), said || "git failed.");
}
