// A check that fails keeps its apps' logs in e2e/.runs/ (Q778), named after
// its file, its describe blocks, its name and, run again on CI, its try:
// those still open when it fails, and those it closes once failed.
import type { RunnerTask } from "vitest";
import { afterEach, beforeEach } from "vitest";
import { checkStarted, keepLogs } from "./app.ts";

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function nameOf(task: RunnerTask): string {
  const names: string[] = [];
  // Up to the file, named after it apart.
  for (let t: RunnerTask | undefined = task; t && t.id !== task.file?.id; t = t.suite) names.unshift(t.name);
  const file = task.file?.name.replace(/^.*[\\/]/, "").replace(/\.e2e\.ts$/, "") ?? "check";
  // The second run of scripts/checks.ts keeps its logs beside the first one's.
  const tries = Number(process.env.SPAKA_CHECKS_TRY) > 1 ? `-try-${process.env.SPAKA_CHECKS_TRY}` : "";
  return `${file}-${slug(names.join(" ")).slice(0, 100)}${tries}`;
}

beforeEach(({ task, onTestFailed }) => {
  checkStarted({ name: nameOf(task), failed: () => task.result?.state === "fail" });
  onTestFailed(() => keepLogs(nameOf(task)));
});

afterEach(() => checkStarted(undefined));
