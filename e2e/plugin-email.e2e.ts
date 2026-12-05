import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";
import { type FakeHosting, fakeHosting } from "./fake-hosting.ts";
import { previewDriver } from "./preview-driver.ts";

// The e-mail plugin (slice 7 of app-templates-wave-1), with a stand-in of
// @get-spaka/email installed in a website (get-spaka/plugins has the real
// one, tested there): an e-mail its server module sends in the preview is
// kept by Spaka and read in the Content tab, in the page's place (Q660). The
// plugin's page in the website's settings shows its settings, its secrets,
// one kept by Spaka from the server, and its state read by its setup module
// (Q661-Q664). Published at spaka.page (faked), its setup sets its DNS records
// under the website's name through Spaka's hosting (Q665), and neither the
// preview's server nor the published Worker gets the kept secret.
const STAND_IN = join(import.meta.dirname, "../apps/desktop/src/main/packages/fixtures/plugins/email");
const PLUGIN = "@get-spaka/email";

describe("the e-mail plugin", () => {
  let launched: LaunchedApp;
  let hosting: FakeHosting;
  let path = "";
  const { invoke, until, page } = previewDriver(() => launched);
  const w = () => launched.window;
  const write = (file: string, text: string) => {
    mkdirSync(join(path, file, ".."), { recursive: true });
    writeFileSync(join(path, file), text);
  };
  /** The contact form's request, as htmx sends it. */
  const contact = (email: string) =>
    page(
      `fetch("/_server/contact", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "hx-request": "true" }, body: ${JSON.stringify(`email=${encodeURIComponent(email)}`)} }).then((r) => r.text())`,
    );
  const settings = () => w().getByTestId("site-settings");
  const pluginPage = () => w().getByTestId("plugin-page");

  beforeAll(async () => {
    hosting = await fakeHosting();
    launched = await launchApp({ env: { SPAKA_HOSTING_API: hosting.url } });
    await w().getByTestId("message-input").waitFor();
    await invoke("conversation:send", "A bakery in Lyon. Warm colours please.");
    await until(() => w().locator('[data-testid="agent-message"][data-status="done"]').count(), 30_000);
    path = (await invoke("projects:current")).path;
    // The plugin installed, as add_package leaves it: in the lockfile too, or Spaka puts package.json back.
    write(
      "pnpm-lock.yaml",
      `lockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    dependencies:\n      '${PLUGIN}':\n        specifier: 0.1.0\n        version: 0.1.0\n`,
    );
    const json = existsSync(join(path, "package.json"))
      ? JSON.parse(readFileSync(join(path, "package.json"), "utf8"))
      : {};
    write("package.json", JSON.stringify({ ...json, dependencies: { ...json.dependencies, [PLUGIN]: "0.1.0" } }));
    cpSync(STAND_IN, join(path, "node_modules", "@get-spaka", "email"), { recursive: true });
    // What the module reads of its environment is said in its answer; a name with no value throws.
    write(
      "server/contact.ts",
      `import { send } from "@get-spaka/email";
      export const answer = "sent";
      export async function action(fields: Record<string, string>, { env }) {
        const read = (name: string) => { try { return env[name] || "none"; } catch { return "none"; } };
        const sent = await send({ to: fields.email, subject: "Thanks for writing", html: "<h1>We read every message</h1><p>See you soon.</p>" }, env);
        return { ...sent, from: read("EMAIL_FROM"), account: read("POSTMARK_ACCOUNT_TOKEN") };
      }`,
    );
    write("fragments/sent.liquid", '<p id="sent">{{ answer.kept }} {{ answer.from }} {{ answer.account }}</p>');
    await invoke("packages:list");
    await invoke("preview:set-view", "page");
    await until(() => page("document.readyState === 'complete'"));
  }, 120_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
    await hosting?.close();
  });

  test("an e-mail sent in the preview is kept, listed in the Content tab, read in the page's place (Q660)", async () => {
    await until(async () => (await contact("anne@example.com")).includes('id="sent"'), 30_000);
    await until(async () => (await invoke("outbox:list")).length === 1);
    expect((await invoke("outbox:list"))[0]).toMatchObject({
      to: ["anne@example.com"],
      subject: "Thanks for writing",
      html: "<h1>We read every message</h1><p>See you soon.</p>",
    });
    await w().getByTestId("tab-content").click();
    await w().getByTestId("mails-entry").click();
    await expect(w().getByTestId("mails").textContent()).resolves.toContain("To anne@example.com");
    await w().getByTestId("mail").first().click();
    const pane = w().getByTestId("mail-pane");
    await pane.waitFor();
    await expect(pane.getByTestId("mail-subject").textContent()).resolves.toBe("Thanks for writing");
    await expect(pane.getByTestId("mail-kept").textContent()).resolves.toBe("Kept, not sent");
    const html = pane.getByTestId("mail-html").contentFrame();
    await expect(html.locator("h1").textContent()).resolves.toBe("We read every message");
    await launched.capture("mail-kept");
    await w().keyboard.press("Escape");
    await until(async () => (await w().getByTestId("mail-pane").count()) === 0);
    await w().getByTestId("content-back").click();
  });

  test("its page shows its settings, its secrets, one kept by Spaka, and its state (Q661-Q664)", async () => {
    await w().getByTestId("header-site-settings").click();
    const row = settings().locator(`[data-testid="plugin-open"][data-name="${PLUGIN}"]`);
    await row.waitFor();
    await row.click();
    await pluginPage().waitFor();
    await expect(pluginPage().getByTestId("plugin-about").textContent()).resolves.toContain(
      "0.1.0 · Published by Spaka · MIT",
    );
    // Not published yet: no default for the address, and the setup says so.
    const field = pluginPage().getByTestId("plugin-setting-field");
    await expect(field.getAttribute("placeholder")).resolves.toBe("Set it, or publish your website or app first");
    await until(async () => (await pluginPage().getByTestId("plugin-state-row").first().textContent()) === "Sent from");
    await expect(pluginPage().getByTestId("plugin-secret-kept").textContent()).resolves.toContain(
      "Kept by Spaka for this plugin's setup, never given to the server",
    );

    // The address chosen: kept in the website's package.json (Q715), read by the modules at once.
    await field.fill("studio@bakery-lyon.fr");
    await pluginPage().getByTestId("plugin-setting-save").click();
    await until(
      async () =>
        JSON.parse(readFileSync(join(path, "package.json"), "utf8")).spaka?.plugins?.[PLUGIN]?.EMAIL_FROM ===
        "studio@bakery-lyon.fr",
    );
    // The secrets given on its page; the kept one never reaches the server.
    for (const [name, value] of [
      ["RESEND_API_KEY", "re_test_key"],
      ["POSTMARK_ACCOUNT_TOKEN", "pm_account_test"],
    ] as const) {
      const secret = pluginPage().locator(`[data-testid="plugin-secret"][data-name="${name}"]`);
      const controls = pluginPage().locator(`[data-secret="${name}"]`);
      await controls.getByTestId("plugin-secret-give").click();
      await controls.getByTestId("secret-value-field").fill(value);
      await controls.getByTestId("secret-save").click();
      await until(async () => (await secret.getAttribute("data-set")) === "true");
    }
    await until(async () => (await contact("ben@example.com")).includes("true studio@bakery-lyon.fr none"), 30_000);
    // Elsewhere than Spaka's hosting, the records are for the maker to copy.
    await until(async () => (await pluginPage().getByTestId("plugin-action").count()) === 1);
    await expect(pluginPage().getByTestId("plugin-records").textContent()).resolves.toContain(
      "resend._domainkey.bakery-lyon.fr",
    );
    await new Promise((r) => setTimeout(r, 300));
    await launched.capture("plugin-page");
    // Back to its default.
    await field.fill("");
    await pluginPage().getByTestId("plugin-setting-save").click();
    await until(async () => !JSON.parse(readFileSync(join(path, "package.json"), "utf8")).spaka?.plugins?.[PLUGIN]);
    await pluginPage().getByTestId("plugin-back").click();
    await expect(
      settings()
        .locator(`[data-testid="plugin-open"][data-name="${PLUGIN}"] [data-testid="plugin-standing"]`)
        .textContent(),
    ).resolves.toBe("To set up");
    await w().getByTestId("site-settings-done").click();
  });

  test("published at spaka.page, its setup sets its records under the website's name; the kept secret stays (Q662, Q665)", async () => {
    await invoke("spaka:sign-in", "maker@example.com");
    hosting.confirm();
    await until(async () => (await invoke("spaka:account")).status === "signed-in");
    await invoke("spaka:publish", "bakery");
    const { secrets } = hosting.finalized.at(-1)!.settings;
    expect(secrets.EMAIL_FROM).toBe("hello@bakery.spaka.page");
    expect(secrets.RESEND_API_KEY).toBe("re_test_key");
    expect(secrets).not.toHaveProperty("POSTMARK_ACCOUNT_TOKEN");

    const state = await invoke("plugins:state", PLUGIN);
    expect(state.rows[0]).toMatchObject({ label: "The domain bakery.spaka.page in Resend", state: "missing" });
    expect(state.recordsToCopy).toBeUndefined();
    await w().getByTestId("header-site-settings").click();
    await settings().locator(`[data-testid="plugin-open"][data-name="${PLUGIN}"]`).click();
    // Its page reads the state again as it opens, Set it up waiting for that read: as long as a run of its
    // setup may take on a slow runner, not a click's 20 seconds.
    await until(async () => (await pluginPage().getByTestId("plugin-check").count()) === 1, 20_000);
    await pluginPage().getByTestId("plugin-action").click();
    await until(async () =>
      (await pluginPage().getByTestId("plugin-state-row").first().textContent())?.startsWith("Sent from"),
    );
    expect(hosting.records.get("bakery")).toEqual([
      { type: "TXT", name: "resend._domainkey", content: "p=MIGfMA0", owner: PLUGIN },
      { type: "MX", name: "send", content: "feedback-smtp.us-east-1.amazonses.com", priority: 10, owner: PLUGIN },
      { type: "TXT", name: "_dmarc", content: "v=DMARC1; p=none;", owner: PLUGIN },
    ]);
    await expect(pluginPage().textContent()).resolves.toContain("3 records set by Spaka under bakery.spaka.page");
    // Set by Spaka, the records are shown on demand.
    expect(await pluginPage().getByTestId("plugin-records").count()).toBe(0);
    await pluginPage().getByTestId("plugin-records-toggle").click();
    await until(async () => (await pluginPage().getByTestId("plugin-record").count()) === 3);
    await pluginPage().getByTestId("plugin-back").click();
    await expect(
      settings()
        .locator(`[data-testid="plugin-open"][data-name="${PLUGIN}"] [data-testid="plugin-standing"]`)
        .textContent(),
    ).resolves.toBe("Ready");
    await w().getByTestId("site-settings-done").click();
  });
});
