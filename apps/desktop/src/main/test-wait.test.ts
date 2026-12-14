import { afterEach, beforeEach, expect, test, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const waits = async (ci: string) => {
  vi.stubEnv("CI", ci);
  return import("./test-wait");
};

test("a wait answers what it waited for; what throws is not ready yet", async () => {
  const { until } = await waits("");
  let n = 0;
  const read = () => {
    if (++n < 3) throw new Error("not yet");
    return n === 3 ? "" : "ready";
  };
  expect(await until(read, 5000, { every: 1 })).toBe("ready");
  expect(n).toBe(4);
});

test("a wait given up says what it waited for, the state then and the last error", async () => {
  const { until } = await waits("");
  const stuck = () => {
    throw new Error("no such page");
  };
  await expect(until(stuck, 20, { every: 1, hint: () => "the preview shows /menu" })).rejects.toThrow(
    /no such page.*the preview shows \/menu; last error: no such page/s,
  );
});

test("a machine stopped for a minute does not use the wait up (Q818)", async () => {
  const { until } = await waits("");
  let clock = 0;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  let n = 0;
  const read = () => {
    n++;
    // Stopped three times while it waits, a minute each.
    if (n <= 3) clock += 60_000;
    return n > 5;
  };
  expect(await until(read, 10_000, { every: 1 })).toBe(true);
  // A wait that lasts is given up all the same.
  await expect(
    until(
      () => {
        clock += 900;
        return false;
      },
      10_000,
      { every: 1 },
    ),
  ).rejects.toThrow(/timed out/);
});

test("a reading that never comes back is given up with the wait", async () => {
  const { until } = await waits("");
  await expect(until(() => new Promise<boolean>(() => {}), 100)).rejects.toThrow(/did not come back/);
});

test("a wait given up between two readings does not say that one did not come back", async () => {
  const { until } = await waits("");
  for (let i = 0; i < 3; i++)
    await expect(until(() => false, 300, { every: 400 })).rejects.toThrow(/^timed out waiting for: \(\) => false$/);
});

test("on CI no limit is under a minute", async () => {
  const there = await waits("true");
  expect([there.slow(2000), there.slow(30_000)]).toEqual([60_000, 120_000]);
  vi.resetModules();
  const here = await waits("");
  expect(here.slow(2000)).toBe(2000);
});
