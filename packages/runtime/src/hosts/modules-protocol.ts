// What the preview's server process and Spaka say to each other over Node's
// IPC channel (ADR 0014): JSON messages, requests and responses carried as
// plain data, their bodies in base64.
import type { ActionAnswer, ActionLimit, ModuleKind, TaskSchedule } from "../server.ts";

/** A request or a response as it crosses the channel. */
export type WireRequest = { url: string; method: string; headers: [string, string][]; body?: string };
export type WireResponse = { status: number; headers: [string, string][]; body: string };

/** What Spaka asks the process. */
export type HostCall =
  | { id: number; op: "kinds"; name: string }
  | { id: number; op: "limit"; name: string }
  | { id: number; op: "load"; name: string; args: Record<string, unknown> }
  | { id: number; op: "action"; name: string; fields: Record<string, string | string[]>; request: WireRequest }
  | { id: number; op: "route"; name: string; request: WireRequest }
  | { id: number; op: "task"; name: string }
  | { id: number; op: "schedule"; name: string }
  /** For template:test (Q690): the clock the modules see, an instant in ms, or null for the real time. */
  | { id: number; op: "clock"; at: number | null };

/**
 * An e-mail a server module sent in the preview (Q660): Spaka keeps it and
 * shows it in the Content tab, and none leaves. A plugin such as
 * @get-spaka/email gives it to globalThis[Symbol.for("spaka.outbox")].
 */
export type OutboxMail = {
  from?: string;
  to: string[];
  subject: string;
  text?: string;
  html?: string;
  replyTo?: string;
};

/** The largest e-mail kept, its text and HTML together. */
const MOST_MAIL = 256 * 1024;

/** An e-mail as a module gave it, read; undefined when it is not one. */
export function outboxMail(value: unknown): OutboxMail | undefined {
  if (!value || typeof value !== "object") return undefined;
  const mail = value as Record<string, unknown>;
  const line = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 500) : undefined);
  const to = (Array.isArray(mail.to) ? mail.to : [mail.to]).flatMap((v) => line(v) ?? []).slice(0, 50);
  const subject = line(mail.subject);
  const text = typeof mail.text === "string" ? mail.text : undefined;
  const html = typeof mail.html === "string" ? mail.html : undefined;
  if (!to.length || !subject || (!text && !html) || (text?.length ?? 0) + (html?.length ?? 0) > MOST_MAIL)
    return undefined;
  const from = line(mail.from);
  const replyTo = line(mail.replyTo);
  return {
    ...(from ? { from } : {}),
    to,
    subject,
    ...(text ? { text } : {}),
    ...(html ? { html } : {}),
    ...(replyTo ? { replyTo } : {}),
  };
}

/** What the process sends back: an answer, a call of its own to Spaka's data API, or what it says. */
export type HostMessage =
  | { type: "ready"; modules: string[] }
  | {
      type: "answer";
      id: number;
      value?: unknown;
      kinds?: ModuleKind[] | null;
      action?: ActionAnswer;
      limit?: ActionLimit;
      schedule?: TaskSchedule;
    }
  | { type: "answer"; id: number; response: WireResponse }
  | { type: "failed"; id: number; message: string }
  | {
      type: "data";
      id: number;
      call: "list" | "add" | "set";
      datasource: string;
      /** The record whose fields `set` changes. */
      record?: string;
      fields?: Record<string, unknown>;
    }
  | { type: "error"; source: string; message: string }
  | { type: "console"; level: "log" | "info" | "warn" | "error" | "debug"; text: string }
  | { type: "mail"; mail: OutboxMail };

/** Spaka's answer to a data call. */
export type DataAnswer = { type: "data"; id: number; value?: unknown; message?: string };

const toBase64 = (bytes: ArrayBuffer) => Buffer.from(bytes).toString("base64");

export async function wireRequest(request: Request): Promise<WireRequest> {
  const body = request.method === "GET" || request.method === "HEAD" ? undefined : await request.arrayBuffer();
  return {
    url: request.url,
    method: request.method,
    headers: [...request.headers],
    ...(body && body.byteLength > 0 ? { body: toBase64(body) } : {}),
  };
}

export function fromWireRequest(wire: WireRequest): Request {
  return new Request(wire.url, {
    method: wire.method,
    headers: wire.headers,
    ...(wire.body !== undefined ? { body: Buffer.from(wire.body, "base64") } : {}),
  });
}

export async function wireResponse(response: Response): Promise<WireResponse> {
  return { status: response.status, headers: [...response.headers], body: toBase64(await response.arrayBuffer()) };
}

export function fromWireResponse(wire: WireResponse): Response {
  const empty = wire.status === 204 || wire.status === 304 || (wire.status >= 100 && wire.status < 200);
  return new Response(empty ? null : Buffer.from(wire.body, "base64"), {
    status: wire.status,
    headers: wire.headers,
  });
}
