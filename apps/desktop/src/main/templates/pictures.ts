// A template's pictures (template:shoot): its pages to photograph, and the
// WebP files made of the photographs — each page whole at desktop and phone
// width, the cover, and the animated sequence shown on hover.
import { writeFileSync } from "node:fs";
import { Runtime } from "@spaka/runtime";
import { pageName, type TemplateFiles, textSource } from "./reader";

/**
 * The pages a template is photographed on: its own, and the first record's page
 * of each page per record (a project, a post), not the credits'.
 */
export function shotPages(files: TemplateFiles): { route: string; name: string }[] {
  const routes = new Runtime(textSource(files), { repair: false, trace: false }).routes();
  const firsts = new Map<string, string>();
  for (const r of routes) if (r.record && !firsts.has(r.file)) firsts.set(r.file, r.route);
  return routes
    .filter((r) => !r.generated && (!r.record || firsts.get(r.file) === r.route))
    .map((r) => ({ route: r.route, name: pageName(r.route) }));
}

/**
 * The clock a template's pages are photographed at, for a template whose look
 * follows the time (a café's door card open or closed): `--clock` given to
 * template:shoot, else `shoot.clock` in its template.json, an instant with its
 * offset ("2027-04-14T09:30:00-05:00"). Without either, the real clock. The
 * pages keep the zone of the computer that shoots: a script that shows the
 * time reads it in its business's zone (Saucer's data-tz), not the visitor's.
 */
export function shootClock(manifest: unknown, flag?: string): number | undefined {
  const shoot = (manifest as { shoot?: { clock?: unknown } } | null)?.shoot;
  const clock = flag || (typeof shoot?.clock === "string" ? shoot.clock : undefined);
  if (!clock) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/.test(clock))
    throw new Error(
      `The shoot's clock "${clock}" is not an instant with its offset, such as 2027-04-14T09:30:00-05:00.`,
    );
  return Date.parse(clock);
}

/**
 * A script run in a page before its own (the shoot's window's preload, in the
 * page's world): its Date reads `at` when the page opens, and goes on from there (timers and animations keep real time).
 */
export function fixedClockScript(at: number): string {
  return `(() => {
  const RealDate = Date;
  const shift = ${at} - RealDate.now();
  const now = () => RealDate.now() + shift;
  globalThis.Date = new Proxy(RealDate, {
    construct: (target, args, newTarget) => Reflect.construct(target, args.length ? args : [now()], newTarget),
    apply: () => new RealDate(now()).toString(),
    get: (target, key, receiver) => (key === "now" ? now : Reflect.get(target, key, receiver)),
  });
})();`;
}

/**
 * A script run in a page before its own (every shoot window's preload): each
 * image loads at once, even one marked loading="lazy" (an image below the first
 * screen would otherwise wait for a scroll, and the shoot for the image).
 */
export function eagerImagesScript(): string {
  return `(() => {
  const eager = (img) => { if (img.getAttribute("loading") === "lazy") img.setAttribute("loading", "eager"); };
  const sweep = (node) => {
    if (node.nodeType !== 1) return;
    if (node.localName === "img") eager(node);
    for (const img of node.getElementsByTagName("img")) eager(img);
  };
  new MutationObserver((changes) => {
    for (const change of changes)
      if (change.type === "attributes") eager(change.target);
      else for (const node of change.addedNodes) sweep(node);
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["loading"] });
})();`;
}

/**
 * A script run in a page before its own, for its whole picture only (not the
 * cover's or the hover's): the page is photographed a slice at a time, scrolled
 * between them, and this keeps each element in one state from the top of the
 * page to its end, so that nothing changes where a slice meets the next.
 * - An animation driven by scrolling (CSS's animation-timeline, Motion's
 *   scroll()) is held: one that follows an element across the screen (view())
 *   as it is with the element in the middle of the screen, one that follows the
 *   page (scroll()) as it is with the page at its top.
 * - An IntersectionObserver on the screen (Motion's inView) sees each element
 *   it watches come wholly into view at once, and nothing after: every reveal
 *   plays as the page opens, and stays.
 * - `__spakaStill.pin()`, called before the window is made a slice tall, sets what
 *   floats over the page (position: fixed: a floating button, a corner badge)
 *   where it stands on the page's first screen, so that it is in the picture
 *   once. A backdrop as large as the screen stays fixed, behind every slice.
 */
export function stillPageScript(): string {
  return `(() => {
  const held = new WeakSet();
  const hold = () => {
    for (const a of document.getAnimations()) {
      const timeline = a.timeline;
      if (held.has(a) || !timeline || timeline instanceof DocumentTimeline || a.startTime == null) continue;
      const start = typeof a.startTime === "number" ? a.startTime : a.startTime.value;
      const at = typeof ViewTimeline !== "undefined" && timeline instanceof ViewTimeline ? 50 : 0;
      a.pause();
      a.currentTime = CSS.percent((at - start) * a.playbackRate);
      held.add(a);
    }
    requestAnimationFrame(hold);
  };
  requestAnimationFrame(hold);

  const Observer = globalThis.IntersectionObserver;
  if (Observer)
    globalThis.IntersectionObserver = class extends Observer {
      constructor(callback, options) {
        const screen = !options || options.root == null || options.root === document;
        super(screen ? () => {} : callback, options);
        this.screen = screen;
        this.callback = callback;
        this.watched = new Set();
      }
      observe(target) {
        super.observe(target);
        if (!this.screen || this.watched.has(target)) return;
        this.watched.add(target);
        setTimeout(() => {
          if (!this.watched.has(target)) return;
          const box = target.getBoundingClientRect();
          const rootBounds = new DOMRect(0, 0, innerWidth, innerHeight);
          this.callback([{ target, time: performance.now(), isIntersecting: true, intersectionRatio: 1, boundingClientRect: box, intersectionRect: box, rootBounds }], this);
        });
      }
      unobserve(target) {
        super.unobserve(target);
        this.watched.delete(target);
      }
      disconnect() {
        super.disconnect();
        this.watched.clear();
      }
    };

  globalThis.__spakaStill = {
    pin() {
      for (const el of document.querySelectorAll("*")) {
        if (!(el instanceof HTMLElement) || getComputedStyle(el).position !== "fixed" || !el.getClientRects().length) continue;
        const box = el.getBoundingClientRect();
        if (box.width >= innerWidth && box.height >= innerHeight) continue;
        const set = (key, value) => el.style.setProperty(key, value, "important");
        set("box-sizing", "border-box");
        set("width", el.offsetWidth + "px");
        set("height", el.offsetHeight + "px");
        set("position", "absolute");
        for (const side of ["top", "left"]) set(side, "0px");
        for (const side of ["right", "bottom"]) set(side, "auto");
        const moved = el.getBoundingClientRect();
        set("top", box.top - moved.top + "px");
        set("left", box.left - moved.left + "px");
      }
    },
  };
})();`;
}

async function sharp() {
  return (await import("sharp")).default;
}

/** WebP's largest side. */
const WEBP_MAX = 16_383;

/**
 * A photograph (PNG) as a WebP file `width` wide; a page too tall to be
 * captured at once comes in slices, top to bottom, put back together here.
 * A page taller than WebP allows is made narrower instead.
 */
export async function writeWebp(png: Buffer | Buffer[], width: number, path: string): Promise<void> {
  const s = await sharp();
  const slices = Array.isArray(png) ? png : [png];
  const sizes = await Promise.all(slices.map(async (slice) => s(slice).metadata()));
  const wide = sizes[0]?.width ?? width;
  const tall = sizes.reduce((sum, m) => sum + (m.height ?? 0), 0);
  let whole = slices[0]!;
  if (slices.length > 1) {
    let top = 0;
    const layers = slices.map((input, i) => {
      const layer = { input, top, left: 0 };
      top += sizes[i]!.height ?? 0;
      return layer;
    });
    whole = await s({ create: { width: wide, height: tall, channels: 4, background: "#ffffff" } })
      .composite(layers)
      .png()
      .toBuffer();
  }
  const fit = Math.min(width, Math.floor((WEBP_MAX * wide) / tall));
  writeFileSync(
    path,
    await s(whole, { limitInputPixels: false }).resize({ width: fit }).webp({ quality: 78 }).toBuffer(),
  );
}

/** Photographs (PNG) as one animated WebP, `width` wide, each shown `every` ms, the last held a while. */
export async function writeAnimatedWebp(frames: Buffer[], width: number, every: number, path: string): Promise<number> {
  const s = await sharp();
  const small = await Promise.all(frames.map((f) => s(f).resize({ width }).png().toBuffer()));
  const out = await s(small, { join: { animated: true } })
    .webp({ quality: 70, loop: 0, delay: small.map((_, i) => (i === small.length - 1 ? 1200 : every)) })
    .toBuffer();
  writeFileSync(path, out);
  return (await s(out, { animated: true }).metadata()).pages ?? 1;
}

/** How far apart two pictures of one page are. */
export type PictureDifference =
  | { page: string; same: true; specks: number }
  | { page: string; same: false; why: "missing before" | "missing after" | "size"; before?: string; after?: string }
  | { page: string; same: false; why: "pixels"; share: number; diff: string };

/**
 * A channel apart by this much or less counts as the same: WebP's loss on two
 * renderings of one page alike to the eye. Two identical renderings give the
 * same bytes; a font or a moving element caught a frame apart does not.
 */
const PIXEL_TOLERANCE = 24;
/**
 * Differing pixels touching each other in a group smaller than this are a
 * speck: text antialiased a little differently, a swinging element caught a
 * fraction of a pixel apart (Saucer's sign: 39 pixels). A change of the page,
 * however small to the eye, is a group larger.
 */
const SPECK = 64;

/**
 * The page pictures of a shoot (`pages/<name>-<width>.webp`) against another's:
 * each page the same, or how it differs. A page whose pixels differ gets a
 * picture of its own in `diffs`, the differing pixels in red over the page faded.
 */
export async function comparePictures(before: string, after: string, diffs: string): Promise<PictureDifference[]> {
  const s = await sharp();
  const { existsSync, mkdirSync, readdirSync } = await import("node:fs");
  const { join } = await import("node:path");
  const names = (dir: string) =>
    existsSync(join(dir, "pages")) ? readdirSync(join(dir, "pages")).filter((n) => n.endsWith(".webp")) : [];
  const pages = [...new Set([...names(before), ...names(after)])].sort();
  const out: PictureDifference[] = [];
  for (const name of pages) {
    const page = name.slice(0, -".webp".length);
    const [a, b] = [join(before, "pages", name), join(after, "pages", name)];
    if (!existsSync(a) || !existsSync(b)) {
      out.push({ page, same: false, why: existsSync(a) ? "missing after" : "missing before" });
      continue;
    }
    const [ra, rb] = await Promise.all(
      [a, b].map((path) => s(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true })),
    );
    if (ra!.info.width !== rb!.info.width || ra!.info.height !== rb!.info.height) {
      const size = (r: typeof ra) => `${r!.info.width}×${r!.info.height}`;
      out.push({ page, same: false, why: "size", before: size(ra), after: size(rb) });
      continue;
    }
    const { width, height } = ra!.info;
    const pa = ra!.data;
    const pb = rb!.data;
    const apart = new Uint8Array(width * height);
    for (let p = 0; p < apart.length; p++) {
      let most = 0;
      for (let c = 0; c < 3; c++) most = Math.max(most, Math.abs(pa[4 * p + c]! - pb[4 * p + c]!));
      apart[p] = most > PIXEL_TOLERANCE ? 1 : 0;
    }
    // The differing pixels in groups that touch (8 neighbours); a group under SPECK is let go.
    const kept = new Uint8Array(apart.length);
    let differing = 0;
    let specks = 0;
    for (let p = 0; p < apart.length; p++) {
      if (apart[p] !== 1) continue;
      const group = [p];
      apart[p] = 2;
      for (let g = 0; g < group.length; g++) {
        const q = group[g]!;
        const x = q % width;
        const y = (q - x) / width;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const [nx, ny] = [x + dx, y + dy];
            const r = ny * width + nx;
            if (nx >= 0 && ny >= 0 && nx < width && ny < height && apart[r] === 1) {
              apart[r] = 2;
              group.push(r);
            }
          }
      }
      if (group.length < SPECK) specks++;
      else {
        differing += group.length;
        for (const q of group) kept[q] = 1;
      }
    }
    if (!differing) {
      out.push({ page, same: true, specks });
      continue;
    }
    // The page itself, faded, the differing pixels in red.
    const marked = Buffer.alloc(pa.length);
    for (let p = 0; p < kept.length; p++) {
      if (kept[p]) marked.set([255, 0, 0, 255], 4 * p);
      else {
        for (let c = 0; c < 3; c++) marked[4 * p + c] = 255 - ((255 - pb[4 * p + c]!) >> 2);
        marked[4 * p + 3] = 255;
      }
    }
    mkdirSync(diffs, { recursive: true });
    const diff = join(diffs, `${page}.webp`);
    await s(marked, { raw: { width, height, channels: 4 }, limitInputPixels: false })
      .webp({ quality: 80 })
      .toFile(diff);
    out.push({ page, same: false, why: "pixels", share: differing / (width * height), diff });
  }
  return out;
}
