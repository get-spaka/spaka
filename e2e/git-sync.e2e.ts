import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";

// A website kept in step with its git repository (Q725-Q729, Q736, Q737),
// with the maker's own git and a bare repository given by its path: the
// button in the preview bar and its popover; a change made outside Spaka sent
// on Sync; a developer's commit brought back into the folder, as a version of
// its own in the history; a conflict, the website's version on spaka-sync and
// the repository's in the folder, then Get mine back.
const hasGit = (() => {
  try {
    execFileSync("git", ["--version"]);
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasGit)("a website kept in step with its git repository", () => {
  let launched: LaunchedApp;
  let scratch: string;
  let repo: string;
  let path: string;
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
  const invoke = <T = unknown>(channel: string, ...args: unknown[]): Promise<T> =>
    launched.window.evaluate(
      // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
      ([channel, args]) => (window as any).spaka.invoke(channel, ...(args as unknown[])),
      [channel, args] as const,
    ) as Promise<T>;
  /** A developer's commit, pushed to the repository: on main, or a branch of theirs. */
  const push = (file: string, content: string, message: string, branch = "main") => {
    const clone = join(scratch, `dev-${Math.random().toString(36).slice(2)}`);
    sh(scratch, "clone", "-q", repo, clone);
    if (branch !== "main") sh(clone, "checkout", "-q", "-b", branch);
    mkdirSync(join(clone, file, ".."), { recursive: true });
    writeFileSync(join(clone, file), content);
    sh(clone, "add", "-A");
    sh(clone, "commit", "-qm", message);
    sh(clone, "push", "-q", "origin", branch);
  };
  const button = () => launched.window.getByTestId("git-sync-button");
  const syncNow = async () => {
    const w = launched.window;
    if (
      !(await w
        .getByTestId("git-sync-popover")
        .isVisible()
        .catch(() => false))
    )
      await button().click();
    await w.getByTestId("git-sync-now").click();
  };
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

  beforeAll(async () => {
    scratch = mkdtempSync(join(tmpdir(), "spaka-git-sync-"));
    const config = join(scratch, "gitconfig");
    writeFileSync(config, "[user]\n\tname = Camille Roux\n\temail = camille@example.com\n");
    repo = join(scratch, "bakery.git");
    sh(scratch, "init", "-q", "--bare", repo);
    launched = await launchApp({ env: { GIT_CONFIG_GLOBAL: config } });
    const w = launched.window;
    await w.getByTestId("message-input").fill("A bakery in Lyon.");
    await w.getByTestId("message-input").press("Enter");
    await w
      .locator('[data-testid="agent-message"][data-status="done"]')
      .first()
      .waitFor({ timeout: 60_000 * SLOW });
    path = (await invoke<{ path: string }>("projects:current")).path;
    expect(await invoke("git-sync:connect", { url: repo })).toBe("started");
  }, 120_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
    rmSync(scratch, { recursive: true, force: true, maxRetries: 25, retryDelay: 200 });
  });

  test("the button in the preview bar, with the branch; its popover, with the last commits", async () => {
    const w = launched.window;
    await button().waitFor();
    await until(async () => (await button().getAttribute("data-state")) === "in-step");
    // Folded in a narrow bar, the branch is the button's name rather than its label.
    const named =
      (await button().getAttribute("aria-label")) ?? (await w.getByTestId("git-sync-button-label").textContent());
    expect(named).toBe("main");
    await button().click();
    await w.getByTestId("git-sync-popover").waitFor();
    await expect(w.getByTestId("git-sync-popover-url").textContent()).resolves.toBe(repo);
    await expect(w.getByTestId("git-sync-commit").first().textContent()).resolves.toMatch(
      /^Start syncing with Spaka.*Spaka, with Camille Roux$/,
    );
    await new Promise((r) => setTimeout(r, 300)); // its fade-in
    await launched.capture("git-sync-popover");
  });

  test("a change made outside Spaka is sent on Sync", async () => {
    writeFileSync(join(path, "pages", "hours.liquid"), "<h1>Opening hours</h1>\n");
    await syncNow();
    await until(
      () => sh(scratch, "--git-dir", repo, "log", "-1", "--format=%s", "main") === "Changes made outside Spaka",
    );
    expect(sh(scratch, "--git-dir", repo, "show", "main:pages/hours.liquid")).toBe("<h1>Opening hours</h1>");
  });

  test("a developer's commit comes back into the folder, as a version of its own", async () => {
    const w = launched.window;
    push("pages/about.liquid", "<h1>About us</h1>\n", "Add an about page");
    await syncNow();
    await until(() => readFileSync(join(path, "pages", "about.liquid"), "utf8") === "<h1>About us</h1>\n");
    await w.keyboard.press("Escape");
    await w.getByTestId("history").click();
    await until(() => w.getByText("From the repository: Add an about page").count());
    await w.getByTestId("history").click();
  });

  test("a conflict: the website's version on spaka-sync, the repository's here; Get mine back sends it back", async () => {
    const w = launched.window;
    const css = join(path, "theme.css");
    const before = readFileSync(css, "utf8");
    push("theme.css", `${before}\n/* red */\n`, "Red");
    writeFileSync(css, `${before}\n/* blue */\n`);
    await syncNow();
    await w.getByTestId("git-sync-notice").waitFor();
    await expect(w.getByTestId("git-sync-notice-text").textContent()).resolves.toContain("the branch spaka-sync");
    await w.keyboard.press("Escape");
    await launched.capture("git-sync-conflict");
    expect(readFileSync(css, "utf8")).toContain("/* red */");
    expect(sh(scratch, "--git-dir", repo, "show", "spaka-sync:theme.css")).toContain("/* blue */");
    await until(async () => (await button().getAttribute("data-state")) === "conflict");

    await w.getByTestId("git-sync-mine-back").click();
    await until(() => readFileSync(css, "utf8").includes("/* blue */"));
    await until(() => sh(scratch, "--git-dir", repo, "show", "main:theme.css").includes("/* blue */"));
    expect(sh(scratch, "--git-dir", repo, "log", "-1", "--format=%s", "main")).toMatch(/^Restored /);
    await until(async () => (await w.getByTestId("git-sync-notice").count()) === 0);
  });

  test("another branch from the settings: the website takes its version; a new branch starts from this version (Q727)", async () => {
    const w = launched.window;
    const index = join(path, "pages", "index.liquid");
    const mine = readFileSync(index, "utf8");
    push("pages/index.liquid", "<h1>Redesign</h1>\n", "Start the redesign", "redesign");
    await w.getByTestId("header-site-settings").click();
    await w.getByTestId("git-sync").waitFor();
    await w.getByTestId("git-sync-branch-menu").click();
    await w.locator('[data-testid="git-sync-branch"]', { hasText: "redesign" }).waitFor();
    await new Promise((r) => setTimeout(r, 300)); // its fade-in
    await launched.capture("git-sync-branches");
    await w.locator('[data-testid="git-sync-branch"]', { hasText: "redesign" }).click();
    await until(async () => (await w.getByTestId("git-sync-branch-name").textContent()) === "redesign");
    expect(readFileSync(index, "utf8")).toBe("<h1>Redesign</h1>\n");

    await w.getByTestId("git-sync-branch-menu").click();
    await w.getByTestId("git-sync-new-branch").click();
    await w.getByTestId("git-sync-new-branch-name").fill("try-out");
    await launched.capture("git-sync-new-branch");
    await w.getByTestId("git-sync-create-branch").click();
    await until(async () => (await w.getByTestId("git-sync-branch-name").textContent()) === "try-out");
    expect(sh(scratch, "--git-dir", repo, "show", "try-out:pages/index.liquid")).toBe("<h1>Redesign</h1>");

    await w.getByTestId("git-sync-branch-menu").click();
    await w.locator('[data-testid="git-sync-branch"]', { hasText: "main" }).click();
    await until(async () => (await w.getByTestId("git-sync-branch-name").textContent()) === "main");
    expect(readFileSync(index, "utf8")).toBe(mine);
    await w.getByTestId("site-settings-done").click();
    await until(
      async () =>
        (await button().getAttribute("aria-label")) === "main" || (await button().textContent())?.includes("main"),
    );
  });
});
