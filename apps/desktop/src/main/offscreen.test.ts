import { EventEmitter } from "node:events";
import type { NativeImage, WebContents } from "electron";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { paintedFrame } from "./offscreen";

/** An offscreen window's contents: invalidate() paints at once, within the call, the frame painted last. */
function offscreen() {
  const contents = new EventEmitter() as EventEmitter & { invalidate: () => void; isDestroyed: () => boolean };
  let last = frame(0);
  const calls = { invalidate: 0 };
  contents.invalidate = () => {
    calls.invalidate++;
    contents.emit("paint", {}, {}, last);
  };
  contents.isDestroyed = () => false;
  /** The compositor paints a new frame. */
  const paints = (width: number) => {
    last = frame(width);
    contents.emit("paint", {}, {}, last);
  };
  return { contents: contents as unknown as WebContents, emitter: contents, calls, paints };
}

const frame = (width: number) => ({ getSize: () => ({ width, height: width }) }) as unknown as NativeImage;
const wide = (f: NativeImage) => f.getSize().width > 0;

describe("a frame of a window that is never shown", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("a frame that does not fit is asked for again a frame later, not from within the paint", async () => {
    const { contents, calls, paints } = offscreen();
    const taken = paintedFrame(contents, wide, "not drawn");
    // The frame painted last, given at once, does not fit: no call of invalidate within another.
    expect(calls.invalidate).toBe(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(calls.invalidate).toBeGreaterThan(1);
    expect(calls.invalidate).toBeLessThan(5);
    paints(800);
    expect((await taken).getSize().width).toBe(800);
  });

  test("given up after its time, it says so and leaves nothing listening or asking for frames", async () => {
    const { contents, emitter, calls } = offscreen();
    const taken = paintedFrame(contents, wide, "not drawn", 1000);
    const failed = expect(taken).rejects.toThrow("not drawn");
    await vi.advanceTimersByTimeAsync(1000);
    await failed;
    expect(emitter.listenerCount("paint")).toBe(0);
    const asked = calls.invalidate;
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls.invalidate).toBe(asked);
  });
});
