import { describe, expect, test } from "vitest";
import { shardOf, systemOf, timesOf, weigh } from "./sequencer.ts";

// How the whole-app checks are split into CI's shards, by their measured times (Q704).
describe("the shards of the whole-app checks", () => {
  const known = { "a.e2e.ts": 100, "b.e2e.ts": 60, "c.e2e.ts": 50, "d.e2e.ts": 10, "e.e2e.ts": 10 };
  const files = Object.keys(known).map((name) => `/repo/e2e/${name}`);

  test("each file goes to exactly one shard, the longest first to the shard with the least time", () => {
    const shards = [1, 2].map((i) => shardOf(files, i, 2, known));
    expect(shards).toEqual([
      ["/repo/e2e/a.e2e.ts", "/repo/e2e/d.e2e.ts", "/repo/e2e/e.e2e.ts"],
      ["/repo/e2e/b.e2e.ts", "/repo/e2e/c.e2e.ts"],
    ]);
    expect(shards.flat().sort()).toEqual([...files].sort());
  });

  test("the split does not depend on the order the files are given in", () => {
    const reversed = [...files].reverse();
    for (const i of [1, 2, 3]) expect(shardOf(reversed, i, 3, known)).toEqual(shardOf(files, i, 3, known));
  });

  test("a file not measured yet weighs as the median file", () => {
    const weights = weigh([...files, "/repo/e2e/new.e2e.ts"], known);
    expect(weights.get("/repo/e2e/new.e2e.ts")).toBe(50);
    expect(weigh(["/repo/e2e/new.e2e.ts"], {}).get("/repo/e2e/new.e2e.ts")).toBe(1);
  });

  test("each system has its own times; a system not measured takes macOS's (Q752)", () => {
    const content = { seconds: { macos: { "a.e2e.ts": 100 }, windows: { "a.e2e.ts": 40 } } };
    expect(timesOf(content, systemOf("win32"))).toEqual({ "a.e2e.ts": 40 });
    expect(timesOf(content, systemOf("darwin"))).toEqual({ "a.e2e.ts": 100 });
    expect(timesOf(content, systemOf("linux"))).toEqual({ "a.e2e.ts": 100 });
    expect(timesOf({ seconds: { ...content.seconds, linux: { "a.e2e.ts": 20 } } }, systemOf("linux"))).toEqual({
      "a.e2e.ts": 20,
    });
    expect(timesOf({ seconds: { macos: { "a.e2e.ts": 100 } } }, "windows")).toEqual({ "a.e2e.ts": 100 });
    expect(timesOf({}, "windows")).toEqual({});
  });
});
