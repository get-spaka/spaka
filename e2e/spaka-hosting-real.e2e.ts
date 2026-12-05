import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp } from "./app.ts";
import { previewDriver } from "./preview-driver.ts";
import { say } from "./real-maker.ts";

// Swash published for real on Spaka's hosting (the publish-on-spaka plan's
// slice 10), by hand: SPAKA_REAL_HOSTING_EMAIL=<the account's address> runs it.
// The app asks api.spaka.app for a sign-in link; the person who reads that
// mailbox opens it and confirms, and the check goes on: Swash online at
// SPAKA_REAL_HOSTING_NAME (swash-surf by default).spaka.page, with the cookie
// guard written first in its pages (Q738, Q743); a lesson booked on the live website, read
// back by the Content tab from the website's own database; then a page
// changed, and the second publish uploads no file again: the page goes
// with the Worker's site.json.
const email = process.env.SPAKA_REAL_HOSTING_EMAIL;
const name = process.env.SPAKA_REAL_HOSTING_NAME ?? "swash-surf";
const MINUTE = 60_000;

describe.skipIf(!email)("Swash on spaka.page, for real", () => {
  let launched: LaunchedApp;
  let scratch = "";
  const { invoke, until } = previewDriver(() => launched);
  const url = `https://${name}.spaka.page`;
  const uploads: number[] = [];

  beforeAll(async () => {
    // The agent says a line and stops: what is published is the template as it comes.
    scratch = mkdtempSync(join(tmpdir(), "spaka-real-hosting-"));
    const replay = join(scratch, "ready.jsonl");
    const lines = [
      { type: "system", subtype: "init", session_id: "replay-real", model: "claude-sonnet-5-5", tools: [] },
      { type: "stream_event", parent_tool_use_id: null, event: { type: "message_start", message: {} } },
      {
        type: "stream_event",
        parent_tool_use_id: null,
        event: { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      },
      {
        type: "stream_event",
        parent_tool_use_id: null,
        event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Swash is ready." } },
      },
      { type: "stream_event", parent_tool_use_id: null, event: { type: "content_block_stop", index: 0 } },
      { type: "result", subtype: "success", is_error: false, result: "Swash is ready.", total_cost_usd: 0 },
    ];
    writeFileSync(replay, lines.map((m, i) => JSON.stringify({ t: 100 + i * 20, m })).join("\n"));
    launched = await launchApp({
      env: {
        SPAKA_HOSTING_API: "https://api.spaka.app",
        // The templates a maker gets, not the repository's folder a development build reads.
        SPAKA_TEMPLATES_URL: "https://templates.spaka.app",
        SPAKA_AGENT_REPLAY: replay,
      },
    });
    await launched.window.getByTestId("message-input").waitFor();
    await invoke("conversation:send", "A surf school at Linda Mar.", { template: "swash" });
    await until(async () => (await invoke("projects:current"))?.template?.id === "swash", 3 * MINUTE);
    // The upload's size, from the progress the Publish dialog shows.
    await launched.window.evaluate(() => {
      // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
      const w = window as any;
      w.uploads = [];
      w.spaka.on("spaka:progress", (p: { step: string; total: number }) => {
        if (p.step === "upload") w.uploads.push(p.total);
      });
    });
  }, 5 * MINUTE);
  afterAll(async () => {
    await launched?.close();
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  });

  const progress = () => launched.window.evaluate(() => (window as unknown as { uploads: number[] }).uploads.slice());
  /** The files a publish uploaded: none when no upload step came. */
  const publish = async () => {
    const before = (await progress()).length;
    const published = await invoke("spaka:publish", name);
    const after = await progress();
    uploads.push(after.length > before ? after.at(-1)! : 0);
    return published;
  };

  test(
    "signed in by the e-mail's link",
    async () => {
      await invoke("spaka:sign-in", email);
      say(`Open the sign-in e-mail sent to ${email} and confirm: waiting up to 15 minutes.`);
      await until(async () => (await invoke("spaka:account")).status === "signed-in", 15 * MINUTE);
    },
    16 * MINUTE,
  );

  test(
    "published, the cookie guard written first in its pages",
    async () => {
      const check = await invoke("spaka:check-name", name);
      expect(["free", "yours"]).toContain(check.status);
      const published = await publish();
      expect(published.url).toBe(url);
      say(`Published at ${url}, ${uploads[0]} files uploaded.`);
      const home = await fetch(url);
      expect(home.status).toBe(200);
      // The guard written first in the page by the dispatch Worker (Q743), not a file it waits for.
      expect(await home.text()).toMatch(/<head[^>]*><script>[^<]*Document\.prototype,"cookie"/);
    },
    5 * MINUTE,
  );

  test(
    "a lesson booked on the live website, read back by the Content tab",
    async () => {
      const book = await (await fetch(`${url}/book`)).text();
      const select = book.slice(book.indexOf('name="slot"'));
      const slot = [...select.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]).find(Boolean);
      expect(slot, "a lesson time on the Book page").toBeTruthy();
      const sent = await fetch(`${url}/_server/book`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", "hx-request": "true" },
        body: new URLSearchParams({
          slot: slot!,
          people: "1",
          name: "Spaka Check",
          email: email!,
          note: "Spaka's real check: not a real booking.",
          _website: "",
        }),
      });
      const answer = await sent.text();
      expect(sent.status, answer.slice(0, 300)).toBe(200);
      say(
        `Booked: ${answer
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 160)}`,
      );
      const { records, error } = await invoke("content:published", "bookings");
      expect(error).toBeUndefined();
      expect(JSON.stringify(records)).toContain("Spaka Check");
    },
    2 * MINUTE,
  );

  test(
    "a page changed: the second publish sends only what changed",
    async () => {
      const { path } = await invoke("projects:current");
      writeFileSync(join(path, "pages/opening.liquid"), "<main><h1>Open from April to October</h1></main>");
      await publish();
      say(`Second publish: ${uploads[1]} files uploaded (first: ${uploads[0]}).`);
      // A page goes with the Worker's site.json: Cloudflare has every other file already.
      expect(uploads[1]).toBe(0);
      await until(async () => (await (await fetch(`${url}/opening`)).text()).includes("Open from April to October"));
    },
    5 * MINUTE,
  );
});
