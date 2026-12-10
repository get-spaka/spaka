// ACP's JSON-RPC 2.0 over newline-delimited JSON on an agent's
// standard input and output, written by hand as spike 4's notes allow: the
// requests Spaka sends, the agent's requests Spaka answers, its updates.
import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";

export type RpcError = Error & { code?: number; data?: unknown };

export type AcpConnection = {
  request<T = unknown>(method: string, params: unknown): Promise<T>;
  notify(method: string, params: unknown): void;
  /** Resolves with the exit code when the agent's process ends. */
  readonly exited: Promise<number | null>;
  close(): void;
};

export function connect(
  child: ChildProcessWithoutNullStreams,
  o: {
    onUpdate(params: unknown): void;
    onRequest(method: string, params: unknown): Promise<unknown>;
    log?: (line: string) => void;
  },
): AcpConnection {
  const pending = new Map<number, { resolve(v: unknown): void; reject(e: Error): void }>();
  let nextId = 1;
  const write = (msg: object) => {
    if (child.stdin.writable) child.stdin.write(`${JSON.stringify(msg)}\n`);
  };
  createInterface({ input: child.stderr }).on("line", (l) => o.log?.(`[agy] ${l}`));
  createInterface({ input: child.stdout }).on("line", (line) => {
    // biome-ignore lint/suspicious/noExplicitAny: JSON-RPC from the agent, read defensively
    let msg: any;
    try {
      msg = JSON.parse(line);
    } catch {
      return o.log?.(`[agy stdout] ${line}`);
    }
    if (msg.id !== undefined && !msg.method) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (!p) return;
      if (msg.error)
        p.reject(Object.assign(new Error(msg.error.message), { code: msg.error.code, data: msg.error.data }));
      else p.resolve(msg.result);
      return;
    }
    if (msg.method === "session/update") return o.onUpdate(msg.params);
    if (msg.method && msg.id !== undefined) {
      o.onRequest(msg.method, msg.params).then(
        (result) => write({ jsonrpc: "2.0", id: msg.id, result: result ?? null }),
        (e: RpcError) =>
          write({ jsonrpc: "2.0", id: msg.id, error: { code: e.code ?? -32603, message: String(e.message) } }),
      );
    }
  });
  let ended = false;
  const exited = new Promise<number | null>((resolve) => {
    const end = (code: number | null, why: string, exited = false) => {
      if (ended) return;
      ended = true;
      for (const p of pending.values()) p.reject(Object.assign(new Error(why), { exited }));
      pending.clear();
      resolve(code);
    };
    child.on("exit", (code) => end(code, `Antigravity stopped (${code}).`, true));
    // A program that cannot start (ENOENT) gives "error" and never "exit".
    child.on("error", (e) => {
      o.log?.(`[agy] ${e.message}`);
      end(null, `Antigravity could not start: ${e.message}`);
    });
  });
  // Writing to a process that just ended (EPIPE) must not take the app down.
  child.stdin.on("error", (e) => o.log?.(`[agy stdin] ${e.message}`));
  return {
    request<T>(method: string, params: unknown) {
      if (ended) return Promise.reject(Object.assign(new Error("Antigravity stopped."), { exited: true }));
      const id = nextId++;
      const answer = new Promise<T>((resolve, reject) =>
        pending.set(id, { resolve: resolve as (v: unknown) => void, reject }),
      );
      write({ jsonrpc: "2.0", id, method, params });
      return answer;
    },
    notify(method, params) {
      write({ jsonrpc: "2.0", method, params });
    },
    exited,
    close() {
      child.stdin.end();
      child.kill();
    },
  };
}

export function rpcError(code: number, message: string): RpcError {
  return Object.assign(new Error(message), { code });
}
