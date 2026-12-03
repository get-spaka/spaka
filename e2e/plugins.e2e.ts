import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";
import { bakeryBuilt, type Line, result, spakaCall, words } from "./fixtures/packages-recording.ts";

// One of Spaka's plugins added (ADR 0020, Q656-Q658), on a made-up
// recording whose add_package runs for real: @get-spaka/hello, published
// with provenance from get-spaka/plugins an hour ago, is installed at once
// without a card of doubts; Spaka asks the maker for its required secret in
// the secret card, and the agent is told what the plugin gives and its note.
// The website's settings then show it in a Plugins group, where it stands,
// its page with its secrets (Q661), and its secret in Secrets, asked by it.
const DESKTOP = join(import.meta.dirname, "../apps/desktop");
const { version: PNPM } = JSON.parse(readFileSync(join(DESKTOP, "src/main/packages/pnpm.json"), "utf8"));
const PLUGIN = "@get-spaka/hello";
const VALUE = "Bonjour";

describe.skipIf(process.platform === "win32")("one of Spaka's plugins", () => {
  let launched: LaunchedApp;
  const until = async (read: () => Promise<unknown>, timeout = 15_000) => {
    timeout *= SLOW;
    const started = Date.now();
    for (;;) {
      const value = await read().catch(() => undefined);
      if (value) return value;
      if (Date.now() - started > timeout) throw new Error(`timed out waiting for: ${read}`);
      await new Promise((r) => setTimeout(r, 50));
    }
  };
  const toolAnswers = async () =>
    (
      (await launched.app.evaluate(
        // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
        () => (globalThis as any).spaka.replayed as string[],
      )) as string[]
    )
      .filter((l) => l.startsWith("[mcp__spaka__add_package] "))
      .map((l) => l.slice("[mcp__spaka__add_package] ".length));
  const turnsDone = () => launched.window.locator('[data-testid="agent-message"][data-status="done"]').count();

  beforeAll(async () => {
    const scratch = mkdtempSync(join(tmpdir(), "spaka-plugins-"));
    const turns: Line[][] = [
      [
        ...bakeryBuilt(),
        ...spakaCall(1200, "p1", "add_package", { name: PLUGIN }),
        ...words(1300, "The greeting is in."),
        result(1400, "Done."),
      ],
    ];
    writeFileSync(
      join(scratch, "plugins.jsonl"),
      `${turns
        .flat()
        .map((l) => JSON.stringify(l))
        .join("\n")}\n`,
    );
    const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
    writeFileSync(
      join(scratch, "services.json"),
      JSON.stringify({
        "https://registry.npmjs.org/@get-spaka%2Fhello": {
          name: PLUGIN,
          "dist-tags": { latest: "0.1.0" },
          versions: {
            "0.1.0": {
              version: "0.1.0",
              license: "MIT",
              description: "A trial plugin.",
              repository: { url: "git+https://github.com/get-spaka/plugins.git", directory: "plugins/hello" },
              dist: { attestations: { provenance: { predicateType: "https://slsa.dev/provenance/v1" } } },
            },
          },
          time: { created: hourAgo, "0.1.0": hourAgo },
        },
        "https://api.npmjs.org/downloads/point/last-week/@get-spaka/hello": { downloads: 0, package: PLUGIN },
        [`osv:${PLUGIN}`]: {},
      }),
    );
    launched = await launchApp({
      env: {
        SPAKA_AGENT_REPLAY: join(scratch, "plugins.jsonl"),
        SPAKA_PACKAGES_FIXTURE: join(scratch, "services.json"),
      },
    });
    // Spaka's pnpm, already there: one that copies the plugin from its fixture folder.
    const program = join(launched.dataDir, "tools", `pnpm-${PNPM}`, "pnpm");
    mkdirSync(join(program, ".."), { recursive: true });
    const folders = JSON.stringify({ [PLUGIN]: join(DESKTOP, "src/main/packages/fixtures/plugins/hello") });
    writeFileSync(
      program,
      `#!/bin/sh\nexport FAKE_PACKAGES='${folders}'\nexec node ${JSON.stringify(join(DESKTOP, "src/main/packages/fixtures/fake-pnpm.cjs"))} "$@"\n`,
    );
    chmodSync(program, 0o755);
    await launched.window.getByTestId("message-input").waitFor();
  }, 60_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
  });

  test("added at once, its secret asked in the card, the agent told how to use it (Q638, Q657, Q658)", async () => {
    const w = launched.window;
    await w.getByTestId("message-input").fill("A bakery in Lyon that greets its visitors.");
    await w.getByTestId("message-input").press("Enter");
    // No card of doubts: the secret's card comes first.
    const card = w.locator('[data-testid="secret-card"][data-state="waiting"]');
    await until(() => card.count());
    expect(await w.locator('[data-testid="question-card"]').count()).toBe(0);
    await expect(card.textContent()).resolves.toContain("The word the website greets with, such as Bonjour.");
    await expect(card.textContent()).resolves.toContain("Any word you like.");
    await launched.capture("plugin-secret-card");
    await card.getByTestId("secret-value").fill(VALUE);
    await card.getByTestId("secret-save").click();
    await until(async () => (await turnsDone()) === 1);
    const [answer] = await toolAnswers();
    expect(answer).toMatch(/^Installed @get-spaka\/hello 0\.1\.0 \(MIT\) in the website's node_modules/);
    expect(answer).toContain(
      "@get-spaka/hello is one of Spaka's plugins: A greeting with a word of the maker's choice, to try how Spaka adds a plugin to a website.",
    );
    expect(answer).toContain("Its secret HELLO_GREETING is given: modules read it as env.HELLO_GREETING.");
    expect(answer).toContain("It can also use HELLO_SHOUT");
    expect(answer).toContain("How to use it, from the plugin:\n\n# @get-spaka/hello");
  });

  test("the settings show it among the Plugins, its secret in Secrets, asked by it (Q656, Q658)", async () => {
    const w = launched.window;
    await w.getByTestId("header-site-settings").click();
    const plugins = w.getByTestId("site-plugins");
    await plugins.locator(`[data-testid="package"][data-name="${PLUGIN}"]`).waitFor();
    await expect(plugins.textContent()).resolves.toContain(
      "A greeting with a word of the maker's choice, to try how Spaka adds a plugin to a website",
    );
    const standing = plugins.getByTestId("plugin-standing");
    await expect(standing.textContent()).resolves.toBe("Ready");
    // Not among the other packages.
    await expect(w.getByTestId("site-packages").textContent()).resolves.toContain("No package yet.");
    const secret = w.locator('[data-testid="site-secrets"] [data-testid="secret"][data-name="HELLO_GREETING"]');
    await expect(secret.getAttribute("data-set")).resolves.toBe("true");
    await expect(w.getByTestId("site-secrets").textContent()).resolves.toContain("Asked by @get-spaka/hello");
    // The optional one stays out until given.
    expect(await w.locator('[data-testid="secret"][data-name="HELLO_SHOUT"]').count()).toBe(0);
    await new Promise((r) => setTimeout(r, 400));
    await launched.capture("plugins-settings");

    // Its page: what it is, its secrets, the optional one to give (Q661); no setup, so no State.
    await plugins.getByTestId("plugin-open").click();
    const page = w.getByTestId("plugin-page");
    await expect(page.getByTestId("plugin-about").textContent()).resolves.toBe(
      "A greeting with a word of the maker's choice, to try how Spaka adds a plugin to a website · 0.1.0 · Published by Spaka · MIT",
    );
    await expect(
      page.locator('[data-testid="plugin-secret"][data-name="HELLO_GREETING"]').getAttribute("data-set"),
    ).resolves.toBe("true");
    expect(await page.locator('[data-secret="HELLO_SHOUT"] [data-testid="plugin-secret-give"]').count()).toBe(1);
    expect(await page.getByTestId("plugin-state").count()).toBe(0);
    await page.getByTestId("plugin-back").click();

    // Its secret removed: missing, still asked by it, and the plugin says so.
    w.once("dialog", (dialog) => void dialog.accept());
    await w.getByTestId("site-secrets").getByTestId("secret-remove").click();
    await until(async () => (await secret.getAttribute("data-set")) === "false");
    await until(async () => (await standing.textContent()) === "1 secret missing");
    await w.getByTestId("site-settings-done").click();
  });
});
