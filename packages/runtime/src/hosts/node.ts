// The Node export's server (Q176, Q186): the files of public/ served as they
// are, everything else answered by the runtime, the records kept in SQLite by
// node:sqlite in the data folder, and the site's server modules run from
// modules.mjs, their scheduled tasks at each minute they are due (Q637). A
// host, so Node's own modules are used here.
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import type { Runtime } from "../runtime.ts";
import { answerTasks, dueTasks, everyMinute, TASKS_PATH } from "../schedule.ts";
import { PACKAGES_BASE, PACKAGES_CACHE } from "../scripts.ts";
import { moduleHost, type PublishedServer, type ServerHost, type ServerModule, secretsEnv } from "../server.ts";
import { RECORDS_SCHEMA, SqlStore } from "../sql.ts";
import { applyMigrations, sqlApi } from "./modules.ts";
import type { BundledModules, PublishedSite } from "./site.ts";
import { siteRuntime } from "./site.ts";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".pdf": "application/pdf",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
};

/** A request's body, at most 1 MB: a form sends no files. */
async function body(req: IncomingMessage): Promise<Uint8Array<ArrayBuffer> | undefined> {
  if (req.method === "GET" || req.method === "HEAD") return undefined;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > 1_000_000) throw new Error("too large");
    chunks.push(chunk);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

/**
 * Who sent a request: the address it came from, or the one a reverse proxy
 * such as Caddy gives, when the request comes from this machine or when every
 * request is said to come through a proxy (SPAKA_PROXY, Q556).
 */
export function visitorAddress(
  remote: string | undefined,
  forwardedFor: string | undefined,
  proxied: boolean,
): string | undefined {
  const local = !remote || remote === "::1" || remote.startsWith("127.") || remote === "::ffff:127.0.0.1";
  const forwarded = (forwardedFor ?? "").split(",")[0]?.trim();
  return (local || proxied) && forwarded ? forwarded : remote;
}
const visitorOf = (req: IncomingMessage, proxied: boolean) =>
  visitorAddress(req.socket.remoteAddress, String(req.headers["x-forwarded-for"] ?? ""), proxied);

export type ServerOptions = {
  /** The export's folder: site.json and public/. */
  dir: string;
  /** Where data.sqlite is kept. */
  dataDir: string;
  managementToken?: string;
  /** Where the site's secrets are read, by the names site.json lists: the environment, .env included. */
  env?: Record<string, string | undefined>;
  /**
   * Every request comes through a reverse proxy, whose word on the visitor's
   * address is believed: the export's compose.yaml, where Caddy alone
   * reaches the server. Never for a server visitors reach themselves, who
   * could then give any address.
   */
  proxied?: boolean;
};

/**
 * The site's server modules (ADR 0014), from modules.mjs beside the server:
 * its migrations applied at start (Q515), its files written in data/files
 * beside data.sqlite (Q524), its secrets read from the environment (Q516).
 */
function modulesHost(
  published: PublishedServer,
  dir: string,
  dataDir: string,
  db: DatabaseSync,
  env: Record<string, string | undefined>,
  runtime: () => Runtime,
): ServerHost {
  const migrated = applyMigrations(db, published.migrations);
  if (migrated.error)
    console.error(`The migration ${migrated.error.name} failed and was not applied: ${migrated.error.message}`);
  const files = join(dataDir, "files");
  mkdirSync(files, { recursive: true });
  const bundled = import(pathToFileURL(join(dir, "modules.mjs")).href) as Promise<BundledModules>;
  return moduleHost({
    modules: Object.fromEntries(
      published.modules.map((name) => [
        name,
        async () => {
          const load = (await bundled).modules[name];
          if (!load) throw new Error(`modules.mjs has no module named ${name}: export the website again`);
          return (await load()) as ServerModule;
        },
      ]),
    ),
    context: () => ({
      env: secretsEnv(Object.fromEntries(published.secrets.map((name) => [name, env[name]]))),
      data: runtime().dataApi(),
      sql: sqlApi(db),
      files,
    }),
  });
}

export function siteServer({ dir, dataDir, managementToken, proxied = false, env = {} }: ServerOptions): Server {
  const site = JSON.parse(readFileSync(join(dir, "site.json"), "utf8")) as PublishedSite;
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, "data.sqlite"));
  db.exec(RECORDS_SCHEMA);
  const modules = site.server && modulesHost(site.server, dir, dataDir, db, env, () => runtime);
  const tasks = site.server?.tasks ?? [];
  const stopTasks =
    modules && tasks.length
      ? everyMinute((at) => {
          for (const name of dueTasks(tasks, at))
            modules
              .task(name)
              .catch((error) =>
                console.error(`server/${name} (task): ${error instanceof Error ? error.message : error}`),
              );
        })
      : undefined;
  const runtime: ReturnType<typeof siteRuntime> = siteRuntime(
    site,
    new SqlStore({
      all: async (sql, params) => db.prepare(sql).all(...(params as never[])) as Record<string, unknown>[],
      run: async (sql, params) => Number(db.prepare(sql).run(...(params as never[])).changes),
    }),
    managementToken,
    modules,
  );
  const publicDir = join(dir, "public");

  const file = (pathname: string): string | undefined => {
    let decoded: string;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      return undefined;
    }
    const abs = normalize(join(publicDir, decoded));
    if (!abs.startsWith(publicDir + sep)) return undefined;
    try {
      return statSync(abs).isFile() ? abs : undefined;
    } catch {
      return undefined;
    }
  };

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://site");
      const path = (req.method === "GET" || req.method === "HEAD") && file(url.pathname);
      if (path) {
        res.writeHead(200, {
          "content-type": TYPES[extname(path).toLowerCase()] ?? "application/octet-stream",
          "cache-control": url.pathname.startsWith(`${PACKAGES_BASE}/`)
            ? PACKAGES_CACHE
            : url.pathname.startsWith("/media/")
              ? "public, max-age=86400"
              : "public, max-age=300",
        });
        res.end(req.method === "HEAD" ? undefined : readFileSync(path));
        return;
      }
      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers))
        if (typeof value === "string") headers.set(name, value);
        else if (Array.isArray(value)) headers.set(name, value.join(", "));
      const data = await body(req);
      const visitor = visitorOf(req, proxied);
      const request = new Request(new URL(url.pathname + url.search, `http://${req.headers.host ?? "site"}`), {
        method: req.method ?? "GET",
        headers,
        ...(data ? { body: data } : {}),
      });
      // Its tasks run at once on request too, for whoever has a key (Q655).
      const response =
        url.pathname === TASKS_PATH
          ? await answerTasks(request, {
              tasks,
              run: (name) => modules!.task(name),
              keys: [env.SPAKA_TASKS_KEY, managementToken],
            })
          : await runtime.fetch(request, visitor ? { visitor } : {});
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      res.writeHead(error instanceof Error && error.message === "too large" ? 413 : 500, {
        "content-type": "text/plain; charset=utf-8",
      });
      res.end(error instanceof Error && error.message === "too large" ? "Too large" : "Server error");
    }
  });
  server.on("close", () => {
    stopTasks?.();
    db.close();
  });
  return server;
}
