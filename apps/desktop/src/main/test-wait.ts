// How the tests wait, unit tests and whole-app checks alike (Q818). A wait's
// limit is there to end what is stuck, never to judge how fast a machine is:
// CI's runners run several times slower than a maker's computer, and at times
// stop altogether for seconds, sometimes a minute. So a test waits for what
// happens, not for a time, and its limit on CI is long: it is spent by a test
// that fails, not by one that passes.

const CI = !!process.env.CI;

/** The shortest a wait may be on CI. */
export const PATIENCE = 60_000;

/** A time limit, as long as a CI runner may need. */
export const slow = (ms: number): number => (CI ? Math.max(ms * 4, PATIENCE) : ms);

/** The most that one turn of a wait counts for: a machine stopped meanwhile is not a wait that lasts. */
const COUNTED = 1000;

/** How often a wait counts the time gone by, while a `read` is under way too. */
const COUNT_EVERY = 250;

/**
 * Waits until `read` gives a value that is not false, nor empty, and answers
 * it. A `read` that throws is one not ready yet; what it threw last is told
 * when the wait is given up, with what `hint` says of the state then. A `read`
 * that does not come back is given up with the wait.
 */
export async function until<T>(
  read: () => T | Promise<T>,
  timeout = 20_000,
  { every = 50, hint }: { every?: number; hint?: () => unknown } = {},
): Promise<NonNullable<T>> {
  const limit = slow(timeout);
  let waited = 0;
  let last = performance.now();
  const count = () => {
    const now = performance.now();
    waited += Math.min(now - last, COUNTED);
    last = now;
    return waited > limit;
  };
  const OVER = Symbol("over");
  let counting: ReturnType<typeof setInterval> | undefined;
  const over = new Promise<typeof OVER>((resolve) => {
    counting = setInterval(() => count() && resolve(OVER), COUNT_EVERY);
  });
  let thrown: unknown;
  let pending = false;
  try {
    for (;;) {
      try {
        const value = await Promise.race([Promise.resolve().then(read), over]);
        pending = value === OVER;
        if (pending) break;
        thrown = undefined;
        if (value) return value as NonNullable<T>;
      } catch (error) {
        thrown = error;
      }
      if (count()) break;
      await new Promise((r) => setTimeout(r, every));
      // Counted again before reading again: a reading begun is one that is waited for.
      if (count()) break;
    }
  } finally {
    clearInterval(counting);
  }
  // Asked of what may be stuck as well: it has five seconds to answer.
  let asking: ReturnType<typeof setTimeout> | undefined;
  const state = await Promise.race([
    Promise.resolve()
      .then(hint)
      .catch(() => undefined),
    new Promise<undefined>((r) => {
      asking = setTimeout(() => r(undefined), 5000);
    }),
  ]);
  clearTimeout(asking);
  throw new Error(
    [
      `timed out waiting for: ${read}`,
      pending ? "; its last reading did not come back" : "",
      state === undefined ? "" : `; ${state}`,
      thrown === undefined ? "" : `; last error: ${thrown instanceof Error ? thrown.message : thrown}`,
    ].join(""),
  );
}
