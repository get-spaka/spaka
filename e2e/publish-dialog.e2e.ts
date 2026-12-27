import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { slow } from "../apps/desktop/src/main/test-wait.ts";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";
import { type FakeHosting, fakeHosting } from "./fake-hosting.ts";
import { previewDriver } from "./preview-driver.ts";

// The Publish dialog's screens A and F (Q571, Q582, version A: one dialog
// whose content changes), against Spaka's hosting faked: the address proposed
// from the website's name and checked as it is typed, the sign-in in the card
// of the address, publishing that starts by itself once signed in, the real
// steps, the success with its QR code, then the website's state, which puts
// its changes online and opens the Content tab.
describe("the Publish dialog at spaka.page", () => {
  let launched: LaunchedApp;
  let hosting: FakeHosting;
  let w: Page;
  const { invoke, until } = previewDriver(() => launched);
  const check = () => w.getByTestId("spaka-name-check").textContent();
  // The Publish button's words: its label, or its name once the bar folds it to an icon (Q591).
  const said = async () =>
    (await w.getByTestId("export-open").getAttribute("aria-label")) ??
    (await w.getByTestId("publish-state-label").textContent());
  // The popover drawn whole, its fading in over.
  const settled = () => until(() => w.getByTestId("publish-popover").evaluate((el) => el.getAnimations().length === 0));

  beforeAll(async () => {
    hosting = await fakeHosting({ slow: 400 });
    launched = await launchApp({ env: { SPAKA_HOSTING_API: hosting.url } });
    w = launched.window;
    await w.getByTestId("message-input").waitFor();
    await invoke("conversation:send", "A bakery in Lyon. Warm colours please.");
    await until(() => w.locator('[data-testid="agent-message"][data-status="done"]').count(), 30_000);
  }, 90_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
    await hosting?.close();
  });

  test("the address is proposed from the website's name and checked as it is typed", async () => {
    await w.getByTestId("export-open").click();
    await w.getByTestId("spaka-card").waitFor();
    expect(await w.getByTestId("spaka-name").inputValue()).toBe("a-bakery-in-lyon");
    await until(async () => (await check()) === "This address is free");
    expect(await w.getByTestId("spaka-publish").textContent()).toBe("Publish to a-bakery-in-lyon.spaka.page");
    // A taken name offers free ones, which a click takes.
    await w.getByTestId("spaka-name").fill("taken");
    await until(async () => (await check())?.startsWith("This address is taken."));
    expect(await w.getByTestId("spaka-publish").isDisabled()).toBe(true);
    await w.getByTestId("spaka-name-check").getByText("taken-2").click();
    await until(async () => (await check()) === "This address is free");
    // What a name cannot hold is not typed.
    await w.getByTestId("spaka-name").fill("Chez Margot!");
    expect(await w.getByTestId("spaka-name").inputValue()).toBe("chezmargot");
    await w.getByTestId("spaka-name").fill("bakery");
    await until(async () => (await check()) === "This address is free");
    // The other hosting services, as a row of their logos.
    expect(
      await w
        .getByTestId("publish-hosts")
        .locator("button")
        .evaluateAll((els) => els.map((e) => e.textContent)),
    ).toEqual(["Cloudflare", "GitHub Pages", "A server", "A folder"]);
    await until(async () => !(await w.getByTestId("spaka-publish").isDisabled()));
    await launched.capture("publish-spaka-first");
  });

  test("signed out, the card asks for the e-mail and waits for the link; then it publishes by itself, with its steps", async () => {
    await w.getByTestId("spaka-publish").click();
    await w.getByTestId("spaka-publish-email").fill("maker@example.com");
    await w.getByTestId("spaka-publish-send-link").click();
    await w.getByTestId("spaka-check-email").waitFor();
    expect(await w.getByTestId("spaka-check-email").textContent()).toContain("We sent a link to maker@example.com.");
    await launched.capture("publish-spaka-check-email");
    // Held until Escape is pressed: published meanwhile, the dialog would close on it.
    const release = hosting.hold();
    try {
      hosting.confirm();
      // Screen F: the build's steps, then the upload's, the dialog kept open meanwhile.
      await w.getByTestId("spaka-publishing").waitFor();
      await until(
        async () =>
          (await w.locator('[data-testid="spaka-step"][data-step="upload"]').getAttribute("data-state")) === "running",
        30_000,
      );
      expect(await w.locator('[data-testid="spaka-step"][data-step="pages"]').getAttribute("data-state")).toBe("done");
      await launched.capture("publish-spaka-steps");
      await w.keyboard.press("Escape");
      expect(await w.getByTestId("export-dialog").count()).toBe(1);
    } finally {
      release();
    }
    await w.getByTestId("spaka-success").waitFor({ timeout: slow(30_000) });
    expect(await w.getByTestId("spaka-url").textContent()).toBe("bakery.spaka.page");
    expect(await w.getByTestId("spaka-qr").locator("svg").count()).toBe(1);
    expect(hosting.finalized).toHaveLength(1);
    await launched.capture("publish-spaka-success");
  });

  test("once online, the dialog shows the website's state: its address, Publish the changes (Q623), and what visitors sent", async () => {
    await w.getByTestId("spaka-done").click();
    await w.getByTestId("spaka-online").waitFor();
    expect(await w.getByTestId("spaka-url").textContent()).toBe("bakery.spaka.page");
    await launched.capture("publish-spaka-online");
    // Closed, the Publish button says the state (Q591); its popover's More… opens the dialog on it.
    await w.keyboard.press("Escape");
    await w.getByTestId("export-dialog").waitFor({ state: "detached" });
    await until(async () => (await w.getByTestId("export-open").getAttribute("data-state")) === "online");
    expect(await said()).toBe("Online");
    await w.getByTestId("export-open").click();
    await w.getByTestId("publish-popover-details").click();
    await w.getByTestId("spaka-online").waitFor();
    await w.getByTestId("spaka-update").click();
    await w.getByTestId("spaka-success").waitFor({ timeout: slow(30_000) });
    expect(hosting.finalized).toHaveLength(2);
    await w.getByTestId("spaka-done").click();
    // What visitors sent is read in the Content tab.
    await w.getByTestId("spaka-content").click();
    await w.getByTestId("export-dialog").waitFor({ state: "detached" });
    await until(async () => (await w.getByTestId("tab-content").getAttribute("aria-selected")) === "true");
  });

  test("Cancel stops publishing; the website online stays as it was", async () => {
    await w.getByTestId("export-open").click();
    await w.getByTestId("publish-popover-details").click();
    // Held until it is stopped: a quick publish would be over before Cancel is pressed.
    const release = hosting.hold();
    try {
      await w.getByTestId("spaka-update").click();
      await w.getByTestId("spaka-publishing").waitFor();
      await w.getByTestId("spaka-cancel-publish").click();
      await w.getByTestId("spaka-online").waitFor({ timeout: slow(30_000) });
    } finally {
      release();
    }
    expect(await w.getByTestId("export-error").textContent()).toBe(
      "Publishing was stopped. The version online is the one before.",
    );
    expect(hosting.finalized).toHaveLength(2);
    await w.getByTestId("export-close").click();
  });
  // Screen C (Q591, version A lightened): the button says the state, its popover publishes the changes.
  test("the button counts the changes not online yet; its popover names them by page and publishes them", async () => {
    const { path } = await invoke("projects:current");
    // Words of this attempt's own: a retry, after a first attempt that published, still has a change (#136).
    writeFileSync(
      join(path, "pages", "menu.liquid"),
      `<h1>Our breads</h1>\n<p>Rye, spelt and a new sourdough, from ${Date.now()}.</p>\n`,
    );
    await w.getByTestId("export-open").click();
    await w.getByTestId("publish-popover").waitFor();
    await until(async () => (await w.getByTestId("publish-popover-change").count()) > 0);
    const lines = await w
      .getByTestId("publish-popover-change")
      .evaluateAll((els) => els.map((e) => [(e as HTMLElement).dataset.kind, e.textContent]));
    expect(lines).toContainEqual(["page", "Menu/menu"]);
    const count = lines.length;
    expect(await w.getByTestId("publish-popover-publish").textContent()).toBe(
      `Publish ${count} ${count === 1 ? "change" : "changes"}`,
    );
    // No address line: its tips give it.
    expect(await w.getByTestId("publish-popover").textContent()).not.toContain("bakery.spaka.page");
    await settled();
    await launched.capture("publish-state-popover");
    await w.keyboard.press("Escape");
    await w.getByTestId("publish-popover").waitFor({ state: "detached" });
    expect(await w.getByTestId("export-open").getAttribute("data-state")).toBe("changes");
    expect(await said()).toBe(`Online · ${count} ${count === 1 ? "change" : "changes"}`);
    // Folded to an icon where the bar is narrow (the window's width differs between systems), a dot says
    // changes wait; the page alone at the window's width leaves room for the words.
    const folded = (await w.getByTestId("export-open").getAttribute("aria-label")) !== null;
    if (folded) {
      await launched.capture("publish-state-folded");
      await w.getByTestId("preview-only").click();
      await until(async () => (await w.getByTestId("export-open").getAttribute("aria-label")) === null);
    }
    expect(await w.getByTestId("publish-state-label").textContent()).toBe(
      `Online · ${count} ${count === 1 ? "change" : "changes"}`,
    );
    await launched.capture("publish-state-button");
    if (folded) {
      await w.getByTestId("preview-only").click();
      await until(async () => (await w.getByTestId("export-open").getAttribute("aria-label")) !== null);
    }
    // Published from the popover: its steps there, then everything online. The hosting holds the switch
    // until the popover is closed: a quick publish would be over before the check looks (#136).
    const before = hosting.finalized.length;
    const release = hosting.hold();
    try {
      await w.getByTestId("export-open").click();
      await w.getByTestId("publish-popover-publish").click();
      await w.getByTestId("popover-publishing").waitFor();
      await until(
        async () =>
          (await w.locator('[data-testid="popover-step"][data-step="switch"]').getAttribute("data-state")) ===
          "running",
        30_000,
      );
      await settled();
      await launched.capture("publish-state-steps");
      // Closed meanwhile, the button goes on saying it.
      await w.keyboard.press("Escape");
      await w.getByTestId("publish-popover").waitFor({ state: "detached" });
      expect(await w.getByTestId("export-open").getAttribute("data-state")).toBe("publishing");
      expect(await w.getByTestId("publish-state-fill").count()).toBe(1);
    } finally {
      release();
    }
    await until(async () => (await w.getByTestId("export-open").getAttribute("data-state")) === "online", 30_000);
    expect(hosting.finalized).toHaveLength(before + 1);
    await w.getByTestId("export-open").click();
    await w.getByTestId("publish-popover-up-to-date").waitFor();
    expect(await w.getByTestId("publish-popover-state").textContent()).toContain("published this minute");
    await settled();
    await launched.capture("publish-state-done");
    await w.keyboard.press("Escape");
  });

  test("a publishing that fails says so on the button; Try again publishes", async () => {
    const { path } = await invoke("projects:current");
    writeFileSync(join(path, "pages", "menu.liquid"), "<h1>Our breads</h1>\n<p>Rye and spelt.</p>\n");
    hosting.failNext();
    await w.getByTestId("export-open").click();
    await w.getByTestId("publish-popover-publish").click();
    await w.getByTestId("publish-popover-retry").waitFor({ timeout: slow(30_000) });
    expect(await w.getByTestId("publish-popover-state").textContent()).toContain("Not published");
    await settled();
    await launched.capture("publish-state-failed");
    await w.keyboard.press("Escape");
    expect(await w.getByTestId("export-open").getAttribute("data-state")).toBe("failed");
    await w.getByTestId("export-open").click();
    await w.getByTestId("publish-popover-retry").click();
    await until(async () => (await w.getByTestId("export-open").getAttribute("data-state")) === "online", 30_000);
    await w.keyboard.press("Escape");
  });
});
