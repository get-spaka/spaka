import { afterEach, expect, test } from "vitest";
import { setClock } from "./clock.ts";

afterEach(() => setClock(null));

test("a clock set gives that instant, and time runs on from it (Q690)", async () => {
  const at = Date.parse("2026-12-11T18:20:00-05:00");
  const before = performance.now();
  setClock(at);
  const first = Date.now();
  expect(first - at).toBeGreaterThanOrEqual(0);
  // No more than the time that went by, however long the machine took.
  expect(first - at).toBeLessThanOrEqual(performance.now() - before + 5);
  expect(new Date().toISOString().slice(0, 16)).toBe("2026-12-11T23:20");
  await new Promise((done) => setTimeout(done, 20));
  expect(Date.now()).toBeGreaterThan(first);
});

test("every other use of Date is as it was", () => {
  setClock(Date.parse("2030-01-01T00:00:00Z"));
  expect(new Date(0).toISOString()).toBe("1970-01-01T00:00:00.000Z");
  expect(new Date(2026, 0, 2).getDate()).toBe(2);
  expect(Date.UTC(2026, 0, 1)).toBe(Date.parse("2026-01-01T00:00:00Z"));
  expect(new Date() instanceof Date).toBe(true);
  expect(typeof Date()).toBe("string");
  class Later extends Date {}
  expect(new Later() instanceof Later).toBe(true);
  expect(new Later().getUTCFullYear()).toBe(2030);
});

test("null gives the real time back", () => {
  setClock(Date.parse("2001-01-01T00:00:00Z"));
  setClock(null);
  // The real time, an hour given or taken: not 2001's, whatever the machine does between the two readings.
  expect(Math.abs(Date.now() - performance.timeOrigin - performance.now())).toBeLessThan(3_600_000);
});
