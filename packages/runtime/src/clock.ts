// A clock that a test can set (Q690). `pnpm template:test` gives an app
// template's tests `site.clock(instant)`: its server modules, its pages and
// its tasks then see that instant, and time runs on from it. It is set in the
// preview's server process (its `clock` call), in the Node export (a module
// imported before the server) and in the Cloudflare export under `wrangler
// dev` (an entry around the Worker). A published site never has it.

/** Where the setter is kept: globalThis[CLOCK_KEY](at) sets the clock to `at` (ms), null for the real time. */
export const CLOCK_KEY = "spaka.clock";

/**
 * A script that makes `Date` a clock that can be set, once: `new Date()` and
 * `Date.now()` read the instant set plus the time since, every other use of
 * `Date` is unchanged. Plain JavaScript, so the exports can import it as it is.
 */
export const CLOCK_SOURCE = `(() => {
  const key = Symbol.for(${JSON.stringify(CLOCK_KEY)});
  if (globalThis[key]) return;
  const Real = globalThis.Date;
  let offset = 0;
  const now = () => Real.now() + offset;
  function Clock(...args) {
    if (!new.target) return new Real(now()).toString();
    return Reflect.construct(Real, args.length ? args : [now()], new.target);
  }
  Object.setPrototypeOf(Clock, Real);
  Clock.prototype = Real.prototype;
  Clock.now = now;
  globalThis.Date = Clock;
  globalThis[key] = (at) => {
    offset = at === null || at === undefined ? 0 : Number(at) - Real.now();
  };
})();
`;

/** Sets this process's clock to an instant (ms since 1970), or gives the real time back with null. */
export function setClock(at: number | null): void {
  const holder = globalThis as unknown as Record<symbol, ((at: number | null) => void) | undefined>;
  const key = Symbol.for(CLOCK_KEY);
  if (!holder[key]) new Function(CLOCK_SOURCE)();
  holder[key]!(at);
}
