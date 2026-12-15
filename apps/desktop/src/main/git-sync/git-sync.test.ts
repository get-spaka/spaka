// Connecting a project to its repository, and disconnecting it (Q720, Q721,
// Q731), with each engine, against repositories served by `git http-backend`.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import type { Vault } from "../connectors/connectors";
import { slow, until } from "../test-wait";
import type { Identity } from "./engine";
import { type ConnectRequest, FIRST_COMMIT, GitSync, SPAKA, SPAKA_ON_GITHUB, spakaFor, tokenUser } from "./git-sync";
import { type FoundGit, findGit, withoutRepositoryEnv } from "./system-git";
import { type GitServer, gitServer } from "./test-git-server";

// A folder Windows holds a moment after git wrote in it (its antivirus, among
// others): its removal refused, as on a Windows runner.
const held = vi.hoisted(() => ({ on: false }));
vi.mock("node:fs/promises", async (original) => {
  const fsp = await original<typeof import("node:fs/promises")>();
  const { existsSync, statSync } = await import("node:fs");
  return {
    ...fsp,
    rm: async (path: import("node:fs").PathLike, options?: import("node:fs").RmOptions) => {
      if (held.on && existsSync(path) && statSync(path).isDirectory())
        throw Object.assign(new Error(`EPERM, Permission denied: '${path}'`), { code: "EPERM" });
      return fsp.rm(path, options);
    },
  };
});

const system = findGit();
const spaka: Identity = { name: "Spaka", email: "spaka@example.com" };
const maker: Identity = { name: "Camille Roux", email: "camille@example.com" };
const vault: Vault = {
  encrypt: async (text) => Buffer.from(`sealed:${text}`),
  decrypt: async (data) => data.toString().replace(/^sealed:/, ""),
};

let root: string;
let server: GitServer;
let guarded: GitServer;
beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "spaka-git-sync-connect-"));
  server = await gitServer(join(root, "served"));
  guarded = await gitServer(join(root, "guarded"), "s3cret");
});
afterAll(async () => {
  await server?.close();
  await guarded?.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

const sh = (cwd: string, ...args: string[]) =>
  execFileSync(
    "git",
    ["-c", "user.name=Léa Martin", "-c", "user.email=lea@example.com", "-c", "init.defaultBranch=main", ...args],
    { cwd, encoding: "utf8", env: withoutRepositoryEnv(process.env) },
  ).trim();

let n = 0;
let name: string;
let project: { id: string; path: string };
let data: string;
const write = (path: string, content: string, dir = project.path) => {
  mkdirSync(join(dir, path, ".."), { recursive: true });
  writeFileSync(join(dir, path), content);
};
const bare = () => join(root, "served", `${name}.git`);
const served = (branch = "main") =>
  sh(root, "--git-dir", bare(), "ls-tree", "-r", "--name-only", branch).split("\n").filter(Boolean).sort();
const developer = () => {
  const dir = join(root, `dev-${n}-${Math.random().toString(36).slice(2)}`);
  sh(root, "clone", "-q", bare(), dir);
  return dir;
};

beforeEach(() => {
  n += 1;
  name = `site-${n}`;
  server.create(name);
  project = { id: `p${n}`, path: join(root, `project-${n}`) };
  data = join(root, `data-${n}`);
  write(".spaka/project.json", JSON.stringify({ id: project.id, name: "Bakery" }));
  write("pages/index.liquid", "<h1>A bakery</h1>\n");
  write("theme.css", ":root{}\n");
});
afterEach(() => {
  rmSync(project.path, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

const engines: [string, FoundGit | null][] = [["isomorphic-git", null]];
if (system) engines.unshift(["the maker's git", system]);

describe.each(engines)("%s", (_, git) => {
  const sync = (more: Partial<ConstructorParameters<typeof GitSync>[0]> = {}) =>
    new GitSync({
      dataFor: (id) => {
        const dir = join(data, id);
        mkdirSync(dir, { recursive: true });
        return dir;
      },
      vault,
      git,
      spaka,
      now: () => 1_000,
      ...more,
    });
  const connect = (s: GitSync, request: Partial<ConnectRequest> = {}) =>
    s.connect(project, { url: server.url(name), maker, ...request });
  /** Nothing of a Git sync left in Spaka's data for the project. */
  const nothingKept = () => {
    for (const kept of ["git", "git-sync.json", "git-sync-token.bin"])
      expect(existsSync(join(data, project.id, kept)), kept).toBe(false);
  };

  /** Another computer: its own data, its own projects folder. */
  const elsewhere = () => {
    const other = join(root, `elsewhere-${n}`);
    const s = new GitSync({
      dataFor: (id) => {
        const dir = join(other, "data", id);
        mkdirSync(dir, { recursive: true });
        return dir;
      },
      vault,
      git,
      spaka,
      now: () => 2_000,
    });
    return { s, folder: join(other, "Spaka", "Bakery"), data: join(other, "data") };
  };

  // The longest of these (three clones and a push through git http-backend), and the first: on a Windows runner it
  // also pays for git's first starts, beyond the 15 s of CI. A first attempt stopped at its time goes on in the
  // background and pushes into its retry's repository, which then finds it no longer empty (#136).
  test(
    "opened from its repository on another computer: the same project, its files, in step (Q730, Q731)",
    async () => {
      await connect(sync());
      // A developer's own file, which Spaka doesn't sync, doesn't make it look changed (Q724).
      const dev = developer();
      write(".github/workflows/deploy.yml", "on: push\n", dev);
      sh(dev, "add", "-A");
      sh(dev, "commit", "-qm", "Deploy on push");
      sh(dev, "push", "-q", "origin", "main");
      const there = elsewhere();
      const seen: unknown[] = [];
      const opened = await there.s.clone({ url: server.url(name), maker }, (found) => {
        seen.push(found);
        return there.folder;
      });
      expect(seen).toEqual([{ id: project.id, name: "Bakery" }]);
      expect(opened).toEqual({ id: project.id, name: "Bakery", path: there.folder });
      expect(readFileSync(join(there.folder, "pages/index.liquid"), "utf8")).toBe("<h1>A bakery</h1>\n");
      expect(readFileSync(join(there.folder, ".github/workflows/deploy.yml"), "utf8")).toBe("on: push\n");
      expect(there.s.settings(project.id)).toMatchObject({ branch: "main", lastSynced: 2_000 });
      expect(there.s.settings(project.id)?.diverged).toBeUndefined();
      expect(existsSync(join(there.data, project.id, "git"))).toBe(true);
    },
    slow(45_000),
  );

  test.skipIf(!git)("opened from its repository: a path that steps out of the folder is not written", async () => {
    const g = (input: string | undefined, ...args: string[]) =>
      execFileSync(
        "git",
        ["-c", "user.name=Léa Martin", "-c", "user.email=lea@example.com", "--git-dir", bare(), ...args],
        {
          input,
          encoding: "utf8",
          env: withoutRepositoryEnv(process.env),
        },
      ).trim();
    const blob = (text: string) => g(text, "hash-object", "-w", "--stdin");
    const tree = (...entries: string[]) => g(`${entries.join("\n")}\n`, "mktree");
    const inner = tree(`100644 blob ${blob("x\n")}\tescaped.txt`);
    const up = tree(`040000 tree ${tree(`040000 tree ${inner}\t..`)}\t..`);
    const top = tree(
      `040000 tree ${up}\ta`,
      `040000 tree ${tree(`100644 blob ${blob(JSON.stringify({ id: project.id, name: "Bakery" }))}\tproject.json`)}\t.spaka`,
      `040000 tree ${tree(`100644 blob ${blob("<h1>A bakery</h1>\n")}\tindex.liquid`)}\tpages`,
    );
    g(undefined, "update-ref", "refs/heads/main", g(undefined, "commit-tree", top, "-m", "Start"));
    const there = elsewhere();
    // Git itself then refuses the commit, so the repository doesn't open; nothing was written outside before.
    await expect(there.s.clone({ url: server.url(name), maker }, () => there.folder)).rejects.toThrow(/invalid path/);
    expect(existsSync(join(there.folder, "..", "escaped.txt"))).toBe(false);
  });

  test("a repository without a Spaka project, or empty, doesn't open; a project already here is refused, and nothing is left", async () => {
    const there = elsewhere();
    await expect(there.s.clone({ url: server.url(name), maker }, () => there.folder)).rejects.toMatchObject({
      kind: "no-project",
    });
    const dev = developer();
    write("README.md", "# Mine\n", dev);
    sh(dev, "add", "-A");
    sh(dev, "commit", "-qm", "Start");
    sh(dev, "push", "-q", "origin", "main");
    await expect(there.s.clone({ url: server.url(name), maker }, () => there.folder)).rejects.toThrow(
      "This repository doesn't hold a Spaka website or app.",
    );
    server.create(`${name}-b`);
    await sync().connect(project, { url: server.url(`${name}-b`), maker });
    await expect(
      there.s.clone({ url: server.url(`${name}-b`), maker }, () => {
        throw Object.assign(new Error("/Users/camille/Documents/Spaka/Bakery"), { kind: "here" });
      }),
    ).rejects.toMatchObject({ kind: "here" });
    expect(existsSync(there.folder)).toBe(false);
    expect(existsSync(join(there.data, project.id, "git"))).toBe(false);
  });

  test("a folder Windows still holds doesn't take the answer's place: the refusal, the check's outcome, a disconnection", async () => {
    const dev = developer();
    write("README.md", "# Mine\n", dev);
    sh(dev, "add", "-A");
    sh(dev, "commit", "-qm", "Start");
    sh(dev, "push", "-q", "origin", "main");
    const there = elsewhere();
    server.create(`${name}-empty`);
    held.on = true;
    try {
      await expect(there.s.clone({ url: server.url(name), maker }, () => there.folder)).rejects.toMatchObject({
        kind: "no-project",
      });
      expect((await sync().check(project, { url: server.url(`${name}-empty`), maker })).outcome).toBe("started");
      held.on = false;
      const s = sync();
      await connect(s, { url: server.url(`${name}-empty`) });
      held.on = true;
      await s.disconnect(project.id);
      expect(s.settings(project.id)).toBeUndefined();
      held.on = false;
      await connect(s, { url: server.url(`${name}-empty`) });
      expect(s.settings(project.id)).toMatchObject({ branch: "main" });
    } finally {
      held.on = false;
    }
  });

  test("an empty repository: the project is its first commit, by Spaka with the maker, pushed on main", async () => {
    const s = sync();
    expect(await connect(s)).toBe("started");
    expect(served()).toEqual([".spaka/project.json", "pages/index.liquid", "theme.css"]);
    expect(sh(root, "--git-dir", bare(), "log", "-1", "--format=%an <%ae>|%B", "main")).toBe(
      `Spaka <spaka@example.com>|${FIRST_COMMIT}\n\nCo-authored-by: Camille Roux <camille@example.com>`,
    );
    expect(s.settings(project.id)).toEqual({
      url: server.url(name),
      branch: "main",
      engine: git ? "system" : "isomorphic",
      maker,
      connectedAt: 1_000,
      lastSynced: 1_000,
    });
    // The local repository is in Spaka's data, never in the folder (Q723).
    expect(existsSync(join(data, project.id, "git"))).toBe(true);
    expect(existsSync(join(project.path, ".git"))).toBe(false);
  });

  test("checking says what connecting would do, and keeps nothing", async () => {
    const s = sync();
    expect(await s.check(project, { url: server.url(name), maker })).toEqual({
      outcome: "started",
      engine: git ? "system" : "isomorphic",
      ...(git ? { git: git.version } : {}),
      maker,
    });
    nothingKept();
    expect(sh(root, "--git-dir", bare(), "for-each-ref")).toBe("");
    await connect(s);
    await s.disconnect(project.id);
    write("theme.css", ":root{--accent:blue}\n");
    expect((await s.check(project, { url: server.url(name), maker })).outcome).toBe("diverged");
    nothingKept();
  });

  test("another branch, when the maker picks one", async () => {
    expect(await connect(sync(), { branch: "website" })).toBe("started");
    expect(served("website")).toContain("theme.css");
    expect(sh(root, "--git-dir", bare(), "branch", "--list")).toBe("website");
  });

  test("a repository with something else in it is refused, and nothing is kept", async () => {
    const dev = join(root, `dev-${n}`);
    sh(root, "init", "-q", dev);
    write("README.md", "# Mine", dev);
    sh(dev, "add", "-A");
    sh(dev, "commit", "-qm", "Start");
    sh(dev, "push", "-q", bare(), "main");
    const s = sync();
    await expect(connect(s)).rejects.toMatchObject({ kind: "not-empty" });
    expect(s.settings(project.id)).toBeUndefined();
    nothingKept();
  });

  test("a repository with another Spaka project in it is refused", async () => {
    const other = join(root, `other-${n}`);
    sh(root, "init", "-q", other);
    write(".spaka/project.json", '{"id":"someone-else"}', other);
    sh(other, "add", "-A");
    sh(other, "commit", "-qm", "Start syncing with Spaka");
    sh(other, "push", "-q", bare(), "main");
    await expect(connect(sync())).rejects.toMatchObject({ kind: "other-project" });
    nothingKept();
  });

  test("a repository that isn't there says so, and nothing is kept", async () => {
    await expect(connect(sync(), { url: server.url("nothing-here") })).rejects.toMatchObject({ kind: "not-found" });
    nothingKept();
  });

  test("connected once is enough: a second connection is refused", async () => {
    const s = sync();
    await connect(s);
    await expect(connect(s)).rejects.toMatchObject({ kind: "connected" });
  });

  test("disconnecting forgets the local repository and the settings; the repository and the folder stay", async () => {
    const s = sync();
    await connect(s);
    await s.disconnect(project.id);
    nothingKept();
    expect(s.settings(project.id)).toBeUndefined();
    expect(served()).toContain("theme.css");
    expect(readFileSync(join(project.path, "theme.css"), "utf8")).toBe(":root{}\n");
  });

  test("connected again to the same repository, the project as it was: in step, nothing pushed", async () => {
    const s = sync();
    await connect(s);
    const tip = sh(root, "--git-dir", bare(), "rev-parse", "main");
    await s.disconnect(project.id);
    expect(await connect(s)).toBe("in-step");
    expect(sh(root, "--git-dir", bare(), "rev-parse", "main")).toBe(tip);
    expect(await (await s.engine(project)).head()).toBe(tip);
  });

  test("connected again after the repository moved on: behind, and its commits come back", async () => {
    const s = sync();
    await connect(s);
    await s.disconnect(project.id);
    const dev = developer();
    write("pages/about.liquid", "<h1>About</h1>", dev);
    sh(dev, "add", "-A");
    sh(dev, "commit", "-qm", "Add an about page");
    sh(dev, "push", "-q");
    expect(await connect(s)).toBe("behind");
    expect(existsSync(join(project.path, "pages/about.liquid"))).toBe(false);
    const engine = await s.engine(project);
    expect(await engine.merge("main", "Merge", spaka)).toMatchObject({ kind: "fast-forward" });
    expect(readFileSync(join(project.path, "pages/about.liquid"), "utf8")).toBe("<h1>About</h1>");
  });

  test("connected again after the project changed and the repository too: diverged, nothing pushed", async () => {
    const s = sync();
    await connect(s);
    await s.disconnect(project.id);
    const dev = developer();
    write("theme.css", ":root{--accent:red}\n", dev);
    sh(dev, "commit", "-qam", "Red");
    sh(dev, "push", "-q");
    write("theme.css", ":root{--accent:blue}\n");
    expect(await connect(s)).toBe("diverged");
    expect(sh(root, "--git-dir", bare(), "log", "-1", "--format=%s", "main")).toBe("Red");
    expect(s.settings(project.id)?.lastSynced).toBeUndefined();
  });

  test("connected again on a branch the repository doesn't have: made from the project as it is", async () => {
    const s = sync();
    await connect(s);
    const first = sh(root, "--git-dir", bare(), "rev-parse", "main");
    await s.disconnect(project.id);
    write("theme.css", ":root{--accent:blue}\n");
    expect(await connect(s, { branch: "redesign" })).toBe("started");
    expect(sh(root, "--git-dir", bare(), "rev-parse", "redesign^")).toBe(first);
    expect(sh(root, "--git-dir", bare(), "show", "redesign:theme.css")).toBe(":root{--accent:blue}");
  });

  test("a push the repository refuses says the host's words, and nothing is kept", async () => {
    writeFileSync(join(bare(), "hooks", "pre-receive"), "#!/bin/sh\necho 'pushes are closed' >&2\nexit 1\n", {
      mode: 0o755,
    });
    const error = await connect(sync()).catch((e) => e);
    expect(error.kind).toBe("rejected");
    // isomorphic-git doesn't hear the hook's own words, only that it declined.
    expect(error.message).toMatch(git ? /pushes are closed/ : /pre-receive hook declined/);
    nothingKept();
  });
});

describe("the maker's git says who the maker is", () => {
  test.skipIf(!system)("its user.name and user.email sign the first commit with Spaka", async () => {
    const config = join(root, `gitconfig-${n}`);
    writeFileSync(config, "[user]\n\tname = Noé Petit\n\temail = noe@example.com\n");
    const before = process.env.GIT_CONFIG_GLOBAL;
    process.env.GIT_CONFIG_GLOBAL = config;
    try {
      const s = new GitSync({
        dataFor: (id) => {
          mkdirSync(join(data, id), { recursive: true });
          return join(data, id);
        },
        vault,
        git: system,
        spaka,
      });
      expect(await s.connect(project, { url: server.url(name) })).toBe("started");
    } finally {
      if (before === undefined) delete process.env.GIT_CONFIG_GLOBAL;
      else process.env.GIT_CONFIG_GLOBAL = before;
    }
    expect(sh(root, "--git-dir", bare(), "log", "-1", "--format=%B", "main")).toContain(
      "Co-authored-by: Noé Petit <noe@example.com>",
    );
  });
});

describe("isomorphic-git asks for what the maker's git would know", () => {
  const s = (sealing: Vault = vault) =>
    new GitSync({
      dataFor: (id) => {
        mkdirSync(join(data, id), { recursive: true });
        return join(data, id);
      },
      vault: sealing,
      git: null,
      spaka,
      githubToken: async () => "from-github",
    });

  test("who the maker is: unknown to the check, asked when connecting, and nothing kept", async () => {
    const check = await s().check(project, { url: server.url(name) });
    expect(check).toEqual({ outcome: "started", engine: "isomorphic" });
    await expect(s().connect(project, { url: server.url(name) })).rejects.toMatchObject({ kind: "identity" });
    expect(existsSync(join(data, project.id, "git"))).toBe(false);
  });

  test("an access token: kept sealed by the vault, and used again", async () => {
    guarded.create(name);
    const url = guarded.url(name);
    const sync = s();
    await expect(sync.connect(project, { url, maker })).rejects.toMatchObject({ kind: "refused" });
    await expect(sync.connect(project, { url, maker, token: "wrong" })).rejects.toMatchObject({ kind: "refused" });
    expect(await sync.connect(project, { url, maker, token: "s3cret" })).toBe("started");
    expect(readFileSync(join(data, project.id, "git-sync-token.bin"), "utf8")).toBe("sealed:s3cret");
    expect(sync.settings(project.id)?.signIn).toBe("token");
    const engine = await sync.engine(project);
    expect(Object.keys((await engine.probe(url)).branches)).toEqual(["main"]);
    await sync.disconnect(project.id);
    expect(existsSync(join(data, project.id, "git-sync-token.bin"))).toBe(false);
  });

  test("a token sealed in a way the vault no longer writes is sealed again when used, whole (Q820)", async () => {
    guarded.create(name);
    const url = guarded.url(name);
    const sealing: Vault = { ...vault, stale: async (data) => data.toString().startsWith("old:") };
    const sync = s({ ...sealing, decrypt: async (data) => data.toString().replace(/^(sealed|old):/, "") });
    expect(await sync.connect(project, { url, maker, token: "s3cret" })).toBe("started");
    const file = join(data, project.id, "git-sync-token.bin");
    writeFileSync(file, "old:s3cret");
    const engine = await sync.engine(project);
    expect(Object.keys((await engine.probe(url)).branches)).toEqual(["main"]);
    await until(async () => readFileSync(file, "utf8") === "sealed:s3cret");
    expect(existsSync(`${file}.tmp`)).toBe(false);
    await sync.disconnect(project.id);
  });

  test("the GitHub connection only for github.com", async () => {
    await expect(s().connect(project, { url: server.url(name), maker, github: true })).rejects.toMatchObject({
      kind: "failed",
    });
  });

  test("Spaka signs as the Spaka Publish bot on github.com, as noreply@spaka.app elsewhere (Q739)", () => {
    expect(spakaFor("https://github.com/camille/bakery.git")).toBe(SPAKA_ON_GITHUB);
    expect(spakaFor("git@github.com:camille/bakery.git")).toBe(SPAKA_ON_GITHUB);
    expect(spakaFor("ssh://git@github.com/camille/bakery.git")).toBe(SPAKA_ON_GITHUB);
    expect(spakaFor("https://gitlab.com/camille/bakery.git")).toBe(SPAKA);
    expect(spakaFor("https://git.example.com/github.com/bakery.git")).toBe(SPAKA);
  });

  test("the user name that goes with a token, by host", () => {
    expect(tokenUser("https://github.com/camille/bakery.git")).toBe("x-access-token");
    expect(tokenUser("https://gitlab.com/camille/bakery.git")).toBe("oauth2");
    expect(tokenUser("https://bitbucket.org/camille/bakery.git")).toBe("x-token-auth");
  });
});
