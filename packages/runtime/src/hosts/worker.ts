// The Cloudflare export's Worker (Q175): pages, fragments, form submissions
// and the management API answered by the runtime, the records kept in D1.
// The files of public/ are served by Workers Static Assets before the Worker
// is woken; wrangler.jsonc sends /_data/ and /_spaka/ to it first. Its cron
// trigger wakes it for the server modules' scheduled tasks, which it runs
// when due in their zone (Q637); on Spaka's hosting, where a site's Worker
// has no trigger of its own, the dispatch Worker calls POST /_spaka/tasks
// with the site's tasks key instead (Q655).
import { answerTasks, dueTasks, TASKS_PATH } from "../schedule.ts";
import {
  type KeptLoad,
  moduleHost,
  type ServerHost,
  type ServerModule,
  type SharedCache,
  type SqlApi,
  secretsEnv,
} from "../server.ts";
import { SqlStore } from "../sql.ts";
import { type BundledModules, type PublishedSite, siteRuntime } from "./site.ts";

/** The few D1 calls the store needs. */
type D1 = {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      all(): Promise<{ results: Record<string, unknown>[] }>;
      first(): Promise<Record<string, unknown> | null>;
      run(): Promise<{ meta: { changes: number } }>;
    };
  };
};
/** The Worker's bindings: its D1, its management token, the hosting's tasks key (Q655) and the site's secrets (Q516). */
export type WorkerEnv = { DB: D1; SPAKA_TOKEN?: string; SPAKA_TASKS_KEY?: string } & Record<string, unknown>;

/** What a cron trigger gives the Worker: the minute it was due, and a way to keep working after. */
export type ScheduledEvent = { scheduledTime: number; cron?: string };
export type WorkerContext = { waitUntil(work: Promise<unknown>): void };

/** The part of the Cache API the loads' cache uses: caches.default, the data center's. */
type CacheApi = {
  match(key: string): Promise<Response | undefined>;
  put(key: string, response: Response): Promise<void>;
};

/**
 * A load's results kept in the data center's Cache API (Q742), shared by
 * every isolate of the website there, where the memory of one isolate is
 * often empty. Each key is a hash made with the website's own management
 * token, under its own address: another website of the same zone can
 * neither read nor replace it.
 */
export function cacheApiShared(cache: CacheApi, origin: () => string, secret: string): SharedCache {
  const address = async (key: string) => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${secret}\u0000${key}`));
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
    return `${origin()}/_spaka/loads/${hex}`;
  };
  return {
    async get(key) {
      const found = await cache.match(await address(key));
      return found ? ((await found.json()) as KeptLoad) : undefined;
    },
    async put(key, kept) {
      const seconds = Math.max(1, Math.ceil((kept.until - kept.from) / 1000));
      await cache.put(
        await address(key),
        new Response(JSON.stringify(kept), {
          headers: { "content-type": "application/json", "cache-control": `max-age=${seconds}` },
        }),
      );
    },
  };
}

/** caches.default where the Worker runs on Cloudflare; none elsewhere. */
const defaultCache = (): CacheApi | undefined => (globalThis as { caches?: { default?: CacheApi } }).caches?.default;

/** A value as D1 takes it: true as 1, a date as its ISO text, undefined as null. */
const input = (value: unknown) =>
  value === undefined
    ? null
    : typeof value === "boolean"
      ? value
        ? 1
        : 0
      : value instanceof Date
        ? value.toISOString()
        : value;

/** SQL on the site's D1, as modules call it (Q514). */
function d1Sql(db: D1): SqlApi {
  return {
    all: async (query, ...params) =>
      (
        await db
          .prepare(query)
          .bind(...params.map(input))
          .all()
      ).results,
    get: async (query, ...params) =>
      (await db
        .prepare(query)
        .bind(...params.map(input))
        .first()) ?? undefined,
    run: async (query, ...params) => ({
      changes: (
        await db
          .prepare(query)
          .bind(...params.map(input))
          .run()
      ).meta.changes,
    }),
  };
}

/**
 * The site's server modules (ADR 0014), bundled into modules.mjs: their tables
 * in D1, made by the migrations wrangler applies; no folder for files (Q524).
 */
function workerModules(
  site: PublishedSite,
  bundled: BundledModules,
  env: WorkerEnv,
  runtime: () => ReturnType<typeof siteRuntime>,
  origin: () => string,
): ServerHost | undefined {
  const published = site.server;
  if (!published) return undefined;
  const cache = defaultCache();
  return moduleHost({
    ...(cache && env.SPAKA_TOKEN ? { shared: cacheApiShared(cache, origin, env.SPAKA_TOKEN) } : {}),
    modules: Object.fromEntries(
      published.modules.map((name) => [
        name,
        async () => {
          const load = bundled.modules[name];
          if (!load) throw new Error(`modules.mjs has no module named ${name}: export the website again`);
          return (await load()) as ServerModule;
        },
      ]),
    ),
    context: () => ({
      env: secretsEnv(
        Object.fromEntries(
          published.secrets.map((name) => [name, typeof env[name] === "string" ? (env[name] as string) : undefined]),
        ),
      ),
      data: runtime().dataApi(),
      sql: d1Sql(env.DB),
    }),
  });
}

export function siteWorker(site: PublishedSite, bundled: BundledModules = { modules: {} }) {
  let runtime: ReturnType<typeof siteRuntime> | undefined;
  let modules: ServerHost | undefined;
  /** The website's address, from the request being answered: the loads' cache keys live under it. */
  let origin = "https://site.invalid";
  const ready = (env: WorkerEnv) => {
    if (runtime) return runtime;
    modules = workerModules(
      site,
      bundled,
      env,
      () => runtime!,
      () => origin,
    );
    runtime = siteRuntime(
      site,
      new SqlStore({
        all: async (sql, params) =>
          (
            await env.DB.prepare(sql)
              .bind(...params)
              .all()
          ).results,
        run: async (sql, params) =>
          (
            await env.DB.prepare(sql)
              .bind(...params)
              .run()
          ).meta.changes,
      }),
      env.SPAKA_TOKEN,
      modules,
    );
    return runtime;
  };
  const tasks = site.server?.tasks ?? [];
  const task = async (name: string) => {
    if (!modules) throw new Error("this site has no server modules");
    return modules.task(name);
  };
  return {
    async fetch(request: Request, env: WorkerEnv): Promise<Response> {
      const runtime = ready(env);
      const url = new URL(request.url);
      origin = url.origin;
      if (url.pathname === TASKS_PATH)
        return answerTasks(request, { tasks, run: task, keys: [env.SPAKA_TASKS_KEY, env.SPAKA_TOKEN] });
      const visitor = request.headers.get("cf-connecting-ip") ?? undefined;
      return runtime.fetch(request, visitor ? { visitor } : {});
    },
    /** The cron trigger (wrangler.jsonc's triggers.crons): the tasks due at its minute, in their zones. */
    async scheduled(event: ScheduledEvent, env: WorkerEnv, ctx: WorkerContext): Promise<void> {
      ready(env);
      for (const name of dueTasks(tasks, new Date(event.scheduledTime)))
        ctx.waitUntil(
          task(name).catch((error) =>
            console.error(`server/${name} (task): ${error instanceof Error ? error.message : error}`),
          ),
        );
    },
  };
}
