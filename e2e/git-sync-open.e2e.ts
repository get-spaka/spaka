import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";

// A website opened from its git repository (Q730, Q731): sent by one app, as
// on a first computer, then opened from the sidebar of another, with its own
// data, under its name in the projects folder, its identifier kept and its
// Git sync connected; the two then keep in step through the repository. A
// repository without a Spaka project is refused, and so is a website already
// on this computer, saying where.
const hasGit = (() => {
  try {
    execFileSync("git", ["--version"]);
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasGit)("a website opened from its git repository", () => {
  let first: LaunchedApp;
  let second: LaunchedApp;
  let scratch: string;
  let repo: string;
  const sh = (cwd: string, ...args: string[]) => {
    const env = { ...process.env };
    for (const key of Object.keys(env))
      if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|PREFIX)$/.test(key)) delete env[key];
    return execFileSync(
      "git",
      ["-c", "user.name=Léa Martin", "-c", "user.email=lea@example.com", "-c", "init.defaultBranch=main", ...args],
      { cwd, encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] },
    ).trim();
  };
  const current = (app: LaunchedApp) =>
    app.window.evaluate(() =>
      // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
      (window as any).spaka.invoke("projects:current"),
    ) as Promise<{ id: string; path: string; name: string } | null>;
  const sync = (app: LaunchedApp) =>
    app.window.evaluate(() =>
      // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
      (window as any).spaka.invoke("git-sync:sync"),
    );
  const until = async (read: () => unknown | Promise<unknown>, timeout = 15_000) => {
    const started = Date.now();
    for (;;) {
      const value = await Promise.resolve()
        .then(read)
        .catch(() => undefined);
      if (value) return value;
      if (Date.now() - started > timeout * SLOW) throw new Error(`timed out waiting for: ${read}`);
      await new Promise((r) => setTimeout(r, 100));
    }
  };
  const openFromGit = async (url: string) => {
    const w = second.window;
    await w.getByTestId("open-from-git-start").click();
    await w.getByTestId("open-from-git").waitFor();
    await w.getByTestId("open-from-git-url").fill(url);
    await w.getByTestId("open-from-git-open").click();
  };

  beforeAll(async () => {
    scratch = mkdtempSync(join(tmpdir(), "spaka-git-sync-open-"));
    const config = join(scratch, "gitconfig");
    writeFileSync(config, "[user]\n\tname = Camille Roux\n\temail = camille@example.com\n");
    repo = join(scratch, "bakery.git");
    sh(scratch, "init", "-q", "--bare", repo);
    first = await launchApp({ env: { GIT_CONFIG_GLOBAL: config } });
    const w = first.window;
    await w.getByTestId("message-input").fill("A bakery in Lyon.");
    await w.getByTestId("message-input").press("Enter");
    await w
      .locator('[data-testid="agent-message"][data-status="done"]')
      .first()
      .waitFor({ timeout: 60_000 * SLOW });
    expect(
      await w.evaluate(
        // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
        (url) => (window as any).spaka.invoke("git-sync:connect", { url }),
        repo,
      ),
    ).toBe("started");
    second = await launchApp({ env: { GIT_CONFIG_GLOBAL: config } });
  }, 180_000 * SLOW);
  afterAll(async () => {
    await first?.close();
    await second?.close();
    rmSync(scratch, { recursive: true, force: true, maxRetries: 25, retryDelay: 200 });
  });

  test("a repository without a Spaka website or app is refused", async () => {
    // A folder of its own each time, the test tried again included.
    const place = mkdtempSync(join(scratch, "notes-"));
    const other = join(place, "notes.git");
    sh(place, "init", "-q", "--bare", other);
    const clone = join(place, "notes");
    sh(place, "clone", "-q", other, clone);
    writeFileSync(join(clone, "README.md"), "# Notes\n");
    sh(clone, "add", "-A");
    sh(clone, "commit", "-qm", "Start");
    sh(clone, "push", "-q", "origin", "main");
    await openFromGit(other);
    await second.window.getByTestId("open-from-git-error").waitFor();
    await expect(second.window.getByTestId("open-from-git-error").textContent()).resolves.toBe(
      "This repository doesn't hold a Spaka website or app.",
    );
    await second.capture("git-sync-open-refused");
    await second.window.keyboard.press("Escape");
    await second.window.getByTestId("open-from-git").waitFor({ state: "detached" });
  });

  test("opened on the second computer: the same website, under its name, its Git sync connected", async () => {
    const sent = (await current(first))!;
    await openFromGit(repo);
    await second.capture("git-sync-open");
    await until(async () => (await current(second))?.id === sent.id);
    const here = (await current(second))!;
    expect(here.path).toBe(join(second.projectsDir, sent.name));
    expect(readFileSync(join(here.path, "pages", "index.liquid"), "utf8")).toBe(
      readFileSync(join(sent.path, "pages", "index.liquid"), "utf8"),
    );
    await second.window.getByTestId("git-sync-button").waitFor();
    await until(
      async () => (await second.window.getByTestId("git-sync-button").getAttribute("data-state")) === "in-step",
    );
  });

  test("the two keep in step through the repository", async () => {
    const there = (await current(second))!;
    writeFileSync(join(there.path, "pages", "hours.liquid"), "<h1>Opening hours</h1>\n");
    await sync(second);
    await until(
      () => sh(scratch, "--git-dir", repo, "log", "-1", "--format=%s", "main") === "Changes made outside Spaka",
    );
    const here = (await current(first))!;
    await sync(first);
    await until(() => existsSync(join(here.path, "pages", "hours.liquid")));
    expect(readFileSync(join(here.path, "pages", "hours.liquid"), "utf8")).toBe("<h1>Opening hours</h1>\n");
  });

  test("opened again where it already is: refused, saying where", async () => {
    await openFromGit(repo);
    await second.window.getByTestId("open-from-git-error").waitFor();
    await expect(second.window.getByTestId("open-from-git-error").textContent()).resolves.toMatch(
      /^This website or app is already on this computer, in .+\.$/,
    );
    await second.window.keyboard.press("Escape");
  });
});
