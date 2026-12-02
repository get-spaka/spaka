// Every page of the built site (apps/site/dist, or SPAKA_SITE_DIST), checked
// as visitors get it (the plan's "Check"):
// - no link, picture, script or anchor of the site leads nowhere, the sitemap's
//   addresses and the sharing pictures included;
// - in Chromium, each page at a computer's width and a phone's: its language,
//   a title and a description, no error, nothing wider than the screen; the
//   reading pages dark by default, even on a light device, and light once
//   their visitor has picked the light theme (Q615).
// The site's own files only: an address elsewhere is answered with an empty
// picture, never asked for.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { type Browser, type BrowserContext, chromium } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { fileFor, type Served, serve } from "./serve";

const DIST = resolve(process.env.SPAKA_SITE_DIST ?? join(import.meta.dirname, "../dist"));
if (!existsSync(join(DIST, "index.html"))) {
  throw new Error(`No built site in ${DIST}: run \`pnpm --filter @spaka/site build\` first.`);
}

/** Every HTML file of the built site, relative to it. */
function htmlFiles(dir = DIST): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "_astro" || entry.name === "pagefind" ? [] : htmlFiles(path);
    return entry.name.endsWith(".html") ? [relative(DIST, path)] : [];
  });
}

/** A file's address: "docs/install/index.html" is "/docs/install/". */
const addressOf = (file: string) => `/${file.replace(/(^|\/)index\.html$/, "$1")}`;
const FILES = htmlFiles().filter((f) => !/(^|\/)404\.html$/.test(f));
const PAGES = FILES.map(addressOf).sort();

const decode = (text: string) =>
  text
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");

/** The addresses a page's HTML points to: links, pictures and their sizes, scripts, styles, its sharing picture. */
function addressesIn(html: string): string[] {
  const found: string[] = [];
  for (const m of html.matchAll(/\s(?:href|src|poster)="([^"]*)"/g)) found.push(decode(m[1]!));
  for (const m of html.matchAll(/\ssrcset="([^"]*)"/g)) {
    for (const part of decode(m[1]!).split(",")) found.push(part.trim().split(/\s+/)[0]!);
  }
  for (const m of html.matchAll(/<meta property="og:image" content="([^"]*)"/g)) found.push(decode(m[1]!));
  return found.filter(Boolean);
}

/** The ids of a page's elements, anchors' targets. */
const idsCache = new Map<string, Set<string>>();
function idsOf(file: string): Set<string> {
  let ids = idsCache.get(file);
  if (!ids) {
    ids = new Set([...readFileSync(file, "utf8").matchAll(/\s(?:id|name)="([^"]*)"/g)].map((m) => decode(m[1]!)));
    idsCache.set(file, ids);
  }
  return ids;
}

test("every address of the site leads to a file, and every anchor to its target", () => {
  const broken: string[] = [];
  const sitemaps = readdirSync(DIST).filter((f) => /^sitemap-\d+\.xml$/.test(f));
  const pages: [string, string[]][] = FILES.map((file) => [
    addressOf(file),
    addressesIn(readFileSync(join(DIST, file), "utf8")),
  ]);
  for (const sitemap of sitemaps) {
    const xml = readFileSync(join(DIST, sitemap), "utf8");
    pages.push([
      `/${sitemap}`,
      [...xml.matchAll(/<loc>([^<]*)<\/loc>|href="([^"]*)"/g)].map((m) => decode(m[1] ?? m[2]!)),
    ]);
  }
  expect(sitemaps.length).toBeGreaterThan(0);
  for (const [page, addresses] of pages) {
    for (const address of addresses) {
      if (/^(mailto|data|javascript|tel):/.test(address)) continue;
      const url = new URL(address, `https://spaka.app${page}`);
      if (url.origin !== "https://spaka.app") continue;
      const file = fileFor(DIST, url.pathname) ?? fileFor(DIST, `${url.pathname}/`);
      if (!file) {
        broken.push(`${page} → ${address}`);
        continue;
      }
      const anchor = decodeURIComponent(url.hash.slice(1));
      if (anchor && file.endsWith(".html") && !idsOf(file).has(anchor))
        broken.push(`${page} → ${address} (no #${anchor})`);
    }
  }
  expect(broken).toEqual([]);
});

let site: Served;
let browser: Browser;
const contexts = new Map<string, BrowserContext>();
// An empty picture, for any address outside the site.
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

beforeAll(async () => {
  site = await serve(DIST);
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
  await site?.close();
});

/** A visitor's screen, their device's mode, and the theme they have picked on the reading pages, if any. */
type Look = { width: number; height: number; scheme: "dark" | "light"; picked?: "light" };
const COMPUTER: Look = { width: 1280, height: 800, scheme: "dark" };
const PHONE: Look = { width: 390, height: 844, scheme: "dark" };

async function contextFor(look: Look): Promise<BrowserContext> {
  const key = `${look.width}-${look.scheme}-${look.picked ?? ""}`;
  let context = contexts.get(key);
  if (!context) {
    context = await browser.newContext({
      viewport: { width: look.width, height: look.height },
      colorScheme: look.scheme,
      reducedMotion: "reduce",
    });
    if (look.picked) {
      await context.addInitScript((theme) => localStorage.setItem("starlight-theme", theme), look.picked);
    }
    await context.route(
      (url) => url.origin !== site.url,
      (route) => route.fulfill({ status: 200, contentType: "image/png", body: PIXEL }),
    );
    contexts.set(key, context);
  }
  return context;
}

type Visit = {
  status: number;
  problems: string[];
  lang: string;
  title: string;
  description: string;
  overflow: number;
  background: string;
};

/** A page opened as a visitor opens it, and what went wrong on it. */
async function visit(path: string, look: Look): Promise<Visit> {
  const page = await (await contextFor(look)).newPage();
  const problems: string[] = [];
  page.on("console", (message) => {
    // The 404 page's own status, which Chromium writes in the console, is not a problem.
    if (message.type() === "error" && message.location().url !== `${site.url}${path}`) {
      problems.push(`console: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => problems.push(`error: ${error.message}`));
  page.on("response", (response) => {
    if (response.url().startsWith(site.url) && response.status() >= 400 && response.url() !== `${site.url}${path}`) {
      problems.push(`${response.status()}: ${response.url().slice(site.url.length)}`);
    }
  });
  try {
    const response = await page.goto(`${site.url}${path}`, { waitUntil: "load" });
    const seen = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      title: document.title,
      description: document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content ?? "",
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      background: getComputedStyle(document.body).backgroundColor,
    }));
    return { status: response?.status() ?? 0, problems, ...seen };
  } finally {
    await page.close();
  }
}

const langOf = (path: string) => (/^\/fr(\/|$)/.test(path) ? "fr" : "en");
// The reading pages, whose visitor may pick the light theme (Q615): the help, the blog, the changelog, the legal pages.
const READING = /^(\/fr)?\/(docs|blog|changelog|privacy|legal)\//;
const NIGHT = "rgb(5, 5, 7)";
const DAY = "rgb(255, 255, 255)";

describe.concurrent("each page", () => {
  test.for(PAGES)("%s, on a computer and a phone", async (path) => {
    for (const look of [COMPUTER, PHONE]) {
      const seen = await visit(path, look);
      expect(seen.status, `${path} at ${look.width}px`).toBe(200);
      expect(seen.problems, `${path} at ${look.width}px`).toEqual([]);
      expect(seen.lang).toBe(langOf(path));
      expect(seen.title).not.toBe("");
      expect(seen.description).not.toBe("");
      expect(seen.overflow, `${path} is wider than ${look.width}px`).toBeLessThanOrEqual(0);
    }
  });

  test.for(PAGES.filter((p) => READING.test(p)))(
    "%s is dark on a light device, and light once the light theme is picked",
    async (path) => {
      expect((await visit(path, { ...COMPUTER, scheme: "light" })).background).toBe(NIGHT);
      const light = await visit(path, { ...COMPUTER, picked: "light" });
      expect(light.problems).toEqual([]);
      expect(light.background).toBe(DAY);
    },
  );

  test.for(PAGES.filter((p) => !READING.test(p)))("%s stays dark, whatever theme was picked", async (path) => {
    expect((await visit(path, { ...COMPUTER, scheme: "light", picked: "light" })).background).toBe(NIGHT);
  });

  test("the theme button picks the light theme on the blog, the help opens in it, and back", async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.route(
      (url) => url.origin !== site.url,
      (route) => route.fulfill({ status: 200, contentType: "image/png", body: PIXEL }),
    );
    const page = await context.newPage();
    const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    try {
      await page.goto(`${site.url}/blog/`);
      await page.locator("[data-theme-toggle]").first().click();
      expect(await background()).toBe(DAY);
      await page.goto(`${site.url}/docs/install/`);
      expect(await background()).toBe(DAY);
      await page.locator("[data-theme-toggle]").first().click();
      expect(await background()).toBe(NIGHT);
      await page.goto(`${site.url}/fr/blog/`);
      expect(await background()).toBe(NIGHT);
    } finally {
      await context.close();
    }
  });

  test.for(["/no-such-page/", "/fr/no-such-page/"])(
    "%s is answered with the 404 page of its language",
    async (path) => {
      const seen = await visit(path, COMPUTER);
      expect(seen.status).toBe(404);
      expect(seen.problems).toEqual([]);
      expect(seen.lang).toBe(langOf(path));
    },
  );
});
