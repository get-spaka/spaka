// Spike 6: a bare ACP client (JSON-RPC 2.0 over newline-delimited JSON on
// stdio), to look at Antigravity's ACP server before building an AcpSession.
import { spawn } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { createInterface } from "node:readline";

export function startAgent({ cmd, args = [], env = {}, cwd, log, onUpdate, onRequest }) {
  const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "pipe"] });
  const pending = new Map();
  let nextId = 1;
  const t0 = Date.now();
  const write = (msg) => {
    log?.(`→ ${JSON.stringify(msg).slice(0, 2000)}`);
    child.stdin.write(JSON.stringify(msg) + "\n");
  };
  createInterface({ input: child.stderr }).on("line", (l) => log?.(`[stderr] ${l}`));
  createInterface({ input: child.stdout }).on("line", async (line) => {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      log?.(`[non-json] ${line}`);
      return;
    }
    log?.(`← +${Date.now() - t0}ms ${line.slice(0, 4000)}`);
    if (msg.id !== undefined && (msg.result !== undefined || msg.error !== undefined) && !msg.method) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p?.reject(Object.assign(new Error(msg.error.message), { rpc: msg.error }));
      else p?.resolve(msg.result);
      return;
    }
    if (msg.method === "session/update") {
      onUpdate?.(msg.params, Date.now() - t0);
      return;
    }
    if (msg.method && msg.id !== undefined) {
      try {
        const result = await onRequest(msg.method, msg.params);
        write({ jsonrpc: "2.0", id: msg.id, result: result ?? null });
      } catch (e) {
        write({ jsonrpc: "2.0", id: msg.id, error: { code: e.code ?? -32603, message: String(e.message ?? e) } });
      }
      return;
    }
    if (msg.method) log?.(`[notification] ${msg.method}`);
  });
  const exited = new Promise((r) =>
    child.on("exit", (code, sig) => {
      log?.(`[exit] ${code} ${sig}`);
      for (const p of pending.values()) p.reject(new Error(`agent exited ${code} ${sig}`));
      r(code);
    }),
  );
  return {
    child,
    exited,
    request(method, params) {
      const id = nextId++;
      write({ jsonrpc: "2.0", id, method, params });
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    },
    notify(method, params) {
      write({ jsonrpc: "2.0", method, params });
    },
    close() {
      child.stdin.end();
      child.kill();
    },
  };
}

/** A client that answers the agent's requests the way Spaka would: files within `root`, permissions granted inside it. */
export function spakaLikeClient(root, record) {
  const inside = (p) => {
    const a = isAbsolute(p) ? p : join(root, p);
    return a.startsWith(root + "/") || a === root ? a : null;
  };
  return async (method, params) => {
    record?.({ method, params });
    if (method === "fs/read_text_file") {
      const p = inside(params.path);
      if (!p) throw Object.assign(new Error("outside the project"), { code: -32602 });
      try {
        return { content: readFileSync(p, "utf8") };
      } catch {
        throw Object.assign(new Error("Resource not found"), { code: -32002 });
      }
    }
    if (method === "fs/write_text_file") {
      const p = inside(params.path);
      if (!p) throw Object.assign(new Error("outside the project"), { code: -32602 });
      mkdirSync(dirname(p), { recursive: true });
      writeFileSync(p, params.content);
      return {};
    }
    if (method === "session/request_permission") {
      const opts = params.options ?? [];
      const allow = opts.find((o) => o.kind === "allow_always") ?? opts.find((o) => o.kind === "allow_once") ?? opts[0];
      return { outcome: { outcome: "selected", optionId: allow.optionId } };
    }
    throw Object.assign(new Error(`not handled: ${method}`), { code: -32601 });
  };
}

export const logTo = (file) => (line) => appendFileSync(file, `${new Date().toISOString()} ${line}\n`);
