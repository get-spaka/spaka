import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { slow } from "../apps/desktop/src/main/test-wait.ts";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";

// Connecting a website to a git repository (Q720-Q722, Q736), from the Git
// sync group of its settings, with the maker's own git: the repository
// checked, then sent the website as its first commit, by Spaka with the maker
// as co-author; disconnected, the repository stays; connected again, the
// repository is found to hold this website already. A repository with
// something else in it is refused. The repositories are bare ones in a folder
// of the check's, given by their path, which git takes as an address.
const hasGit = (() => {
  try {
    execFileSync("git", ["--version"]);
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasGit)("a website connected to a git repository", () => {
  let launched: LaunchedApp;
  let scratch: string;
  /** git run by the check itself, never on the repository a git hook may have set. */
  const sh = (...args: string[]) => {
    const env = { ...process.env };
    for (const key of Object.keys(env))
      if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|PREFIX)$/.test(key)) delete env[key];
    return execFileSync(
      "git",
      ["-c", "user.name=Léa Martin", "-c", "user.email=lea@example.com", "-c", "init.defaultBranch=main", ...args],
      { cwd: scratch, encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] },
    ).trim();
  };
  const bare = (name: string) => {
    const dir = join(scratch, `${name}.git`);
    sh("init", "-q", "--bare", dir);
    return dir;
  };
  const group = () => launched.window.getByTestId("git-sync");
  const openSettings = async () => {
    await launched.window.getByTestId("header-site-settings").click();
    await group().waitFor();
  };

  beforeAll(async () => {
    scratch = mkdtempSync(join(tmpdir(), "spaka-git-sync-"));
    // Who the maker is, as their git says: a global config of the check's own.
    const config = join(scratch, "gitconfig");
    writeFileSync(config, "[user]\n\tname = Camille Roux\n\temail = camille@example.com\n");
    launched = await launchApp({ env: { GIT_CONFIG_GLOBAL: config } });
    const w = launched.window;
    await w.getByTestId("message-input").fill("A bakery in Lyon.");
    await w.getByTestId("message-input").press("Enter");
    await w
      .locator('[data-testid="agent-message"][data-status="done"]')
      .first()
      .waitFor({ timeout: slow(60_000) });
  }, 120_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
    rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  test("checked, then sent as the repository's first commit, by Spaka with the maker", async () => {
    const w = launched.window;
    const repo = bare("bakery");
    await openSettings();
    await expect(group().textContent()).resolves.toContain("The repository must be empty.");
    await w.getByTestId("git-sync-url").fill(repo);
    await w.getByTestId("git-sync-connect").click();
    await w.getByTestId("git-sync-checks").waitFor();
    await expect(w.getByTestId("git-sync-checks").textContent()).resolves.toMatch(
      /The repository is empty\.Your git \([\d.]+.*\) reaches it with your own keys\./,
    );
    await expect(w.getByTestId("git-sync-byline").textContent()).resolves.toBe(
      "Commits are by Spaka, with you as co-author: Camille Roux <camille@example.com>, from your git.",
    );
    await expect(w.getByTestId("git-sync-branch").inputValue()).resolves.toBe("main");
    await launched.capture("git-sync-checked");
    await w.getByTestId("git-sync-send").click();
    await w.getByTestId("git-sync-state").waitFor();
    await expect(w.getByTestId("git-sync-state").getAttribute("data-state")).resolves.toBe("in-step");
    await expect(w.getByTestId("git-sync-address").textContent()).resolves.toBe(repo);
    await expect(w.getByTestId("git-sync-branch-name").textContent()).resolves.toBe("main");
    await new Promise((r) => setTimeout(r, 300));
    await launched.capture("git-sync-connected");

    const files = sh("--git-dir", repo, "ls-tree", "-r", "--name-only", "main").split("\n");
    expect(files).toContain(".spaka/project.json");
    expect(files).toContain("pages/index.liquid");
    expect(files.some((f) => f.startsWith("node_modules/"))).toBe(false);
    expect(sh("--git-dir", repo, "log", "-1", "--format=%an <%ae>|%B", "main")).toBe(
      "Spaka <noreply@spaka.app>|Start syncing with Spaka\n\nCo-authored-by: Camille Roux <camille@example.com>",
    );
    // The local repository is in Spaka's data, not in the website's folder (Q723).
    const { path } = (await w.evaluate(() =>
      // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
      (window as any).spaka.invoke("projects:current"),
    )) as { path: string };
    expect(() => sh("-C", path, "rev-parse", "--git-dir")).toThrow();
  });

  test("disconnected, the repository stays; connected again, it already holds this website", async () => {
    const w = launched.window;
    const repo = join(scratch, "bakery.git");
    const tip = sh("--git-dir", repo, "rev-parse", "main");
    await w.getByTestId("git-sync-more").click();
    await w.getByTestId("git-sync-disconnect").click();
    await w.getByTestId("git-sync-confirm").waitFor();
    await launched.capture("git-sync-disconnect");
    await w.getByTestId("git-sync-disconnect-confirm").click();
    await w.getByTestId("git-sync-url").waitFor();
    expect(sh("--git-dir", repo, "rev-parse", "main")).toBe(tip);

    await w.getByTestId("git-sync-url").fill(repo);
    await w.getByTestId("git-sync-connect").click();
    await w.getByTestId("git-sync-checks").waitFor();
    await expect(w.getByTestId("git-sync-checks").textContent()).resolves.toContain(
      "The repository already holds this website or app.",
    );
    await w.getByTestId("git-sync-send").click();
    await w.getByTestId("git-sync-state").waitFor();
    await expect(w.getByTestId("git-sync-state").getAttribute("data-state")).resolves.toBe("in-step");
    expect(sh("--git-dir", repo, "rev-parse", "main")).toBe(tip);

    await w.getByTestId("git-sync-more").click();
    await w.getByTestId("git-sync-disconnect").click();
    await w.getByTestId("git-sync-disconnect-confirm").click();
    await w.getByTestId("git-sync-url").waitFor();
  });

  test("a repository with something else in it is refused, saying why", async () => {
    const w = launched.window;
    const repo = bare("mine");
    const clone = join(scratch, "mine");
    sh("clone", "-q", repo, clone);
    writeFileSync(join(clone, "README.md"), "# Mine\n");
    sh("-C", clone, "add", "-A");
    sh("-C", clone, "commit", "-qm", "Start");
    sh("-C", clone, "push", "-q", "origin", "main");
    await w.getByTestId("git-sync-url").fill(repo);
    await w.getByTestId("git-sync-connect").click();
    await w.getByTestId("git-sync-error").waitFor();
    await expect(w.getByTestId("git-sync-error").textContent()).resolves.toBe(
      "This repository isn't empty. Give an empty repository, or one that already holds this website or app.",
    );
    await launched.capture("git-sync-refused");
    await w.getByTestId("site-settings-done").click();
  });
});
