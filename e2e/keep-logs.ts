// A check that fails keeps its apps' logs in e2e/.runs/ (Q778), named after it.
import { beforeEach } from "vitest";
import { keepLogs } from "./app.ts";

beforeEach(({ task, onTestFailed }) => {
  onTestFailed(() => {
    const file = task.file?.name.replace(/^.*[\\/]/, "").replace(/\.e2e\.ts$/, "") ?? "check";
    keepLogs(
      `${file}-${task.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 60)
        .replace(/-$/, "")}`,
    );
  });
});
