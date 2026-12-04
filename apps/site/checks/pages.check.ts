// Every page of the built site (apps/site/dist, or SPAKA_SITE_DIST), checked
// as visitors get it (the plan's "Check"):
// - no link, picture, script or anchor of the site leads nowhere, the sitemap's
//   addresses and the sharing pictures included;
// - in Chromium, each page at a computer's width and a phone's: its language,
//   a title and a description, no error, nothing wider than the screen; the
//   reading pages dark by default, even on a light device, and light once
//   their visitor has picked the light theme (Q615);
// - the header drawn at the same place on every page, the help's included, so
//   nothing in it moves from one page to another, and the lit titles' letters
//   whole, their tails ("g", "p") included (Q615);
// - a template's phone picture beside its details on a computer (Q616);
// - the globe's menu of the languages, each leading to the same page (Q617).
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
  /** Where the header's logo, first and last sections, languages, Download and menu button are drawn. */
  header: string;
  /** The lit titles whose last line's letters hang below their box, so are cut. */
  cut: string[];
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
      header: (() => {
        const bar = document.querySelector("header");
        // The sections in the bar itself, not the copy in the site's folded menu.
        const sections = [...(bar?.querySelector("nav")?.querySelectorAll(":scope > a") ?? [])];
        const where = (element: Element | null | undefined) => {
          const box = element?.getBoundingClientRect();
          return !box
            ? "none"
            : box.width === 0
              ? "hidden"
              : [box.x, box.y, box.width, box.height].map(Math.round).join(",");
        };
        return [
          `logo ${where(bar?.querySelector('a:has(img[src="/favicon.svg"])'))}`,
          `first ${where(sections[0])}`,
          `last ${where(sections.at(-1))}`,
          `languages ${where(bar?.querySelector("details[data-languages] > summary"))}`,
          // The Download button, not the other language's link of the download page.
          `download ${where([...(bar?.querySelectorAll('a[href$="/download/"]') ?? [])].find((a) => !a.closest("nav")))}`,
          `menu ${where(bar?.querySelector("details:not([data-languages]) > summary, button[popovertarget]"))}`,
        ].join(" | ");
      })(),
      cut: [...document.querySelectorAll<HTMLElement>(".sp-lit-title, .sp-lit-text, h1#_top")]
        .filter((title) => {
          const letters = document.createRange();
          letters.selectNodeContents(title);
          const bottom = Math.max(...[...letters.getClientRects()].map((r) => r.bottom));
          return title.getBoundingClientRect().bottom < bottom - 0.5;
        })
        .map((title) => title.textContent?.trim() ?? ""),
    }));
    return { status: response?.status() ?? 0, problems, ...seen };
  } finally {
    await page.close();
  }
}

const langOf = (path: string) => (/^\/fr(\/|$)/.test(path) ? "fr" : "en");
// The reading pages, whose visitor may pick the light theme (Q615): the help, the blog, the changelog, the legal pages.
const READING = /^(\/fr)?\/(docs|blog|changelog|privacy|legal|abuse)\//;
const NIGHT = "rgb(5, 5, 7)";
const DAY = "rgb(255, 255, 255)";

/** The header as the home page of `path`'s language draws it, which every page's matches. */
const homeHeaders = new Map<string, Promise<string>>();
function homeHeader(path: string, look: Look): Promise<string> {
  const home = langOf(path) === "fr" ? "/fr/" : "/";
  const key = `${home}-${look.width}`;
  let header = homeHeaders.get(key);
  if (!header) {
    header = visit(home, look).then((seen) => seen.header);
    homeHeaders.set(key, header);
  }
  return header;
}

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
      expect(seen.header, `${path}'s header at ${look.width}px`).toBe(await homeHeader(path, look));
      expect(seen.cut, `${path}'s lit titles at ${look.width}px`).toEqual([]);
    }
  });

  // Starlight folds the help at 50rem, and the site's header with it (Q615).
  test.for([1440, 900, 800, 799, 700, 640, 639, 390])(
    "the header is drawn the same on the home, the blog, the changelog and the help at %ipx",
    async (width) => {
      const look = { ...PHONE, width };
      for (const path of ["/blog/", "/changelog/", "/docs/", "/docs/install/", "/fr/blog/", "/fr/docs/"]) {
        expect((await visit(path, look)).header, `${path} at ${width}px`).toBe(await homeHeader(path, look));
      }
    },
  );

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

  // Q617: the globe opens the languages, each leading to the same page, the page's own ticked.
  test.for(["/templates/spindle/", "/docs/install/", "/fr/blog/"])(
    "the globe on %s opens the languages, and closes on Escape or a click elsewhere",
    // The test's own expect: among concurrent tests, expect.poll needs it.
    async (path, { expect }) => {
      const page = await (await contextFor(COMPUTER)).newPage();
      try {
        await page.goto(`${site.url}${path}`);
        const globe = page.locator("header details[data-languages] > summary");
        const menu = page.locator("header details[data-languages] > div");
        await expect.poll(() => menu.isVisible()).toBe(false);
        await globe.click();
        const links = await menu.locator("a").evaluateAll((all) =>
          all.map((a) => {
            const box = a.getBoundingClientRect();
            const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
            return {
              href: a.getAttribute("href"),
              lang: a.getAttribute("lang"),
              current: a.getAttribute("aria-current"),
              seen: a === top || a.contains(top),
            };
          }),
        );
        const bare = path.replace(/^\/fr\//, "/");
        expect(links).toEqual([
          { href: bare, lang: "en", current: langOf(path) === "en" ? "page" : null, seen: true },
          { href: `/fr${bare}`, lang: "fr", current: langOf(path) === "fr" ? "page" : null, seen: true },
        ]);
        await page.keyboard.press("Escape");
        expect(await menu.isVisible()).toBe(false);
        await globe.click();
        await page.mouse.click(10, 600);
        expect(await menu.isVisible()).toBe(false);
      } finally {
        await page.close();
      }
    },
  );

  // Q616: the phone's picture beside the details on a computer, between them and the computer's on a phone.
  test.for([COMPUTER, PHONE])("a template's page puts its phone beside its details at $width px", async (look) => {
    const page = await (await contextFor(look)).newPage();
    try {
      await page.goto(`${site.url}/templates/spindle/`);
      const box = (selector: string) => page.locator(selector).first().boundingBox();
      const [details, phone, computer] = await Promise.all([box("dl"), box("figure"), box("[data-viewer]")]);
      expect(details && phone && computer).toBeTruthy();
      if (!details || !phone || !computer) return;
      expect(phone.y + phone.height, "the phone ends above the computer").toBeLessThanOrEqual(computer.y);
      if (look.width >= 1024) {
        expect(phone.x, "the phone stands right of the details").toBeGreaterThanOrEqual(details.x + details.width);
        expect(phone.y, "the phone starts above the details").toBeLessThan(details.y);
      } else {
        expect(phone.y, "the phone comes after the details").toBeGreaterThanOrEqual(details.y + details.height);
      }
    } finally {
      await page.close();
    }
  });

  // Q718: on a phone, the gallery's kinds keep one line, the same height in Inter and in its fallback.
  test.for(["/templates/", "/fr/templates/"])(
    "the kinds on %s keep one line on a phone, in Inter and in its fallback, and don't scroll on a computer",
    async (path, { expect }) => {
      const measure = async (width: number, fallback: boolean) => {
        const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
        await context.route(
          (url) => url.origin !== site.url || (fallback && /\/inter-[^/]*\.woff2$/.test(url.pathname)),
          (route) => route.fulfill({ status: 200, contentType: "image/png", body: PIXEL }),
        );
        const page = await context.newPage();
        try {
          await page.goto(`${site.url}${path}`);
          await page.evaluate(() => document.fonts.ready);
          return await page.evaluate(() => {
            const row = document.querySelector<HTMLElement>("[data-filters]")!;
            const lines = new Set([...row.children].map((chip) => Math.round(chip.getBoundingClientRect().top))).size;
            const height = Math.round(row.getBoundingClientRect().height);
            return {
              lines,
              height,
              scrolls: row.scrollWidth > row.clientWidth,
              wide: document.documentElement.scrollWidth > innerWidth,
            };
          });
        } finally {
          await context.close();
        }
      };
      for (const width of [360, 390, 412, 430, 639]) {
        const [inter, fallback] = await Promise.all([measure(width, false), measure(width, true)]);
        expect(inter.lines, `${path} at ${width}px in Inter`).toBe(1);
        expect(fallback.lines, `${path} at ${width}px in the fallback`).toBe(1);
        // The kinds' own height: the title above counts the catalogue's templates, and may wrap apart.
        expect(fallback.height, `${path}'s kinds at ${width}px`).toBe(inter.height);
        expect(inter.wide, `${path} is wider than ${width}px`).toBe(false);
      }
      const computer = await measure(1280, false);
      expect(computer.scrolls, `${path}'s kinds at 1280px`).toBe(false);
    },
  );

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
