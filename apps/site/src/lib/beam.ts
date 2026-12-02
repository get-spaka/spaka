// The violet beam follows the mouse, as a follow spot does (Q613): once the
// mouse has rested a moment, not at each of its movements, every beam whose
// part of the page it is over glides to point at it, and stops swaying while
// it points; the mouse gone from that part, the beam goes back to the middle
// and sways again. Without a mouse, or with motion reduced, nothing changes.

/** How long the mouse rests, in milliseconds, before the beams turn to it. */
export const REST = 400;
/** How far a beam turns, in degrees, on either side of straight down. */
export const MAX_TURN = 25;
/** A turn smaller than this, in degrees, is not made: the beam stays put. */
const NOTICEABLE = 2;

type Point = { x: number; y: number };

/**
 * The turn, in degrees, that points a beam falling from `apex` at `mouse`, as
 * CSS's `rotate` takes it: a mouse on the right gives a negative turn, one on
 * the left a positive one, and either is held within MAX_TURN.
 */
export function turnToward(apex: Point, mouse: Point): number {
  const across = mouse.x - apex.x;
  const down = Math.max(mouse.y - apex.y, 1);
  const turn = (-Math.atan2(across, down) * 180) / Math.PI;
  return Math.max(-MAX_TURN, Math.min(MAX_TURN, turn)) || 0;
}

/** Makes the page's beams follow the mouse, on a computer with one and motion allowed. */
export function followTheMouse(): void {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const beams = [...document.querySelectorAll<HTMLElement>(".sp-beam")];
  if (beams.length === 0) return;

  let mouse: Point | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const turn = () => {
    for (const beam of beams) {
      // The beam's part of the page is the box it is placed in.
      const part = beam.offsetParent;
      if (!(part instanceof HTMLElement)) continue;
      const box = part.getBoundingClientRect();
      const over =
        mouse !== undefined &&
        mouse.x >= box.left &&
        mouse.x <= box.right &&
        mouse.y >= box.top &&
        mouse.y <= box.bottom;
      const apex = { x: box.left + beam.offsetLeft + beam.offsetWidth / 2, y: box.top + beam.offsetTop };
      const next = over && mouse ? turnToward(apex, mouse) : 0;
      const now = Number.parseFloat(beam.style.rotate) || 0;
      if (over && Math.abs(next - now) < NOTICEABLE) continue;
      beam.style.rotate = `${next.toFixed(1)}deg`;
      beam.toggleAttribute("data-aimed", over);
    }
  };
  const wait = () => {
    clearTimeout(timer);
    timer = setTimeout(turn, REST);
  };

  addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "mouse") return;
      mouse = { x: event.clientX, y: event.clientY };
      wait();
    },
    { passive: true },
  );
  // Scrolling moves the page under a still mouse.
  addEventListener("scroll", () => mouse && wait(), { passive: true });
  document.documentElement.addEventListener("mouseleave", () => {
    mouse = undefined;
    wait();
  });
}
