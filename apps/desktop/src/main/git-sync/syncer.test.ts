// A connected project's Git sync at work (Q725-Q729, Q737), with each engine,
// against repositories served by `git http-backend`: snapshots become
// commits pushed at once; what a developer pushes comes back between turns;
// a conflict or a refused push sends the project's version to spaka-sync
// and the folder takes the repository's.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import type { GitSyncStatus } from "../../shared/ipc";
import type { Vault } from "../connectors/connectors";
import { History } from "../history/history";
import { slow } from "../test-wait";
import type { Identity } from "./engine";
import { GitSync } from "./git-sync";
import { COMMIT_WORDS, commitMessage, Syncer, tooLarge } from "./syncer";
import { type FoundGit, findGit, withoutRepositoryEnv } from "./system-git";
import { type GitServer, gitServer } from "./test-git-server";

const system = findGit();
const spaka: Identity = { name: "Spaka", email: "noreply@spaka.app" };
const maker: Identity = { name: "Camille Roux", email: "camille@example.com" };
const vault: Vault = { encrypt: async (t) => Buffer.from(t), decrypt: async (d) => d.toString() };

let root: string;
let server: GitServer;
beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "spaka-git-syncer-"));
  server = await gitServer(join(root, "served"));
}, slow(60_000));
afterAll(async () => {
  await server?.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}, slow(60_000));

const sh = (cwd: string, ...args: string[]) =>
  execFileSync(
    "git",
    ["-c", "user.name=Léa Martin", "-c", "user.email=lea@example.com", "-c", "init.defaultBranch=main", ...args],
    { cwd, encoding: "utf8", env: withoutRepositoryEnv(process.env), stdio: ["ignore", "pipe", "pipe"] },
  ).trim();

let n = 0;
let name: string;
let project: { id: string; path: string };
let data: string;
const write = (path: string, content: string, dir = project.path) => {
  mkdirSync(join(dir, path, ".."), { recursive: true });
  writeFileSync(join(dir, path), content);
};
const read = (path: string) => readFileSync(join(project.path, path), "utf8");
const bare = () => join(root, "served", `${name}.git`);
const repo = (...args: string[]) => sh(root, "--git-dir", bare(), ...args);
/** A developer's clone, who commits and pushes. */
const developer = () => {
  const dir = join(root, `dev-${n}-${Math.random().toString(36).slice(2)}`);
  sh(root, "clone", "-q", bare(), dir);
  return {
    dir,
    push(path: string, content: string, message: string) {
      write(path, content, dir);
      sh(dir, "add", "-A");
      sh(dir, "commit", "-qm", message);
      sh(dir, "push", "-q", "origin", "HEAD");
    },
  };
};

beforeEach(() => {
  n += 1;
  name = `site-${n}`;
  server.create(name);
  project = { id: `p${n}`, path: join(root, `project-${n}`) };
  data = join(root, `data-${n}`);
  write(".spaka/project.json", JSON.stringify({ id: project.id, name: "Bakery" }));
  write("pages/index.liquid", "<h1>A bakery</h1>\n<p>Open every day</p>\n<p>Call us</p>\n");
  write("theme.css", ":root{}\n");
}, slow(60_000));
afterEach(() => {
  rmSync(project.path, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}, slow(60_000));

const engines: [string, FoundGit | null][] = [["isomorphic-git", null]];
if (system) engines.unshift(["the maker's git", system]);

// A test here runs git a dozen times against a served repository: on a computer busy with the whole run, longer
// than a test's five seconds there. Its limit, and its hooks', ends what is stuck, not what is slow (Q818).
describe.each(engines)("%s", { timeout: slow(60_000) }, (_, git) => {
  /** A project connected to its repository and open, its history and its sync at work. */
  const open = async (options: { url?: string; connect?: boolean } = {}) => {
    const gitSync = new GitSync({
      dataFor: (id) => {
        mkdirSync(join(data, id), { recursive: true });
        return join(data, id);
      },
      vault,
      git,
      spaka,
      now: () => Date.parse("2026-12-04T10:00:00Z"),
    });
    if (options.connect !== false) await gitSync.connect(project, { url: options.url ?? server.url(name), maker });
    const told: GitSyncStatus[] = [];
    const received: string[][] = [];
    const busy = { now: false };
    let syncer: Syncer | undefined;
    const history = new History(join(data, project.id), project.path, (s) => syncer?.committed(s));
    syncer = new Syncer({
      project,
      gitSync,
      history,
      busy: () => busy.now,
      onStatus: (s) => told.push(s),
      onReceived: (changed) => received.push(changed),
      spaka,
      retry: () => 60_000,
      now: () => Date.parse("2026-12-04T10:00:00Z"),
    });
    history.snapshot("start", "");
    await syncer.idle();
    const status = () => told.at(-1) as GitSyncStatus;
    return { gitSync, history, syncer, told, received, busy, status };
  };

  test("a turn of the agent is a commit by Spaka, its title the message's first line, the maker co-author, pushed at once", async () => {
    const { history, syncer, status } = await open();
    write("pages/pricing.liquid", "<h1>Prices</h1>");
    history.snapshot("turn", "Add a pricing page\nwith three offers");
    await syncer.idle();
    expect(repo("log", "-1", "--format=%an <%ae>|%B", "main")).toBe(
      "Spaka <noreply@spaka.app>|Add a pricing page\n\nAdd a pricing page\nwith three offers\n\nCo-authored-by: Camille Roux <camille@example.com>",
    );
    expect(repo("show", "main:pages/pricing.liquid")).toBe("<h1>Prices</h1>");
    expect(status()).toMatchObject({ state: "in-step", waiting: 0, branch: "main" });
    expect(status().recent[0]).toMatchObject({
      title: "Add a pricing page",
      author: "Spaka",
      coAuthors: ["Camille Roux"],
    });
  });

  test("an edit by hand and a restore have their own titles; nothing changed, no commit", async () => {
    const { history, syncer } = await open();
    write("theme.css", ":root{--accent:red}\n");
    history.snapshot("hand", "The theme's accent");
    await syncer.idle();
    expect(repo("log", "-1", "--format=%s|%b", "main")).toBe(
      `${COMMIT_WORDS.hand}|The theme's accent\n\nCo-authored-by: Camille Roux <camille@example.com>`,
    );
    const first = history.list()[0]?.id as string;
    history.restore(first);
    await syncer.idle();
    expect(repo("log", "-1", "--format=%s", "main")).toBe(COMMIT_WORDS.restoredStart);
    expect(repo("show", "main:theme.css")).toBe(":root{}");
    const count = repo("rev-list", "--count", "main");
    history.snapshot("hand", "Nothing");
    await syncer.idle();
    expect(repo("rev-list", "--count", "main")).toBe(count);
  });

  test("what a developer pushed comes back into the folder, as a snapshot of its own", async () => {
    const { history, syncer, received, status } = await open();
    developer().push("pages/about.liquid", "<h1>About</h1>", "Add an about page");
    await syncer.sync();
    expect(read("pages/about.liquid")).toBe("<h1>About</h1>");
    expect(history.list().at(-1)).toMatchObject({ kind: "sync", label: "Add an about page" });
    expect(received).toEqual([["pages/about.liquid"]]);
    expect(status()).toMatchObject({ state: "in-step", waiting: 0 });
    expect(status().recent[0]).toMatchObject({ title: "Add an about page", author: "Léa Martin" });
  });

  test("changes on both sides to different lines merge; the merge is pushed", async () => {
    const { history, syncer } = await open();
    developer().push(
      "pages/index.liquid",
      "<h1>A bakery in Lyon</h1>\n<p>Open every day</p>\n<p>Call us</p>\n",
      "Fix the title",
    );
    write("pages/index.liquid", "<h1>A bakery</h1>\n<p>Open every day</p>\n<p>Call us at 04 78 00 00 00</p>\n");
    history.snapshot("turn", "Add the phone number");
    await syncer.idle();
    expect(read("pages/index.liquid")).toBe(
      "<h1>A bakery in Lyon</h1>\n<p>Open every day</p>\n<p>Call us at 04 78 00 00 00</p>\n",
    );
    expect(repo("show", "main:pages/index.liquid")).toBe(
      "<h1>A bakery in Lyon</h1>\n<p>Open every day</p>\n<p>Call us at 04 78 00 00 00</p>",
    );
    expect(history.list().at(-1)?.kind).toBe("sync");
  });

  test("during a turn, what came back waits for its end", async () => {
    const { syncer, busy } = await open();
    developer().push("pages/about.liquid", "<h1>About</h1>", "Add an about page");
    busy.now = true;
    await syncer.sync();
    expect(existsSync(join(project.path, "pages/about.liquid"))).toBe(false);
    busy.now = false;
    syncer.turnEnded();
    await syncer.idle();
    expect(read("pages/about.liquid")).toBe("<h1>About</h1>");
  });

  test("switching to a branch the repository has: what waits is sent first, the folder takes the branch's version, and back (Q727)", async () => {
    const { gitSync, history, syncer, status, received } = await open();
    const dev = developer();
    sh(dev.dir, "checkout", "-q", "-b", "redesign");
    dev.push("pages/index.liquid", "<h1>Redesign</h1>\n", "Start the redesign");
    write("theme.css", ":root{--accent:blue}\n");
    await expect(syncer.switchTo("redesign")).resolves.toBe("switched");
    expect(repo("show", "main:theme.css")).toBe(":root{--accent:blue}");
    expect(read("pages/index.liquid")).toBe("<h1>Redesign</h1>\n");
    expect(read("theme.css")).toBe(":root{}\n");
    expect(gitSync.settings(project.id)?.branch).toBe("redesign");
    expect(history.list().at(-1)).toMatchObject({ kind: "sync", label: COMMIT_WORDS.branch("redesign") });
    expect(received.at(-1)).toEqual(expect.arrayContaining(["pages/index.liquid", "theme.css"]));
    await syncer.idle();
    expect(status()).toMatchObject({ branch: "redesign", state: "in-step" });

    write("pages/new.liquid", "<h1>New</h1>");
    history.snapshot("turn", "Add a page");
    await syncer.idle();
    expect(repo("show", "redesign:pages/new.liquid")).toBe("<h1>New</h1>");
    expect(() => repo("show", "main:pages/new.liquid")).toThrow();

    await expect(syncer.switchTo("main")).resolves.toBe("switched");
    expect(read("theme.css")).toBe(":root{--accent:blue}\n");
    expect(existsSync(join(project.path, "pages/new.liquid"))).toBe(false);
    expect(gitSync.settings(project.id)?.branch).toBe("main");
  });

  test("a new branch starts from the project as it is, and the next commits go to it (Q727)", async () => {
    const { gitSync, history, syncer } = await open();
    const main = repo("rev-parse", "main");
    await expect(syncer.switchTo("try-out")).resolves.toBe("created");
    expect(repo("rev-parse", "try-out")).toBe(main);
    expect(gitSync.settings(project.id)?.branch).toBe("try-out");
    write("theme.css", ":root{--accent:green}\n");
    history.snapshot("hand", "");
    await syncer.idle();
    expect(repo("show", "try-out:theme.css")).toBe(":root{--accent:green}");
    expect(repo("rev-parse", "main")).toBe(main);
    await expect(syncer.switchTo("try-out")).resolves.toBe("same");
  });

  test("no switching during a turn, nor to a name git doesn't take", async () => {
    const { gitSync, syncer, busy } = await open();
    busy.now = true;
    await expect(syncer.switchTo("redesign")).rejects.toMatchObject({ kind: "busy" });
    busy.now = false;
    await expect(syncer.switchTo("two words")).rejects.toThrow(/isn't a branch name/);
    expect(gitSync.settings(project.id)?.branch).toBe("main");
    await expect(gitSync.branches(project)).resolves.toEqual(["main"]);
  });

  test("a conflict: the project's version goes to spaka-sync, the folder takes the repository's; restoring mine sends it back (Q737)", async () => {
    const { history, syncer, status, received } = await open();
    developer().push(
      "pages/index.liquid",
      "<h1>A bakery in Lyon</h1>\n<p>Open every day</p>\n<p>Call us</p>\n",
      "Fix the title",
    );
    write("pages/index.liquid", "<h1>The Lyon bakery</h1>\n<p>Open every day</p>\n<p>Call us</p>\n");
    history.snapshot("turn", "Rename the bakery");
    await syncer.idle();
    expect(repo("show", "spaka-sync:pages/index.liquid")).toContain("The Lyon bakery");
    expect(read("pages/index.liquid")).toContain("A bakery in Lyon");
    const mine = history.list().at(-2);
    expect(mine).toMatchObject({ kind: "turn", label: "Rename the bakery" });
    expect(history.list().at(-1)).toMatchObject({ kind: "sync", label: COMMIT_WORDS.conflict });
    expect(status()).toMatchObject({ state: "conflict", conflict: { branch: "spaka-sync", mine: mine?.id } });
    expect(received.at(-1)).toEqual(["pages/index.liquid"]);

    history.restore(mine?.id as string);
    await syncer.idle();
    expect(repo("show", "main:pages/index.liquid")).toContain("The Lyon bakery");
    expect(repo("log", "-1", "--format=%s", "main")).toBe('Restored "Rename the bakery"');
    syncer.dismiss();
    await syncer.idle();
    expect(status().state).toBe("in-step");
  });

  test("spaka-sync holding someone else's commits: the project's version goes to spaka-sync-<date>", async () => {
    const { history, syncer, status } = await open();
    const dev = developer();
    sh(dev.dir, "checkout", "-q", "-b", "spaka-sync");
    dev.push("notes.md", "Mine", "Léa's notes");
    sh(dev.dir, "checkout", "-q", "main");
    dev.push("theme.css", ":root{--accent:red}\n", "Red");
    write("theme.css", ":root{--accent:blue}\n");
    history.snapshot("turn", "Blue");
    await syncer.idle();
    expect(status().conflict?.branch).toBe("spaka-sync-2026-12-04");
    expect(repo("show", "spaka-sync-2026-12-04:theme.css")).toBe(":root{--accent:blue}");
    expect(read("theme.css")).toBe(":root{--accent:red}\n");
  });

  test("a push the repository refuses takes the same way, with the host's words", async () => {
    const { history, syncer, status } = await open();
    writeFileSync(
      join(bare(), "hooks", "pre-receive"),
      '#!/bin/sh\nwhile read old new ref; do [ "$ref" = refs/heads/main ] && { echo "main is protected" >&2; exit 1; }; done; exit 0\n',
      { mode: 0o755 },
    );
    write("theme.css", ":root{--accent:blue}\n");
    history.snapshot("turn", "Blue");
    await syncer.idle();
    expect(status()).toMatchObject({ state: "conflict", conflict: { branch: "spaka-sync" } });
    expect(status().conflict?.refused).toMatch(/main is protected|pre-receive hook declined/);
    expect(repo("show", "spaka-sync:theme.css")).toBe(":root{--accent:blue}");
    expect(read("theme.css")).toBe(":root{}\n");
  });

  test("a file the host finds too large stops the sync, naming it (Q729)", async () => {
    const { history, syncer, status } = await open();
    writeFileSync(
      join(bare(), "hooks", "pre-receive"),
      '#!/bin/sh\necho "error: File media/film.mp4 is 120.00 MB; this exceeds GitHub\'s file size limit of 100.00 MB" >&2\nexit 1\n',
      { mode: 0o755 },
    );
    write("media/film.mp4", "a film");
    history.snapshot("turn", "Add the film");
    await syncer.idle();
    expect(status()).toMatchObject({ state: "stopped", stopped: { reason: "too-large", file: "media/film.mp4" } });
    expect(read("media/film.mp4")).toBe("a film");
  });

  test("out of reach, the commits wait, counted", async () => {
    const away = await gitServer(join(root, `away-${n}`));
    away.create(name);
    const { history, syncer, status } = await open({ url: away.url(name) });
    await away.close();
    write("theme.css", ":root{--accent:blue}\n");
    history.snapshot("turn", "Blue");
    await syncer.idle();
    // It stopped when the closed server's port held 401, 403 or 404 ("127.0.0.1:49401"), read as an HTTP status, and could
    // when the push reused a kept-alive connection the server had closed ("socket hang up"): both are out of reach now.
    expect(status(), JSON.stringify(status().stopped)).toMatchObject({ state: "waiting", waiting: 1 });
    syncer.close();
  });

  test("connected again in no state the project was in: the first send takes the conflict's way", async () => {
    const first = await open();
    first.syncer.close();
    await first.gitSync.disconnect(project.id);
    developer().push("theme.css", ":root{--accent:red}\n", "Red");
    write("theme.css", ":root{--accent:blue}\n");
    // Opened, the folder's changes are a snapshot, sent: the repository moved on, in no state the project was in.
    const { status, gitSync } = await open();
    expect(status()).toMatchObject({ state: "conflict", conflict: { branch: "spaka-sync" } });
    expect(read("theme.css")).toBe(":root{--accent:red}\n");
    expect(gitSync.settings(project.id)?.diverged).toBeUndefined();
  });

  test("what the repository has that Spaka doesn't send stays there", async () => {
    const { history, syncer } = await open();
    developer().push(".github/workflows/deploy.yml", "on: push\n", "Deploy");
    await syncer.sync();
    write("theme.css", ":root{--accent:blue}\n");
    history.snapshot("turn", "Blue");
    await syncer.idle();
    expect(repo("show", "main:.github/workflows/deploy.yml")).toBe("on: push");
  });
});

describe("the words of a commit, and of a refusal", () => {
  const snapshot = (kind: "turn" | "restore" | "outside" | "start", label: string, title?: string) => ({
    id: "s",
    at: 0,
    kind,
    label,
    files: {},
    ...(title ? { title } : {}),
  });

  test("a turn's title is the agent's when it gave one, else the message's first line, cut to 72", () => {
    expect(commitMessage(snapshot("turn", "Make it warmer", "Warm up the colors"), maker)).toBe(
      "Warm up the colors\n\nMake it warmer\n\nCo-authored-by: Camille Roux <camille@example.com>",
    );
    const long = "A".repeat(100);
    expect(commitMessage(snapshot("turn", long), maker)?.split("\n")[0]).toBe(`${"A".repeat(71)}…`);
    expect(commitMessage(snapshot("turn", "Make it warmer", `${long}\nand more`), maker)?.split("\n")[0]).toBe(
      `${"A".repeat(71)}…`,
    );
    expect(commitMessage(snapshot("outside", ""), maker)?.split("\n")[0]).toBe(COMMIT_WORDS.outside);
    expect(commitMessage(snapshot("start", ""), maker)?.split("\n")[0]).toBe(COMMIT_WORDS.outside);
  });

  test("a file too large, as GitHub names it", () => {
    expect(
      tooLarge(
        "remote: error: File media/film.mp4 is 120.00 MB; this exceeds GitHub's file size limit of 100.00 MB\nremote: error: GH001: Large files detected.",
      ),
    ).toBe("media/film.mp4");
    expect(tooLarge("main is protected")).toBeUndefined();
  });
});
