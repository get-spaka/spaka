import type { Page } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { slow } from "../apps/desktop/src/main/test-wait.ts";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";
import { type FakeGitHub, fakeGitHub } from "./fake-github.ts";
import { previewDriver } from "./preview-driver.ts";

// GitHub Pages in the Publish dialog (Q584, Q588 and Q589: versions A), against
// GitHub faked as spike 5 found it: the two steps of the connection shown from
// the start, the code and then the Spaka Publish app's install; the repository's
// name proposed and checked; the real steps, GitHub's build among them; the
// website served under its base path, filled by this first publishing (Q586);
// then the website's state, and the account on the Spaka account's page.
describe("publishing on GitHub Pages", () => {
  let launched: LaunchedApp;
  let gh: FakeGitHub;
  let w: Page;
  const { invoke, until } = previewDriver(() => launched);
  const state = () => w.getByTestId("publish-github").getAttribute("data-state");
  const steps = () =>
    w.getByTestId("github-connect-step").evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.state));
  /** Pictures in both appearances, for people to look at. */
  const capture = async (name: string) => {
    for (const appearance of ["light", "dark"] as const) {
      await invoke("settings:set", { appearance });
      await w.waitForFunction(
        (dark) => matchMedia("(prefers-color-scheme: dark)").matches === dark,
        appearance === "dark",
      );
      await new Promise((r) => setTimeout(r, 300));
      await launched.capture(`github-${name}-${appearance}`);
    }
  };

  beforeAll(async () => {
    // The fake answers at once: a second of GitHub's waits lasts 50 ms (its polls of 5 s and 3 s, its writes'
    // pace). Its build runs until the check has seen it running.
    gh = fakeGitHub({ buildHeld: true });
    await gh.serve();
    launched = await launchApp({
      env: { SPAKA_GITHUB: gh.url, SPAKA_GITHUB_SECOND_MS: "50" },
      followAppearance: true,
    });
    w = launched.window;
    await w.getByTestId("message-input").waitFor();
    await invoke("conversation:send", "A bakery in Lyon. Warm colours please.");
    await until(() => w.locator('[data-testid="agent-message"][data-status="done"]').count(), 30_000);
  }, 90_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
    await gh?.close();
  });

  test("not connected: the two steps shown from the start, the rights in one line (Q589)", async () => {
    await w.getByTestId("export-open").click();
    await w.getByTestId("publish-hosts").getByText("GitHub Pages").click();
    await w.getByTestId("github-connect").waitFor();
    expect(await steps()).toEqual(["now", "later"]);
    expect(await w.getByTestId("github-connect").textContent()).toContain("only changes the repositories it creates");
    // No step by hand any more (Q584).
    expect(await w.getByTestId("publish-guide").count()).toBe(0);
    await capture("connect");
  });

  test("step 1, the code; step 2, the install, waited for; then the name, proposed and checked", async () => {
    await w.getByTestId("github-connect-start").click();
    await w.getByTestId("github-code").waitFor();
    expect(await w.getByTestId("github-code").textContent()).toBe("WDJB-MJHT");
    expect(await steps()).toEqual(["now", "later"]);
    await capture("code");
    gh.enterCode();
    await until(async () => (await state()) === "install", 20_000);
    expect(await steps()).toEqual(["done", "now"]);
    expect(await w.getByTestId("github-connect").textContent()).toContain("Code entered · camille-roux");
    await capture("install");
    gh.install("selected");
    await w.getByTestId("github-card").waitFor({ timeout: slow(15_000) });
    expect(await w.getByTestId("github-line").textContent()).toContain("Connected as camille-roux");
    expect(await w.getByTestId("github-name").inputValue()).toBe("a-bakery-in-lyon");
    await until(
      async () => (await w.getByTestId("github-name-check").textContent()) === "This name is free on your account",
    );
    expect(await w.getByTestId("github-publish").textContent()).toBe(
      "Publish to camille-roux.github.io/a-bakery-in-lyon",
    );
    await capture("name");
  });

  test("a repository of the maker's that Spaka did not make is taken, with free names", async () => {
    gh.addRepo("bakery");
    await w.getByTestId("github-name").fill("bakery");
    await until(async () =>
      (await w.getByTestId("github-name-check").textContent())?.startsWith("A repository of yours"),
    );
    expect(await w.getByTestId("github-publish").isDisabled()).toBe(true);
    await w.getByTestId("github-name-check").getByText("bakery-2").click();
    await until(
      async () => (await w.getByTestId("github-name-check").textContent()) === "This name is free on your account",
    );
    await w.getByTestId("github-name").fill("a-bakery-in-lyon");
    await until(
      async () => (await w.getByTestId("github-name-check").textContent()) === "This name is free on your account",
    );
  });

  test("publishing: the real steps, GitHub's build, the success; the website served under its base path (Q586)", async () => {
    await w.getByTestId("github-publish").click();
    await w.getByTestId("github-publishing").waitFor();
    await until(
      async () =>
        (await w.locator('[data-testid="github-step"][data-step="build"]').getAttribute("data-state")) === "running",
      30_000,
    );
    await capture("steps");
    await w.keyboard.press("Escape");
    expect(await w.getByTestId("export-dialog").count()).toBe(1);
    gh.finishBuild();
    await w.getByTestId("github-success").waitFor({ timeout: slow(30_000) });
    const host = new URL(gh.url).host;
    expect(await w.getByTestId("github-url").textContent()).toBe(`${host}/a-bakery-in-lyon`);
    await capture("success");
    // The base path, filled by this first publishing to the repository.
    expect((await invoke("projects:current")).basePath).toBe("/a-bakery-in-lyon/");
    const files = gh.files("a-bakery-in-lyon");
    expect(files.has(".nojekyll")).toBe(true);
    const home = files.get("index.html")!.toString();
    expect(home).toContain('href="/a-bakery-in-lyon/assets/site.css"');
    const served = await fetch(`${gh.url}/a-bakery-in-lyon/`);
    expect(served.status).toBe(200);
    expect(await served.text()).toContain("/a-bakery-in-lyon/assets/site.css");
  });

  test("once online, the dialog opens on the website's state; an update of nothing sends nothing", async () => {
    await w.getByTestId("github-done").click();
    await w.getByTestId("github-online").waitFor();
    await capture("online");
    await w.keyboard.press("Escape");
    await w.getByTestId("export-dialog").waitFor({ state: "detached" });
    // The Publish button says it is online there (Q591); its popover's More… opens the dialog on GitHub's state.
    await w.locator('[data-testid="export-open"][data-state="online"]').waitFor();
    await w.getByTestId("export-open").click();
    expect(await w.getByTestId("publish-popover").textContent()).not.toContain("What visitors sent");
    await capture("state");
    await w.getByTestId("publish-popover-details").click();
    await w.getByTestId("github-online").waitFor();
    gh.writes.length = 0;
    await w.getByTestId("github-update").click();
    await w.getByTestId("github-success").waitFor({ timeout: slow(30_000) });
    expect(gh.writes).toEqual([]);
    await w.getByTestId("github-done").click();
    await w.keyboard.press("Escape");
  });

  test("the Spaka account's page shows GitHub and the websites Spaka put there (Q590, A2); Disconnect forgets it", async () => {
    await invoke("settings:open", "spaka");
    await w.getByTestId("github-connected").waitFor();
    expect(await w.getByTestId("github-login").textContent()).toBe("GitHub · camille-roux");
    expect(await w.getByTestId("github-install").textContent()).toContain("selected repositories");
    // Only the repository Spaka made: the maker's "bakery" is not one.
    await w.locator('[data-testid="github-sites"][data-state="listed"]').waitFor();
    expect(
      await w.getByTestId("github-site").evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.id)),
    ).toEqual(["camille-roux/a-bakery-in-lyon"]);
    expect(await w.getByTestId("github-site-url").textContent()).toBe("camille-roux.github.io/a-bakery-in-lyon");
    expect(await w.getByTestId("github-site").textContent()).toContain("A bakery in Lyon · updated");
    await capture("settings");
    await w.getByTestId("github-more").click();
    await w.getByTestId("github-manage").waitFor();
    await capture("settings-menu");
    await w.getByTestId("github-disconnect").click();
    await w.getByTestId("github-connected").waitFor({ state: "detached" });
    expect((await invoke("github:account")).status).toBe("signed-out");
  });
});
