// `pnpm template:test <folder>` (Q666-Q668): an app template's tests, the
// Vitest files of its tests/ folder, run in Node alone, in three places one
// after the other: Spaka's preview engine without its window, the Node export
// on a free port, the Cloudflare export under `wrangler dev` with a local D1.
// Each place starts from a new database, its migrations then its seeds; the
// tests reach it over HTTP through `@spaka/test` (test-site.ts), and run its
// tasks and read the preview's kept e-mails through a small server of this
// runner's, which only they know the key of. Nothing is sent: no e-mail
// service's key is given (Q667). A test can set the site's clock (Q690): the
// preview's server process is told, the Node export imports a clock before its
// server, and the Cloudflare export runs inside an entry that holds one.
// When a place's tests fail, the error lines its export's server said follow
// them: a module's, as the runtime logs it, and wrangler's (#137).
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { createServer as createNetServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { RECORDS_SCHEMA, type Runtime } from "@spaka/runtime";
import {
  applyMigrations,
  applySeeds,
  CLOCK_KEY,
  CLOCK_SOURCE,
  migrationsIn,
  type OutboxMail,
  seedsIn,
  setClock,
} from "@spaka/runtime/node";
import { PackageModules } from "../packages/modules";
import { settingValues } from "../packages/plugin-settings";
import { pnpmFolders, pnpmInProject } from "../packages/pnpm";
import { ensureRolldown } from "../packages/rolldown";
import { PreviewServer } from "../preview/server";
import { ServerProcess } from "../preview/server-process";
import { siteRuntime } from "../preview/site-runtime";
import { publishProject } from "../publish/publish";
import { folderService } from "../publish/services/folder";
import { projectFiles, readTemplateFolder, TESTS, type TemplateFiles } from "./reader";

export const PLACES = ["preview", "node", "cloudflare"] as const;
export type Place = (typeof PLACES)[number];

const TEST_FILE = /^tests\/(?:.+\/)?[^/]+\.test\.(?:ts|mts|js|mjs)$/;

/** An app template's test files, by path. */
export const testFiles = (files: TemplateFiles) => [...files.keys()].filter((path) => TEST_FILE.test(path));

/** Where this runs: Spaka's repository, its built hosts, and where Spaka's pnpm and Rolldown are kept. */
export type TestRunner = { root: string; hostsDir: string; dataDir: string };

/** A place started: its address, its tasks, and the e-mails it kept, in the preview alone. */
type Started = {
  url: string;
  task: (name: string) => Promise<void>;
  /** Sets the clock its modules, pages and tasks see (Q690): an instant in ms, null for the real time. */
  clock: (at: number | null) => Promise<void>;
  mails?: () => (OutboxMail & { at: string })[];
  /** The errors its server said, printed when a test fails (#137): a module's, and wrangler's. */
  errors?: () => string[];
  stop: () => Promise<void>;
};

const usage = "Usage: pnpm template:test <template folder> [--place preview,node,cloudflare]";

export async function testMain(args: string[], runner: TestRunner): Promise<number> {
  const target = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--place");
  const at = args.indexOf("--place");
  const placeArg = args.find((a) => a.startsWith("--place="))?.slice(8) ?? (at >= 0 ? (args[at + 1] ?? "") : undefined);
  const places = placeArg === undefined ? [...PLACES] : placeArg.split(",").filter(Boolean);
  if (
    !target ||
    !places.length ||
    !existsSync(join(resolve(target), "template.json")) ||
    places.some((p) => !isPlace(p))
  ) {
    console.error(usage);
    return 2;
  }
  const folder = resolve(target);
  const files = readTemplateFolder(folder);
  const tests = testFiles(files);
  if (!tests.length) {
    console.error(`✗ ${folder} has no tests: an app template's are Vitest files in tests/, *.test.ts (Q666).`);
    return 1;
  }
  const work = mkdtempSync(join(tmpdir(), "spaka-template-test-"));
  const project = join(work, "site");
  // The tests run from inside Spaka's repository, where Vitest and `@spaka/test` resolve.
  const copy = join(runner.root, "e2e/.runs/template-test", work.split(/[\\/]/).at(-1)!);
  const control = await controlServer();
  let preview: ReturnType<typeof startPreview> | undefined;
  const failed: string[] = [];
  try {
    await writeProject(files, project, runner);
    for (const path of [...files.keys()].filter((p) => p.startsWith(`${TESTS}/`))) {
      mkdirSync(dirname(join(copy, path)), { recursive: true });
      writeFileSync(join(copy, path), files.get(path)!);
    }
    // Spaka's preview engine, without its window: the exports read its server modules' loads and tasks through it.
    preview = startPreview(project, work, runner);
    for (const place of places as Place[]) {
      console.log(`\n── ${place} ──`);
      let started: Started | undefined;
      try {
        started =
          place === "preview"
            ? await previewPlace(preview)
            : await exportPlace(place, project, work, runner, preview.server);
        control.serve(started);
        const code = await vitest(copy, runner, { place, url: started.url, control: control.url, key: control.key });
        if (code !== 0) {
          failed.push(place);
          const errors = started.errors?.() ?? [];
          if (errors.length) console.log(`\nWhat the server said:\n${errors.map((line) => `  ${line}`).join("\n")}`);
        }
      } catch (error) {
        console.error(`✗ ${place}: ${error instanceof Error ? error.message : error}`);
        failed.push(place);
      } finally {
        control.serve(undefined);
        // The next place starts at the real time, as does this runner's own clock.
        setClock(null);
        await started?.stop();
      }
    }
  } catch (error) {
    console.error(`✗ ${error instanceof Error ? error.message : error}`);
    return 1;
  } finally {
    preview?.server?.stop();
    preview?.http.stop();
    await control.close();
    // On Windows the preview's server process, just stopped, may still hold its database here a moment:
    // the removal is tried again while Windows says EPERM or EBUSY.
    const again = { recursive: true, force: true, maxRetries: 25, retryDelay: 200 };
    rmSync(copy, again);
    rmSync(work, again);
  }
  if (failed.length) {
    console.error(`\n✗ ${failed.join(", ")}: the tests did not all pass.`);
    return 1;
  }
  console.log(`\n✓ The tests pass in ${places.join(", ")}.`);
  return 0;
}

const isPlace = (value: string): value is Place => (PLACES as readonly string[]).includes(value);

/** A template's files written as a website's folder, its packages installed with Spaka's pnpm. */
export async function writeProject(files: TemplateFiles, project: string, runner: TestRunner) {
  for (const [path, content] of projectFiles(files)) {
    mkdirSync(dirname(join(project, path)), { recursive: true });
    writeFileSync(join(project, path), content);
  }
  if (!existsSync(join(project, "package.json"))) return;
  console.log("Installing its packages with Spaka's pnpm…");
  const run = await pnpmInProject("install", [], {
    projectDir: project,
    folders: pnpmFolders(runner.dataDir),
    nodeBinDir: dirname(process.execPath),
  });
  if (!run.ok) throw new Error(run.report.errors.map((e) => e.message).join("; ") || `pnpm stopped (${run.code})`);
}

/** The preview's runtime and its server modules' process, a database of their own made with the migrations and seeds. */
export function startPreview(project: string, work: string, runner: TestRunner) {
  const kept: (OutboxMail & { at: string })[] = [];
  let runtime!: Runtime;
  const server = existsSync(join(project, "server"))
    ? new ServerProcess({
        root: project,
        filesDir: join(work, "preview-files"),
        dbFile: join(work, "preview-db", "data.sqlite"),
        hostFile: join(runner.hostsDir, "modules.mjs"),
        executable: process.execPath,
        transformTypes: process.allowedNodeEnvironmentFlags.has("--experimental-transform-types"),
        readable: [runner.hostsDir],
        data: () => runtime.dataApi(),
        // Its plugins' settings alone: no e-mail service's key, nothing leaves (Q667).
        secrets: () => settingValues(project),
        onSaid: (said) => console.log(`  [preview] ${said.source}: ${said.message}`),
        onMail: (mail) => kept.push({ ...mail, at: new Date().toISOString() }),
      })
    : undefined;
  runtime = siteRuntime(project, {
    server,
    hear: (said) => console.log(`  [preview] ${said.source}: ${said.message}`),
  }).runtime;
  const http = new PreviewServer(() => ({ root: project, runtime }));
  return { server, http, kept };
}

async function previewPlace(preview: ReturnType<typeof startPreview>): Promise<Started> {
  await preview.http.start();
  return {
    url: preview.http.origin,
    task: async (name) => {
      if (!preview.server) throw new Error("The site has no server modules.");
      await preview.server.task(name);
    },
    clock: async (at) => {
      // The preview's runtime runs here (its pages, its limits), its modules in their own process.
      setClock(at);
      await preview.server?.clock(at);
    },
    mails: () => preview.kept,
    stop: async () => {},
  };
}

/**
 * The Node or Cloudflare export, in a folder of its own, started on a free port
 * with a new database and its seeds; without them for a measure, as a real
 * publish has none.
 */
export async function exportPlace(
  place: "node" | "cloudflare",
  project: string,
  work: string,
  runner: TestRunner,
  host: ServerProcess | undefined,
  { withSeeds = true }: { withSeeds?: boolean } = {},
): Promise<Started> {
  const out = join(work, place);
  const modules = new PackageModules({
    cacheDir: join(runner.dataDir, "package-modules"),
    tools: () => ensureRolldown({ folders: pnpmFolders(runner.dataDir), nodeBinDir: dirname(process.execPath) }),
  });
  const token = randomBytes(24).toString("hex");
  await publishProject(project, {
    builder: place,
    service: folderService,
    place: { service: "folder", id: out },
    buildDir: join(work, `build-${place}`),
    name: "template-test",
    hostsDir: runner.hostsDir,
    managementToken: () => token,
    packageModules: (imports) =>
      modules
        .modules(project, imports)
        .then(
          (made) =>
            new Map([...made].map(([specifier, m]) => [specifier, "module" in m ? { code: m.module.code } : m])),
        ),
    bundleScripts: (entries) => modules.scripts(project, entries),
    server: {
      ...(host ? { host } : {}),
      bundle: (files, target) => modules.server(project, files, target),
      // Its plugins' settings alone: no e-mail service's key, nothing leaves (Q667).
      secrets: settingValues(project),
    },
  });
  const seeds = withSeeds ? seedsIn(join(project, "server", "seeds")) : [];
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  let child: ChildProcess;
  if (place === "node") {
    // The database made as the server makes it, then the seeds played, for the tests alone (Q668).
    const dataDir = join(out, "data");
    mkdirSync(dataDir, { recursive: true });
    const db = new DatabaseSync(join(dataDir, "data.sqlite"));
    try {
      db.exec(RECORDS_SCHEMA);
      const migrated = applyMigrations(db, migrationsIn(join(project, "server", "migrations")));
      if (migrated.error) throw new Error(`migration ${migrated.error.name}: ${migrated.error.message}`);
      const seeded = applySeeds(db, true, migrated, seeds);
      if (seeded.error) throw new Error(`seed ${seeded.error.name}: ${seeded.error.message}`);
    } finally {
      db.close();
    }
    // A clock imported before the server, set over the IPC channel (Q690).
    const clock = join(work, "node-clock.mjs");
    writeFileSync(
      clock,
      `${CLOCK_SOURCE}
process.on("message", (message) => {
  if (!message || message.spakaClock === undefined) return;
  globalThis[Symbol.for(${JSON.stringify(CLOCK_KEY)})](message.at);
  process.send?.({ spakaClock: message.spakaClock });
});
process.channel?.unref();
`,
    );
    child = spawn(process.execPath, ["--import", pathToFileURL(clock).href, "server.mjs"], {
      cwd: out,
      env: { ...bareEnv(), PORT: String(port), HOST: "127.0.0.1", SPAKA_DATA: dataDir },
      stdio: ["ignore", "pipe", "pipe", "ipc"],
    });
  } else {
    const wrangler = join(
      runner.root,
      "node_modules",
      ".bin",
      process.platform === "win32" ? "wrangler.cmd" : "wrangler",
    );
    const env = { ...bareEnv(), WRANGLER_SEND_METRICS: "false", CI: "1", NO_UPDATE_NOTIFIER: "1" };
    const run = (args: string[]) => {
      const done = spawnSync(wrangler, args, { cwd: out, env, encoding: "utf8", shell: process.platform === "win32" });
      if (done.status !== 0) throw new Error(`wrangler ${args.slice(0, 3).join(" ")}: ${done.stderr || done.stdout}`);
    };
    run(["d1", "migrations", "apply", "DB", "--local"]);
    if (seeds.length) {
      const file = join(work, "seeds.sql");
      writeFileSync(file, seeds.map((s) => s.sql).join("\n;\n"));
      run(["d1", "execute", "DB", "--local", `--file=${file}`, "--yes"]);
    }
    // The Worker inside an entry that holds a clock, set at /_spaka/test-clock with the management token (Q690).
    writeFileSync(join(out, "_spaka-test-clock.mjs"), CLOCK_SOURCE);
    writeFileSync(
      join(out, "_spaka-test.mjs"),
      `import "./_spaka-test-clock.mjs";
import worker from "./worker.mjs";

export default {
  ...worker,
  async fetch(request, env, ctx) {
    if (new URL(request.url).pathname !== "/_spaka/test-clock") return worker.fetch(request, env, ctx);
    if (request.method !== "POST" || !env.SPAKA_TOKEN || request.headers.get("authorization") !== \`Bearer \${env.SPAKA_TOKEN}\`)
      return new Response("{}", { status: 401 });
    const { at } = await request.json();
    globalThis[Symbol.for(${JSON.stringify(CLOCK_KEY)})](at);
    return new Response("{}", { headers: { "content-type": "application/json" } });
  },
};
`,
    );
    child = spawn(wrangler, ["dev", "_spaka-test.mjs", "--port", String(port), "--ip", "127.0.0.1"], {
      cwd: out,
      env,
      stdio: ["ignore", "pipe", "pipe"],
      shell: process.platform === "win32",
    });
  }
  const said: string[] = [];
  const errors: string[] = [];
  const hear = (chunk: Buffer) => {
    for (const line of String(chunk).split("\n")) {
      if (!line.trim()) continue;
      said.push(line);
      const plain = line.replace(ANSI, "").trim();
      if (SERVER_ERROR.test(plain)) errors.push(plain);
    }
    if (said.length > 200) said.splice(0, said.length - 200);
    if (errors.length > 50) errors.splice(0, errors.length - 50);
  };
  child.stdout?.on("data", hear);
  child.stderr?.on("data", hear);
  const stop = () => stopChild(child);
  try {
    await ready(url, child, place === "node" ? 20_000 : 90_000);
  } catch (error) {
    await stop();
    throw new Error(`${error instanceof Error ? error.message : error}\n${said.slice(-20).join("\n")}`);
  }
  const key = readVar(join(out, place === "node" ? ".env" : ".dev.vars"), "SPAKA_TOKEN") ?? token;
  return {
    url,
    errors: () => [...errors],
    task: async (name) => {
      const response = await fetch(`${url}/_spaka/tasks`, {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const answer = (await response.json()) as { error?: string; failed?: { message: string }[] };
      if (!response.ok) throw new Error(answer.error ?? `the tasks answered ${response.status}`);
      if (answer.failed?.length) throw new Error(answer.failed.map((f) => f.message).join("; "));
    },
    clock: async (at) => {
      if (place === "node") {
        const asked = ++clockCalls;
        await new Promise<void>((done, fail) => {
          const timer = setTimeout(() => fail(new Error("The Node export did not set its clock.")), 5_000);
          const heard = (message: { spakaClock?: number }) => {
            if (message?.spakaClock !== asked) return;
            clearTimeout(timer);
            child.off("message", heard);
            done();
          };
          child.on("message", heard);
          child.send({ spakaClock: asked, at });
        });
        return;
      }
      const response = await fetch(`${url}/_spaka/test-clock`, {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({ at }),
      });
      if (!response.ok) throw new Error(`The Cloudflare export did not set its clock (${response.status}).`);
    },
    stop,
  };
}

let clockCalls = 0;

// biome-ignore lint/suspicious/noControlCharactersInRegex: the terminal's colors, taken out
const ANSI = /\u001b\[[0-9;]*m/g;
/**
 * An export's error lines: a module's, as the runtime logs it (`server/<module> (<kind>): …`), and wrangler's,
 * marked ✘ [ERROR], or X [ERROR] on Windows.
 */
const SERVER_ERROR = /server\/[^\s]+ \([^)]+\): |^(✘|X) \[ERROR\]/;

/** The environment a started export gets: none of Spaka's, nor a key of the terminal's. */
function bareEnv(): NodeJS.ProcessEnv {
  const kept = ["PATH", "Path", "HOME", "USERPROFILE", "SYSTEMROOT", "SystemRoot", "TEMP", "TMP", "TMPDIR", "APPDATA"];
  return Object.fromEntries(kept.flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : [])));
}

function readVar(file: string, name: string): string | undefined {
  try {
    const line = readFileSync(file, "utf8")
      .split(/\r?\n/)
      .find((l) => l.startsWith(`${name}=`));
    return line?.slice(name.length + 1).replace(/^"(.*)"$/, "$1");
  } catch {
    return undefined;
  }
}

async function ready(url: string, child: ChildProcess, timeout: number) {
  const started = Date.now();
  for (;;) {
    if (child.exitCode !== null) throw new Error(`It stopped (${child.exitCode}).`);
    try {
      await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(2_000) });
      return;
    } catch {}
    if (Date.now() - started > timeout) throw new Error(`It did not answer at ${url} within ${timeout / 1000} s.`);
    await new Promise((r) => setTimeout(r, 250));
  }
}

function stopChild(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((done) => {
    child.once("exit", () => done());
    if (process.platform === "win32" && child.pid) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"]);
    else child.kill("SIGTERM");
    setTimeout(() => {
      child.kill("SIGKILL");
      done();
    }, 5_000).unref();
  });
}

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const probe = createNetServer();
    probe.once("error", fail);
    probe.listen(0, "127.0.0.1", () => {
      const port = (probe.address() as { port: number }).port;
      probe.close(() => done(port));
    });
  });
}

/** The runner's own small server, for the tests: a task run now, the clock set, and the preview's kept e-mails. */
async function controlServer() {
  const key = randomBytes(24).toString("hex");
  let place: Started | undefined;
  const server: Server = createServer(async (req, res) => {
    const answer = (status: number, json: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(json));
    };
    if (req.headers.authorization !== `Bearer ${key}`) return answer(401, { error: "Not one of these tests." });
    if (!place) return answer(503, { error: "No place is started." });
    try {
      if (req.method === "GET" && req.url === "/mails") {
        if (!place.mails) return answer(404, { error: "E-mails are read in Spaka's preview alone (Q667)." });
        return answer(200, place.mails());
      }
      if (req.method === "POST" && req.url === "/clock") {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const { at } = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as { at?: number | null };
        if (at !== null && (typeof at !== "number" || !Number.isFinite(at)))
          return answer(400, { error: "Which instant?" });
        await place.clock(at);
        return answer(200, {});
      }
      if (req.method === "POST" && req.url === "/task") {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const { name } = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as { name?: string };
        if (!name) return answer(400, { error: "Which task?" });
        try {
          await place.task(name);
          return answer(200, {});
        } catch (error) {
          return answer(200, { error: error instanceof Error ? error.message : String(error) });
        }
      }
      return answer(404, { error: "Nothing here." });
    } catch (error) {
      return answer(500, { error: error instanceof Error ? error.message : String(error) });
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as { port: number };
  return {
    url: `http://127.0.0.1:${port}`,
    key,
    serve: (started: Started | undefined) => {
      place = started;
    },
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
}

/** Vitest on the copied tests, told where the site is. */
function vitest(
  dir: string,
  runner: TestRunner,
  to: { place: Place; url: string; control: string; key: string },
): Promise<number> {
  const config = join(dir, "vitest.config.mjs");
  writeFileSync(
    config,
    `export default ${JSON.stringify({
      root: dir,
      cacheDir: join(dir, ".vite"),
      resolve: { alias: { "@spaka/test": join(runner.root, "apps/desktop/src/main/templates/test-site.ts") } },
      test: {
        include: ["tests/**/*.test.{ts,mts,js,mjs}"],
        // One after the other, on the same database (Q668).
        fileParallelism: false,
        testTimeout: 30_000,
        hookTimeout: 30_000,
      },
    })};\n`,
  );
  const bin = join(runner.root, "node_modules", ".bin", process.platform === "win32" ? "vitest.cmd" : "vitest");
  return new Promise((done) => {
    const child = spawn(bin, ["run", "--config", config], {
      cwd: dir,
      stdio: "inherit",
      shell: process.platform === "win32",
      env: {
        ...bareEnv(),
        SPAKA_TEST_PLACE: to.place,
        SPAKA_TEST_URL: to.url,
        SPAKA_TEST_CONTROL: to.control,
        SPAKA_TEST_KEY: to.key,
      },
    });
    child.on("exit", (code) => done(code ?? 1));
  });
}
