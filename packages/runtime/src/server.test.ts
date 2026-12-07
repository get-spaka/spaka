import { describe, expect, test } from "vitest";
import type { CollectedStore, StoredRecord } from "./collected.ts";
import { siteRuntime } from "./hosts/site.ts";
import { Runtime } from "./runtime.ts";
import {
  DEFAULT_ACTION_LIMIT,
  durationMs,
  moduleHost,
  readLimit,
  type ServerContext,
  type ServerModule,
  VisitorLimiter,
} from "./server.ts";
import { memorySource } from "./source.ts";

const context = (): ServerContext => ({
  env: {},
  data: { list: async () => [], add: async () => ({ id: "x" }), set: async () => undefined },
  sql: { all: async () => [], get: async () => undefined, run: async () => ({ changes: 0 }) },
});

/** A host over modules written in the test, counting each load. */
function host(modules: Record<string, ServerModule>, now = () => 0) {
  return moduleHost({
    modules: Object.fromEntries(Object.entries(modules).map(([name, m]) => [name, async () => m])),
    context,
    now,
  });
}

class MemoryStore implements CollectedStore {
  records = new Map<string, StoredRecord[]>();
  async list(name: string) {
    return this.records.get(name) ?? [];
  }
  async add(name: string, record: StoredRecord) {
    this.records.set(name, [record, ...(this.records.get(name) ?? [])]);
  }
  async sentSince() {
    return 0;
  }
  async approve() {
    return false;
  }
  async delete() {
    return false;
  }
  async update() {
    return false;
  }
}

describe("{% load %} (Q505)", () => {
  test("a page waits for its module's load, given the tag's arguments, its result under the module's name", async () => {
    const seen: unknown[] = [];
    const runtime = new Runtime(
      memorySource({
        "pages/index.liquid":
          "<main>{% load weather city: params.city, days: 3 %}<p>{{ weather.city }}: {{ weather.temp }}°</p>{% for d in weather.days %}<i>{{ d }}</i>{% endfor %}</main>",
      }),
      {
        repair: false,
        trace: false,
        server: host({
          weather: {
            load: async (args) => {
              seen.push(args);
              return { city: args.city, temp: 12, days: ["mon", "tue"] };
            },
          },
        }),
      },
    );
    const result = await runtime.renderRoute("/", { city: "Lyon" });
    expect(result.html).toContain("<p>Lyon: 12°</p><i>mon</i><i>tue</i>");
    expect(seen).toEqual([{ city: "Lyon", days: 3 }]);
    expect(result.notes).toEqual([]);
  });

  test("a load that fails, or no server, leaves it empty, with a note the agent reads", async () => {
    const errors: unknown[] = [];
    const files = { "pages/index.liquid": "<main>{% load weather %}[{{ weather }}]{% load nowhere %}</main>" };
    const failing = new Runtime(memorySource(files), {
      repair: false,
      trace: false,
      onServerError: (e) => errors.push(e),
      server: host({
        weather: {
          load: () => {
            throw new Error("the service did not answer");
          },
        },
      }),
    });
    const result = await failing.renderRoute("/");
    expect(result.status).toBe(200);
    expect(result.html).toContain("<main>[]</main>");
    expect(result.notes).toEqual([
      { file: "pages/index.liquid", note: "load weather: the service did not answer" },
      {
        file: "pages/index.liquid",
        note: "load nowhere: there is no server module named nowhere (server/nowhere.ts or .js)",
      },
    ]);
    expect(errors).toEqual([
      { module: "weather", kind: "load", message: "the service did not answer" },
      {
        module: "nowhere",
        kind: "load",
        message: "there is no server module named nowhere (server/nowhere.ts or .js)",
      },
    ]);
    const none = await new Runtime(memorySource(files), { repair: false, trace: false }).renderRoute("/");
    expect(none.notes[0]).toEqual({ file: "pages/index.liquid", note: "load weather: server modules do not run here" });
  });

  test("two renders waiting at once keep their own notes", async () => {
    let release: () => void = () => {};
    const slow = new Promise<void>((r) => {
      release = r;
    });
    const runtime = new Runtime(
      memorySource({
        "pages/index.liquid": "{% load slow %}{% render 'missing-a' %}",
        "pages/b.liquid": "{% render 'missing-b' %}",
      }),
      { repair: false, trace: false, server: host({ slow: { load: () => slow.then(() => 1) } }) },
    );
    const a = runtime.renderRoute("/");
    const b = await runtime.renderRoute("/b");
    release();
    expect((await a).notes.map((n) => n.file)).toEqual(["parts/missing-a.liquid"]);
    expect(b.notes.map((n) => n.file)).toEqual(["parts/missing-b.liquid"]);
  });
});

describe("a module's cache (Q519)", () => {
  test("a load is kept for as long as its module says, by arguments; without cache, never", async () => {
    let now = 0;
    let calls = 0;
    const server = host(
      {
        kept: { cache: "10m", load: (args) => ({ n: ++calls, args }) },
        fresh: { load: () => ++calls },
      },
      () => now,
    );
    expect(await server.load("kept", { a: 1 })).toEqual({ n: 1, args: { a: 1 } });
    expect(await server.load("kept", { a: 1 })).toEqual({ n: 1, args: { a: 1 } });
    expect(await server.load("kept", { a: 2 })).toEqual({ n: 2, args: { a: 2 } });
    now = 10 * 60_000 + 1;
    expect(await server.load("kept", { a: 1 })).toEqual({ n: 3, args: { a: 1 } });
    expect(await server.load("fresh", {})).toBe(4);
    expect(await server.load("fresh", {})).toBe(5);
    expect(durationMs("30s")).toBe(30_000);
    expect(durationMs("2h")).toBe(7_200_000);
    expect(durationMs("forever")).toBeUndefined();
  });

  test("a clock set back makes a kept load stale (Q690): a test or a shoot at another time sees that time", async () => {
    let now = 5 * 60_000;
    let calls = 0;
    const server = host({ kept: { cache: "10m", load: () => ++calls } }, () => now);
    expect(await server.load("kept", {})).toBe(1);
    now = 60_000;
    expect(await server.load("kept", {})).toBe(2);
    expect(await server.load("kept", {})).toBe(2);
  });

  test("what a load gives is plain data: dates as text, functions left out", async () => {
    const server = host({ x: { load: () => ({ at: new Date("2027-01-12T00:00:00Z"), f: () => 1, big: 2n }) } });
    expect(await server.load("x", {})).toEqual({ at: "2027-01-12T00:00:00.000Z", big: 2 });
  });
});

describe("/_server/<name> (Q497, Q532)", () => {
  const files = {
    "pages/index.liquid": '<form hx-post="/_server/book"><input name="name"></form>',
    "fragments/booked.liquid": "<p>Booked for {{ answer.name }}, place {{ answer.place }}.</p>",
  };
  const modules: Record<string, ServerModule> = {
    book: {
      answer: "booked",
      action: (fields) => (fields.name ? { name: fields.name, place: 3 } : { problems: ["Your name is needed."] }),
    },
    thanks: { action: () => "See you soon." },
    echo: { action: async (_fields, { request }) => `sent ${await request!.text()}` },
    paid: {
      route: async (request) => Response.json({ method: request.method, body: await request.text() }, { status: 201 }),
    },
    broken: {
      action: () => {
        throw new Error("no database");
      },
    },
  };
  const post = (path: string, body: string, headers: Record<string, string> = {}) =>
    new Request(`http://site${path}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "hx-request": "true", ...headers },
      body,
    });

  test("a form's action answers with its fragment, or its problems; a route answers as it likes", async () => {
    const errors: unknown[] = [];
    const runtime = new Runtime(memorySource(files), {
      repair: false,
      trace: false,
      server: host(modules),
      onServerError: (e) => errors.push(e),
    });
    // The page's form gets the trap field.
    expect((await runtime.renderRoute("/")).html).toContain('name="_website"');
    const booked = await runtime.fetch(post("/_server/book", "name=Ana"));
    expect(booked.status).toBe(200);
    expect(await booked.text()).toBe("<p>Booked for Ana, place 3.</p>");
    const problems = await runtime.fetch(post("/_server/book", "name="));
    expect(problems.status).toBe(422);
    expect(await problems.text()).toContain("<li>Your name is needed.</li>");
    expect(await (await runtime.fetch(post("/_server/thanks", ""))).text()).toContain("See you soon.");
    // The action gets the request with its body.
    expect(await (await runtime.fetch(post("/_server/echo", "a=1"))).text()).toContain("sent a=1");
    const paid = await runtime.fetch(
      new Request("http://site/_server/paid/confirm", { method: "POST", body: '{"ok":true}' }),
    );
    expect(paid.status).toBe(201);
    expect(await paid.json()).toEqual({ method: "POST", body: '{"ok":true}' });
    // A module that fails: the visitor is told something went wrong, the agent what.
    const broken = await runtime.fetch(post("/_server/broken", ""));
    expect(broken.status).toBe(500);
    expect(errors).toEqual([{ module: "broken", kind: "action", message: "no database" }]);
    expect((await runtime.fetch(post("/_server/nowhere", ""))).status).toBe(404);
    // A module with an action alone answers nothing else.
    expect((await runtime.fetch(new Request("http://site/_server/book"))).status).toBe(405);
  });

  test("in an app, the built-in alerts are Basecoat's; a website keeps daisyUI's (Q777)", async () => {
    const app = new Runtime(memorySource({ ...files, "package.json": '{"spaka":{"kit":"basecoat"}}' }), {
      repair: false,
      trace: false,
      server: host(modules),
    });
    const problems = await (await app.fetch(post("/_server/book", "name="))).text();
    expect(problems).toContain('class="alert" data-variant="destructive"');
    expect(problems).toContain("<section><ul><li>Your name is needed.</li></ul></section>");
    expect(problems).not.toContain("alert-error");
    const sent = await (await app.fetch(post("/_server/thanks", ""))).text();
    expect(sent).toContain('<div role="status" class="alert" data-spaka-sent>');
    expect(sent).toContain("<p data-title>See you soon.</p>");
    expect(sent).toContain("var(--color-success)");

    const site = new Runtime(memorySource(files), { repair: false, trace: false, server: host(modules) });
    expect(await (await site.fetch(post("/_server/book", "name="))).text()).toContain("alert alert-error alert-soft");
    expect(await (await site.fetch(post("/_server/thanks", ""))).text()).toContain("alert alert-success alert-soft");
  });

  test("a published app, whose files have no package.json, answers with Basecoat's alerts too (Q777)", async () => {
    const published = (kit?: "basecoat") =>
      siteRuntime({ files, images: {}, ...(kit ? { kit } : {}) }, {} as CollectedStore, undefined, host(modules));
    const app = await (await published("basecoat").fetch(post("/_server/book", "name="))).text();
    expect(app).toContain('class="alert" data-variant="destructive"');
    expect(app).not.toContain("alert-error");
    const site = await (await published().fetch(post("/_server/book", "name="))).text();
    expect(site).toContain("alert alert-error alert-soft");
  });

  test("a robot's form is answered as if done, and dropped; a visitor sends at most five in ten minutes", async () => {
    let done = 0;
    const runtime = new Runtime(memorySource(files), {
      repair: false,
      trace: false,
      server: host({ count: { action: () => `done ${++done}` } }),
    });
    const robot = await runtime.fetch(post("/_server/count", "_website=spam"));
    expect(await robot.text()).toContain("Thank you, it was sent.");
    expect(done).toBe(0);
    const statuses = [];
    for (let i = 0; i < 6; i++)
      statuses.push((await runtime.fetch(post("/_server/count", ""), { visitor: "203.0.113.9" })).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    expect((await runtime.fetch(post("/_server/count", ""), { visitor: "203.0.113.10" })).status).toBe(200);
    const limiter = new VisitorLimiter();
    const one = { sends: 1, windowMs: 1000 };
    expect([limiter.take("a", 0, one), limiter.take("a", 500, one), limiter.take("a", 1001, one)]).toEqual([
      true,
      false,
      true,
    ]);
  });

  test("an action says its own limit per visitor (Q633), counted for each module apart", async () => {
    let at = Date.parse("2027-01-12T09:00:00Z");
    const runtime = new Runtime(memorySource(files), {
      repair: false,
      trace: false,
      now: () => new Date(at),
      server: host({
        vote: { limit: "8/1m", action: () => "voted" },
        book: { action: () => "booked" },
      }),
    });
    const send = async (name: string, visitor = "203.0.113.9") =>
      (await runtime.fetch(post(`/_server/${name}`, ""), { visitor })).status;
    const votes = [];
    for (let i = 0; i < 9; i++) votes.push(await send("vote"));
    expect(votes).toEqual([200, 200, 200, 200, 200, 200, 200, 200, 429]);
    // Another module keeps its own count, of five by default.
    expect(await send("book")).toBe(200);
    // Its window passed, the visitor votes again.
    at += 61_000;
    expect(await send("vote")).toBe(200);
  });

  test("a limit Spaka cannot read is the module's error, which the agent reads", async () => {
    const errors: unknown[] = [];
    let done = 0;
    const runtime = new Runtime(memorySource(files), {
      repair: false,
      trace: false,
      onServerError: (e) => errors.push(e),
      server: host({ vote: { limit: "30 per minute", action: () => `done ${++done}` } }),
    });
    const answer = await runtime.fetch(post("/_server/vote", ""), { visitor: "203.0.113.9" });
    expect(answer.status).toBe(500);
    expect(await answer.text()).toContain("Something went wrong.");
    expect(done).toBe(0);
    expect(errors).toEqual([
      {
        module: "vote",
        kind: "action",
        message:
          'server/vote exports limit = "30 per minute", which Spaka cannot read: write it as sends/time, such as "30/10m" or "200/1h", at most 1000 sends in at most 24 hours',
      },
    ]);
  });
});

describe("an action's limit (Q633)", () => {
  test("is read as sends/time, in minutes or hours, within what Spaka keeps", () => {
    expect(readLimit("30/10m")).toEqual({ sends: 30, windowMs: 600_000 });
    expect(readLimit(" 200 / 1h ")).toEqual({ sends: 200, windowMs: 3_600_000 });
    expect(readLimit("1000/24h")).toEqual({ sends: 1000, windowMs: 86_400_000 });
    for (const text of ["30", "30/10", "30/10s", "30/1d", "0/10m", "1001/1h", "5/25h", "5/0m", "thirty/10m", 30])
      expect(readLimit(text)).toBeUndefined();
  });

  test("a module that says none keeps five sends in ten minutes (Q532)", async () => {
    const modules = host({ book: { action: () => "" }, vote: { limit: "30/10m", action: () => "" }, show: {} });
    expect(await modules.limit("book")).toEqual(DEFAULT_ACTION_LIMIT);
    expect(DEFAULT_ACTION_LIMIT).toEqual({ sends: 5, windowMs: 600_000 });
    expect(await modules.limit("vote")).toEqual({ sends: 30, windowMs: 600_000 });
    await expect(modules.limit("show")).rejects.toThrow("server/show exports no action function");
  });
});

describe("a module's scheduled task (Q637, Q653, Q654)", () => {
  test("runs with a load's context, giving back plain data", async () => {
    const seen: string[] = [];
    const modules = host({
      remind: {
        schedule: "0 9 * * *",
        task: async ({ env, sql }) => {
          seen.push(typeof env, typeof sql.run);
          return { sent: 2, at: new Date("2026-01-15T08:00:00Z") };
        },
      },
    });
    expect(await modules.kinds("remind")).toEqual(["task"]);
    expect(await modules.task("remind")).toEqual({ sent: 2, at: "2026-01-15T08:00:00.000Z" });
    expect(seen).toEqual(["object", "function"]);
  });

  test("says when, in the site's zone unless it gives its own; what Spaka cannot read is its error", async () => {
    const task = () => undefined;
    const modules = host({
      remind: { schedule: " 0 9 * * mon-fri ", task },
      paris: { schedule: "0 9 * * *", timezone: "Europe/Paris", task },
      never: { task },
      someday: { schedule: "someday", task },
      mars: { schedule: "0 9 * * *", timezone: "Mars/Olympus_Mons", task },
      book: { action: () => "" },
    });
    expect(await modules.schedule("remind")).toEqual({ schedule: "0 9 * * mon-fri" });
    expect(await modules.schedule("paris")).toEqual({ schedule: "0 9 * * *", timezone: "Europe/Paris" });
    await expect(modules.schedule("never")).rejects.toThrow(
      'server/never exports a task but no schedule: add export const schedule = "0 9 * * *" (cron\'s five fields)',
    );
    await expect(modules.schedule("someday")).rejects.toThrow('server/someday exports schedule = "someday"');
    await expect(modules.schedule("mars")).rejects.toThrow("is not a time zone Spaka knows");
    await expect(modules.task("book")).rejects.toThrow("server/book exports no task function");
  });

  test("is never reached from the web: /_server/<name> has nothing to run", async () => {
    let ran = 0;
    const runtime = new Runtime(memorySource({ "pages/index.liquid": "<p>Hi</p>" }), {
      repair: false,
      trace: false,
      server: host({ remind: { schedule: "* * * * *", task: () => ran++ } }),
    });
    for (const method of ["GET", "POST"]) {
      const answer = await runtime.fetch(
        new Request("http://site/_server/remind", { method, ...(method === "POST" ? { body: "" } : {}) }),
        { visitor: "203.0.113.9" },
      );
      expect(answer.status).toBeGreaterThanOrEqual(400);
    }
    expect(ran).toBe(0);
  });
});

describe("the data API (Q513)", () => {
  test("a module reads records as templates do, and adds one to a collected datasource as a form would", async () => {
    const store = new MemoryStore();
    const runtime = new Runtime(
      memorySource({
        "data/lessons/_datasource.yaml": "fields:\n  - name: title\n    kind: text\n",
        "data/lessons/surf.md": "---\ntitle: Surf\n---\n",
        "data/bookings/_datasource.yaml":
          "collected: true\nfields:\n  - name: email\n    kind: email\n    required: true\n",
      }),
      { repair: false, trace: false, collected: store, now: () => new Date("2027-01-12T09:31:00Z") },
    );
    const data = runtime.dataApi();
    expect((await data.list("lessons")).map((r) => r.title)).toEqual(["Surf"]);
    expect(await data.add("bookings", { email: "nope" })).toEqual({ problems: ["Email is not valid."] });
    const added = await data.add("bookings", { email: "ana@example.com" });
    expect(added).toEqual({ id: expect.stringMatching(/^2027-01-12-0931-[0-9a-f]{4}$/) });
    expect(store.records.get("bookings")?.[0]?.fields).toEqual({ email: "ana@example.com" });
    expect(await data.add("lessons", { title: "x" })).toEqual({
      problems: ["There is no collected datasource named lessons."],
    });
  });
});
