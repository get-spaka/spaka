import type { Page } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";
import { type FakeHosting, fakeHosting } from "./fake-hosting.ts";
import { previewDriver } from "./preview-driver.ts";

// The Publish dialog's screens A and F (Q571, Q582, version A: one dialog
// whose content changes), against Spaka's hosting faked: the address proposed
// from the website's name and checked as it is typed, the sign-in in the card
// of the address, publishing that starts by itself once signed in, the real
// steps, the success with its QR code, then the website's state, which puts
// its changes online and opens the Content tab.
describe("the Publish dialog at spaka.app", () => {
  let launched: LaunchedApp;
  let hosting: FakeHosting;
  let w: Page;
  const { invoke, until } = previewDriver(() => launched);
  const check = () => w.getByTestId("spaka-name-check").textContent();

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
    expect(await w.getByTestId("spaka-publish").textContent()).toBe("Publish to a-bakery-in-lyon.spaka.app");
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
    ).toEqual(["Netlify", "Cloudflare", "GitHub Pages", "A server", "A folder"]);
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
    await w.getByTestId("spaka-success").waitFor({ timeout: 30_000 });
    expect(await w.getByTestId("spaka-url").textContent()).toBe("bakery.spaka.app");
    expect(await w.getByTestId("spaka-qr").locator("svg").count()).toBe(1);
    expect(hosting.finalized).toHaveLength(1);
    await launched.capture("publish-spaka-success");
  });

  test("once online, the dialog shows the website's state: its address, Update the website, and what visitors sent", async () => {
    await w.getByTestId("spaka-done").click();
    await w.getByTestId("spaka-online").waitFor();
    expect(await w.getByTestId("spaka-url").textContent()).toBe("bakery.spaka.app");
    await launched.capture("publish-spaka-online");
    // Closed and opened again, it opens on the state.
    await w.keyboard.press("Escape");
    await w.getByTestId("export-dialog").waitFor({ state: "detached" });
    await w.getByTestId("export-open").click();
    await w.getByTestId("spaka-online").waitFor();
    await w.getByTestId("spaka-update").click();
    await w.getByTestId("spaka-success").waitFor({ timeout: 30_000 });
    expect(hosting.finalized).toHaveLength(2);
    await w.getByTestId("spaka-done").click();
    // What visitors sent is read in the Content tab.
    await w.getByTestId("spaka-content").click();
    await w.getByTestId("export-dialog").waitFor({ state: "detached" });
    await until(async () => (await w.getByTestId("tab-content").getAttribute("aria-selected")) === "true");
  });

  test("Cancel stops publishing; the website online stays as it was", async () => {
    await w.getByTestId("export-open").click();
    await w.getByTestId("spaka-update").click();
    await w.getByTestId("spaka-publishing").waitFor();
    await w.getByTestId("spaka-cancel-publish").click();
    await w.getByTestId("spaka-online").waitFor({ timeout: 30_000 });
    expect(await w.getByTestId("export-error").textContent()).toBe(
      "Publishing was stopped. The website online is the one before.",
    );
    expect(hosting.finalized).toHaveLength(2);
    await w.getByTestId("export-close").click();
  });
});
