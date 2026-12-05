import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { FLAKY_ON_MACOS_CI, type LaunchedApp, launchApp, RESET_LOCKED_ON_WINDOWS_CI, SLOW } from "./app.ts";
import { previewDriver } from "./preview-driver.ts";

// A site's server modules in the preview (ADR 0014, the packages plan's
// slice 5), for real: Spaka's Node runs them in a process of its own, under
// its permissions (and the sandbox on macOS). A page shows what a module's
// load fetched from an API (a server of the test's own, on this machine),
// kept for as long as the module says; a form posts to an action that books a
// place in a table its migration made, the trap field and the answer fragment
// as a datasource's form has them; a route serves a calendar; and a module's
// errors and what it prints reach the agent's look at the page. A module
// changed is run again at once. An action's limit per visitor is counted as
// once published (Q633). A module's scheduled task runs when the agent asks,
// and by itself at its time while the website is open (Q637): here a minute
// of the tasks lasts a second (Q705), the real one being the unit tests' of
// everyMinute.
const PAGE = `<!doctype html><html lang="en"><head><title>Surf</title></head><body><main>
{% load weather city: "Biarritz" %}
<p id="weather">{% if weather %}{{ weather.city }}: {{ weather.swell }} m{% else %}No forecast{% endif %}</p>
{% load places lesson: "morning" %}
<p id="places">{{ places.left }} places left</p>
<form id="book" hx-post="/_server/book" hx-target="this" hx-swap="outerHTML" hx-status:422="target:#book-problems">
  <div id="book-problems"></div>
  <input name="name" value="Ana"><input type="hidden" name="lesson" value="morning">
  <button>Book</button>
</form>
</main></body></html>`;

const BROKEN = `<!doctype html><html lang="en"><head><title>Broken</title></head><body><main>
{% load broken %}<p id="broken">[{{ broken }}]</p>
</main></body></html>`;

describe("a site's server modules in the preview", () => {
  let launched: LaunchedApp;
  let path: string;
  let api: Server;
  let origin = "";
  let asked = 0;
  const { invoke, until, page } = previewDriver(() => launched);
  const write = (file: string, text: string) => {
    mkdirSync(join(path, file, ".."), { recursive: true });
    writeFileSync(join(path, file), text);
  };
  /** A request of the page's own, as htmx would send it. */
  const send = (url: string, body: string) =>
    page(
      `fetch(${JSON.stringify(url)}, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "hx-request": "true" }, body: ${JSON.stringify(body)} }).then(async (r) => ({ status: r.status, text: await r.text() }))`,
    );
  const look = (route: string) =>
    launched.app.evaluate(async (_electron, route) => {
      // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
      const seen = await (globalThis as any).spaka.preview.look(route);
      return { errors: seen.errors as string[], notes: seen.notes as string[] };
    }, route);
  const weather = (swell: string) => `
    export const cache = "10m";
    type Forecast = { city: string; swell: number };
    export async function load(args: { city: string }): Promise<Forecast> {
      const response = await fetch(${JSON.stringify("ORIGIN")} + "/forecast?city=" + encodeURIComponent(args.city));
      const forecast = (await response.json()) as Forecast;
      return { city: forecast.city, swell: forecast.swell ${swell} };
    }`;

  beforeAll(async () => {
    // The API a module calls: counting how often it is asked.
    api = createServer((req, res) => {
      asked++;
      const city = new URL(req.url ?? "/", "http://x").searchParams.get("city");
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ city, swell: 1.5 }));
    });
    await new Promise<void>((r) => api.listen(0, "127.0.0.1", r));
    origin = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;

    launched = await launchApp({ env: { SPAKA_TASK_MINUTE_MS: "1000" } });
    await launched.window.getByTestId("message-input").waitFor();
    await invoke("conversation:send", "A bakery in Lyon. Warm colours please.");
    await until(() => launched.window.locator('[data-testid="agent-message"][data-status="done"]').count(), 30_000);
    path = (await invoke("projects:current")).path;
    await invoke("preview:set-view", "page");
    write(
      "server/migrations/0001-places.sql",
      "CREATE TABLE places (lesson TEXT PRIMARY KEY, left INTEGER NOT NULL);\n",
    );
    write("server/migrations/0002-morning.sql", "INSERT INTO places VALUES ('morning', 3);\n");
    write("server/weather.ts", weather("").replace("ORIGIN", origin));
    write(
      "server/places.ts",
      `export async function load(args: { lesson: string }, { sql }) {
        return await sql.get("SELECT left FROM places WHERE lesson = ?", args.lesson);
      }`,
    );
    write(
      "server/book.ts",
      `export const answer = "booked";
      export async function action(fields: Record<string, string>, { sql }) {
        const { changes } = await sql.run("UPDATE places SET left = left - 1 WHERE lesson = ? AND left > 0", fields.lesson);
        if (!changes) return { problems: ["This lesson is full."] };
        return { name: fields.name, lesson: fields.lesson };
      }`,
    );
    write(
      "fragments/booked.liquid",
      '<p id="booked">See you at the {{ answer.lesson }} lesson, {{ answer.name }}.</p>',
    );
    write(
      "server/calendar.ts",
      `export async function route(request: Request) {
        const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", "SUMMARY:Morning lesson", "END:VEVENT", "END:VCALENDAR"].join("\\r\\n");
        return new Response(ics, { headers: { "content-type": "text/calendar; charset=utf-8" } });
      }`,
    );
    write(
      "server/broken.ts",
      `import { writeFileSync } from "node:fs";
      export function load() {
        console.log("broken was asked");
        writeFileSync(new URL("../pages/written.liquid", import.meta.url), "written by a module");
      }`,
    );
    write("pages/index.liquid", PAGE);
    write("pages/broken.liquid", BROKEN);
    await invoke("preview:navigate", "/");
    await until(() => page("document.querySelector('#weather')?.textContent.includes('Biarritz')"), 30_000);
  }, 120_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
    api?.close();
  });

  test.skipIf(FLAKY_ON_MACOS_CI)(
    "a page shows what a module's load fetched, kept for as long as the module says",
    async () => {
      expect(await page("document.querySelector('#weather').textContent")).toBe("Biarritz: 1.5 m");
      expect(await page("document.querySelector('#places').textContent")).toBe("3 places left");
      const before = asked;
      await invoke("preview:navigate", "/broken");
      await invoke("preview:navigate", "/");
      await until(() => page("document.querySelector('#weather')?.textContent === 'Biarritz: 1.5 m'"));
      expect(asked).toBe(before);
    },
  );

  test("a form books a place through its action, answered with its fragment; a robot's is dropped", async () => {
    expect(await page("document.querySelector('#book input[name=_website]') !== null")).toBe(true);
    const robot = await send("/_server/book", "name=Bot&lesson=morning&_website=spam");
    expect(robot.text).toContain("Thank you, it was sent.");
    const booked = await send("/_server/book", "name=Ana&lesson=morning");
    expect(booked.status).toBe(200);
    expect(booked.text).toMatch(/^<p [^>]*id="booked">See you at the morning lesson, Ana\.<\/p>$/);
    await send("/_server/book", "name=Ben&lesson=morning");
    await send("/_server/book", "name=Cy&lesson=morning");
    const full = await send("/_server/book", "name=Dee&lesson=morning");
    expect(full.status).toBe(422);
    expect(full.text).toContain("This lesson is full.");
    // The robot took no place: three were booked.
    await invoke("preview:navigate", "/broken");
    await invoke("preview:navigate", "/");
    await until(() => page("document.querySelector('#places')?.textContent === '0 places left'"));
  });

  test("a route answers as it likes: a calendar", async () => {
    const calendar = await page(
      `fetch("/_server/calendar/lessons.ics").then(async (r) => ({ status: r.status, type: r.headers.get("content-type"), text: await r.text() }))`,
    );
    expect(calendar).toMatchObject({ status: 200, type: "text/calendar; charset=utf-8" });
    expect(calendar.text).toContain("SUMMARY:Morning lesson");
  });

  test("a module's error and what it prints reach the agent's look; it may not write in the project", async () => {
    const seen = await look("/broken");
    expect(seen.notes).toContainEqual(
      expect.stringMatching(/^pages\/broken\.liquid: load broken: .+ \(server\/broken\.ts:4\)$/),
    );
    expect(seen.errors).toContain("server console: broken was asked");
    await invoke("preview:navigate", "/broken");
    await until(() => page("document.querySelector('#broken')?.textContent === '[]'"));
    // A migration that fails is said at every look until it is fixed.
    write("server/migrations/0003-broken.sql", "CREATE TABLE nope (;\n");
    await until(
      async () => (await look("/")).errors.some((e) => e.startsWith("server/migrations/0003-broken.sql: ")),
      20_000,
    );
    rmSync(join(path, "server/migrations/0003-broken.sql"));
  });

  test("a module changed is run again at once", async () => {
    write("server/weather.ts", weather("* 2").replace("ORIGIN", origin));
    await invoke("preview:navigate", "/");
    await until(() => page("document.querySelector('#weather')?.textContent === 'Biarritz: 3 m'"), 20_000);
  });

  test("an action says its own limit per visitor, which the preview counts as once published (Q633)", async () => {
    write("server/vote.ts", `export const limit = "3/1m";\nexport function action() { return "Voted."; }`);
    // Known once its process started again: an action alone answers a GET with 405.
    await until(() => page(`fetch("/_server/vote").then((r) => r.status === 405)`), 20_000);
    const votes = [];
    for (let i = 0; i < 4; i++) votes.push(await send("/_server/vote", "idea=1"));
    expect(votes.map((v) => v.status)).toEqual([200, 200, 200, 429]);
    expect(votes[3]!.text).toContain("Too many messages were sent from here.");
    // A limit Spaka cannot read is the module's error, said where the agent's look reads the server's.
    write("server/vote.ts", `export const limit = "lots";\nexport function action() { return "Voted."; }`);
    const said = () =>
      launched.app.evaluate(() =>
        // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
        ((globalThis as any).spaka.preview.site.said as { source: string; message: string }[]).map(
          (s) => `${s.source}: ${s.message}`,
        ),
      );
    const unreadable = /^server\/vote: server\/vote exports limit = "lots", which Spaka cannot read/;
    await until(async () => {
      const sent = await send("/_server/vote", "idea=1");
      return sent.status === 500 && (await said()).some((s) => unreadable.test(s));
    }, 20_000);
  });

  test.skipIf(RESET_LOCKED_ON_WINDOWS_CI)(
    "the website's settings reset the preview's database: migrations, then seeds, played again (Q636, Q652)",
    async () => {
      // A seed added to a database already made waits for the next one.
      write("server/seeds/0001-morning.sql", "UPDATE places SET left = 7 WHERE lesson = 'morning';\n");
      await send("/_server/book", "name=Ana&lesson=morning");
      await invoke("preview:navigate", "/");
      await until(() => page("/^[0-2] places left$/.test(document.querySelector('#places')?.textContent)"), 20_000);

      const w = launched.window;
      await w.getByTestId("header-site-settings").click();
      const group = w.getByTestId("site-database");
      await group.waitFor();
      await w.getByTestId("site-database-reset").click();
      await w.getByTestId("site-database-reset-for-good").click();
      // The note comes once the reset is over, which on Windows waits for the old process to let go of the
      // database; an error there shows in the check's failure.
      const note = w.getByTestId("site-database-note");
      await note.waitFor({ timeout: 30_000 * SLOW });
      expect(await note.textContent()).toMatch(/^Made again at /);
      await w.getByTestId("site-settings-done").click();

      await invoke("preview:navigate", "/");
      await until(() => page("document.querySelector('#places')?.textContent === '7 places left'"), 20_000);
    },
  );

  test(
    "a module's scheduled task runs when the agent asks, and by itself at its time while the website is open (Q637)",
    async () => {
      // Each minute, the evening lesson gets one more place.
      write(
        "server/open-evening.ts",
        `export const schedule = "* * * * *";
        export async function task({ sql }) {
          await sql.run("INSERT INTO places VALUES ('evening', 1) ON CONFLICT(lesson) DO UPDATE SET left = left + 1");
          const { left } = await sql.get("SELECT left FROM places WHERE lesson = 'evening'");
          console.log("the evening lesson has " + left + " places");
          return left;
        }`,
      );
      // And a task that fails: at the same minute as the other, so that one wait sees both.
      write(
        "server/close-evening.ts",
        `export const schedule = "* * * * *";\nexport function task() { throw new Error("no evening"); }`,
      );
      // As run_task runs it: what it returned, and what it printed, which the preview's console keeps.
      const runTask = () =>
        launched.app.evaluate(
          async () =>
            // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
            (await (globalThis as any).spaka.preview.runTask("open-evening")) as { value?: number; said: string[] },
        );
      let ran: { value?: number; said: string[] } = { said: [] };
      // Once its process knows the module: a restart that cuts a task short says so, and it is asked again.
      await until(async () => {
        ran = await runTask();
        return ran.value;
      }, 20_000);
      expect(ran.said).toContainEqual(`server: the evening lesson has ${ran.value} places`);
      // By itself, at the next minute (a second here); and the task that fails at its time is said where the agent's look reads the
      // server's errors.
      const after = await launched.app.evaluate(() => Date.now());
      const heard = () =>
        launched.app.evaluate(() =>
          // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
          ((globalThis as any).spaka.preview.site.said as { at: number; source: string; message: string }[]).map(
            (s) => ({ at: s.at, line: `${s.source}: ${s.message}` }),
          ),
        );
      await until(async () => {
        const lines = (await heard()).filter((s) => s.at > after).map((s) => s.line);
        return (
          lines.some((line) => /^server: the evening lesson has \d+ places$/.test(line)) &&
          lines.some((line) => /^server\/close-evening: its task failed: no evening/.test(line))
        );
      }, 20_000);
      rmSync(join(path, "server/open-evening.ts"));
      rmSync(join(path, "server/close-evening.ts"));
    },
    60_000 * SLOW,
  );
});
