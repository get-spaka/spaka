// The beams following the mouse (Q613), on the built site: the home page's
// beam holds while the mouse moves, turns toward it once it rests, and goes
// back to the middle when it leaves; with motion reduced, or on a touch
// screen, it never turns.
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { type Browser, type BrowserContextOptions, chromium, type Page } from "playwright";
import { afterAll, beforeAll, expect, test } from "vitest";
import { REST } from "../src/lib/beam";
import { type Served, serve } from "./serve";

const DIST = resolve(process.env.SPAKA_SITE_DIST ?? join(import.meta.dirname, "../dist"));
if (!existsSync(join(DIST, "index.html"))) {
  throw new Error(`No built site in ${DIST}: run \`pnpm --filter @spaka/site build\` first.`);
}

let site: Served;
let browser: Browser;

beforeAll(async () => {
  site = await serve(DIST);
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
  await site?.close();
});

/** The home page opened in a browser set up with `options`. */
async function home(options: BrowserContextOptions): Promise<Page> {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.goto(`${site.url}/`);
  return page;
}

/** The first screen's beam's turn, in degrees, as the browser draws it now. */
function turn(page: Page): Promise<number> {
  return page
    .locator(".sp-beam")
    .first()
    .evaluate((beam) => Number.parseFloat(getComputedStyle(beam).rotate) || 0);
}

test("the beam holds while the mouse moves, turns toward it at rest, and goes back once it has left", async () => {
  const page = await home({ viewport: { width: 1440, height: 900 } });
  try {
    for (let step = 0; step < 12; step++) {
      await page.mouse.move(900 + step * 20, 420);
      await page.waitForTimeout(REST / 4);
    }
    expect(await turn(page)).toBe(0);
    // The mouse rests on the right: the beam turns right, which CSS counts as negative.
    await expect.poll(() => turn(page), { timeout: 5_000 }).toBeLessThan(-10);
    expect(await page.locator(".sp-beam").first().getAttribute("data-aimed")).toBe("");
    await page.evaluate(() => document.documentElement.dispatchEvent(new MouseEvent("mouseleave")));
    await expect.poll(() => turn(page), { timeout: 5_000 }).toBe(0);
  } finally {
    await page.context().close();
  }
});

test("with motion reduced, or on a touch screen, the beam never turns", async () => {
  for (const options of [
    { viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" },
    { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  ] satisfies BrowserContextOptions[]) {
    const page = await home(options);
    try {
      await page.mouse.move(options.viewport.width - 20, 300);
      await page.waitForTimeout(REST * 2);
      expect(
        await page
          .locator(".sp-beam")
          .first()
          .evaluate((beam) => beam.style.rotate),
      ).toBe("");
    } finally {
      await page.context().close();
    }
  }
});
