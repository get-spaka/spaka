// The process a plugin's setup module runs in (Q663): Spaka's Node, started
// for one call and stopped after it, under Node's permissions (it reads its
// plugin's package alone). It imports the module, gives it a context whose
// DNS and store ask Spaka over Node's IPC channel, and sends back what the
// call returned. Bundled into out/hosts/plugin-setup.mjs.
import { pathToFileURL } from "node:url";
import { format } from "node:util";
import type { SetupCall, SetupMessage, SetupReply } from "./plugin-setup-protocol";

const send = (message: SetupMessage) => process.send?.(message);
let next = 0;
const waiting = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
const ask = (op: "dns" | "dns-get" | "store", value?: unknown) =>
  new Promise<unknown>((resolve, reject) => {
    const id = ++next;
    waiting.set(id, { resolve, reject });
    send({ type: "ask", id, op, ...(value !== undefined ? { value } : {}) });
  });

// What the module prints goes to Spaka's log of the call, never to a terminal.
for (const level of ["log", "info", "warn", "error", "debug"] as const)
  console[level] = (...args: unknown[]) => send({ type: "console", text: format(...args).slice(0, 2000) });

async function run(call: SetupCall) {
  const module = (await import(pathToFileURL(call.module).href)) as {
    state?: (ctx: unknown) => unknown;
    act?: (action: string, ctx: unknown) => unknown;
  };
  let store = call.store;
  const ctx = {
    secrets: Object.freeze({ ...call.secrets }),
    settings: Object.freeze({ ...call.settings }),
    site: Object.freeze({ ...call.site }),
    store: {
      get: (key: string) => store[key],
      set: async (key: string, value: unknown) => {
        store = { ...store };
        if (value === undefined) delete store[key];
        else store[key] = value;
        await ask("store", store);
      },
    },
    ...(call.dns
      ? {
          dns: {
            set: (records: unknown) => ask("dns", records),
            get: () => ask("dns-get"),
          },
        }
      : {}),
  };
  if (call.call === "act") {
    if (typeof module.act !== "function") throw new Error("its setup module has no act() function");
    await module.act(call.action ?? "", ctx);
  }
  if (typeof module.state !== "function") throw new Error("its setup module has no state() function");
  return await module.state(ctx);
}

process.on("message", (message: SetupReply | SetupCall) => {
  if (message.type === "answer") {
    const asked = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.error !== undefined) asked?.reject(new Error(message.error));
    else asked?.resolve(message.value);
    return;
  }
  if (message.type !== "call") return;
  run(message).then(
    (value) => send({ type: "done", value: value ?? null }),
    (error) => send({ type: "failed", message: error instanceof Error ? error.message : String(error) }),
  );
});
send({ type: "ready" });
