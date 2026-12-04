import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";
import { type FakeHosting, fakeHosting } from "./fake-hosting.ts";
import { previewDriver } from "./preview-driver.ts";

// A website put online at <name>.spaka.page (the publish-on-spaka plan's slice
// 5): the app, signed in to the maker's Spaka account, builds the Worker bundle
// and sends it to Spaka's hosting, faked as its openapi.yaml says. The second
// time, only the files that changed are sent; the modules, the migrations and
// the secrets go with each finalization, and the site's address is kept for
// the Content tab.
describe("publishing at spaka.page", () => {
  let launched: LaunchedApp;
  let hosting: FakeHosting;
  let path = "";
  const { invoke, until } = previewDriver(() => launched);
  const write = (file: string, text: string) => {
    mkdirSync(join(path, file, ".."), { recursive: true });
    writeFileSync(join(path, file), text);
  };

  beforeAll(async () => {
    hosting = await fakeHosting();
    launched = await launchApp({ env: { SPAKA_HOSTING_API: hosting.url } });
    await launched.window.getByTestId("message-input").waitFor();
    await invoke("conversation:send", "A bakery in Lyon. Warm colours please.");
    await until(() => launched.window.locator('[data-testid="agent-message"][data-status="done"]').count(), 30_000);
    path = (await invoke("projects:current")).path;
    write(
      "server/book.js",
      'export const answer = "booked";\nexport async function action() { return { ok: true }; }\n',
    );
    write("server/migrations/0001-places.sql", "CREATE TABLE places (lesson TEXT PRIMARY KEY);");
    await invoke("secrets:set", "PAYMENT_KEY", "sk_test_spaka_51c0");
  }, 90_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
    await hosting?.close();
  });

  test("signed out, nothing is sent; a name is checked before", async () => {
    await expect(invoke("spaka:publish", "bakery")).rejects.toThrow(/Sign in to your Spaka account/);
    expect(hosting.calls.filter((c) => c.startsWith("POST /sites"))).toEqual([]);
    expect(await invoke("spaka:check-name", "taken")).toEqual({
      name: "taken",
      status: "taken",
      suggestions: ["taken-2", "taken-site"],
    });
    expect((await invoke("spaka:check-name", "bakery")).status).toBe("free");
  });

  test("signed in, the Worker goes online with its modules, migrations and secrets; then only what changed", async () => {
    await invoke("spaka:sign-in", "maker@example.com");
    hosting.confirm();
    await until(async () => (await invoke("spaka:account")).status === "signed-in");

    const first = await invoke("spaka:publish", "bakery");
    expect(first.url).toBe("https://bakery.spaka.page");
    expect(first.pages).toContain("/");
    expect(hosting.calls).toContain("PUT /sites/bakery");
    const sentFirst = hosting.uploaded.at(-1)!;
    // The pages are the Worker's, in site.json: what is uploaded is public/, the styles and the pictures.
    expect(sentFirst).toContain("public/assets/site.css");
    expect(sentFirst.every((p) => p.startsWith("public/"))).toBe(true);
    const { settings, files } = hosting.finalized.at(-1)!;
    expect(settings.compatibilityDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(settings.runWorkerFirst).toEqual(["/_data/*", "/_spaka/*"]);
    expect(Object.keys(settings.secrets).sort()).toEqual(["PAYMENT_KEY", "SPAKA_TOKEN"]);
    expect(settings.secrets.PAYMENT_KEY).toBe("sk_test_spaka_51c0");
    // The Worker's modules, the server module's chunk Rolldown made, and the migrations: no other file of a folder.
    expect(Object.keys(files).sort()).toEqual([
      "migrations/0001_records.sql",
      "migrations/0002_places.sql",
      "modules.mjs",
      expect.stringMatching(/^server\/book-[\w-]+\.mjs$/),
      "site.json",
      "worker.mjs",
    ]);
    // modules.mjs imports the chunk by its path, the name the hosting gives the Worker's module.
    const chunk = Object.keys(files).find((f) => f.startsWith("server/"))!;
    expect(files["modules.mjs"]).toContain(`./${chunk}`);
    expect(files[chunk]).toContain("booked");
    // The site's address, for the Content tab (Q183).
    expect((await invoke("projects:current")).siteUrl).toBe("https://bakery.spaka.page");
    expect((await invoke("spaka:check-name", "bakery")).status).toBe("yours");
    expect(await invoke("spaka:sites")).toEqual([{ name: "bakery", url: "https://bakery.spaka.page" }]);

    // A page added: the files Cloudflare has are not sent again; the page goes with the Worker's site.json.
    write("pages/opening.liquid", "<main><h1>Open on Sundays</h1></main>");
    await invoke("spaka:publish", "bakery");
    expect(hosting.uploaded.at(-1)!.length).toBeLessThan(sentFirst.length);
    expect(hosting.finalized.at(-1)!.files["site.json"]).toContain("Open on Sundays");
    expect(hosting.finalized).toHaveLength(2);
  });
});
