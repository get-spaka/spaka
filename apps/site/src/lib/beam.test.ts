import { expect, test } from "vitest";
import { MAX_TURN, turnToward } from "./beam";

const APEX = { x: 700, y: -128 };

test("a beam points straight down at a mouse right below it (Q613)", () => {
  expect(turnToward(APEX, { x: 700, y: 400 })).toBe(0);
});

test("a beam turns toward the side the mouse is on, as CSS's rotate turns it", () => {
  // Turning clockwise (positive) sends a beam falling down to the left.
  expect(turnToward(APEX, { x: 900, y: 400 })).toBeCloseTo(-20.7, 1);
  expect(turnToward(APEX, { x: 500, y: 400 })).toBeCloseTo(20.7, 1);
});

test("a beam turns no further than its limit, even toward a mouse level with its apex or above", () => {
  expect(turnToward(APEX, { x: 1400, y: 100 })).toBe(-MAX_TURN);
  expect(turnToward(APEX, { x: 0, y: -300 })).toBe(MAX_TURN);
  expect(turnToward(APEX, { x: 700, y: -300 })).toBe(0);
});
