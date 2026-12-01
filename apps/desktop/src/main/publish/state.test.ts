import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { readPublishState, writePublishState } from "./state";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "spaka-publish-state-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

test("a website never published has no way and no folder", () => {
  expect(readPublishState(dir)).toEqual({ folders: {} });
});

test("export.json is read once, then replaced by publish.json", () => {
  writeFileSync(join(dir, "export.json"), JSON.stringify({ builder: "node", folders: { node: "/n" }, folder: "/s" }));
  const state = readPublishState(dir);
  expect(state).toEqual({ way: "node", folders: { static: "/s", node: "/n" } });
  const deployment = {
    place: { service: "folder", id: "/n" },
    at: "2026-11-30T10:00:00.000Z",
    manifest: "ab",
    way: "node",
  };
  writePublishState(dir, { ...state, deployment });
  expect(existsSync(join(dir, "export.json"))).toBe(false);
  expect(readPublishState(dir)).toEqual({ way: "node", folders: { static: "/s", node: "/n" }, deployment });
});

test("a file that cannot be read counts as none", () => {
  writeFileSync(join(dir, "publish.json"), "{ not json");
  expect(readPublishState(dir)).toEqual({ folders: {} });
});
