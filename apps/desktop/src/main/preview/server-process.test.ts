import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { builtSandbox, linuxConfineForTests } from "../agent/sandbox-for-tests";
import { type Confine, windowsConfine } from "../agent/windows-sandbox";
import { slow } from "../test-wait";
import { ServerProcess, type ServerSaid } from "./server-process";

const here = dirname(fileURLToPath(import.meta.url));
// Spaka's Node: Electron run as Node, as the app runs it.
const electron = createRequire(import.meta.url)("electron") as string;
let hostFile = "";
let scratch = "";
const processes: ServerProcess[] = [];
// On Windows and Linux, every check runs the process under Spaka's sandbox, as the app does (ADR 0019, Q610; ADR 0025).
let confine: Confine | undefined;

beforeAll(async () => {
  scratch = mkdtempSync(join(tmpdir(), "spaka-server-"));
  hostFile = join(scratch, "hosts", "modules.mjs");
  await build({
    input: join(here, "../../../../../packages/runtime/src/hosts/modules-main.ts"),
    platform: "node",
    logLevel: "silent",
    output: { file: hostFile, format: "esm" },
  });
  if (process.platform === "win32") {
    const sandboxed = windowsConfine(builtSandbox(), homedir(), {
      read: [dirname(electron)],
    });
    await sandboxed.ready;
    confine = sandboxed;
  }
  if (process.platform === "linux") confine = linuxConfineForTests(scratch);
}, slow(120_000));

afterAll(() => {
  for (const p of processes) p.stop();
  // Windows keeps a folder while a process just stopped still has it open.
  rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

/** A site with these files, and its server process run by this Node. */
function site(files: Record<string, string>, options: { secrets?: Record<string, string>; timeoutMs?: number } = {}) {
  const mails: unknown[] = [];
  const root = mkdtempSync(join(scratch, "site-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  const said: ServerSaid[] = [];
  const added: unknown[] = [];
  const server = new ServerProcess({
    root,
    filesDir: join(root, "..", `${basename(root)}-files`),
    dbFile: join(root, "..", `${basename(root)}-db`, "data.sqlite"),
    hostFile,
    executable: electron,
    readable: [process.platform === "linux" ? dirname(electron) : electron.replace(/\/Contents\/MacOS\/[^/]+$/, "")],
    data: () => ({
      list: async (name) => [{ title: `a record of ${name}` }],
      add: async (name, fields) => {
        added.push({ name, fields });
        return { id: "2027-01-12-0931-abcd" };
      },
      set: async (name, id, fields) => {
        if (id === "nobody") throw new Error(`${name} has no record ${id}.`);
        added.push({ name, id, set: fields });
      },
    }),
    ...(options.secrets ? { secrets: () => options.secrets! } : {}),
    onSaid: (s) => said.push(s),
    onMail: (mail) => mails.push(mail),
    ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {}),
    ...(confine ? { confine } : {}),
  });
  processes.push(server);
  return { root, server, said, added, mails };
}

const form = (body: string) =>
  new Request("http://site/_server/book", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "hx-request": "true" },
    body,
  });

describe("the preview's server process (ADR 0014)", () => {
  test(
    "runs a TypeScript module's load, action and route, with a site that has none starting nothing",
    async () => {
      const none = site({ "pages/index.liquid": "<main></main>" });
      expect(none.server.modules()).toEqual({});
      expect(await none.server.kinds("weather")).toBeUndefined();
      await expect(none.server.load("weather", {})).rejects.toThrow("there is no server module named weather");

      const { server } = site({
        "server/weather.ts": `
        enum Sky { Clear = "clear", Rain = "rain" }
        class Reading { constructor(public city: string, public sky: Sky) {} }
        export const cache = "10m";
        let calls = 0;
        export function load(args: { city: string }) {
          calls++;
          return { ...new Reading(args.city, Sky.Clear), calls, at: new Date("2027-01-12T00:00:00Z") };
        }`,
        "server/book.ts": `
        export const answer = "booked";
        export async function action(fields: Record<string, string>, { data }) {
          if (!fields.name) return { problems: ["Your name is needed."] };
          return { name: fields.name, lessons: await data.list("lessons") };
        }
        export async function route(request: Request) {
          return Response.json({ method: request.method, body: await request.text() }, { status: 201 });
        }`,
        "server/vote.ts": `
        export const limit = "30/10m";
        export function action() { return "voted"; }`,
        "server/poll.ts": `
        export const limit = "lots";
        export function action() { return "polled"; }`,
      });
      expect(await server.kinds("weather")).toEqual(["load"]);
      // An action's limit per visitor, as its module says (Q633), five in ten minutes when it says none.
      expect(await server.limit("vote")).toEqual({ sends: 30, windowMs: 600_000 });
      expect(await server.limit("book")).toEqual({ sends: 5, windowMs: 600_000 });
      await expect(server.limit("poll")).rejects.toThrow('server/poll exports limit = "lots", which Spaka cannot read');
      expect(await server.kinds("book")).toEqual(["action", "route"]);
      expect(await server.load("weather", { city: "Lyon" })).toEqual({
        city: "Lyon",
        sky: "clear",
        calls: 1,
        at: "2027-01-12T00:00:00.000Z",
      });
      // Kept for ten minutes, by arguments (Q519).
      expect(await server.load("weather", { city: "Lyon" })).toMatchObject({ calls: 1 });
      expect(await server.load("weather", { city: "Nantes" })).toMatchObject({ calls: 2 });
      expect(await server.action("book", { name: "" }, form("name="))).toEqual({
        problems: ["Your name is needed."],
      });
      expect(await server.action("book", { name: "Ana" }, form("name=Ana"))).toEqual({
        value: { name: "Ana", lessons: [{ title: "a record of lessons" }] },
        answer: "booked",
      });
      const routed = await server.route(
        "book",
        new Request("http://site/_server/book/paid", { method: "POST", body: "{}" }),
      );
      expect(routed.status).toBe(201);
      expect(await routed.json()).toEqual({ method: "POST", body: "{}" });
    },
    slow(30_000),
  );

  test(
    "a module adds records and changes their fields through Spaka's data API (Q635, Q651)",
    async () => {
      const { server, added } = site({
        "server/cancel.ts": `
        export async function action(fields: Record<string, string>, { data }) {
          const { id } = await data.add("registrations", { name: fields.name, status: "waiting" });
          await data.set("registrations", id, { status: "cancelled", at: new Date("2027-01-12T09:00:00Z") });
          try {
            await data.set("registrations", "nobody", { status: "cancelled" });
          } catch (error) {
            return error.message;
          }
        }`,
      });
      expect(await server.action("cancel", { name: "Ana" }, form("name=Ana"))).toEqual({
        value: "registrations has no record nobody.",
      });
      expect(added).toEqual([
        { name: "registrations", fields: { name: "Ana", status: "waiting" } },
        {
          name: "registrations",
          id: "2027-01-12-0931-abcd",
          set: { status: "cancelled", at: "2027-01-12T09:00:00.000Z" },
        },
      ]);
    },
    slow(30_000),
  );

  test(
    "an e-mail a module gives Spaka's outbox is kept by Spaka, never sent (Q660)",
    async () => {
      const { server, mails } = site({
        "server/book.ts": `
        export async function action(fields: Record<string, string>) {
          const outbox = (globalThis as any)[Symbol.for("spaka.outbox")];
          const kept = outbox({ to: fields.email, subject: "Your fitting", html: "<p>Tuesday</p>", from: "hello@x.spaka.page" });
          const refused = outbox({ to: fields.email });
          return { kept, refused };
        }`,
      });
      const answer = await server.action("book", { email: "anne@example.com" }, form("email=anne%40example.com"));
      expect(answer).toMatchObject({ value: { kept: true, refused: false } });
      await expect
        .poll(() => mails)
        .toEqual([
          { from: "hello@x.spaka.page", to: ["anne@example.com"], subject: "Your fitting", html: "<p>Tuesday</p>" },
        ]);
    },
    slow(30_000),
  );

  test(
    "applies the migrations once, in order, for the modules' SQL on the site's database",
    async () => {
      const files = {
        "server/migrations/0001-places.sql": "CREATE TABLE places (lesson TEXT PRIMARY KEY, left INTEGER NOT NULL);",
        "server/migrations/0002-surf.sql": "INSERT INTO places VALUES ('surf', 3);",
        "server/places.js": `
        export async function load(args, { sql }) {
          return await sql.get("SELECT left FROM places WHERE lesson = ?", args.lesson);
        }
        export async function action(fields, { sql }) {
          const { changes } = await sql.run("UPDATE places SET left = left - 1 WHERE lesson = ? AND left > 0", fields.lesson);
          const records = await sql.all("SELECT COUNT(*) AS n FROM records");
          return { changes, records: records[0].n, migrations: (await sql.all("SELECT name FROM spaka_migrations")).map((r) => r.name) };
        }`,
      };
      const { server, root, said } = site(files);
      expect(await server.load("places", { lesson: "surf" })).toEqual({ left: 3 });
      expect(await server.action("places", { lesson: "surf" }, form("lesson=surf"))).toEqual({
        value: { changes: 1, records: 0, migrations: ["0001-places.sql", "0002-surf.sql"] },
      });
      // Started again, nothing is applied twice; a migration that fails is said, and the next is not applied.
      writeFileSync(join(root, "server/migrations/0003-broken.sql"), "CREATE TABLE nope (;");
      writeFileSync(join(root, "server/migrations/0004-after.sql"), "INSERT INTO places VALUES ('kite', 1);");
      server.restart();
      expect(await server.load("places", { lesson: "surf" })).toEqual({ left: 2 });
      expect(await server.load("places", { lesson: "kite" })).toBeUndefined();
      expect(said).toContainEqual(
        expect.objectContaining({
          kind: "error",
          source: "server/migrations/0003-broken.sql",
          message: expect.stringMatching(/^this migration failed and was not applied: /),
        }),
      );
    },
    slow(30_000),
  );

  test(
    "plays the seeds once on a new database, after the migrations, and again once it is reset (Q636, Q652)",
    async () => {
      const files = {
        "server/migrations/0001-places.sql": "CREATE TABLE places (lesson TEXT PRIMARY KEY, left INTEGER NOT NULL);",
        "server/seeds/0001-lessons.sql": "INSERT INTO places VALUES ('surf', 3), ('kite', 2);",
        "server/seeds/0002-more.sql": "INSERT INTO places VALUES ('sup', 5);",
        "server/places.js": `
        export async function load(args, { sql }) {
          return (await sql.all("SELECT lesson, left FROM places ORDER BY lesson")).map((r) => r.lesson + ":" + r.left);
        }
        export async function action(fields, { sql }) {
          await sql.run("UPDATE places SET left = left - 1 WHERE lesson = ?", fields.lesson);
          return "ok";
        }`,
      };
      const { server, root, said } = site(files);
      expect(await server.load("places", {})).toEqual(["kite:2", "sup:5", "surf:3"]);
      await server.action("places", { lesson: "surf" }, form("lesson=surf"));
      // Started again, the database is kept: the seeds are not played twice.
      server.restart();
      expect(await server.load("places", {})).toEqual(["kite:2", "sup:5", "surf:2"]);
      // Reset: made again, its examples back.
      expect(await server.resetDatabase()).toEqual([]);
      expect(await server.load("places", {})).toEqual(["kite:2", "sup:5", "surf:3"]);
      // A seed that fails is said, the reset answers with it, and the seeds after it are not played.
      writeFileSync(join(root, "server/seeds/0001-lessons.sql"), "INSERT INTO nowhere VALUES (1);");
      const errors = await server.resetDatabase();
      expect(errors).toEqual([
        expect.stringMatching(
          /^server\/seeds\/0001-lessons\.sql: this seed failed and was not played, nor the seeds after it: no such table: nowhere/,
        ),
      ]);
      expect(await server.load("places", {})).toEqual([]);
      expect(said).toContainEqual(expect.objectContaining({ kind: "error", source: "server/seeds/0001-lessons.sql" }));
      // A migration that fails holds the seeds back until it passes.
      writeFileSync(join(root, "server/seeds/0001-lessons.sql"), "INSERT INTO places VALUES ('surf', 3);");
      writeFileSync(
        join(root, "server/migrations/0001-places.sql"),
        "CREATE TABLE places (lesson TEXT PRIMARY KEY, left INTEGER NOT NULL,);",
      );
      expect(await server.resetDatabase()).toEqual([expect.stringMatching(/^server\/migrations\/0001-places\.sql: /)]);
      writeFileSync(join(root, "server/migrations/0001-places.sql"), files["server/migrations/0001-places.sql"]);
      server.restart();
      expect(await server.load("places", {})).toEqual(["sup:5", "surf:3"]);
    },
    slow(30_000),
  );

  test(
    "a process that never says it is ready is stopped, and the reset waiting for it told why",
    async () => {
      const files = {
        "server/migrations/0001-places.sql": "CREATE TABLE places (lesson TEXT PRIMARY KEY);",
        "server/places.js":
          'export async function load(args, { sql }) { return (await sql.all("SELECT * FROM places")).length; }',
      };
      const { server, root } = site(files);
      expect(await server.load("places", {})).toBe(0);
      // A short bound for the stuck start alone: a slow runner's ordinary start may take longer.
      const options = (server as unknown as { o: { startTimeoutMs?: number } }).o;
      options.startTimeoutMs = 1500;
      // A seed that never ends: the database it plays on is never ready.
      mkdirSync(join(root, "server/seeds"), { recursive: true });
      writeFileSync(
        join(root, "server/seeds/0001-forever.sql"),
        "WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n) SELECT count(*) FROM n;",
      );
      expect(await server.resetDatabase()).toEqual([
        expect.stringMatching(/^the server process did not start in 1\.5 s/),
      ]);
      options.startTimeoutMs = undefined;
      // The next page starts a process on the database made, its examples not played.
      expect(await server.load("places", {})).toBe(0);
      // The seed fixed, the next reset starts it.
      writeFileSync(join(root, "server/seeds/0001-forever.sql"), "INSERT INTO places VALUES ('surf');");
      expect(await server.resetDatabase()).toEqual([]);
      expect(await server.load("places", {})).toBe(1);
    },
    slow(30_000),
  );

  test(
    "runs a module's task now, says its schedule, and kept running reads them at once (Q637, Q653, Q654)",
    async () => {
      const { server, said } = site({
        "server/migrations/0001-places.sql": "CREATE TABLE places (lesson TEXT PRIMARY KEY, left INTEGER NOT NULL);",
        "server/sweep.ts": `
        export const schedule = "0 9 * * *";
        export const timezone = "Europe/Paris";
        export async function task({ sql }) {
          await sql.run("INSERT INTO places VALUES ('surf', 10)");
          console.log("swept");
          return { at: new Date(Date.UTC(2026, 0, 15)) };
        }`,
        "server/places.js": `export async function load(args, { sql }) { return (await sql.get("SELECT left FROM places")).left; }`,
        "server/someday.js": 'export const schedule = "someday"; export function task() {}',
      });
      // Started for its tasks: what it cannot read is said without a page asking.
      server.keepRunning();
      await expect
        .poll(() => said.find((s) => s.source === "server/someday")?.message, { timeout: slow(10_000) })
        .toMatch(/^server\/someday exports schedule = "someday", which Spaka cannot read/);
      expect(await server.schedule("sweep")).toEqual({ schedule: "0 9 * * *", timezone: "Europe/Paris" });
      expect(await server.task("sweep")).toEqual({ at: "2026-01-15T00:00:00.000Z" });
      expect(said).toContainEqual(expect.objectContaining({ kind: "console", message: "swept" }));
      expect(await server.load("places", {})).toBe(10);
      await expect(server.task("places")).rejects.toThrow("server/places exports no task function");
      await expect(server.task("nope")).rejects.toThrow("there is no server module named nope");
    },
    slow(30_000),
  );

  test(
    "reads the project and writes its own folder only, with the site's secrets for its whole environment",
    async () => {
      const secret = join(homedir(), `.spaka-server-test-${process.pid}`);
      writeFileSync(secret, "the maker's file");
      try {
        const { server, root } = site(
          {
            "server/probe.js": `
            import { readFileSync, writeFileSync } from "node:fs";
            import { join } from "node:path";
            const attempt = async (f) => { try { await f(); return "allowed"; } catch (e) { return e.code ?? e.message; } };
            export async function load(args, { files, env }) {
              return {
                project: await attempt(() => readFileSync(join(args.root, "pages/index.liquid"), "utf8")),
                home: await attempt(() => readFileSync(args.secret, "utf8")),
                writeProject: await attempt(() => writeFileSync(join(args.root, "pages/x.liquid"), "x")),
                writeFiles: await attempt(() => writeFileSync(join(files, "kept.txt"), "kept")),
                child: await attempt(async () => (await import("node:child_process")).execSync("echo hi")),
                env,
                missing: await attempt(() => env.MAILER_KEY),
                // Windows' basics set apart: those Spaka gives, and those Node's libuv adds to
                // every program it starts there, from Spaka's own (its required_vars).
                processEnv: Object.keys(process.env)
                  .filter(
                    (k) =>
                      !k.startsWith("__CF") &&
                      // The folder it starts in, which Linux's sandbox says.
                      k !== "PWD" &&
                      !/^(systemroot|windir|temp|tmp|homedrive|homepath|logonserver|path|systemdrive|userdomain|username|userprofile)$/i.test(
                        k,
                      ),
                  )
                  .sort(),
              };
            }`,
            "pages/index.liquid": "<main></main>",
          },
          { secrets: { PAYMENT_KEY: "sk_test_1" } },
        );
        // The project by its real path, as the process sees it (/var is /private/var on macOS).
        const seen = (await server.load("probe", { root: realpathSync(root), secret })) as Record<string, unknown>;
        expect(seen).toMatchObject({
          project: "allowed",
          home: "ERR_ACCESS_DENIED",
          writeProject: "ERR_ACCESS_DENIED",
          writeFiles: "allowed",
          child: "ERR_ACCESS_DENIED",
          env: { PAYMENT_KEY: "sk_test_1" },
          missing:
            "the secret MAILER_KEY is not set: the agent asks the maker for it with ask_secret, or the maker gives it in the website's settings",
          processEnv: ["ELECTRON_RUN_AS_NODE", "PAYMENT_KEY", "SPAKA_SECRET_NAMES"],
        });
        expect(readFileSync(join(root, "..", `${basename(root)}-files`, "kept.txt"), "utf8")).toBe("kept");
      } finally {
        rmSync(secret, { force: true });
      }
    },
    slow(30_000),
  );

  // Node's permissions follow a link placed in the project to outside it
  // (docs/spikes/packages.md); the operating system's confinement does not.
  test(
    "reads nothing outside the project through a link placed in it",
    async () => {
      const outside = mkdtempSync(join(homedir(), ".spaka-server-link-"));
      writeFileSync(join(outside, "secret.txt"), "the maker's file");
      try {
        const { server, root } = site({
          "server/link.js": `
            import { readFileSync } from "node:fs";
            import { join } from "node:path";
            export async function load(args) {
              try { return readFileSync(join(args.root, "linked", "secret.txt"), "utf8"); } catch (e) { return e.code ?? e.message; }
            }`,
        });
        // A junction on Windows, which needs no privilege; a link to a folder elsewhere.
        symlinkSync(outside, join(root, "linked"), process.platform === "win32" ? "junction" : "dir");
        const seen = await server.load("link", { root: realpathSync(root) });
        expect(seen).not.toBe("the maker's file");
        // On Linux what the link leads to is not there.
        expect(seen).toMatch(/^(EPERM|EACCES|ENOENT|ERR_ACCESS_DENIED)$/);
      } finally {
        rmSync(outside, { recursive: true, force: true });
      }
    },
    slow(30_000),
  );

  test(
    "says where a module failed, what it printed, and starts again after one that hangs or a crash",
    async () => {
      const { server, said } = site(
        {
          "server/broken.ts": `
          export function load() {
            console.log("asked for", { city: "Lyon" });
            console.error("about to fail");
            throw new Error("the service did not answer");
          }`,
          "server/stuck.js": "export function load() { for (;;) {} }",
          "server/fine.js": "let n = 0; export function load() { return ++n; }",
          "server/later.js": "export function load() { setTimeout(() => { throw new Error('late'); }); return 1; }",
        },
        { timeoutMs: 2000 },
      );
      await expect(server.load("broken", {})).rejects.toThrow(/^the service did not answer \(server\/broken\.ts:5\)$/);
      expect(said).toContainEqual(expect.objectContaining({ kind: "console", message: "asked for { city: 'Lyon' }" }));
      expect(said).toContainEqual(expect.objectContaining({ kind: "error", message: "about to fail" }));
      expect(await server.load("fine", {})).toBe(1);
      await expect(server.load("stuck", {})).rejects.toThrow("server/stuck did not answer within 2 s, and was stopped");
      // A new process: the module's count starts again.
      expect(await server.load("fine", {})).toBe(1);
      expect(await server.load("later", {})).toBe(1);
      await expect
        .poll(() => said.some((s) => s.kind === "error" && /^late \(server\/later\.js:1\)$/.test(s.message)))
        .toBe(true);
      expect(await server.load("fine", {})).toBe(2);
    },
    slow(30_000),
  );

  test(
    "stops by itself when Spaka is gone without stopping it, and keeps no processor busy",
    async () => {
      const root = mkdtempSync(join(scratch, "orphan-"));
      // A module that keeps the process alive and prints: once Spaka is gone, each print found the channel closed.
      mkdirSync(join(root, "server"));
      writeFileSync(
        join(root, "server/tick.js"),
        "setInterval(() => console.log('tick'), 5); export function load() { return 1; }",
      );
      const child = spawn(electron, [hostFile, root, join(root, "files"), join(root, "db", "data.sqlite")], {
        env: { ELECTRON_RUN_AS_NODE: "1" },
        stdio: ["ignore", "ignore", "ignore", "ipc"],
      });
      await new Promise<void>((resolve) => child.once("message", () => resolve()));
      child.send({ id: 1, op: "load", name: "tick", args: {} });
      await new Promise<void>((resolve) =>
        child.on("message", (m: { type: string; id?: number }) => m.id === 1 && resolve()),
      );
      const exited = new Promise<number | null>((resolve) => child.once("exit", resolve));
      // Spaka's end of the channel closed, as when it quits or is killed.
      child.disconnect();
      const code = await Promise.race([exited, new Promise((r) => setTimeout(() => r("still running"), 5000))]);
      if (code === "still running") child.kill();
      expect(code).toBe(0);
    },
    slow(30_000),
  );

  test(
    "a module changed while the database is reset: the process it starts waits for the removal, and the reset is whole (#127)",
    async () => {
      const { server, root } = site({
        "server/migrations/0001-places.sql": "CREATE TABLE places (lesson TEXT PRIMARY KEY, left INTEGER NOT NULL);",
        "server/seeds/0001-lessons.sql": "INSERT INTO places VALUES ('surf', 3);",
        "server/places.js": `
        export async function load(args, { sql }) {
          return (await sql.all("SELECT lesson, left FROM places")).map((r) => r.lesson + ":" + r.left);
        }
        export async function action(fields, { sql }) {
          await sql.run("UPDATE places SET left = left - 1");
          return "ok";
        }`,
      });
      await server.action("places", {}, form("a=1"));
      expect(await server.load("places", {})).toEqual(["surf:2"]);
      const reset = server.resetDatabase();
      // The agent writes a module meanwhile, and a page asks for its load at once: a process started then
      // would open the old database while it is removed, which Windows refuses (EBUSY).
      writeFileSync(join(root, "server/places.js"), readFileSync(join(root, "server/places.js"), "utf8").concat("\n"));
      expect(server.filesChanged()).toBe(true);
      const loaded = server.load("places", {});
      expect(await reset).toEqual([]);
      expect(await loaded).toEqual(["surf:3"]);
    },
    slow(30_000),
  );

  test(
    "a load that a restart cuts short is answered by the new process; an action is never made twice",
    async () => {
      const { root, server } = site({
        "server/slow.js":
          "export async function load() { await new Promise((r) => setTimeout(r, 20_000)); return 'old'; }",
        "server/count.js":
          "let n = 0; export async function action() { n++; await new Promise((r) => setTimeout(r, 20_000)); return n; }",
      });
      expect(await server.kinds("slow")).toEqual(["load"]);
      const loading = server.load("slow", {});
      const acting = server.action("count", {}, form("a=1")).catch((error: Error) => error);
      await new Promise((r) => setTimeout(r, 100));
      writeFileSync(join(root, "server/slow.js"), "export function load() { return 'new'; }");
      server.restart();
      expect(await loading).toBe("new");
      expect(String(await acting)).toMatch(/started again/);
    },
    slow(30_000),
  );

  test(
    "files told late, as the process already runs them, keep it and its kept loads; a file changed since stops it",
    async () => {
      const { root, server } = site({
        "server/weather.js": "export const cache = '10m'; let n = 0; export function load() { return ++n; }",
        "server/migrations/0001-places.sql": "CREATE TABLE places (lesson TEXT PRIMARY KEY);\n",
        "package.json": "{}",
      });
      expect(await server.load("weather", {})).toBe(1);
      // The watcher tells of the files the process was started with: it keeps running, its load kept.
      expect(server.filesChanged()).toBe(false);
      expect(await server.load("weather", {})).toBe(1);
      writeFileSync(join(root, "server/weather.js"), "export function load() { return 'changed'; }");
      expect(server.filesChanged()).toBe(true);
      expect(await server.load("weather", {})).toBe("changed");
      // A file added, or package.json written again, is a change too.
      writeFileSync(join(root, "server/migrations/0002-morning.sql"), "INSERT INTO places VALUES ('morning');\n");
      expect(server.filesChanged()).toBe(true);
      expect(await server.load("weather", {})).toBe("changed");
      expect(server.filesChanged()).toBe(false);
      rmSync(join(root, "package.json"));
      expect(server.filesChanged()).toBe(true);
    },
    slow(30_000),
  );
});
