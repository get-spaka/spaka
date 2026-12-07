// The app's log (Q778): one line per step worth knowing after the fact, in
// logs/main.log of the app's data folder. A step that never ends then shows
// as the last line written: the preview's server process started but never
// ready, a tool of the agent begun but never answered. It holds no secret's
// value and no text of the maker's messages: names, durations and errors.
// Past 5 MB it starts again, the previous one kept as main.1.log.
import { appendFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { replaceFile } from "./replace-file";

const MAX_BYTES = 5 * 1024 * 1024;

let file: string | undefined;
let size = 0;

/** Starts writing the log in this folder. Until then, and in the unit tests, lines go nowhere. */
export function openLog(dir: string): string | undefined {
  try {
    mkdirSync(dir, { recursive: true });
    file = join(dir, "main.log");
    size = existsSync(file) ? statSync(file).size : 0;
    if (size > MAX_BYTES) rotate();
  } catch {
    // A log that cannot be written never stops the app.
    file = undefined;
  }
  return file;
}

/** The log's file, once open. */
export function logFile(): string | undefined {
  return file;
}

/** One line: when, the part of the app, what happened, and its details. */
export function log(area: string, message: string, details?: Record<string, unknown>): void {
  if (!file) return;
  const line = `${new Date().toISOString()} [${area}] ${message}${details ? ` ${safeJson(details)}` : ""}\n`;
  try {
    appendFileSync(file, line);
    size += Buffer.byteLength(line);
    if (size > MAX_BYTES) rotate();
  } catch {
    // A log that cannot be written never stops the app.
  }
}

/** An error's message, for a log line. */
export function errorText(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 2000);
}

function rotate() {
  if (!file) return;
  try {
    replaceFile(file, join(file, "..", "main.1.log"));
  } catch {}
  size = 0;
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value, (_key, v) => (typeof v === "string" && v.length > 2000 ? `${v.slice(0, 2000)}…` : v));
  } catch {
    return "{}";
  }
}
