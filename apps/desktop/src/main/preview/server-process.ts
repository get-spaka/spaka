// The preview's server process (ADR 0014, Q496, Q510): one for each open site
// that has server modules, started at the first page or form that needs one.
// Spaka's Node (Electron run as Node) runs out/hosts/modules.mjs under Node's
// permissions, reading the project and writing only the site's folder and
// database in Spaka's data; inside Spaka's sandbox too, a profile on macOS, a
// restricted token on Windows, bubblewrap on Linux. Its environment holds the site's secrets alone. It answers over Node's
// IPC channel, and is started again once server/, package.json or the
// lockfile change. A site whose modules have scheduled tasks keeps it
// running while the site is open: the tasks run there at their time (Q637).
import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, readdirSync, realpathSync, statSync } from "node:fs";
import { rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import type { ActionAnswer, ActionLimit, DataApi, ModuleKind, ServerHost, TaskSchedule } from "@spaka/runtime";
import {
  type DataAnswer,
  fromWireResponse,
  type HostCall,
  type HostMessage,
  moduleFiles,
  type OutboxMail,
  wireRequest,
} from "@spaka/runtime/node";
import { confinedProfile, seatbeltAvailable } from "../agent/pi/shell";
import type { Confine } from "../agent/windows-sandbox";
import { log } from "../log";

/** Something the process said: an error, or what a module printed. */
export type ServerSaid = { kind: "error" | "console"; source: string; message: string; at: number };

export type ServerProcessOptions = {
  root: string;
  /** The folder modules may write in (Q524, Q528): `<userData>/server-files/<id>/`. */
  filesDir: string;
  /** The site's database in the preview: `<userData>/server-db/<id>/data.sqlite`. */
  dbFile: string;
  /** The process's script, modules.mjs. */
  hostFile: string;
  /** Spaka's data API on this site's records. */
  data: () => DataApi;
  /** The site's secrets (Q501), read at each start. */
  secrets?: () => Record<string, string>;
  /** An error, or a line a module printed, for the page's errors (look_at_preview). */
  onSaid?: (said: ServerSaid) => void;
  /** An e-mail a module sent, kept and never sent (Q660). */
  onMail?: (mail: OutboxMail) => void;
  executable?: string;
  /**
   * Whether the executable's Node turns a module's TypeScript into JavaScript (enums too), as Electron's does;
   * a Node of 26 or later only strips its types (`pnpm template:test` run by such a Node, Q666).
   */
  transformTypes?: boolean;
  /** Folders the sandbox lets Electron read besides the project: the app bundle. */
  readable?: string[];
  /** Checks: how many milliseconds a minute of the scheduled tasks lasts (Q705); unset, a real minute. */
  taskMinuteMs?: number;
  /** On Windows and Linux, Spaka's sandbox (ADR 0019, Q610; ADR 0025), which the process runs in. */
  confine?: Confine;
  platform?: NodeJS.Platform;
  /** How long a call may take before the process is stopped and started again. */
  timeoutMs?: number;
  /** How long a process may take to start (its migrations and seeds), 60 s unless said. */
  startTimeoutMs?: number;
};

type Waiting = { resolve: (message: HostMessage) => void; reject: (error: Error) => void; timer: NodeJS.Timeout };

const real = (path: string) => {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
};

/**
 * The files a server process runs, as they are on the disk: those of server/,
 * package.json and the lockfile, each by its size and the time it was written.
 */
export function serverFiles(root: string): string {
  let inServer: string[] = [];
  try {
    inServer = readdirSync(join(root, "server"), { recursive: true }).map(
      (path) => `server/${String(path).split("\\").join("/")}`,
    );
  } catch {
    // No server/ folder.
  }
  return [...inServer.sort(), "package.json", "pnpm-lock.yaml"]
    .flatMap((path) => {
      try {
        const stat = statSync(join(root, path), { bigint: true });
        return stat.isFile() ? [`${path} ${stat.size} ${stat.mtimeNs}`] : [];
      } catch {
        return [];
      }
    })
    .join("\n");
}

/** How long a process has to apply its migrations, play its seeds and say it is ready. */
const START_TIMEOUT_MS = 60_000;

/**
 * The few variables Windows needs for a program's network and files, besides the secrets.
 * Node's libuv adds a few more there, from Spaka's own (PATH, USERPROFILE and the like):
 * Node cannot start a program without them on Windows.
 */
const WINDOWS_BASICS = ["SystemRoot", "SYSTEMROOT", "windir", "TEMP", "TMP"];

export class ServerProcess implements ServerHost {
  private child: ChildProcess | undefined;
  private started: Promise<ChildProcess> | undefined;
  private next = 0;
  private readonly waiting = new Map<number, Waiting>();
  private stderr = "";
  private stopped = false;
  /** How many times the process was started again: a call that a restart cut short sees it change. */
  private restarts = 0;
  /** The clock a test set (Q690), given again to a process started after. */
  private clockAt: number | null = null;
  /** The errors said while the database is reset, for the one who reset it. */
  private listening: string[] | undefined;
  /** The database being removed (resetDatabase): a process starts once it is gone, never with it (#127). */
  private removing: Promise<void> | undefined;
  /** The server's files as they were when the process was started (serverFiles). */
  private startedWith: string | undefined;

  constructor(private readonly o: ServerProcessOptions) {}

  /** The secrets' values given to the process, kept out of the app's log. */
  private secretValues: string[] = [];

  /** A line of the app's log (Q778), naming the site by its folder; what the process printed has its secrets hidden. */
  private log(message: string, details?: Record<string, unknown>) {
    const hide = (v: unknown) =>
      typeof v === "string" ? this.secretValues.reduce((text, secret) => text.split(secret).join("•••"), v) : v;
    log("server", message, {
      site: basename(this.o.root),
      ...Object.fromEntries(Object.entries(details ?? {}).map(([k, v]) => [k, hide(v)])),
    });
  }

  /** The site's modules by name, as they are on the disk now. */
  modules(): Record<string, string> {
    return moduleFiles(join(this.o.root, "server"));
  }

  async kinds(name: string): Promise<ModuleKind[] | undefined> {
    if (!Object.hasOwn(this.modules(), name)) return undefined;
    const answer = await this.again(() => this.call({ op: "kinds", name }));
    return ("kinds" in answer && answer.kinds) || undefined;
  }

  async load(name: string, args: Record<string, unknown>): Promise<unknown> {
    this.known(name);
    const answer = await this.again(() => this.call({ op: "load", name, args }));
    return "value" in answer ? answer.value : undefined;
  }

  async action(name: string, fields: Record<string, string | string[]>, request: Request): Promise<ActionAnswer> {
    this.known(name);
    const answer = await this.call({ op: "action", name, fields, request: await wireRequest(request) });
    if (!("action" in answer) || !answer.action) throw new Error(`server/${name} gave no answer`);
    return answer.action;
  }

  async limit(name: string): Promise<ActionLimit> {
    this.known(name);
    const answer = await this.again(() => this.call({ op: "limit", name }));
    if (!("limit" in answer) || !answer.limit) throw new Error(`server/${name} gave no limit`);
    return answer.limit;
  }

  async route(name: string, request: Request): Promise<Response> {
    this.known(name);
    const answer = await this.call({ op: "route", name, request: await wireRequest(request) });
    if (!("response" in answer)) throw new Error(`server/${name} gave no response`);
    return fromWireResponse(answer.response);
  }

  /** Runs a module's task now (Q637), never twice: a restart that cuts it short says so. */
  async task(name: string): Promise<unknown> {
    this.known(name);
    const answer = await this.call({ op: "task", name });
    return "value" in answer ? answer.value : undefined;
  }

  /**
   * Sets the clock the modules see, for template:test (Q690): an instant in ms, null for the real time.
   * While it is set, their scheduled tasks run only when asked for.
   */
  async clock(at: number | null): Promise<void> {
    this.clockAt = at;
    await this.call({ op: "clock", at });
  }

  async schedule(name: string): Promise<TaskSchedule> {
    this.known(name);
    const answer = await this.again(() => this.call({ op: "schedule", name }));
    if (!("schedule" in answer) || !answer.schedule) throw new Error(`server/${name} gave no schedule`);
    return answer.schedule;
  }

  /**
   * Starts the process now rather than at the first page that needs it: its
   * modules' scheduled tasks run while it runs (Q637). What goes wrong is said
   * as a module's errors are.
   */
  keepRunning() {
    if (this.stopped) return;
    this.start().catch((error) => {
      if (!this.stopped) this.say("error", "server", error instanceof Error ? error.message : String(error));
    });
  }

  /**
   * server/, package.json or the lockfile changed on the disk: the process is
   * stopped, to start again with them, unless it was started with the files
   * as they are now. The file watcher can tell of a file late, after a page
   * already started the process with it: stopping it then would only drop
   * the loads it kept and cut its calls short. Answers whether it stopped.
   */
  filesChanged(): boolean {
    if (this.started && this.startedWith === serverFiles(this.o.root)) return false;
    this.log("files changed, process stopped");
    this.restart();
    return true;
  }

  /** Stops the process: the next call starts it again, with the modules as they are then. */
  restart() {
    this.restarts++;
    this.kill(new Error("the server modules changed, and their process was started again"));
  }

  private kill(why: Error) {
    const child = this.child;
    this.child = undefined;
    this.started = undefined;
    if (child) this.log("process killed", { pid: child.pid, why: why.message });
    child?.kill();
    this.fail(why);
  }

  /**
   * The preview's database made again (Q652): the process stopped, its
   * database removed, and started again, which applies the migrations then
   * plays the seeds (Q636). Answers with what went wrong meanwhile.
   */
  async resetDatabase(): Promise<string[]> {
    if (this.stopped) throw new Error("the site is closed");
    const child = this.child;
    const began = Date.now();
    this.log("reset: begun", { running: !!child });
    this.restart();
    const restarts = this.restarts;
    const said: string[] = [];
    this.listening = said;
    // The next process is this one, which starts once the database is gone: a
    // page of the preview asking meanwhile waits for it, rather than starting
    // a process that would open the old database again.
    const removed = (async () => {
      // Windows does not remove a file a process still holds open.
      if (child && child.exitCode === null && child.signalCode === null) {
        const ended = await new Promise<boolean>((resolve) => {
          const timer = setTimeout(() => resolve(false), 5000);
          child.once("exit", () => {
            clearTimeout(timer);
            resolve(true);
          });
        });
        this.log(ended ? "reset: old process ended" : "reset: old process still running after 5 s", {
          ms: Date.now() - began,
        });
      }
      // Under Spaka's sandbox on Windows, the process that ends is the launcher:
      // the node it started, which holds the database, is ended by its job a
      // moment later, so the removal is tried again while Windows says EPERM or
      // EBUSY, without holding the app's main process up meanwhile.
      for (const end of ["", "-wal", "-shm", "-journal"])
        await rm(`${this.o.dbFile}${end}`, { force: true, maxRetries: 25, retryDelay: 200 });
      this.log("reset: database removed", { ms: Date.now() - began });
    })();
    // A file of server/ changed meanwhile starts the process again, and a page
    // then starts another: it waits for the removal too (#127).
    const removing = removed.then(
      () => {},
      () => {},
    );
    this.removing = removing;
    const made = (async () => {
      try {
        await removed;
      } finally {
        if (this.removing === removing) this.removing = undefined;
      }
      if (this.stopped) throw new Error("the server process was stopped before it started");
      // Started again meanwhile: the database is gone all the same, and the
      // process started since, or the next one, makes it again.
      if (this.restarts !== restarts) return this.start();
      return this.spawn();
    })();
    this.started = made;
    made.catch(() => {
      if (this.started === made) this.started = undefined;
    });
    try {
      await made;
    } catch (error) {
      said.push(error instanceof Error ? error.message : String(error));
    } finally {
      this.listening = undefined;
    }
    this.log("reset: done", { ms: Date.now() - began, errors: said.length });
    return said;
  }

  /** Stops it for good, the site being closed. */
  stop() {
    this.stopped = true;
    this.restart();
  }

  /**
   * A call that reads only (kinds, limit, load), made once more when a restart cut it
   * short: the modules changed under it, as when the agent writes one and a
   * page is drawn at once. An action or a route is never made twice.
   */
  private async again<T>(make: () => Promise<T>): Promise<T> {
    const before = this.restarts;
    try {
      return await make();
    } catch (error) {
      if (this.stopped || this.restarts === before) throw error;
      return await make();
    }
  }

  private known(name: string) {
    if (!Object.hasOwn(this.modules(), name))
      throw new Error(`there is no server module named ${name} (server/${name}.ts or .js)`);
  }

  private async call(call: DistributiveOmit<HostCall, "id">): Promise<HostMessage> {
    const child = await this.start();
    const id = ++this.next;
    const timeoutMs = this.o.timeoutMs ?? 30_000;
    return new Promise<HostMessage>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        this.log("call timed out", { op: call.op, ...("name" in call ? { module: call.name } : {}), ms: timeoutMs });
        reject(
          new Error(
            `server/${"name" in call ? call.name : call.op} did not answer within ${timeoutMs / 1000} s, and was stopped`,
          ),
        );
        // A module stuck in a loop holds the whole process: it starts again, at the next call.
        if (this.child === child)
          this.kill(new Error(`server/${"name" in call ? call.name : call.op} was stuck, and its process was stopped`));
      }, timeoutMs);
      this.waiting.set(id, { resolve, reject, timer });
      child.send({ ...call, id } as HostCall);
    });
  }

  private start(): Promise<ChildProcess> {
    if (this.stopped) return Promise.reject(new Error("the site is closed"));
    if (!this.started) {
      this.started = this.spawn();
      this.started.catch(() => {
        this.started = undefined;
      });
    }
    return this.started;
  }

  private async spawn(): Promise<ChildProcess> {
    const restarts = this.restarts;
    await this.removing;
    if (this.stopped || this.restarts !== restarts) throw new Error("the server process was stopped before it started");
    // Before the process reads them: a file written meanwhile differs, and starts it again.
    this.startedWith = serverFiles(this.o.root);
    const platform = this.o.platform ?? process.platform;
    const executable = real(this.o.executable ?? process.execPath);
    mkdirSync(this.o.filesDir, { recursive: true });
    mkdirSync(dirname(this.o.dbFile), { recursive: true });
    const root = real(this.o.root);
    const files = real(this.o.filesDir);
    const db = real(dirname(this.o.dbFile));
    const hostDir = real(dirname(this.o.hostFile));
    const node = [
      "--permission",
      `--allow-fs-read=${root}`,
      `--allow-fs-read=${hostDir}`,
      `--allow-fs-read=${files}`,
      `--allow-fs-write=${files}`,
      `--allow-fs-read=${db}`,
      `--allow-fs-write=${db}`,
      ...(this.o.transformTypes === false ? [] : ["--experimental-transform-types"]),
      "--disable-warning=ExperimentalWarning",
      real(this.o.hostFile),
      root,
      files,
      join(db, "data.sqlite"),
    ];
    const [file, args] =
      seatbeltAvailable(platform) && platform === process.platform
        ? [
            "/usr/bin/sandbox-exec",
            [
              "-p",
              confinedProfile({
                readable: [root, hostDir, files, db, ...(this.o.readable ?? [])],
                writable: [files, db],
                executables: [executable],
              }),
              executable,
              ...node,
            ],
          ]
        : this.o.confine && platform !== "darwin"
          ? await this.confined(executable, node, {
              write: [files, db],
              read: [root, hostDir, ...(this.o.readable ?? [])],
              ipc: true,
            })
          : [executable, node];
    const secrets = this.o.secrets?.() ?? {};
    this.secretValues = Object.values(secrets).filter((v) => v.length >= 4);
    const env: NodeJS.ProcessEnv = {
      ...(platform === "win32"
        ? Object.fromEntries(WINDOWS_BASICS.filter((k) => process.env[k]).map((k) => [k, process.env[k]]))
        : {}),
      ...secrets,
      ELECTRON_RUN_AS_NODE: "1",
      SPAKA_SECRET_NAMES: JSON.stringify(Object.keys(secrets)),
      ...(this.clockAt !== null ? { SPAKA_CLOCK: String(this.clockAt) } : {}),
      ...(this.o.taskMinuteMs ? { SPAKA_TASK_MINUTE_MS: String(this.o.taskMinuteMs) } : {}),
    };
    this.stderr = "";
    const startMs = this.o.startTimeoutMs ?? START_TIMEOUT_MS;
    const spawnedAt = Date.now();
    const child = spawn(file, args, {
      cwd: root,
      env,
      stdio: ["ignore", "pipe", "pipe", "ipc"],
      windowsHide: true,
    });
    this.child = child;
    this.log("process started", { pid: child.pid, restarts });
    child.stdout?.on("data", (chunk: Buffer) => this.say("console", "server", chunk.toString("utf8").trimEnd()));
    child.stderr?.on("data", (chunk: Buffer) => {
      this.stderr = (this.stderr + chunk.toString("utf8")).slice(-4000);
    });
    return new Promise<ChildProcess>((resolve, reject) => {
      // A process that never says it is ready (its migrations or seeds stuck,
      // or the host itself) is stopped: a page or a reset waiting for it is
      // told why, rather than waiting forever.
      const startTimer = setTimeout(() => {
        const lines = this.stderr.trim().split(/\r?\n/).filter(Boolean).slice(-3).join(" ");
        this.log("process not ready in time", { pid: child.pid, ms: startMs, stderr: lines });
        reject(new Error(`the server process did not start in ${startMs / 1000} s${lines ? `: ${lines}` : ""}`));
        if (this.child === child) this.kill(new Error("the server process did not start"));
        else child.kill();
      }, startMs);
      child.once("exit", () => clearTimeout(startTimer));
      child.on("message", (message: HostMessage) => {
        if (message.type === "ready") {
          clearTimeout(startTimer);
          this.log("process ready", { pid: child.pid, ms: Date.now() - spawnedAt });
          resolve(child);
        } else this.received(message);
      });
      child.on("error", (error) => {
        clearTimeout(startTimer);
        reject(error);
        this.exited(child, error.message);
      });
      child.on("exit", (code, signal) => {
        // Node's own error line, as `Error: …` or `TypeError [CODE]: …`, else the last lines it printed.
        const lines = this.stderr.trim().split(/\r?\n/).filter(Boolean);
        const error = lines.find((l) => /^\w*Error\b.*:/.test(l.trim()));
        const why = error?.trim() ?? lines.slice(-3).join(" ");
        const message = `the server process stopped (${code ?? signal})${why ? `: ${why}` : ""}`;
        this.log("process exited", { pid: child.pid, code, signal, ms: Date.now() - spawnedAt, why });
        reject(new Error(message));
        this.exited(child, message);
      });
    });
  }

  /** The command under Windows' or Linux's sandbox, its folders granted; refused if the process was stopped meanwhile. */
  private async confined(...[file, args, needs]: Parameters<Confine>): Promise<[string, string[]]> {
    const restarts = this.restarts;
    const command = await this.o.confine!(file, args, needs);
    if (this.stopped || this.restarts !== restarts) throw new Error("the server process was stopped before it started");
    return command;
  }

  private received(message: HostMessage) {
    if (message.type === "error") return this.say("error", message.source, message.message);
    if (message.type === "console")
      return this.say(
        message.level === "error" || message.level === "warn" ? "error" : "console",
        "server",
        message.text,
      );
    if (message.type === "data") return void this.answerData(message);
    if (message.type === "mail") return void this.o.onMail?.(message.mail);
    if (message.type === "ready") return;
    const waiting = this.waiting.get(message.id);
    if (!waiting) return;
    this.waiting.delete(message.id);
    clearTimeout(waiting.timer);
    if (message.type === "failed") waiting.reject(new Error(message.message));
    else waiting.resolve(message);
  }

  private async answerData(message: Extract<HostMessage, { type: "data" }>) {
    const reply = (answer: DataAnswer) => this.child?.send(answer);
    try {
      const data = this.o.data();
      const value =
        message.call === "list"
          ? await data.list(message.datasource)
          : message.call === "set"
            ? await data.set(message.datasource, message.record ?? "", message.fields ?? {})
            : await data.add(message.datasource, message.fields ?? {});
      reply({ type: "data", id: message.id, value });
    } catch (error) {
      reply({ type: "data", id: message.id, message: error instanceof Error ? error.message : String(error) });
    }
  }

  private exited(child: ChildProcess, message: string) {
    if (this.child !== child) return;
    this.child = undefined;
    this.started = undefined;
    this.fail(new Error(message));
    if (!this.stopped) this.say("error", "server", message);
  }

  private fail(error: Error) {
    for (const [id, waiting] of this.waiting) {
      clearTimeout(waiting.timer);
      waiting.reject(error);
      this.waiting.delete(id);
    }
  }

  private say(kind: ServerSaid["kind"], source: string, message: string) {
    if (!message) return;
    if (kind === "error") this.listening?.push(`${source}: ${message}`);
    this.o.onSaid?.({ kind, source, message, at: Date.now() });
  }
}

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;
