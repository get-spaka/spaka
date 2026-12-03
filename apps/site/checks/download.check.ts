// The download buttons (the plan's slice 3), with and without a published
// version: the site is built twice into the run's temporary folder, GitHub's
// answer read from checks/fixtures (SPAKA_SITE_RELEASE), then opened in
// Chromium as a Mac with Apple silicon, an Intel Mac, a Windows PC and a Linux
// one would open it. The browser's client hints are set by the check: Chromium
// gives the real computer's, whatever user agent it is told to send.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Browser, chromium, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { REPOSITORY } from "../src/site";
import { type Served, serve } from "./serve";

const SITE = join(import.meta.dirname, "..");
const RELEASE = "https://github.com/get-spaka/spaka/releases/download/v0.2.0";
let out: string;
let without: Served;
let withRelease: Served;
let browser: Browser;

/** The site built with GitHub's answer read from `fixture`, into `dir`. */
function build(fixture: string, dir: string): void {
  execFileSync("pnpm", ["exec", "astro", "build", "--outDir", dir], {
    cwd: SITE,
    env: { ...process.env, SPAKA_SITE_RELEASE: join(import.meta.dirname, "fixtures", fixture) },
    stdio: "ignore",
  });
}

beforeAll(async () => {
  out = mkdtempSync(join(tmpdir(), "spaka-site-download-"));
  build("no-release.json", join(out, "without"));
  build("release.json", join(out, "with"));
  without = await serve(join(out, "without"));
  withRelease = await serve(join(out, "with"));
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
  await without?.close();
  await withRelease?.close();
  if (out) rmSync(out, { recursive: true, force: true });
});

type Computer = { userAgent: string; platform: string; architecture: string };
const MAC: Computer = {
  userAgent:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36",
  platform: "macOS",
  architecture: "arm",
};
const INTEL_MAC: Computer = { ...MAC, architecture: "x86" };
const WINDOWS: Computer = {
  userAgent:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36",
  platform: "Windows",
  architecture: "x86",
};
const LINUX: Computer = {
  userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36",
  platform: "Linux",
  architecture: "x86",
};

/** A page opened on `computer`, once its download buttons have chosen. */
async function open(site: Served, path: string, computer: Computer): Promise<Page> {
  const context = await browser.newContext({ userAgent: computer.userAgent, viewport: { width: 1280, height: 800 } });
  await context.addInitScript(({ platform, architecture }) => {
    Object.defineProperty(navigator, "userAgentData", {
      value: { platform, getHighEntropyValues: async () => ({ architecture }) },
    });
  }, computer);
  await context.route(
    (url) => url.origin !== site.url,
    (route) => route.abort(),
  );
  const page = await context.newPage();
  await page.goto(`${site.url}${path}`);
  return page;
}

/** The first download button of a page: where it leads and what it says. */
async function button(page: Page): Promise<{ href: string | null; label: string }> {
  const link = page.locator("[data-download-link]").first();
  return { href: await link.getAttribute("href"), label: (await link.textContent())?.trim() ?? "" };
}

describe("before a version is published", () => {
  test("the button says it is coming soon and leads to the repository, on any computer", async () => {
    for (const computer of [MAC, WINDOWS, LINUX]) {
      const page = await open(without, "/", computer);
      expect(await button(page)).toEqual({ href: REPOSITORY, label: "Coming soon" });
      await page.context().close();
    }
  });

  // Q618: no line under the home's "Coming soon"; a template's page keeps it.
  test("the home's buttons have no line under them, a template's has", async () => {
    const page = await open(without, "/", MAC);
    expect(await page.locator("[data-download-link]").count()).toBe(2);
    expect(await page.locator("[data-download-note]").count()).toBe(0);
    await page.goto(`${without.url}/templates/spindle/`);
    expect(await page.locator("[data-download-note]").count()).toBe(1);
    await page.context().close();
  });

  test("the download page says the first version is almost ready, in each language", async () => {
    const page = await open(without, "/download/", MAC);
    await expect.poll(() => page.getByText("Spaka's first version is almost ready.").count()).toBe(1);
    expect(await page.locator('a[href$=".dmg"], a[href$=".exe"]').count()).toBe(0);
    await page.goto(`${without.url}/fr/download/`);
    expect(await page.locator("html").getAttribute("lang")).toBe("fr");
    expect(await page.locator('a[href$=".dmg"], a[href$=".exe"]').count()).toBe(0);
    await page.context().close();
  });
});

describe("once a version is published", () => {
  test("a Mac with Apple silicon gets the .dmg", async () => {
    const page = await open(withRelease, "/", MAC);
    await expect
      .poll(() => button(page))
      .toEqual({ href: `${RELEASE}/Spaka-0.2.0-arm64.dmg`, label: "Download for macOS" });
    await page.context().close();
  });

  test("the home's buttons say what they download under them once a version is out (Q618)", async () => {
    const page = await open(withRelease, "/", MAC);
    expect(await page.locator("[data-download-note]").count()).toBe(2);
    await page.context().close();
  });

  test("a Windows PC gets the installer, in French too", async () => {
    const page = await open(withRelease, "/fr/", WINDOWS);
    await expect.poll(async () => (await button(page)).href).toBe(`${RELEASE}/Spaka-Setup-0.2.0-x64.exe`);
    expect((await button(page)).label).toBe("Télécharger pour Windows");
    await page.context().close();
  });

  test("an Intel Mac and a Linux PC are sent to the download page, which says why", async () => {
    for (const [computer, label] of [
      [INTEL_MAC, "Not yet on Intel Macs"],
      [LINUX, "Not yet on Linux"],
    ] as const) {
      const page = await open(withRelease, "/", computer);
      await expect.poll(() => button(page)).toEqual({ href: "/download/", label });
      await page.context().close();
    }
  });

  test("the download page offers both files, with their version", async () => {
    const page = await open(withRelease, "/download/", LINUX);
    expect(await page.locator(`a[href="${RELEASE}/Spaka-0.2.0-arm64.dmg"]`).count()).toBeGreaterThan(0);
    expect(await page.locator(`a[href="${RELEASE}/Spaka-Setup-0.2.0-x64.exe"]`).count()).toBeGreaterThan(0);
    expect(await page.getByText("Version 0.2.0").count()).toBeGreaterThan(0);
    await page.context().close();
  });
});
