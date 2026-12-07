import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { log, openLog } from "./log";

let dir: string | undefined;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

test("a line names the part of the app, what happened and its details; past 5 MB the log starts again (Q778)", () => {
  dir = mkdtempSync(join(tmpdir(), "log-"));
  const file = openLog(dir)!;
  log("server", "process ready", { site: "bunting", ms: 412 });
  expect(readFileSync(file, "utf8")).toMatch(/^\S+Z \[server\] process ready \{"site":"bunting","ms":412\}\n$/);
  const long = "x".repeat(1900);
  for (let i = 0; i < 3000; i++) log("agent", "tool called", { tool: "Read", long });
  expect(statSync(join(dir, "main.1.log")).size).toBeGreaterThan(5 * 1024 * 1024);
  expect(statSync(file).size).toBeLessThan(5 * 1024 * 1024);
});
