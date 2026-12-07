// GitHub Pages as a hosting service (Q584, Q587), against GitHub faked as
// spike 5 found it answers: the repository Spaka makes and marks, only what
// changed sent, Pages turned on once, GitHub's build waited for.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { SiteBundle } from "@spaka/builder";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { type FakeGitHub, fakeGitHub } from "../../../../../../e2e/fake-github";
import { GitHubAccount } from "../github-account";
import { gitBlobSha, githubPlace, githubService, pagesAddress, SPAKA_TOPIC, validRepoName } from "./github";

let dir: string;
let gh: FakeGitHub;
const waits: number[] = [];
const vault = { encrypt: async (t: string) => Buffer.from(t), decrypt: async (d: Buffer) => d.toString() };

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "spaka-github-pages-"));
  gh = fakeGitHub({ entered: true, installed: "selected" });
  waits.length = 0;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const wait = async (ms: number) => {
  waits.push(ms);
};

async function connected() {
  const account = new GitHubAccount({
    userData: join(dir, "user"),
    vault,
    web: gh.url,
    api: gh.url,
    fetch: gh.fetch,
    wait: async () => {},
  });
  mkdirSync(join(dir, "user"), { recursive: true });
  await account.load();
  await account.connect();
  return githubService({ account, wait });
}

/** A static bundle of these files, written where a builder would. */
function bundle(files: Record<string, string | Buffer>, name = "b1"): SiteBundle {
  const out = join(dir, name);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(out, path)), { recursive: true });
    writeFileSync(join(out, path), content);
  }
  const manifest = Object.fromEntries(
    Object.entries(files).map(([p, c]) => [p, { sha256: gitBlobSha(Buffer.from(c)), size: c.length, type: "" }]),
  );
  return { kind: "static", dir: out, files: Object.keys(files), manifest, pages: ["/"], fragments: [], warnings: [] };
}

const SITE = {
  "index.html": '<html><link rel="stylesheet" href="/terra-lenta/assets/site.css"><h1>Terra Lenta</h1></html>',
  "assets/site.css": "h1{color:teal}",
  "media/hero.webp": Buffer.from([0x52, 0x49, 0x46, 0x46, 0xff, 0x00, 0xfe]),
};

test("names: a repository's as GitHub takes it; a project site under /<repository>/, the account's own at the root", () => {
  expect(validRepoName("terra-lenta")).toBe(true);
  expect(validRepoName("a b")).toBe(false);
  expect(validRepoName("..")).toBe(false);
  expect(validRepoName("x.git")).toBe(false);
  expect(pagesAddress("Camille-Roux", "terra-lenta")).toEqual({
    url: "https://camille-roux.github.io/terra-lenta/",
    basePath: "/terra-lenta/",
  });
  expect(pagesAddress("camille-roux", "Camille-Roux.github.io")).toEqual({
    url: "https://camille-roux.github.io/",
    basePath: "/",
  });
});

describe("publishing on GitHub Pages", () => {
  test("the first time: a public repository marked as Spaka's, the files and .nojekyll, Pages on, the build waited for", async () => {
    const pages = await connected();
    expect(await pages.checkName("terra-lenta")).toEqual({
      name: "terra-lenta",
      status: "free",
      url: "https://camille-roux.github.io/terra-lenta/",
    });
    const steps: string[] = [];
    const progress: [number, number][] = [];
    const deployment = await pages.deploy(bundle(SITE), githubPlace("camille-roux", "terra-lenta"), {
      onProgress: (done, total) => progress.push([done, total]),
      onStep: (step) => steps.push(step),
    });
    expect(deployment.place).toEqual({
      service: "github",
      id: "camille-roux/terra-lenta",
      url: `${gh.url}/terra-lenta/`,
    });
    const files = gh.files("terra-lenta");
    expect([...files.keys()].sort()).toEqual([
      ".nojekyll",
      "README.md",
      "assets/site.css",
      "index.html",
      "media/hero.webp",
    ]);
    expect(files.get("media/hero.webp")).toEqual(SITE["media/hero.webp"]);
    // The text inside the tree's request; only the picture as a blob.
    expect(gh.writes).toEqual(["repo terra-lenta", "blob", "tree", "commit", "ref"]);
    expect(steps).toEqual(["build"]);
    expect(progress.at(-1)).toEqual([4, 4]);
    expect(gh.calls).toContain("POST /repos/camille-roux/terra-lenta/pages");
    expect(waits).toContain(5000);
    expect(await pages.checkName("terra-lenta")).toMatchObject({ status: "yours" });
    // The website online, served under its base path.
    const served = await gh.fetch(`${gh.url}/terra-lenta/`);
    expect(await served.text()).toContain("<h1>Terra Lenta</h1>");
  });

  test("an update sends only what changed, removes what is gone, keeps the README; unchanged, no commit", async () => {
    const pages = await connected();
    const place = githubPlace("camille-roux", "terra-lenta");
    await pages.deploy(bundle({ ...SITE, "old.html": "<p>old</p>" }), place);
    gh.writes.length = 0;
    waits.length = 0;
    const next = {
      ...SITE,
      "index.html": "<h1>Terra Lenta, spring</h1>",
      "media/b.webp": Buffer.from([1, 2]),
      "media/c.webp": Buffer.from([3]),
    };
    await pages.deploy(bundle(next, "b2"), place);
    expect(gh.writes).toEqual(["blob", "blob", "tree", "commit", "ref"]);
    // Paced under GitHub's 80 writes a minute.
    expect(waits.filter((ms) => ms === 800)).toHaveLength(1);
    const files = gh.files("terra-lenta");
    expect(files.has("old.html")).toBe(false);
    expect(files.has("README.md")).toBe(true);
    expect(files.get("index.html")?.toString()).toBe("<h1>Terra Lenta, spring</h1>");
    gh.writes.length = 0;
    await pages.deploy(bundle(next, "b3"), place);
    expect(gh.writes).toEqual([]);
  });

  test("a repository of the maker's that Spaka did not make is never written into", async () => {
    gh.addRepo("terra-lenta");
    const pages = await connected();
    expect(await pages.checkName("terra-lenta")).toEqual({
      name: "terra-lenta",
      status: "taken",
      suggestions: ["terra-lenta-2", "terra-lenta-3"],
    });
    await expect(pages.deploy(bundle(SITE), githubPlace("camille-roux", "terra-lenta"))).rejects.toMatchObject({
      code: "taken",
    });
    expect(gh.writes).toEqual([]);
    expect(await pages.checkName("a b")).toEqual({ name: "a b", status: "invalid" });
  });

  test("the repository is marked with the topic Spaka reads", async () => {
    const pages = await connected();
    await pages.deploy(bundle(SITE), githubPlace("camille-roux", "terra-lenta"));
    expect(gh.calls).toContain("PUT /repos/camille-roux/terra-lenta/topics");
    const repo = await gh.fetch(`${gh.url}/repos/camille-roux/terra-lenta`, {
      headers: { authorization: "Bearer token-1" },
    });
    expect((await repo.json()).topics).toEqual([SPAKA_TOPIC]);
  });

  test("the account's websites: only the repositories Spaka marked, the one updated last first (Q590)", async () => {
    const pages = await connected();
    gh.addRepo("holidays");
    await pages.deploy(bundle(SITE), githubPlace("camille-roux", "terra-lenta"));
    await new Promise((r) => setTimeout(r, 5));
    await pages.deploy(bundle(SITE, "b2"), githubPlace("camille-roux", "margot"));
    expect(await pages.sites()).toEqual([
      {
        id: "camille-roux/margot",
        url: "https://camille-roux.github.io/margot/",
        repoUrl: `${gh.url}/camille-roux/margot`,
        updatedAt: expect.any(String),
      },
      {
        id: "camille-roux/terra-lenta",
        url: "https://camille-roux.github.io/terra-lenta/",
        repoUrl: `${gh.url}/camille-roux/terra-lenta`,
        updatedAt: expect.any(String),
      },
    ]);
    expect(gh.calls).toContain("GET /user/installations/42/repositories");
  });

  test("Cancel stops it before anything more is sent", async () => {
    const pages = await connected();
    const stop = new AbortController();
    stop.abort(new Error("Publishing was cancelled."));
    await expect(
      pages.deploy(bundle(SITE), githubPlace("camille-roux", "terra-lenta"), { signal: stop.signal }),
    ).rejects.toThrow("cancelled");
    expect(gh.writes.filter((w) => w !== "repo terra-lenta")).toEqual([]);
  });
});
