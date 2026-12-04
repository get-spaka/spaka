// The preview's server process (ADR 0014, Q496): Spaka's Node, under its
// permissions, runs a site's server modules and answers Spaka over Node's IPC
// channel (modules-protocol.ts). Bundled into out/hosts/modules.mjs.
//   modules.mjs <project> <files folder> <database>
// A database it makes gets the site's migrations, then its seeds (Q636).
// Its environment holds the site's secrets alone (Q501), and SPAKA_SECRET_NAMES
// says which they are; modules get them as `env`, and nothing else of it.
// The modules' scheduled tasks run at each minute they are due, in this
// computer's time zone unless a module names its own (Q637, Q654). The
// e-mails they send are kept by Spaka, never sent (Q660). For template:test,
// Spaka can set the clock they see (Q690): SPAKA_CLOCK when it starts, its
// `clock` call after; its tasks then run only when they are asked for. A
// check may shorten their minute (SPAKA_TASK_MINUTE_MS, Q705).
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { format } from "node:util";
import { setClock } from "../clock.ts";
import { declaresSchedule, dueTasks, everyMinute, type PublishedTask, systemTimezone } from "../schedule.ts";
import { type DataApi, moduleHost, type ServerModule, secretsEnv } from "../server.ts";
import { RECORDS_SCHEMA } from "../sql.ts";
import { applyMigrations, applySeeds, migrationsIn, moduleFiles, seedsIn, sqlApi } from "./modules.ts";
import {
  type DataAnswer,
  fromWireRequest,
  type HostCall,
  type HostMessage,
  outboxMail,
  wireResponse,
} from "./modules-protocol.ts";

const [root, filesDir, dbFile] = process.argv.slice(2) as [string, string, string];
/** Whether a test holds the clock (Q690): the tasks then wait to be asked for. */
let clockHeld = false;
let stopTasks: (() => void) | undefined;
const holdClock = (at: number | null) => {
  setClock(at);
  clockHeld = at !== null;
  if (clockHeld) stopTasks?.();
};
if (process.env.SPAKA_CLOCK) holdClock(Number(process.env.SPAKA_CLOCK));
/** Sends to Spaka, while it is there: a closed channel throws, which the handlers below would send again. */
const send = (message: HostMessage) => {
  if (process.connected) process.send?.(message);
};
// Spaka gone (closed, or killed before it could stop this process): nothing is left to answer.
process.on("disconnect", () => process.exit(0));

const secretNames = (() => {
  try {
    return JSON.parse(process.env.SPAKA_SECRET_NAMES ?? "[]") as string[];
  } catch {
    return [];
  }
})();
const secrets: Record<string, string | undefined> = Object.fromEntries(secretNames.map((n) => [n, process.env[n]]));
/** Where in the site's own files an error comes from: server/weather.ts:12. */
function located(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? (error.stack ?? "") : "";
  for (const match of stack.matchAll(/(?:file:\/\/)?(\/[^\s():]+|[A-Za-z]:[\\/][^\s():]+):(\d+):\d+/g)) {
    const path = decodeURIComponent(match[1]!).replace(/^\/([A-Za-z]:)/, "$1");
    const inProject = relative(root, path);
    if (!inProject.startsWith("..") && !inProject.includes(`node_modules${sep}`))
      return `${message} (${inProject.split(sep).join("/")}:${match[2]})`;
  }
  return message;
}

// What modules print reaches the agent with the page's errors.
for (const level of ["log", "info", "warn", "error", "debug"] as const)
  console[level] = (...args: unknown[]) => send({ type: "console", level, text: format(...args).slice(0, 4000) });
// An e-mail plugin gives the e-mails to Spaka here instead of sending them: true when it kept one.
(globalThis as Record<symbol, unknown>)[Symbol.for("spaka.outbox")] = (value: unknown) => {
  const mail = outboxMail(value);
  if (mail) send({ type: "mail", mail });
  return !!mail;
};
process.on("uncaughtException", (error) => send({ type: "error", source: "server", message: located(error) }));
process.on("unhandledRejection", (error) => send({ type: "error", source: "server", message: located(error) }));

mkdirSync(filesDir, { recursive: true });
mkdirSync(dirname(dbFile), { recursive: true });
const fresh = !existsSync(dbFile);
const db = new DatabaseSync(dbFile);
db.exec(RECORDS_SCHEMA);
const migrated = applyMigrations(db, migrationsIn(join(root, "server", "migrations")));
if (migrated.error)
  send({
    type: "error",
    source: `server/migrations/${migrated.error.name}`,
    message: `this migration failed and was not applied: ${migrated.error.message}`,
  });
const seeded = applySeeds(db, fresh, migrated, seedsIn(join(root, "server", "seeds")));
if (seeded.error)
  send({
    type: "error",
    source: `server/seeds/${seeded.error.name}`,
    message: `this seed failed and was not played, nor the seeds after it: ${seeded.error.message}`,
  });
const sql = sqlApi(db);

// The data API is Spaka's: its datasources and test records, validated as a form is.
let calls = 0;
const waiting = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
const ask = (call: "list" | "add" | "set", datasource: string, fields?: Record<string, unknown>, record?: string) =>
  new Promise<unknown>((resolve, reject) => {
    const id = ++calls;
    waiting.set(id, { resolve, reject });
    send({
      type: "data",
      id,
      call,
      datasource,
      ...(record !== undefined ? { record } : {}),
      // As it would cross to another service: plain data, dates as their ISO text.
      ...(fields ? { fields: JSON.parse(JSON.stringify(fields)) as Record<string, unknown> } : {}),
    });
  });
const data: DataApi = {
  list: (datasource) => ask("list", String(datasource)) as ReturnType<DataApi["list"]>,
  add: (datasource, fields) => ask("add", String(datasource), fields) as ReturnType<DataApi["add"]>,
  set: async (datasource, record, fields) => {
    await ask("set", String(datasource), fields, String(record));
  },
};

const files = moduleFiles(join(root, "server"));
const host = moduleHost({
  modules: Object.fromEntries(
    Object.entries(files).map(([name, file]) => [
      name,
      async () => (await import(pathToFileURL(file).href)) as ServerModule,
    ]),
  ),
  context: () => ({
    env: secretsEnv(secrets),
    data,
    sql,
    files: filesDir,
  }),
});

process.on("message", async (message: HostCall | DataAnswer) => {
  if ("type" in message) {
    const pending = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.message !== undefined) pending?.reject(new Error(message.message));
    else pending?.resolve(message.value);
    return;
  }
  const { id } = message;
  try {
    if (message.op === "clock") {
      holdClock(message.at);
      send({ type: "answer", id, value: null });
    } else if (message.op === "kinds") send({ type: "answer", id, kinds: (await host.kinds(message.name)) ?? null });
    else if (message.op === "limit") send({ type: "answer", id, limit: await host.limit(message.name) });
    else if (message.op === "task") send({ type: "answer", id, value: await host.task(message.name) });
    else if (message.op === "schedule") send({ type: "answer", id, schedule: await host.schedule(message.name) });
    else if (message.op === "load") send({ type: "answer", id, value: await host.load(message.name, message.args) });
    else if (message.op === "action")
      send({
        type: "answer",
        id,
        action: await host.action(message.name, message.fields, fromWireRequest(message.request)),
      });
    else
      send({
        type: "answer",
        id,
        response: await wireResponse(await host.route(message.name, fromWireRequest(message.request))),
      });
  } catch (error) {
    send({ type: "failed", id, message: located(error) });
  }
});

send({ type: "ready", modules: Object.keys(files) });

// The scheduled tasks: those of the modules that declare a schedule, read once started.
void (async () => {
  const tasks: PublishedTask[] = [];
  for (const [name, file] of Object.entries(files)) {
    try {
      if (!declaresSchedule(readFileSync(file, "utf8")) || !(await host.kinds(name))?.includes("task")) continue;
      const { schedule, timezone } = await host.schedule(name);
      tasks.push({ name, schedule, timezone: timezone ?? systemTimezone() });
    } catch (error) {
      send({ type: "error", source: `server/${name}`, message: located(error) });
    }
  }
  if (tasks.length && !clockHeld)
    stopTasks = everyMinute(
      (at) => {
        for (const name of dueTasks(tasks, at))
          host
            .task(name)
            .catch((error) =>
              send({ type: "error", source: `server/${name}`, message: `its task failed: ${located(error)}` }),
            );
      },
      undefined,
      Number(process.env.SPAKA_TASK_MINUTE_MS) || undefined,
    );
})();
