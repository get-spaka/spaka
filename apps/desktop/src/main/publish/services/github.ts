// GitHub Pages (Q584, ADR 0018): a static bundle put online by Spaka itself,
// through GitHub's API and the Spaka Publish app (Q587). The website lives in
// a public repository of the maker's account, created by Spaka and marked
// with the topic "spaka-website", so that Spaka never writes into a repository
// it did not make. Each publishing sends only the files that changed, compared
// by their Git fingerprints with the repository's tree: the text files inside
// the tree's request, the others as blobs, paced under GitHub's limit on
// writes (80 a minute, spike 5). Then a commit, the branch moved to it, Pages
// turned on the first time, and the wait for GitHub's build of that commit.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { extname, join } from "node:path";
import type { SiteBundle } from "@spaka/builder";
import type { GitHubNameCheck, GitHubSite } from "../../../shared/ipc";
import { type DeployIO, type HostingService, manifestPrint, type Place } from "./service";

/** The topic that marks a repository as one Spaka made (Q587). */
export const SPAKA_TOPIC = "spaka-website";

/** Why GitHub did not do what was asked, by a code the app words: "taken", "build-failed"… */
export class GitHubPagesError extends Error {
  constructor(
    readonly code: "taken" | "invalid" | "build-failed" | "build-slow" | "failed",
    message: string,
  ) {
    super(message);
  }
}

/** What the service needs of the maker's GitHub account (github-account.ts). */
export type GitHubCaller = {
  login(): string | undefined;
  /** The Spaka Publish app's install on the account, once found (Q589). */
  installId?(): number | undefined;
  request(path: string, init?: { method?: string; body?: unknown }): Promise<Response>;
};

export type GitHubServiceDeps = {
  account: GitHubCaller;
  /** Waits between writes and between reads of the build; the tests make it instant. */
  wait?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** How long GitHub's build is waited for. */
  buildTimeout?: number;
  now?: () => number;
};

/** The pause between two writes: 75 a minute, under GitHub's 80. */
const WRITE_PACE = 800;
const BUILD_POLL = 5_000;
/** Text files go inside the tree's request; the others as blobs. */
const TEXT = new Set([".html", ".css", ".js", ".mjs", ".json", ".svg", ".txt", ".xml", ".md", ".webmanifest", ""]);

/** A repository's name as GitHub takes it: letters, digits, ".", "-", "_", 100 at most. */
export function validRepoName(name: string): boolean {
  return /^[A-Za-z0-9._-]{1,100}$/.test(name) && name !== "." && name !== ".." && !name.endsWith(".git");
}

/** Where a repository's website is served: a project site under /<repository>/, the account's own at the root. */
export function pagesAddress(login: string, repo: string): { url: string; basePath: string } {
  const host = `${login.toLowerCase()}.github.io`;
  return repo.toLowerCase() === host
    ? { url: `https://${host}/`, basePath: "/" }
    : { url: `https://${host}/${repo}/`, basePath: `/${repo}/` };
}

/** The place of a website on GitHub Pages: its repository. */
export function githubPlace(login: string, repo: string): Place {
  return { service: "github", id: `${login}/${repo}`, url: pagesAddress(login, repo).url };
}

/** A file's fingerprint as Git computes it, so that what GitHub has already is not sent again. */
export function gitBlobSha(data: Buffer): string {
  return createHash("sha1").update(`blob ${data.length}\0`).update(data).digest("hex");
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });

type Repo = { full_name: string; default_branch: string; topics?: string[]; html_url: string; pushed_at?: string };
/** The most repositories read for the list of the account's websites: 10 pages of 100. */
const LIST_PAGES = 10;
type TreeEntry = { path: string; mode: string; type: string; sha?: string; content?: string };

export function githubService(deps: GitHubServiceDeps): HostingService & {
  checkName(name: string): Promise<GitHubNameCheck>;
  sites(): Promise<GitHubSite[]>;
} {
  const wait = deps.wait ?? sleep;

  const send = async <T>(path: string, init: { method?: string; body?: unknown }, ok404: boolean) => {
    const response = await deps.account.request(path, init);
    if (ok404 && response.status === 404) return undefined;
    const json = (await response.json().catch(() => undefined)) as (T & { message?: string }) | undefined;
    if (response.ok) return json as T;
    throw Object.assign(
      new GitHubPagesError(
        "failed",
        `GitHub answered ${response.status} to ${init.method ?? "GET"} ${path}${json?.message ? `: ${json.message}` : ""}.`,
      ),
      { status: response.status },
    );
  };
  /** A call whose answer is needed. */
  const call = async <T>(path: string, init: { method?: string; body?: unknown } = {}) =>
    (await send<T>(path, init, false)) as T;
  /** A read of what may not be there: undefined for a 404. */
  const find = <T>(path: string) => send<T>(path, {}, true);

  const login = () => {
    const name = deps.account.login();
    if (!name) throw new GitHubPagesError("failed", "Connect your GitHub account.");
    return name;
  };

  /** The repository, and whether Spaka made it. */
  const repoOf = async (owner: string, name: string) => {
    const repo = await find<Repo>(`/repos/${owner}/${name}`);
    return repo ? { repo, ours: (repo.topics ?? []).includes(SPAKA_TOPIC) } : undefined;
  };

  async function checkName(name: string): Promise<GitHubNameCheck> {
    if (!validRepoName(name)) return { name, status: "invalid" };
    const owner = login();
    const found = await repoOf(owner, name);
    if (!found) return { name, status: "free", url: pagesAddress(owner, name).url };
    if (found.ours) return { name, status: "yours", url: pagesAddress(owner, name).url };
    const suggestions: string[] = [];
    for (let n = 2; suggestions.length < 2 && n < 10; n++)
      if (!(await repoOf(owner, `${name}-${n}`))) suggestions.push(`${name}-${n}`);
    return { name, status: "taken", suggestions };
  }

  /**
   * The websites Spaka put on the account (Q590): the repositories of the app's
   * install marked with Spaka's topic, the one updated last first.
   */
  async function sites(): Promise<GitHubSite[]> {
    const owner = login();
    const id = deps.account.installId?.();
    if (id === undefined) return [];
    const repos: Repo[] = [];
    for (let page = 1; page <= LIST_PAGES; page++) {
      const answer = await call<{ total_count: number; repositories: Repo[] }>(
        `/user/installations/${id}/repositories?per_page=100&page=${page}`,
      );
      repos.push(...answer.repositories);
      if (answer.repositories.length < 100 || repos.length >= answer.total_count) break;
    }
    return repos
      .filter((repo) => (repo.topics ?? []).includes(SPAKA_TOPIC))
      .map((repo) => {
        const name = repo.full_name.split("/")[1] ?? repo.full_name;
        return {
          id: repo.full_name,
          url: pagesAddress(owner, name).url,
          repoUrl: repo.html_url,
          ...(repo.pushed_at ? { updatedAt: repo.pushed_at } : {}),
        };
      })
      .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
  }

  /** A new public repository for the website, marked as Spaka's; its first commit waited for. */
  async function create(owner: string, name: string, url: string): Promise<Repo> {
    let repo: Repo;
    try {
      repo = await call<Repo>("/user/repos", {
        method: "POST",
        body: {
          name,
          description: "A website published with Spaka",
          homepage: url,
          private: false,
          auto_init: true,
          has_issues: false,
          has_projects: false,
          has_wiki: false,
        },
      });
    } catch (error) {
      // 422: a repository of that name exists, out of the app's reach (a private one, say).
      if ((error as { status?: number }).status === 422)
        throw new GitHubPagesError("taken", `A repository named ${name} is already on your GitHub account.`);
      throw error;
    }
    await call(`/repos/${owner}/${name}/topics`, { method: "PUT", body: { names: [SPAKA_TOPIC] } });
    return repo;
  }

  return {
    id: "github",
    accepts: ["static"],
    checkName,
    sites,
    // GitHub Pages keeps nothing for the next bundle: no database, no secrets.
    async earlier() {
      return {};
    },
    async deploy(bundle: SiteBundle, place: Place, io?: DeployIO) {
      const signal = io?.signal;
      const [owner, name] = place.id.split("/") as [string, string];
      if (!owner || !name || !validRepoName(name))
        throw new GitHubPagesError("invalid", `${place.id} is no repository.`);
      const { url } = pagesAddress(owner, name);
      const found = await repoOf(owner, name);
      if (found && !found.ours)
        throw new GitHubPagesError(
          "taken",
          `${name} is a repository of yours that Spaka did not make: choose another name.`,
        );
      const repo = found?.repo ?? (await create(owner, name, url));
      const base = `/repos/${owner}/${name}`;
      const branch = repo.default_branch || "main";
      signal?.throwIfAborted();

      // The branch's commit, which a new repository gets a moment after its creation.
      let ref: { object: { sha: string } } | undefined;
      for (let i = 0; i < 10 && !ref; i++) {
        ref = await find<{ object: { sha: string } }>(`${base}/git/ref/heads/${branch}`);
        if (!ref) await wait(1000, signal);
      }
      if (!ref) throw new GitHubPagesError("failed", `The ${branch} branch of ${place.id} was not found.`);
      const parent = ref.object.sha;
      const commit = await call<{ tree: { sha: string } }>(`${base}/git/commits/${parent}`);
      const online = await call<{ tree: { path: string; type: string; sha: string }[]; truncated?: boolean }>(
        `${base}/git/trees/${commit.tree.sha}?recursive=1`,
      );
      const there = new Map(online.tree.filter((e) => e.type === "blob").map((e) => [e.path, e.sha]));

      // Every file of the bundle, .nojekyll so that GitHub serves it as it is, and the repository's README kept.
      const files = new Map<string, Buffer>();
      for (const path of bundle.files) files.set(path, readFileSync(join(bundle.dir, path)));
      files.set(".nojekyll", Buffer.alloc(0));
      const tree: TreeEntry[] = [];
      const blobs: { path: string; data: Buffer }[] = [];
      for (const [path, data] of files) {
        const sha = gitBlobSha(data);
        if (there.get(path) === sha) tree.push({ path, mode: "100644", type: "blob", sha });
        else if (TEXT.has(extname(path).toLowerCase()) && isUtf8(data))
          tree.push({ path, mode: "100644", type: "blob", content: data.toString("utf8") });
        else blobs.push({ path, data });
      }
      for (const keep of ["README.md", "CNAME"])
        if (!files.has(keep) && there.has(keep))
          tree.push({ path: keep, mode: "100644", type: "blob", sha: there.get(keep)! });

      // Counted in files: those sent inside the tree's request are done with it, at the end.
      const changed = blobs.length + tree.filter((e) => e.content !== undefined).length;
      const total = changed;
      io?.onProgress?.(0, total);
      for (const [i, blob] of blobs.entries()) {
        signal?.throwIfAborted();
        if (i) await wait(WRITE_PACE, signal);
        const made = await call<{ sha: string }>(`${base}/git/blobs`, {
          method: "POST",
          body: { content: blob.data.toString("base64"), encoding: "base64" },
        });
        tree.push({ path: blob.path, mode: "100644", type: "blob", sha: made.sha });
        io?.onProgress?.(i + 1, total);
      }
      signal?.throwIfAborted();

      // Nothing changed, nothing removed: the website online is this one already.
      const removed = [...there.keys()].some((path) => !files.has(path) && path !== "README.md" && path !== "CNAME");
      let published = parent;
      if (changed || removed) {
        const made = await call<{ sha: string }>(`${base}/git/trees`, { method: "POST", body: { tree } });
        const next = await call<{ sha: string }>(`${base}/git/commits`, {
          method: "POST",
          body: { message: "Publish from Spaka", tree: made.sha, parents: [parent] },
        });
        await call(`${base}/git/refs/heads/${branch}`, { method: "PATCH", body: { sha: next.sha } });
        published = next.sha;
      }
      io?.onProgress?.(total, total);

      // Pages, turned on the first time; then GitHub's build of that commit.
      let pages = await find<{ html_url?: string }>(`${base}/pages`);
      pages ??= await call<{ html_url?: string }>(`${base}/pages`, {
        method: "POST",
        body: { source: { branch, path: "/" } },
      });
      io?.onStep?.("build");
      const now = deps.now ?? Date.now;
      const started = now();
      for (;;) {
        signal?.throwIfAborted();
        const build = await find<{ status: string; commit?: string; error?: { message?: string | null } }>(
          `${base}/pages/builds/latest`,
        );
        if (build?.status === "built" && (build.commit === published || !(changed || removed))) break;
        if (build?.status === "errored" && build.commit === published)
          throw new GitHubPagesError(
            "build-failed",
            `GitHub could not build the website${build.error?.message ? `: ${build.error.message}` : "."}`,
          );
        if (now() - started > (deps.buildTimeout ?? 10 * 60_000))
          throw new GitHubPagesError(
            "build-slow",
            "GitHub has not built the website after 10 minutes: it will be online once it has.",
          );
        await wait(BUILD_POLL, signal);
      }
      return {
        place: { ...place, url: pages?.html_url ?? url },
        at: new Date().toISOString(),
        manifest: manifestPrint(bundle.manifest),
      };
    },
  };
}

/** Whether the bytes are UTF-8 text, which the tree's request can carry. */
function isUtf8(data: Buffer): boolean {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(data);
    return true;
  } catch {
    return false;
  }
}
