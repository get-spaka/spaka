// A plugin's setup (Q663): a module of the plugin's own, named by its
// `spaka.setup` field, that Spaka runs to read where the plugin stands and to
// act, such as setting up the domain a website's e-mails come from. Spaka
// runs it in a process of its own, its Node under Node's permissions, for
// one call: `state(ctx)`, or `act(action, ctx)` then `state(ctx)`. The context
// holds the plugin's secrets, those kept from the website's server too
// (Q662), its settings (Q664), the website's domain and host, what the
// plugin kept for this website, and on Spaka's hosting the DNS records under
// the website's name. What the module returns is read, bounded, and shown in
// the plugin's page of the website's settings.
import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { dirname } from "node:path";
import type { PluginRecord, PluginSetupState, PluginStateKind, PluginStateRow } from "../../shared/ipc";
import type { SetupCall, SetupMessage, SetupReply } from "./plugin-setup-protocol";

/** How long a call may take, network included. */
const CALL_TIMEOUT = 60_000;
const MOST_ROWS = 12;
const MOST_RECORDS = 20;
const KINDS: PluginStateKind[] = ["failed", "missing", "waiting", "ready"];
const RECORD_TYPES = ["TXT", "CNAME", "MX"] as const;

export type SetupRun = {
  /** Spaka's Node: Electron's own executable, run as Node. */
  executable?: string;
  /** out/hosts/plugin-setup.mjs. */
  hostFile: string;
  /** The setup module's absolute path, inside the plugin's package. */
  module: string;
  /** What the process may read besides its host: the website's node_modules, where the package and its own are. */
  readable: string[];
  call: "state" | "act";
  action?: string;
  secrets: Record<string, string>;
  settings: Record<string, string>;
  site: { domain?: string; host?: string };
  store: Record<string, unknown>;
  /** Keeps what the plugin keeps for this website. */
  saveStore: (store: Record<string, unknown>) => void;
  /** The DNS records under the website's name, on Spaka's hosting alone. */
  dns?: { set: (records: PluginRecord[]) => Promise<unknown>; get: () => Promise<PluginRecord[]> };
  /** A line the module printed. */
  onLine?: (text: string) => void;
  timeout?: number;
};

const real = (path: string) => {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
};
const text = (value: unknown, most: number) => (typeof value === "string" ? value.trim().slice(0, most) : "");

/** The records a plugin gave, those Spaka can read: TXT, CNAME and MX, their names in full. */
export function readRecords(value: unknown): PluginRecord[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MOST_RECORDS).flatMap((r) => {
    const record = (r ?? {}) as Record<string, unknown>;
    const type = typeof record.type === "string" ? record.type.toUpperCase() : "";
    const name = text(record.name, 253).toLowerCase().replace(/\.$/, "");
    const content = text(record.content, 4096);
    if (!(RECORD_TYPES as readonly string[]).includes(type) || !name || !content) return [];
    const priority =
      typeof record.priority === "number" && Number.isInteger(record.priority) ? record.priority : undefined;
    return [{ type: type as PluginRecord["type"], name, content, ...(priority !== undefined ? { priority } : {}) }];
  });
}

/** What a setup module's state() returned, as the plugin's page shows it. */
export function readSetupState(value: unknown, at = new Date()): PluginSetupState {
  const raw = (value ?? {}) as Record<string, unknown>;
  const kind = (v: unknown) => (KINDS.includes(v as PluginStateKind) ? (v as PluginStateKind) : undefined);
  const rows: PluginStateRow[] = (Array.isArray(raw.rows) ? raw.rows : []).slice(0, MOST_ROWS).flatMap((r) => {
    const row = (r ?? {}) as Record<string, unknown>;
    const label = text(row.label, 120);
    if (!label) return [];
    const detail = text(row.detail, 400);
    const state = kind(row.state);
    const action = (row.action ?? {}) as Record<string, unknown>;
    const id = text(action.id, 60);
    const actionLabel = text(action.label, 40);
    return [
      {
        label,
        ...(detail ? { detail } : {}),
        ...(state ? { state } : {}),
        ...(id && actionLabel ? { action: { id, label: actionLabel } } : {}),
      },
    ];
  });
  const records = readRecords(raw.records);
  // The plugin's own word, else the worst of its rows.
  const state = kind(raw.state) ?? KINDS.find((k) => rows.some((r) => r.state === k)) ?? "ready";
  return {
    state,
    rows,
    ...(records.length ? { records } : {}),
    ...(records.length && raw.recordsToCopy === true ? { recordsToCopy: true } : {}),
    at: at.toISOString(),
  };
}

/** Runs a plugin's setup module for one call, and reads what its state() returned. */
export function runSetup(run: SetupRun): Promise<PluginSetupState> {
  const executable = real(run.executable ?? process.execPath);
  const module = real(run.module);
  const host = real(run.hostFile);
  const args = [
    "--permission",
    `--allow-fs-read=${dirname(host)}`,
    ...run.readable.map((path) => `--allow-fs-read=${real(path)}`),
    "--disable-warning=ExperimentalWarning",
    host,
  ];
  const child = spawn(executable, args, {
    env: { ELECTRON_RUN_AS_NODE: "1", ...(process.env.SYSTEMROOT ? { SYSTEMROOT: process.env.SYSTEMROOT } : {}) },
    stdio: ["ignore", "ignore", "pipe", "ipc"],
    windowsHide: true,
  });
  let stderr = "";
  child.stderr?.on("data", (chunk: Buffer) => {
    stderr = (stderr + chunk.toString("utf8")).slice(-2000);
  });
  const reply = (message: SetupReply) => child.connected && child.send(message);
  return new Promise<PluginSetupState>((resolve, reject) => {
    let over = false;
    const end = (error?: Error, value?: unknown) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      child.kill();
      if (error) reject(error);
      else resolve(readSetupState(value));
    };
    const timer = setTimeout(
      () => end(new Error(`its setup took more than ${Math.round((run.timeout ?? CALL_TIMEOUT) / 1000)} seconds`)),
      run.timeout ?? CALL_TIMEOUT,
    );
    child.on("message", (message: SetupMessage) => {
      if (message.type === "ready") {
        const call: SetupCall = {
          type: "call",
          call: run.call,
          ...(run.action !== undefined ? { action: run.action } : {}),
          module,
          secrets: run.secrets,
          settings: run.settings,
          site: run.site,
          dns: !!run.dns,
          store: run.store,
        };
        child.send(call);
      } else if (message.type === "console") run.onLine?.(message.text);
      else if (message.type === "done") end(undefined, message.value);
      else if (message.type === "failed") end(new Error(message.message));
      else if (message.type === "ask") {
        const answered = async (): Promise<unknown> => {
          if (message.op === "store") {
            const store = message.value && typeof message.value === "object" ? message.value : {};
            run.saveStore(store as Record<string, unknown>);
            return true;
          }
          if (!run.dns) throw new Error("Spaka sets DNS records on its own hosting alone");
          if (message.op === "dns-get") return await run.dns.get();
          return await run.dns.set(readRecords(message.value));
        };
        answered().then(
          (value) => reply({ type: "answer", id: message.id, value }),
          (error) =>
            reply({ type: "answer", id: message.id, error: error instanceof Error ? error.message : String(error) }),
        );
      }
    });
    child.on("error", (error) => end(error));
    child.on("exit", (code, signal) => {
      const line = stderr
        .trim()
        .split(/\r?\n/)
        .find((l) => /^\w*Error\b.*:/.test(l.trim()));
      end(new Error(`its setup stopped (${code ?? signal})${line ? `: ${line.trim()}` : ""}`));
    });
  });
}
