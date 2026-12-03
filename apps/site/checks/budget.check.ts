// The plan's budget (slice 2), on the built site:
// - each first screen shown within 1.5 s on a simulated slow 4G (150 ms, 1.6
//   Mbit/s, as Lighthouse's phone), its largest paint counted, and what a
//   first visit downloads kept light;
// - no page fetching anything from another site as it loads;
// - Lighthouse at 90 or more in each of its four categories, on the pages a
//   visitor lands on.

import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import lighthouse from "lighthouse";
import { type Browser, chromium } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type Served, serve } from "./serve";

const DIST = resolve(process.env.SPAKA_SITE_DIST ?? join(import.meta.dirname, "../dist"));
if (!existsSync(join(DIST, "index.html"))) {
  throw new Error(`No built site in ${DIST}: run \`pnpm --filter @spaka/site build\` first.`);
}

const LANDINGS = [
  "/",
  "/fr/",
  "/download/",
  "/templates/",
  "/templates/spindle/",
  "/docs/install/",
  "/fr/docs/install/",
  "/blog/why-spaka/",
  "/changelog/",
  "/privacy/",
];
const SLOW_4G = {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};
/** What a first visit may download before the page has loaded, in kilobytes. */
const WEIGHT: Record<string, number> = { "/templates/spindle/": 1000 };
const LIGHT = 600;

let site: Served;
let browser: Browser;
let port: number;

/** A port of this computer nothing listens on. */
function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      server.close(() => done(port));
    });
  });
}

beforeAll(async () => {
  site = await serve(DIST);
  port = await freePort();
  // Lighthouse drives the same browser through its debugging port.
  browser = await chromium.launch({ args: [`--remote-debugging-port=${port}`] });
});

afterAll(async () => {
  await browser?.close();
  await site?.close();
});

type Load = { lcp: number; kilobytes: number; elsewhere: string[] };

/** A first visit of `path` on a slow 4G: its largest paint, what it downloaded, and what it asked of other sites. */
async function firstVisit(path: string, width: number, height: number): Promise<Load> {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", SLOW_4G);
  let bytes = 0;
  cdp.on("Network.loadingFinished", (event) => {
    bytes += event.encodedDataLength;
  });
  const elsewhere: string[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith(site.url) && !request.url().startsWith("data:")) elsewhere.push(request.url());
  });
  await page.addInitScript(() => {
    const w = window as unknown as { largest: number };
    w.largest = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) w.largest = entry.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });
  try {
    await page.goto(`${site.url}${path}`, { waitUntil: "load" });
    // The largest paint is settled once the page is used; a click settles it.
    await page.mouse.click(1, 1);
    const lcp = await page.evaluate(() => (window as unknown as { largest: number }).largest);
    return { lcp, kilobytes: Math.round(bytes / 1024), elsewhere };
  } finally {
    await context.close();
  }
}

describe("the first screens on a slow 4G", () => {
  test.for(LANDINGS)("%s shows within 1.5 s, light and asking no other site", async (path) => {
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ] as const) {
      const load = await firstVisit(path, width, height);
      console.info(`${path} at ${width}px: largest paint ${Math.round(load.lcp)} ms, ${load.kilobytes} KB`);
      expect(load.lcp, `${path} at ${width}px`).toBeLessThanOrEqual(1500);
      expect(load.kilobytes, `${path} at ${width}px`).toBeLessThanOrEqual(WEIGHT[path] ?? LIGHT);
      expect(load.elsewhere).toEqual([]);
    }
  });
});

describe("Lighthouse", () => {
  test.for(LANDINGS)(
    "%s scores 90 or more in performance, accessibility, best practices and SEO",
    { timeout: 120_000 },
    async (path) => {
      const result = await lighthouse(`${site.url}${path}`, { port, output: "json", logLevel: "error" });
      const categories = result?.lhr.categories ?? {};
      const scores = Object.fromEntries(Object.values(categories).map((c) => [c.id, Math.round((c.score ?? 0) * 100)]));
      const failing = Object.values(result?.lhr.audits ?? {})
        .filter(
          (a) =>
            a.score !== null &&
            a.score < 0.9 &&
            a.scoreDisplayMode !== "informative" &&
            a.scoreDisplayMode !== "manual",
        )
        .map((a) => `${a.id} (${Math.round((a.score ?? 0) * 100)})`);
      console.info(`${path}: ${JSON.stringify(scores)}${failing.length ? `; below 90: ${failing.join(", ")}` : ""}`);
      for (const id of ["performance", "accessibility", "best-practices", "seo"]) {
        expect(scores[id], `${path}: ${id}; below 90: ${failing.join(", ")}`).toBeGreaterThanOrEqual(90);
      }
    },
  );
});
