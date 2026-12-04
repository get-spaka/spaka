// A site's server modules (ADR 0014, Q497, Q505, Q519): files of its own code
// in server/, each of which may export
//   load(args, context)    the data a page asks for with {% load name … %};
//   action(fields, context) what answers a form posted to /_server/<name>;
//   route(request, context) what answers another service's call there;
//   cache = "10m"          how long its load's results are kept, by arguments;
//   answer = "fragment"    the fragment an action's result is shown with;
//   limit = "30/10m"       how many times a visitor may send its action (Q633);
//   task(context), with schedule = "0 9 * * *" and maybe timezone: what it
//                          does on its own at set times (schedule.ts, Q637).
// The runtime reaches them through a ServerHost: in the preview a process of
// its own (Spaka's Node under its permissions), once published the server or
// the Worker itself, both through moduleHost below.

import { type PublishedTask, readSchedule, readTimezone, scheduleProblem, timezoneProblem } from "./schedule.ts";

/** The route prefix of server modules' actions and routes (Q188). */
export const SERVER_ROUTE = "/_server/";

/** A server module's name: its file's, server/<name>.ts or .js. */
export const MODULE_NAME = /^[a-z0-9][\w-]*$/i;

/** What one kind of export a module has. */
export type ModuleKind = "load" | "action" | "route" | "task";

/** The records of the site, read and added as a form adds them (Q513). */
export type DataApi = {
  /** A datasource's records, as templates see them. */
  list(datasource: string): Promise<Record<string, unknown>[]>;
  /** A record added to a collected datasource, read against its definition as a form is; its maker's fields may be given. */
  add(datasource: string, fields: Record<string, unknown>): Promise<{ id: string } | { problems: string[] }>;
  /**
   * A collected record's fields changed (Q635, Q651), maker's fields or what
   * the visitor wrote, read as a form's are: an error says why when it cannot
   * be done.
   */
  set(datasource: string, id: string, fields: Record<string, unknown>): Promise<void>;
};

/** SQL on the site's own database (Q514, Q518): SQLite, D1 on Cloudflare. */
export type SqlApi = {
  all(query: string, ...params: unknown[]): Promise<Record<string, unknown>[]>;
  get(query: string, ...params: unknown[]): Promise<Record<string, unknown> | undefined>;
  run(query: string, ...params: unknown[]): Promise<{ changes: number }>;
};

/** What a server module's functions are given. */
export type ServerContext = {
  /** The site's secrets (Q501), and nothing else of the machine's environment. */
  env: Record<string, string | undefined>;
  data: DataApi;
  sql: SqlApi;
  /** The one folder the module may write in, outside the project (Q524); none on Cloudflare. */
  files?: string;
  /** The request an action or a route answers. */
  request?: Request;
};

/** A server module, as imported. */
export type ServerModule = {
  load?: (args: Record<string, unknown>, context: ServerContext) => unknown;
  action?: (fields: Record<string, string | string[]>, context: ServerContext) => unknown;
  route?: (request: Request, context: ServerContext) => Response | Promise<Response>;
  task?: (context: ServerContext) => unknown;
  cache?: string;
  answer?: string;
  limit?: string;
  schedule?: string;
  timezone?: string;
};

/** What an action answered: its result and the fragment to show it with, or the problems found. */
export type ActionAnswer = { value: unknown; answer?: string } | { problems: string[] };

/** The files a module may be, by preference when two share a name. */
const MODULE_EXTENSIONS = [".ts", ".mts", ".js", ".mjs"];

/** The server modules among the names of server/'s files, by name: weather.ts is `weather`. */
export function modulesAmong(files: string[]): Record<string, string> {
  const found: Record<string, string> = {};
  for (const extension of MODULE_EXTENSIONS)
    for (const file of [...files].sort()) {
      if (!file.endsWith(extension) || file.endsWith(`.d${extension}`) || /\.test\.[mc]?[jt]s$/.test(file)) continue;
      const name = file.slice(0, -extension.length);
      if (MODULE_NAME.test(name) && !Object.hasOwn(found, name)) found[name] = file;
    }
  return found;
}

/** How the runtime reaches a site's server modules. */
export interface ServerHost {
  /** The kinds of export a module has; undefined when there is no such module. */
  kinds(name: string): Promise<ModuleKind[] | undefined>;
  /** A module's load, with the tag's arguments: its result, or an error thrown. */
  load(name: string, args: Record<string, unknown>): Promise<unknown>;
  /** A module's action, with what the form sent. */
  action(name: string, fields: Record<string, string | string[]>, request: Request): Promise<ActionAnswer>;
  /** A module's route. */
  route(name: string, request: Request): Promise<Response>;
  /** How many times a visitor may send a module's action (Q633); an error when its `limit` is unreadable. */
  limit(name: string): Promise<ActionLimit>;
  /** Runs a module's task now (Q637): what it returned, or an error thrown. */
  task(name: string): Promise<unknown>;
  /** When a module's task runs (Q653, Q654); an error when its schedule or zone cannot be read. */
  schedule(name: string): Promise<TaskSchedule>;
}

/** A task's schedule as its module gives it, and its own zone when it names one. */
export type TaskSchedule = { schedule: string; timezone?: string };

/** How many sends of an action a visitor may make in a window of time (Q532, Q633). */
export type ActionLimit = { sends: number; windowMs: number };

/** An action's limit when its module says none: 5 sends in 10 minutes, as a datasource's form (Q532). */
export const DEFAULT_ACTION_LIMIT: ActionLimit = { sends: 5, windowMs: 10 * 60 * 1000 };

/** The most an action's limit may allow: a visitor's sends are kept in memory for its window. */
export const MOST_SENDS = 1000;
export const LONGEST_WINDOW_MS = 24 * 3_600_000;

/**
 * An action's limit as its module writes it, sends/window: "30/10m", "200/1h"
 * (Q633). Undefined when it cannot be read, or allows more than Spaka keeps.
 */
export function readLimit(text: unknown): ActionLimit | undefined {
  if (typeof text !== "string") return undefined;
  const m = /^\s*(\d+)\s*\/\s*(\d+)\s*(m|h)\s*$/i.exec(text);
  if (!m) return undefined;
  const sends = Number(m[1]);
  const windowMs = Number(m[2]) * (m[3]!.toLowerCase() === "h" ? 3_600_000 : 60_000);
  if (sends < 1 || sends > MOST_SENDS || windowMs < 60_000 || windowMs > LONGEST_WINDOW_MS) return undefined;
  return { sends, windowMs };
}

/** What the agent reads when a module's limit cannot be read. */
export function limitProblem(name: string, text: unknown): string {
  return `server/${name} exports limit = ${JSON.stringify(text) ?? String(text)}, which Spaka cannot read: write it as sends/time, such as "30/10m" or "200/1h", at most ${MOST_SENDS} sends in at most 24 hours`;
}

/** A duration as a module writes it ("30s", "10m", "2h", "1d"), in milliseconds; undefined if unreadable. */
export function durationMs(text: unknown): number | undefined {
  if (typeof text !== "string") return undefined;
  const m = /^\s*(\d+(?:\.\d+)?)\s*(s|m|h|d)\s*$/i.exec(text);
  if (!m) return undefined;
  const unit = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[m[2]!.toLowerCase() as "s" | "m" | "h" | "d"];
  return Number(m[1]) * unit;
}

/** A value as it crosses to a page: plain data, the same in the preview's process and once published. */
export function plain(value: unknown): unknown {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value, (_key, v) => (typeof v === "bigint" ? Number(v) : v)) ?? "null");
}

const CACHE_LIMIT = 500;

/** A load's result, from the instant it was made until it expires: a clock set elsewhere (Q690) makes it stale. */
export type KeptLoad = { value: unknown; from: number; until: number };

/**
 * A cache the loads' results are also kept in, shared beyond one process:
 * on Cloudflare, the Cache API of the data center (Q742). Its failures are
 * let go: the load is then made again.
 */
export type SharedCache = {
  get(key: string): Promise<KeptLoad | undefined>;
  put(key: string, kept: KeptLoad): Promise<void>;
};

export type ModuleHostOptions = {
  /** The site's modules by name, imported when first asked for. */
  modules: Record<string, () => Promise<ServerModule>>;
  /** What each function is given; `request` is added for actions and routes. */
  context: () => ServerContext;
  now?: () => number;
  /** Where a load's result is kept after the process's memory (Q742). */
  shared?: SharedCache;
};

/**
 * Calls a site's modules, keeping a load's results for as long as its module
 * says (Q519), by arguments, on the clock the modules see (Q690). The same in
 * the preview's process, the Node server and the Worker.
 */
export function moduleHost({ modules, context, now = () => Date.now(), shared }: ModuleHostOptions): ServerHost {
  const imported = new Map<string, Promise<ServerModule>>();
  const cache = new Map<string, KeptLoad>();
  const keep = (key: string, kept: KeptLoad) => {
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
    cache.set(key, kept);
  };
  const fresh = (kept: KeptLoad | undefined, at: number): kept is KeptLoad =>
    !!kept && kept.from <= at && at < kept.until;
  const module = (name: string): Promise<ServerModule> | undefined => {
    if (!MODULE_NAME.test(name) || !Object.hasOwn(modules, name)) return undefined;
    let found = imported.get(name);
    if (!found) {
      found = modules[name]!();
      // A module that failed to load is imported again next time, once fixed.
      found.catch(() => imported.delete(name));
      imported.set(name, found);
    }
    return found;
  };
  const needed = async (name: string, kind: ModuleKind) => {
    const found = module(name);
    if (!found) throw new Error(`there is no server module named ${name} (server/${name}.ts or .js)`);
    const exports = await found;
    if (typeof exports[kind] !== "function") throw new Error(`server/${name} exports no ${kind} function`);
    return exports;
  };
  return {
    async kinds(name) {
      const found = module(name);
      if (!found) return undefined;
      const exports = await found;
      return (["load", "action", "route", "task"] as const).filter((k) => typeof exports[k] === "function");
    },
    async load(name, args) {
      const exports = await needed(name, "load");
      const lasts = durationMs(exports.cache);
      if (!lasts) return plain(await exports.load!(args, context()));
      const key = `${name}\u0000${JSON.stringify(args)}`;
      const at = now();
      const kept = cache.get(key);
      if (fresh(kept, at)) return kept.value;
      // Another process of the same website may have made it (Q742).
      const elsewhere = await shared?.get(key).catch(() => undefined);
      if (fresh(elsewhere, at)) {
        keep(key, elsewhere);
        return elsewhere.value;
      }
      const made = { value: plain(await exports.load!(args, context())), from: at, until: at + lasts };
      keep(key, made);
      await shared?.put(key, made).catch(() => undefined);
      return made.value;
    },
    async action(name, fields, request) {
      const exports = await needed(name, "action");
      const value = await exports.action!(fields, { ...context(), request });
      if (value && typeof value === "object" && Array.isArray((value as { problems?: unknown }).problems))
        return { problems: (value as { problems: unknown[] }).problems.map(String) };
      return { value: plain(value), ...(typeof exports.answer === "string" ? { answer: exports.answer } : {}) };
    },
    async limit(name) {
      const exports = await needed(name, "action");
      if (exports.limit === undefined) return DEFAULT_ACTION_LIMIT;
      const limit = readLimit(exports.limit);
      if (!limit) throw new Error(limitProblem(name, exports.limit));
      return limit;
    },
    async task(name) {
      const exports = await needed(name, "task");
      return plain(await exports.task!(context()));
    },
    async schedule(name) {
      const exports = await needed(name, "task");
      if (exports.schedule === undefined)
        throw new Error(
          `server/${name} exports a task but no schedule: add export const schedule = "0 9 * * *" (cron's five fields)`,
        );
      if (!readSchedule(exports.schedule)) throw new Error(scheduleProblem(name, exports.schedule));
      if (exports.timezone === undefined) return { schedule: String(exports.schedule).trim() };
      const timezone = readTimezone(exports.timezone);
      if (!timezone) throw new Error(timezoneProblem(name, exports.timezone));
      return { schedule: String(exports.schedule).trim(), timezone };
    },
    async route(name, request) {
      const exports = await needed(name, "route");
      const response = await exports.route!(request, { ...context(), request });
      if (!(response instanceof Response)) throw new Error(`server/${name}'s route returned no Response`);
      return response;
    },
  };
}

/** A secret's name, as modules read it: PAYMENT_KEY. */
const SECRET = /^[A-Z][A-Z0-9_]*$/;

/**
 * The `env` modules are given (Q501): the site's secrets, by name; reading one
 * that has no value is an error that says how to give it.
 */
export function secretsEnv(values: Record<string, string | undefined>): Record<string, string | undefined> {
  return new Proxy(
    { ...values },
    {
      get: (target, name) => {
        if (
          typeof name === "string" &&
          SECRET.test(name) &&
          (!Object.hasOwn(target, name) || target[name] === undefined || target[name] === "")
        )
          throw new Error(
            `the secret ${name} is not set: the agent asks the maker for it with ask_secret, or the maker gives it in the website's settings`,
          );
        return Reflect.get(target, name);
      },
    },
  );
}

/** What a published site knows of its server modules (site.json): their names, the secrets' names, the migrations. */
export type PublishedServer = {
  modules: string[];
  secrets: string[];
  migrations: { name: string; sql: string }[];
  /** Its scheduled tasks (Q637), each in its zone (Q654), and the UTC cron trigger that wakes a Worker for them. */
  tasks?: PublishedTask[];
  trigger?: string;
};

/**
 * At most so many requests per visitor and module in a window, as each
 * module says (Q532, Q633), kept in memory: the same in the preview, the Node
 * server and the Worker.
 */
export class VisitorLimiter {
  private readonly seen = new Map<string, number[]>();
  /** Counts a request; false when the visitor already sent the limit. */
  take(key: string, at: number, limit: ActionLimit = DEFAULT_ACTION_LIMIT): boolean {
    const recent = (this.seen.get(key) ?? []).filter((t) => t > at - limit.windowMs);
    if (recent.length >= limit.sends) {
      this.seen.set(key, recent);
      return false;
    }
    recent.push(at);
    this.seen.set(key, recent);
    if (this.seen.size > 10_000) this.seen.delete(this.seen.keys().next().value!);
    return true;
  }
}
