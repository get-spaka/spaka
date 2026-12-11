import { expect, test } from "vitest";
import { quotaTime } from "./quota";

// Q807: the hour the quota comes back, in the maker's time.
const at = (y: number, mo: number, d: number, h: number, mi: number) => new Date(y, mo - 1, d, h, mi).getTime();
const now = at(2026, 12, 11, 14, 0);

test("the same day: its hour", () => {
  expect(quotaTime(at(2026, 12, 11, 16, 46), now)).toBe("4:46 PM");
});

test("within a week: its day and hour", () => {
  expect(quotaTime(at(2026, 12, 12, 9, 5), now)).toBe("Saturday 9:05 AM");
});

test("past a week: its date and hour", () => {
  expect(quotaTime(at(2026, 12, 18, 16, 46), now)).toBe("Dec 18, 4:46 PM");
});

test("none when unknown or past", () => {
  expect(quotaTime(undefined, now)).toBeUndefined();
  expect(quotaTime(now - 1000, now)).toBeUndefined();
});
