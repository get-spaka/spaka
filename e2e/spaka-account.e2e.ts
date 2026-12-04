import { existsSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import type { Page } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";

// The maker's Spaka account at the top of the settings' sidebar (Q581), signed
// in by a link sent by e-mail (Q576), against a fake of Spaka's hosting that
// answers as get-spaka/hosting's openapi.yaml says: the link is "confirmed" by
// the check itself, as the maker would on their phone.
describe("the Spaka account", () => {
  let launched: LaunchedApp;
  let w: Page;
  let server: Server;
  let confirmed = false;
  const asked: { path: string; body: Record<string, unknown>; auth?: string }[] = [];
  const until = async (read: () => Promise<unknown>, timeout = 10_000) => {
    timeout *= SLOW;
    const started = Date.now();
    for (;;) {
      const value = await read().catch(() => undefined);
      if (value) return value;
      if (Date.now() - started > timeout) throw new Error(`timed out waiting for: ${read}`);
      await new Promise((r) => setTimeout(r, 50));
    }
  };
  const invoke = (channel: string, ...args: unknown[]) =>
    w.evaluate(
      // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
      ([channel, args]) => (window as any).spaka.invoke(channel, ...args),
      [channel, args] as const,
    );
  const line = () => w.getByTestId("settings-account-line").textContent();

  beforeAll(async () => {
    server = createServer((request, response) => {
      let raw = "";
      request.on("data", (chunk) => {
        raw += chunk;
      });
      request.on("end", () => {
        const body = raw ? JSON.parse(raw) : {};
        asked.push({ path: request.url ?? "", body, auth: request.headers.authorization });
        const answer = (status: number, value?: unknown) => {
          response.writeHead(status, { "content-type": "application/json" });
          response.end(value === undefined ? undefined : JSON.stringify(value));
        };
        if (request.url === "/auth/start") {
          if (body.email === "not-an-address")
            return answer(400, { error: { code: "bad-email", message: "This is not an e-mail address." } });
          return answer(202, { code: "the-code", expires: new Date(Date.now() + 900_000).toISOString(), interval: 1 });
        }
        if (request.url === "/auth/poll")
          return confirmed
            ? answer(200, {
                status: "signed-in",
                session: "the-session",
                email: "maker@example.com",
                expires: "2099-01-01T00:00:00.000Z",
              })
            : answer(202, { status: "waiting", interval: 1 });
        if (request.url === "/account")
          return answer(200, {
            account: { id: "a", email: "maker@example.com", created: "2026-11-30" },
            sites: [{ name: "bakery", url: "https://bakery.spaka.page" }],
          });
        if (request.url === "/auth/sign-out") return answer(204);
        answer(404, { error: { code: "not-found", message: "No such route." } });
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    launched = await launchApp({ env: { SPAKA_HOSTING_API: `http://127.0.0.1:${port}` } });
    w = launched.window;
    await w.getByTestId("message-input").waitFor();
  }, 60_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
    await new Promise((resolve) => server?.close(resolve));
  });

  test("the sidebar's top button signs in by an e-mailed link, shows the account and its websites, and signs out", async () => {
    await invoke("settings:open", "general");
    await w.getByTestId("settings").waitFor();
    expect(await line()).toBe("with your Spaka account");
    await w.getByTestId("settings-account").click();
    expect(await w.getByTestId("settings-title").textContent()).toBe("Spaka account");
    expect(await w.getByTestId("spaka-title").textContent()).toBe("Your Spaka account");
    // The agent's accounts stay in their category.
    expect(await w.getByTestId("settings-page-agent").textContent()).toBe("Accounts");

    // An address the hosting refuses: the page says why.
    await w.getByTestId("spaka-email").fill("not-an-address");
    await w.getByTestId("spaka-send-link").click();
    await w.getByText("This is not an e-mail address.").waitFor();

    await w.getByTestId("spaka-email").fill("Maker@example.com");
    await w.getByTestId("spaka-email").press("Enter");
    await until(async () => (await w.getByTestId("spaka-title").textContent()) === "Check your e-mail");
    expect(await line()).toBe("Check your e-mail");
    expect(await w.getByTestId("settings-spaka").textContent()).toContain("We sent a link to maker@example.com.");
    const start = asked.find((a) => a.path === "/auth/start" && a.body.email === "Maker@example.com");
    expect(typeof start?.body.device).toBe("string");
    await until(async () => asked.some((a) => a.path === "/auth/poll"));
    await launched.capture("spaka-account-waiting");

    // The maker clicks Sign in on the link's page, on any device.
    confirmed = true;
    await until(async () => (await line()) === "maker@example.com");
    expect(await w.getByTestId("spaka-title").textContent()).toBe("maker@example.com");
    await until(async () => (await w.getByTestId("spaka-sites").textContent())?.includes("bakery.spaka.page"));
    expect(asked.find((a) => a.path === "/account")?.auth).toBe("Bearer the-session");
    // Kept encrypted by the vault, never in clear.
    const kept = join(launched.dataDir, "spaka-account.bin");
    expect(readFileSync(kept, "utf8")).not.toContain("the-session");
    await launched.capture("spaka-account-signed-in");

    // The search finds it.
    await w.getByTestId("settings-search").fill("spaka.page");
    expect(await w.getByTestId("settings-title").textContent()).toBe("Spaka account");
    await w.getByTestId("settings-search").fill("");

    await w.getByTestId("spaka-sign-out").click();
    await until(async () => (await line()) === "with your Spaka account");
    expect(asked.at(-1)).toMatchObject({ path: "/auth/sign-out", auth: "Bearer the-session" });
    expect(existsSync(kept)).toBe(false);
  });

  test("cancelling stops waiting for the link", async () => {
    confirmed = false;
    await w.getByTestId("spaka-email").fill("maker@example.com");
    await w.getByTestId("spaka-send-link").click();
    await w.getByTestId("spaka-cancel").click();
    await until(async () => (await w.getByTestId("spaka-title").textContent()) === "Your Spaka account");
    const polls = asked.filter((a) => a.path === "/auth/poll").length;
    await new Promise((r) => setTimeout(r, 1500));
    expect(asked.filter((a) => a.path === "/auth/poll").length).toBe(polls);
    expect((await invoke("spaka:account")).status).toBe("signed-out");
  });
});
