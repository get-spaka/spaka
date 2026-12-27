// GitHub faked for the checks of GitHub Pages (Q584, Q587, Q589), as spike 5
// found the real one answers: the device flow (the code counts as entered once
// `enterCode` is called, or at once with `entered`), the Spaka Publish app's
// install, repositories, the Git API (blobs, trees, commits, refs), Pages and
// its builds, and the built website served at /<repository>/, as a project
// site is. The app is pointed at it with SPAKA_GITHUB; the unit tests call its
// `fetch` directly.
import { createHash } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

type Entry = { path: string; sha: string };
type Repo = {
  name: string;
  branch: string;
  topics: string[];
  head: string;
  /** When its branch last moved. */
  pushed: string;
  pages?: { built?: string; builds: number };
};

export type FakeGitHubOptions = {
  login?: string;
  /** The code counts as entered at the first poll. */
  entered?: boolean;
  /** The app installed on the account from the start. */
  installed?: "all" | "selected";
  /** How many reads of the latest build answer "building" before "built". */
  buildReads?: number;
  /** Every build answers "building" until `finishBuild` is called. */
  buildHeld?: boolean;
};

export type FakeGitHub = {
  /** The address the app is pointed at; set once served. */
  url: string;
  login: string;
  fetch: typeof fetch;
  serve(): Promise<string>;
  close(): Promise<void>;
  enterCode(): void;
  /** The builds held by `buildHeld` end: the next read of each says "built". */
  finishBuild(): void;
  install(selection?: "all" | "selected"): void;
  uninstall(): void;
  /** A repository of the maker's that Spaka did not make. */
  addRepo(name: string): void;
  /** The files at a repository's head, by path. */
  files(repo: string): Map<string, Buffer>;
  /** Every request, as "METHOD /path". */
  calls: string[];
  /** The writes: blobs, trees, commits, refs, repositories. */
  writes: string[];
};

const blobSha = (data: Buffer) => createHash("sha1").update(`blob ${data.length}\0`).update(data).digest("hex");
const shaOf = (text: string) => createHash("sha1").update(text).digest("hex");

export function fakeGitHub(options: FakeGitHubOptions = {}): FakeGitHub {
  const login = options.login ?? "camille-roux";
  let entered = options.entered ?? false;
  let held = options.buildHeld ?? false;
  let installed: "all" | "selected" | undefined = options.installed;
  let tokens = 0;
  const blobs = new Map<string, Buffer>();
  const trees = new Map<string, Entry[]>();
  const commits = new Map<string, { tree: string; parents: string[] }>();
  const repos = new Map<string, Repo>();
  const calls: string[] = [];
  const writes: string[] = [];
  let origin = "http://github.test";

  const putBlob = (data: Buffer) => {
    const sha = blobSha(data);
    blobs.set(sha, data);
    return sha;
  };
  const putTree = (entries: Entry[]) => {
    const sorted = [...entries].sort((a, b) => a.path.localeCompare(b.path));
    const sha = shaOf(JSON.stringify(sorted));
    trees.set(sha, sorted);
    return sha;
  };
  const putCommit = (tree: string, parents: string[]) => {
    const sha = shaOf(`${tree}:${parents.join(",")}:${commits.size}`);
    commits.set(sha, { tree, parents });
    return sha;
  };
  const makeRepo = (name: string, topics: string[] = []) => {
    const tree = putTree([{ path: "README.md", sha: putBlob(Buffer.from(`# ${name}\n`)) }]);
    repos.set(name.toLowerCase(), {
      name,
      branch: "main",
      topics,
      head: putCommit(tree, []),
      pushed: new Date().toISOString(),
    });
  };
  const files = (name: string) => {
    const repo = repos.get(name.toLowerCase());
    const out = new Map<string, Buffer>();
    if (!repo) return out;
    for (const e of trees.get(commits.get(repo.head)!.tree)!) out.set(e.path, blobs.get(e.sha)!);
    return out;
  };

  type Answer = { status: number; body?: unknown; raw?: Buffer; type?: string };
  const json = (status: number, body?: unknown): Answer => ({ status, body });

  async function answer(
    method: string,
    url: URL,
    body: Record<string, unknown> | undefined,
    auth: string | null,
  ): Promise<Answer> {
    const path = url.pathname;
    calls.push(`${method} ${path}`);
    // github.com: the device flow and the token.
    if (method === "POST" && path === "/login/device/code")
      return json(200, {
        device_code: "dev",
        user_code: "WDJB-MJHT",
        verification_uri: `${origin}/login/device`,
        expires_in: 900,
        interval: 5,
      });
    if (method === "POST" && path === "/login/oauth/access_token") {
      if (body?.grant_type === "refresh_token" && body.refresh_token !== `refresh-${tokens}`)
        return json(200, { error: "bad_refresh_token" });
      if (body?.grant_type !== "refresh_token" && !entered) return json(200, { error: "authorization_pending" });
      tokens++;
      return json(200, {
        access_token: `token-${tokens}`,
        expires_in: 28800,
        refresh_token: `refresh-${tokens}`,
        refresh_token_expires_in: 15724800,
      });
    }
    // The built website, served as GitHub Pages serves a project site.
    const served = /^\/([^/]+)(\/.*)?$/.exec(path);
    const site = served && repos.get(served[1]!.toLowerCase());
    if (method === "GET" && site?.pages?.built && !auth) {
      let file = decodeURIComponent((served![2] ?? "/").slice(1));
      if (file === "" || file.endsWith("/")) file += "index.html";
      const all = files(site.name);
      const data = all.get(file) ?? all.get(`${file}/index.html`);
      if (!data) return { status: 404, raw: Buffer.from("Not found"), type: "text/plain" };
      const types: Record<string, string> = {
        html: "text/html",
        css: "text/css",
        js: "text/javascript",
        svg: "image/svg+xml",
        webp: "image/webp",
        jpg: "image/jpeg",
        png: "image/png",
      };
      return { status: 200, raw: data, type: types[file.split(".").pop() ?? ""] ?? "application/octet-stream" };
    }
    // api.github.com, as the app's user token.
    if (!auth?.startsWith("Bearer token-")) return json(401, { message: "Bad credentials" });
    if (auth !== `Bearer token-${tokens}`) return json(401, { message: "Bad credentials" });
    if (method === "GET" && path === "/user") return json(200, { login });
    if (method === "GET" && path === "/user/installations")
      return json(
        200,
        installed
          ? { total_count: 1, installations: [{ id: 42, repository_selection: installed, account: { login } }] }
          : { total_count: 0, installations: [] },
      );
    if (!installed) return json(403, { message: "Resource not accessible by integration" });
    // The install's repositories, a page at a time; the maker's own ones too, as with "all".
    if (method === "GET" && path === "/user/installations/42/repositories") {
      const size = Number(url.searchParams.get("per_page") ?? 30);
      const page = Number(url.searchParams.get("page") ?? 1);
      const all = [...repos.values()];
      return json(200, {
        total_count: all.length,
        repositories: all.slice((page - 1) * size, page * size).map((r) => ({
          full_name: `${login}/${r.name}`,
          default_branch: r.branch,
          topics: r.topics,
          html_url: `${origin}/${login}/${r.name}`,
          pushed_at: r.pushed,
        })),
      });
    }
    if (method === "POST" && path === "/user/repos") {
      const name = String(body?.name);
      if (repos.has(name.toLowerCase())) return json(422, { message: "Repository creation failed." });
      makeRepo(name);
      writes.push(`repo ${name}`);
      return json(201, {
        full_name: `${login}/${name}`,
        default_branch: "main",
        topics: [],
        html_url: `${origin}/${login}/${name}`,
      });
    }
    const m = /^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/.exec(path);
    if (!m || m[1] !== login) return json(404, { message: "Not Found" });
    const repo = repos.get(m[2]!.toLowerCase());
    // A repository of the maker's outside a selected install, out of the token's reach, reads as missing.
    if (!repo) return json(404, { message: "Not Found" });
    const rest = m[3] ?? "";
    if (method === "GET" && rest === "")
      return json(200, {
        full_name: `${login}/${repo.name}`,
        default_branch: repo.branch,
        topics: repo.topics,
        html_url: "",
      });
    if (method === "PUT" && rest === "/topics") {
      repo.topics = (body?.names as string[]) ?? [];
      return json(200, { names: repo.topics });
    }
    if (method === "GET" && rest === `/git/ref/heads/${repo.branch}`) return json(200, { object: { sha: repo.head } });
    let g = /^\/git\/commits\/(\w+)$/.exec(rest);
    if (method === "GET" && g) return json(200, { sha: g[1], tree: { sha: commits.get(g[1]!)!.tree } });
    g = /^\/git\/trees\/(\w+)$/.exec(rest);
    if (method === "GET" && g)
      return json(200, { tree: trees.get(g[1]!)!.map((e) => ({ path: e.path, type: "blob", sha: e.sha })) });
    if (method === "POST" && rest === "/git/blobs") {
      writes.push("blob");
      return json(201, { sha: putBlob(Buffer.from(String(body?.content), "base64")) });
    }
    if (method === "POST" && rest === "/git/trees") {
      if (body?.base_tree) return json(422, { message: "base_tree is not faked" });
      const entries = ((body?.tree ?? []) as { path: string; sha?: string; content?: string }[]).map((e) => {
        if (e.content !== undefined) return { path: e.path, sha: putBlob(Buffer.from(e.content)) };
        if (!e.sha || !blobs.has(e.sha)) throw new Error(`No blob ${e.sha} for ${e.path}`);
        return { path: e.path, sha: e.sha };
      });
      writes.push("tree");
      return json(201, { sha: putTree(entries) });
    }
    if (method === "POST" && rest === "/git/commits") {
      writes.push("commit");
      return json(201, { sha: putCommit(String(body?.tree), (body?.parents as string[]) ?? []) });
    }
    if (method === "PATCH" && rest === `/git/refs/heads/${repo.branch}`) {
      repo.head = String(body?.sha);
      repo.pushed = new Date().toISOString();
      writes.push("ref");
      if (repo.pages) repo.pages = { builds: 0 };
      return json(200, { object: { sha: repo.head } });
    }
    const pagesUrl = `${origin}/${repo.name}/`;
    if (method === "GET" && rest === "/pages")
      return repo.pages ? json(200, { html_url: pagesUrl }) : json(404, { message: "Not Found" });
    if (method === "POST" && rest === "/pages") {
      repo.pages = { builds: 0 };
      return json(201, { html_url: pagesUrl, build_type: "legacy" });
    }
    if (method === "GET" && rest === "/pages/builds/latest") {
      if (!repo.pages) return json(404, { message: "Not Found" });
      if (held || repo.pages.builds++ < (options.buildReads ?? 1))
        return json(200, { status: "building", commit: repo.head });
      repo.pages.built = repo.head;
      return json(200, { status: "built", commit: repo.head });
    }
    return json(404, { message: `Not faked: ${method} ${path}` });
  }

  const toResponse = (a: Answer) =>
    new Response(a.raw ? new Uint8Array(a.raw) : a.body === undefined ? null : JSON.stringify(a.body), {
      status: a.status,
      headers: { "content-type": a.type ?? "application/json" },
    });

  const fake: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const text = init?.body ? String(init.body) : undefined;
    return toResponse(
      await answer(
        init?.method ?? "GET",
        url,
        text ? JSON.parse(text) : undefined,
        new Headers(init?.headers).get("authorization"),
      ),
    );
  };

  let server: Server | undefined;
  const api: FakeGitHub = {
    get url() {
      return origin;
    },
    login,
    fetch: fake,
    calls,
    writes,
    async serve() {
      server = createServer(async (request, response) => {
        const chunks: Buffer[] = [];
        for await (const chunk of request) chunks.push(chunk as Buffer);
        const text = Buffer.concat(chunks).toString("utf8");
        const url = new URL(request.url ?? "/", origin);
        let result: Answer;
        try {
          result = await answer(
            request.method ?? "GET",
            url,
            text ? JSON.parse(text) : undefined,
            request.headers.authorization ?? null,
          );
        } catch (error) {
          result = json(500, { message: String(error) });
        }
        response.writeHead(result.status, { "content-type": result.type ?? "application/json" });
        response.end(result.raw ?? (result.body === undefined ? "" : JSON.stringify(result.body)));
      });
      // Idle connections are kept, as fake-hosting.ts explains.
      server.keepAliveTimeout = 0;
      await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r));
      origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      return origin;
    },
    async close() {
      await new Promise<void>((r) => (server ? server.close(() => r()) : r()));
    },
    finishBuild() {
      held = false;
    },
    enterCode() {
      entered = true;
    },
    install(selection = "selected") {
      installed = selection;
    },
    uninstall() {
      installed = undefined;
    },
    addRepo(name) {
      makeRepo(name);
    },
    files,
  };
  return api;
}
