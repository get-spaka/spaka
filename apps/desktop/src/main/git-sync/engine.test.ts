// Both engines of a Git sync (Q722, ADR 0023), tried the same way against
// repositories served over HTTP by `git http-backend`, as a host serves them.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { blobId, errorKind, type GitEngine, GitSyncError, type Identity, isSshAddress } from "./engine";
import { pushFailure } from "./iso-git";
import { openEngine } from "./open";
import { syncedFiles } from "./synced";
import { findGit, withoutRepositoryEnv } from "./system-git";
import { type GitServer, gitServer } from "./test-git-server";

const system = findGit();
const spaka: Identity = { name: "Spaka", email: "spaka@example.com" };
const maker: Identity = { name: "Camille Roux", email: "camille@example.com" };
const message = "Add a pricing page\n\nCo-authored-by: Camille Roux <camille@example.com>";

let root: string;
let server: GitServer;
beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "spaka-git-sync-"));
  server = await gitServer(join(root, "served"));
});
afterAll(async () => {
  await server?.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

/** git run by the test itself, as a developer working on the repository elsewhere would. */
const sh = (cwd: string, ...args: string[]) =>
  execFileSync(
    "git",
    ["-c", "user.name=Léa Martin", "-c", "user.email=lea@example.com", "-c", "init.defaultBranch=main", ...args],
    // Never the GIT_DIR of a git hook the tests run from (a pre-push): it would send these commands to that repository.
    { cwd, encoding: "utf8", env: withoutRepositoryEnv(process.env) },
  ).trim();

let n = 0;
let project: string;
let gitDir: string;
let name: string;
const write = (path: string, content: string, dir = project) => {
  mkdirSync(join(dir, path, ".."), { recursive: true });
  writeFileSync(join(dir, path), content);
};
const read = (path: string, dir = project) => readFileSync(join(dir, path), "utf8");
/** The files of a branch on the served repository. */
const served = (branch = "main") =>
  sh(root, "--git-dir", join(root, "served", `${name}.git`), "ls-tree", "-r", "--name-only", branch)
    .split("\n")
    .filter(Boolean);
/**
 * A clone of the served repository, as a developer has it. It reaches the
 * repository by its folder: the test's own git runs synchronously, and would
 * hold up the server it asks, which runs in this process.
 */
const developer = () => {
  const dir = join(root, `dev-${n}-${Math.random().toString(36).slice(2)}`);
  sh(root, "clone", "-q", join(root, "served", `${name}.git`), dir);
  return dir;
};

beforeEach(() => {
  n += 1;
  name = `site-${n}`;
  server.create(name);
  project = join(root, `project-${n}`);
  gitDir = join(root, `data-${n}`, "git");
  mkdirSync(project, { recursive: true });
});
afterEach(() => {
  rmSync(project, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  rmSync(join(root, `data-${n}`), { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

const engines: [string, () => GitEngine][] = [
  ["isomorphic-git", () => openEngine({ gitDir, workTree: project, url: server.url(name), git: null })],
];
if (system)
  engines.unshift([
    "the maker's git",
    () => openEngine({ gitDir, workTree: project, url: server.url(name), git: system }),
  ]);

describe.each(engines)("%s", (_, make) => {
  /** A project connected and sent once. */
  const connected = async () => {
    write("pages/index.liquid", "<h1>A bakery</h1>\n<p>Open every day</p>\n<p>Call us</p>\n");
    write("theme.css", ":root{}\n");
    write(".spaka/project.json", '{"id":"p1"}');
    const engine = make();
    await engine.init();
    await engine.commit(syncedFiles(project), "Start syncing with Spaka", spaka, spaka);
    expect(await engine.push("main")).toEqual({ ok: true });
    return engine;
  };

  test("an empty repository shows no branch; one with commits shows them and the one it opens on", async () => {
    const engine = make();
    expect(await engine.probe(server.url(name))).toEqual({ branches: {} });
    await connected();
    const probe = await engine.probe(server.url(name));
    expect(Object.keys(probe.branches)).toEqual(["main"]);
    expect(probe.branches.main).toMatch(/^[0-9a-f]{40}$/);
  });

  test("a repository that isn't there is not-found", async () => {
    const error = await make()
      .probe(server.url("nothing-here"))
      .catch((e) => e);
    expect(error).toBeInstanceOf(GitSyncError);
    expect(error.kind).toBe("not-found");
  });

  test("the first commit holds the files a Git sync sends, never the others; the folder holds no .git of Spaka's", async () => {
    write("node_modules/x/index.js", "x");
    write(".spaka/test-records/forms.json", "[]");
    write(".spaka/adaptation/state.json", "{}");
    write(".env", "SPAKA_TOKEN=secret");
    // The maker's own .gitignore in the folder decides nothing (ADR 0023).
    write(".gitignore", "media/\n");
    write("media/bread.jpg", "jpg");
    const engine = await connected();
    expect(served().sort()).toEqual([".spaka/project.json", "media/bread.jpg", "pages/index.liquid", "theme.css"]);
    expect(existsSync(join(project, ".git"))).toBe(false);
    expect(await engine.head()).toMatch(/^[0-9a-f]{40}$/);
    const log = sh(root, "--git-dir", join(root, "served", `${name}.git`), "log", "-1", "--format=%an <%ae>|%cn|%s");
    expect(log).toBe("Spaka <spaka@example.com>|Spaka|Start syncing with Spaka");
  });

  test("a commit only when something changed; a file taken out is taken out of the repository", async () => {
    const engine = await connected();
    expect(await engine.commit(syncedFiles(project), message, spaka, spaka)).toBeUndefined();
    rmSync(join(project, "theme.css"));
    write("pages/pricing.liquid", "<h1>Prices</h1>");
    expect(await engine.commit(syncedFiles(project), message, spaka, maker)).toMatch(/^[0-9a-f]{40}$/);
    expect(await engine.push("main")).toEqual({ ok: true });
    expect(served().sort()).toEqual([".spaka/project.json", "pages/index.liquid", "pages/pricing.liquid"]);
    const body = sh(root, "--git-dir", join(root, "served", `${name}.git`), "log", "-1", "--format=%B");
    expect(body).toContain("Co-authored-by: Camille Roux <camille@example.com>");
  });

  test("a maker's own .git in the folder is left alone", async () => {
    sh(project, "init", "-q");
    const before = read(".git/HEAD");
    await connected();
    expect(read(".git/HEAD")).toBe(before);
    expect(served()).not.toContain(".git/HEAD");
  });

  test("a GIT_DIR inherited from a terminal or a git hook points at nothing Spaka touches", async () => {
    const decoy = join(root, `decoy-${n}`);
    sh(root, "init", "-q", decoy);
    const config = read(".git/config", decoy);
    process.env.GIT_DIR = join(decoy, ".git");
    process.env.GIT_INDEX_FILE = join(decoy, ".git", "index");
    try {
      await connected();
    } finally {
      delete process.env.GIT_DIR;
      delete process.env.GIT_INDEX_FILE;
    }
    expect(read(".git/config", decoy)).toBe(config);
    expect(existsSync(join(decoy, ".git", "index"))).toBe(false);
    expect(served()).toContain("theme.css");
  });

  test("what a developer pushed comes back into the folder, fast-forward", async () => {
    const engine = await connected();
    const dev = developer();
    write("pages/index.liquid", "<h1>A bakery in Lyon</h1>\n<p>Open every day</p>\n<p>Call us</p>\n", dev);
    write("pages/about.liquid", "<h1>About</h1>", dev);
    sh(dev, "commit", "-qam", "Fix the title");
    sh(dev, "add", "-A");
    sh(dev, "commit", "-qm", "Add an about page");
    sh(dev, "push", "-q");
    const tip = await engine.fetch("main");
    expect(tip).toBe(sh(dev, "rev-parse", "HEAD"));
    expect(await engine.merge("main", "Merge", spaka)).toEqual({ kind: "fast-forward", head: tip });
    expect(read("pages/index.liquid")).toContain("A bakery in Lyon");
    expect(read("pages/about.liquid")).toBe("<h1>About</h1>");
    expect(await engine.merge("main", "Merge", spaka)).toEqual({ kind: "up-to-date" });
  });

  test("changes on both sides to different lines merge; then the merge is pushed", async () => {
    const engine = await connected();
    const dev = developer();
    write("pages/index.liquid", "<h1>A bakery in Lyon</h1>\n<p>Open every day</p>\n<p>Call us</p>\n", dev);
    sh(dev, "commit", "-qam", "Fix the title");
    sh(dev, "push", "-q");
    write("pages/index.liquid", "<h1>A bakery</h1>\n<p>Open every day</p>\n<p>Call us at 04 78 00 00 00</p>\n");
    await engine.commit(syncedFiles(project), message, spaka, maker);
    expect(await engine.push("main")).toEqual({ ok: false, reason: "behind" });
    await engine.fetch("main");
    const merged = await engine.merge("main", "Merge the repository's changes", spaka);
    expect(merged.kind).toBe("merged");
    expect(read("pages/index.liquid")).toBe(
      "<h1>A bakery in Lyon</h1>\n<p>Open every day</p>\n<p>Call us at 04 78 00 00 00</p>\n",
    );
    expect(await engine.push("main")).toEqual({ ok: true });
  });

  test("changes on both sides to the same line: a conflict, undone, the folder as it was; the work goes to spaka-sync", async () => {
    const engine = await connected();
    const dev = developer();
    write("pages/index.liquid", "<h1>A bakery in Lyon</h1>\n<p>Open every day</p>\n<p>Call us</p>\n", dev);
    sh(dev, "commit", "-qam", "Fix the title");
    sh(dev, "push", "-q");
    write("pages/index.liquid", "<h1>The Lyon bakery</h1>\n<p>Open every day</p>\n<p>Call us</p>\n");
    const mine = await engine.commit(syncedFiles(project), message, spaka, maker);
    await engine.fetch("main");
    expect(await engine.merge("main", "Merge", spaka)).toEqual({ kind: "conflict", files: ["pages/index.liquid"] });
    expect(read("pages/index.liquid")).toBe("<h1>The Lyon bakery</h1>\n<p>Open every day</p>\n<p>Call us</p>\n");
    expect(await engine.head()).toBe(mine);
    expect(await engine.push("main", "spaka-sync")).toEqual({ ok: true });
    expect(served("spaka-sync")).toContain("pages/index.liquid");
  });

  test("a push the repository refuses says the host's words", async () => {
    const engine = await connected();
    const hooks = join(root, "served", `${name}.git`, "hooks");
    writeFileSync(join(hooks, "pre-receive"), "#!/bin/sh\necho 'main is a protected branch' >&2\nexit 1\n", {
      mode: 0o755,
    });
    write("theme.css", ":root{--x:1}\n");
    await engine.commit(syncedFiles(project), message, spaka, maker);
    const pushed = await engine.push("main");
    expect(pushed.ok).toBe(false);
    expect(pushed.ok === false && pushed.reason).toBe("refused");
  });

  test("a local repository made on another branch pushes to it", async () => {
    write("theme.css", ":root{}\n");
    const engine = make();
    await engine.init("site");
    await engine.commit(syncedFiles(project), "Start syncing with Spaka", spaka, spaka);
    expect(await engine.push("site")).toEqual({ ok: true });
    expect(served("site")).toEqual(["theme.css"]);
  });

  test("a fetched branch's commits, their files and contents; adopting one leaves the folder as it is", async () => {
    const engine = await connected();
    const first = await engine.head();
    const dev = developer();
    write("pages/about.liquid", "<h1>About</h1>", dev);
    sh(dev, "add", "-A");
    sh(dev, "commit", "-qm", "Add an about page");
    sh(dev, "push", "-q");
    const tip = sh(dev, "rev-parse", "HEAD");

    // The same project, its local repository made again, as when it connects again.
    gitDir = join(root, `data-${n}`, "again");
    const again = make();
    await again.init();
    expect(await again.fetch("main")).toBe(tip);
    expect(await again.log("main", 10)).toEqual([tip, first]);
    expect(await again.log("main", 1)).toEqual([tip]);
    const files = await again.files(first as string);
    expect([...files.keys()].sort()).toEqual([".spaka/project.json", "pages/index.liquid", "theme.css"]);
    expect(files.get("theme.css")).toBe(blobId(Buffer.from(":root{}\n")));
    expect((await again.read(first as string, "theme.css"))?.toString()).toBe(":root{}\n");
    expect(await again.read(first as string, "pages/about.liquid")).toBeUndefined();

    await again.adopt(first as string);
    expect(await again.head()).toBe(first);
    expect(existsSync(join(project, "pages/about.liquid"))).toBe(false);
    expect(await again.commit(syncedFiles(project), message, spaka, maker)).toBeUndefined();
    expect(await again.merge("main", "Merge", spaka)).toEqual({ kind: "fast-forward", head: tip });
    expect(read("pages/about.liquid")).toBe("<h1>About</h1>");
  });

  test("a branch the repository doesn't have fetches nothing", async () => {
    const engine = await connected();
    expect(await engine.fetch("redesign")).toBeUndefined();
    expect(await engine.merge("redesign", "Merge", spaka)).toEqual({ kind: "up-to-date" });
  });
});

describe("isomorphic-git, signing in", () => {
  let guarded: GitServer;
  beforeAll(async () => {
    guarded = await gitServer(join(root, "guarded"), "s3cret");
  });
  afterAll(() => guarded.close());

  test("with the right token it pushes; with a wrong one, or none, the host refused it", async () => {
    guarded.create("site");
    write("theme.css", ":root{}");
    const url = guarded.url("site");
    const good = openEngine({
      gitDir,
      workTree: project,
      url,
      git: null,
      auth: { username: "x-access-token", password: "s3cret" },
    });
    expect(await good.probe(url)).toEqual({ branches: {} });
    for (const auth of [undefined, { username: "x-access-token", password: "wrong" }]) {
      const bad = openEngine({ gitDir, workTree: project, url, git: null, auth });
      const error = await bad.probe(url).catch((e) => e);
      expect(error.kind).toBe("refused");
    }
    await good.init();
    await good.commit(syncedFiles(project), "Start", spaka, spaka);
    expect(await good.push("main")).toEqual({ ok: true });
  });

  test("an SSH address, with no git on this computer, is refused before anything is done", () => {
    expect(isSshAddress("git@github.com:camille/bakery.git")).toBe(true);
    expect(isSshAddress("ssh://git@gitlab.com/camille/bakery.git")).toBe(true);
    expect(isSshAddress("https://github.com/camille/bakery.git")).toBe(false);
    expect(() =>
      openEngine({ gitDir, workTree: project, url: "git@github.com:camille/bakery.git", git: null }),
    ).toThrow(expect.objectContaining({ kind: "ssh-without-git" }));
  });
});

test("a failure's kind: out of reach first, then an HTTP status as a number of its own, never inside a port or an address", () => {
  expect(errorKind("connect ECONNREFUSED 127.0.0.1:49401")).toBe("unreachable");
  expect(errorKind("connect ECONNREFUSED 127.0.0.1:49403")).toBe("unreachable");
  expect(errorKind("connect ECONNREFUSED 127.0.0.1:49404")).toBe("unreachable");
  expect(errorKind("connect ETIMEDOUT 2606:50c0:8000::404:443")).toBe("unreachable");
  expect(errorKind("fatal: unable to access 'https://github.com/a/b/': The requested URL returned error: 403")).toBe(
    "refused",
  );
  expect(errorKind("HTTP Basic: Access denied. 401 Unauthorized")).toBe("refused");
  expect(errorKind("The requested URL returned error: 404")).toBe("not-found");
  expect(errorKind("The requested URL returned error: 403.")).toBe("refused");
  expect(errorKind("connect ECONNREFUSED 10.0.0.1:401")).toBe("unreachable");
  expect(
    errorKind(
      "fatal: unable to access 'http://127.0.0.1:49401/site.git/': Failed to connect to 127.0.0.1 port 49401 after 0 ms: Couldn't connect to server",
    ),
  ).toBe("unreachable");
  expect(errorKind("Failed to connect to github.com port 443 after 403 ms: Couldn't connect to server")).toBe(
    "unreachable",
  );
  expect(errorKind("ECONNRESET socket hang up")).toBe("unreachable");
  expect(errorKind("connect EHOSTUNREACH 192.168.1.20:443")).toBe("unreachable");
  expect(errorKind("remote: 403: Forbidden")).toBe("refused");
  expect(errorKind("Received HTTP code 403 from proxy after CONNECT")).toBe("refused");
  expect(errorKind("fatal: repository 'https://github.com/a/b.git/' not found")).toBe("not-found");
  expect(errorKind("unable to access 'http://git.lan:403/site.git/': The requested URL returned error: 500")).toBe(
    "failed",
  );
  expect(errorKind("connect ECONNREFUSED [fd00::404]:80 then 500")).toBe("unreachable");
  expect(errorKind("unable to access 'http://[fd00::404]/site.git/': The requested URL returned error: 500")).toBe(
    "failed",
  );
  expect(
    errorKind("Control socket connect(/tmp/ssh-x): Connection refused\ngit@github.com: Permission denied (publickey)."),
  ).toBe("refused");
  expect(errorKind("Failed to connect to github.com port 443: Permission denied")).toBe("unreachable");
});

test("a push the host cut off stops, since the fetch before it reached the host; a refused one still reads as refused", () => {
  const dropped = Object.assign(new Error("write EPIPE"), { code: "EPIPE" });
  expect(pushFailure(dropped)).toMatchObject({ kind: "failed", message: expect.stringMatching(/too large/) });
  expect(pushFailure(new Error("socket hang up")).kind).toBe("failed");
  expect(
    pushFailure(Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:49401"), { code: "ECONNREFUSED" })).kind,
  ).toBe("unreachable");
});
