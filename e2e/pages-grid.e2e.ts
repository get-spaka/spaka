import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { until } from "../apps/desktop/src/main/test-wait.ts";
import { type LaunchedApp, launchApp, SHOWN_ON_WINDOWS, SLOW } from "./app.ts";
import { writePagesRecording } from "./fixtures/pages-recording.ts";

// The preview's "All pages" view (Q128–Q141), with a recording that writes
// the home page, the menu and the about page, each in small pieces: the switch
// to all pages when the menu begins, once per website; the page being written
// live while it is written, outlined, and moved on to the next;
// a picture of each page; a click that opens a page; the right-click menu's
// duplicate, delete and undo, and the question to the agent; the view kept.
describe("all pages as thumbnails", () => {
  let launched: LaunchedApp;
  let path: string;
  let projectId: string;
  /** The live thumbnail at each point the playback waited at, the preview's view then. */
  const written: { route: string; length: number; view: string }[] = [];
  const invoke = (channel: string, ...args: unknown[]) =>
    launched.window.evaluate(
      // biome-ignore lint/suspicious/noExplicitAny: the preload's bridge
      ([channel, args]) => (window as any).spaka.invoke(channel, ...args),
      [channel, args] as const,
    );
  // biome-ignore lint/suspicious/noExplicitAny: the main process's objects, set for checks
  type Main = any;
  const main = <T, A = undefined>(fn: (u: Main, arg: A) => T, arg?: A) =>
    launched.app.evaluate(
      (_e, [source, arg]) =>
        new Function("u", "arg", `return (${source})(u, arg)`)((globalThis as { spaka?: unknown }).spaka, arg),
      [fn.toString(), arg] as const,
    ) as Promise<Awaited<T>>;
  const thumbs = () => launched.window.locator('[data-testid="page-thumb"]');
  /** Does what starts a zoom, and waits for it to have begun: the interface counts them, none lasting a second. */
  const zooming = async (start: () => Promise<unknown>) => {
    const count = () => launched.window.evaluate(() => (window as { zoomsSeen?: number }).zoomsSeen ?? 0);
    const before = await count();
    await start();
    await until(async () => (await count()) > before);
  };
  const menuItem = (route: string, label: string) =>
    main(
      (u, [route, label]: string[]) => {
        const item = u.pageItems(route).find((i: { label?: string }) => i.label === label);
        return item ? { enabled: item.enabled !== false } : undefined;
      },
      [route, label],
    );
  const click = (route: string, label: string) =>
    main(
      (u, [route, label]: string[]) =>
        u
          .pageItems(route)
          .find((i: { label?: string }) => i.label === label)
          .click(),
      [route, label],
    );

  beforeAll(async () => {
    const recording = join(mkdtempSync(join(tmpdir(), "pages-grid-")), "three.jsonl");
    // The playback waits for this check twice in each page, where it looks at what is shown (Q818).
    writePagesRecording(recording, 3, { chunk: 40, step: 25, holds: true });
    launched = await launchApp({ env: { SPAKA_AGENT_REPLAY: recording, SPAKA_AGENT_REPLAY_SPEED: "1" } });
    const w = launched.window;
    await w.getByTestId("message-input").waitFor();
    await w.evaluate(() => {
      const seen = window as { zoomsSeen?: number };
      let shown = false;
      new MutationObserver(() => {
        const now = !!document.querySelector('[data-testid="preview-zoom"]');
        if (now && !shown) seen.zoomsSeen = (seen.zoomsSeen ?? 0) + 1;
        shown = now;
      }).observe(document.body, { subtree: true, childList: true });
    });
    const sent = invoke("conversation:send", "A climbing gym in Grenoble, three pages.");
    const length = () =>
      main(async (u) => {
        const live = u.preview.grid.liveView;
        if (!live?.shown) return undefined;
        return {
          route: live.route,
          length: await live.view.webContents.executeJavaScript("document.body.innerText.length"),
        };
      }) as Promise<{ route: string; length: number } | undefined>;
    const outlined = () =>
      w
        .locator('[data-testid="page-thumb"]:has([data-testid="page-writing"])')
        .evaluateAll((els) => els.map((e) => e.getAttribute("data-route")));
    for (const point of ["index 1", "index 2", "menu 1", "menu 2", "about 1", "about 2"]) {
      await until(() => main((u, point: string) => u.replayHolds.at === point, point));
      const route = `/${point.split(" ")[0]}`;
      if (route !== "/index") {
        // The page being written is shown as far as it is written, further at its second point than at its first.
        const before = written.findLast((p) => p.route === route)?.length ?? 0;
        const live = await until(
          async () => {
            const now = await length();
            return now?.route === route && now.length > before ? now : undefined;
          },
          10_000,
          { hint: async () => `at "${point}" the live thumbnail is ${JSON.stringify(await length())}` },
        );
        await until(async () => (await outlined()).join() === route);
        written.push({ ...live, view: await main((u) => u.preview.currentView) });
      }
      await main((u, point: string) => u.replayHolds.release(point), point);
    }
    await sent;
    await until(() => w.locator('[data-testid="agent-message"][data-status="done"]').count(), 40_000);
    const project = await invoke("projects:current");
    path = project.path;
    projectId = project.id;
  }, 90_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
  });

  test("the preview goes to all pages when the menu begins; the page being written is live and outlined", async () => {
    // Outlined, and further written at each of its two points: waited for as it was written, above.
    expect(written.map((p) => [p.route, p.view])).toEqual([
      ["/menu", "pages"],
      ["/menu", "pages"],
      ["/about", "pages"],
      ["/about", "pages"],
    ]);
    await expect(launched.window.getByTestId("view-pages").getAttribute("aria-pressed")).resolves.toBe("true");
    expect(await thumbs().evaluateAll((els) => els.map((e) => e.getAttribute("data-route")))).toEqual([
      "/",
      "/about",
      "/menu",
    ]);
    // Once the turn is over, no page is live and each has its picture.
    await until(async () => (await launched.window.locator('[data-testid="page-thumb"] img').count()) === 3);
    expect(await launched.window.getByTestId("page-writing").count()).toBe(0);
    await until(async () => !(await main((u) => u.preview.grid.liveView)));
    await launched.capture("pages-grid");
  });

  test("a click opens the page; the view is kept for the website", async () => {
    await launched.window.locator('[data-testid="page-thumb"][data-route="/menu"] button').click();
    await until(async () => (await main((u) => u.preview.state())).route === "/menu");
    expect(await main((u) => u.preview.currentView)).toBe("page");
    const dataDir = (await main((u, id: string) => u.projects.dataFor(id), projectId)) as string;
    const data = () => JSON.parse(readFileSync(join(dataDir, "preview.json"), "utf8"));
    expect(data()).toEqual({ view: "page", switched: true });
    // Reopened, the website is in the view it was left in, and does not switch again.
    await invoke("preview:set-view", "pages");
    await invoke("projects:close");
    await invoke("projects:open", projectId);
    expect(await main((u) => u.preview.currentView)).toBe("pages");
    expect(data()).toEqual({ view: "pages", switched: true });
    await until(async () => (await thumbs().count()) === 3);
  });

  test("the menu's duplicate, delete and undo; the home page cannot be deleted", async () => {
    expect(await menuItem("/", "Delete")).toEqual({ enabled: false });
    expect(await menuItem("/menu", "Delete")).toEqual({ enabled: true });
    await click("/menu", "Duplicate");
    expect(readFileSync(join(path, "pages/menu-2.liquid"), "utf8")).toBe(
      readFileSync(join(path, "pages/menu.liquid"), "utf8"),
    );
    await until(async () => (await thumbs().count()) === 4);
    await until(async () => (await launched.window.locator('[data-testid="page-thumb"] img').count()) === 4);
    await click("/menu-2", "Delete");
    expect(existsSync(join(path, "pages/menu-2.liquid"))).toBe(false);
    await until(async () => (await thumbs().count()) === 3);
    await expect(launched.window.getByTestId("page-deleted").textContent()).resolves.toContain("Menu 2 deleted");
    const labels = ((await invoke("history:list")) as { label: string }[]).map((e) => e.label);
    expect(labels).toEqual(expect.arrayContaining(["Page duplicated", "Page deleted"]));
    await launched.window.getByTestId("page-deleted-undo").click();
    await until(() => Promise.resolve(existsSync(join(path, "pages/menu-2.liquid"))));
    await until(async () => (await thumbs().count()) === 4);
    expect(await launched.window.getByTestId("page-deleted").count()).toBe(0);
  });

  test("the zoom from a thumbnail to its page, and back", async () => {
    const w = launched.window;
    const zoom = w.getByTestId("preview-zoom");
    await until(async () => (await w.locator('[data-testid="page-thumb"] img').count()) === 4);
    await zooming(() => w.locator('[data-testid="page-thumb"][data-route="/about"] button').click());
    await zoom.waitFor({ state: "detached" });
    expect(await main((u) => u.preview.currentView)).toBe("page");
    await until(async () => (await main((u) => u.preview.state())).route === "/about");
    const landed = () =>
      main((u) => u.preview.landings.at(-1)) as Promise<{ route: string; drawn: boolean; ms: number }>;
    // The page is loaded and drawn out of sight meanwhile (Q142). The app goes on without waiting after 600 ms: on a
    // machine that stops, the zoom is made again, until it lands on a page drawn in that time.
    await until(
      async () => {
        const landing = await landed();
        expect(landing).toMatchObject({ route: "/about" });
        if (landing.drawn) return true;
        const before = await main((u) => u.preview.landings.length);
        await w.getByTestId("view-pages").click();
        await until(async () => (await w.locator('[data-testid="page-thumb"] img').count()) === 4);
        await zoom.waitFor({ state: "detached" });
        await w.locator('[data-testid="page-thumb"][data-route="/about"] button').click();
        await until(async () => (await main((u) => u.preview.landings.length)) > before);
        await zoom.waitFor({ state: "detached" });
        return false;
      },
      20_000,
      { hint: async () => `the last landing is ${JSON.stringify(await landed())}` },
    );
    if (!process.env.CI) expect((await landed()).ms).toBeLessThan(1000);
    // The page scrolls without a scrollbar taking its width, as its thumbnail (Q143).
    const widths = await main((u) =>
      u.preview.view.webContents.executeJavaScript(
        "[innerWidth, document.documentElement.clientWidth, document.documentElement.scrollHeight > innerHeight]",
      ),
    );
    expect(widths[0]).toBe(widths[1]);
    expect(widths[2]).toBe(true);
    // Back to the thumbnails: the page shrinks into its cell, the other thumbnails fade in.
    await zooming(() => w.getByTestId("view-pages").click());
    await new Promise((r) => setTimeout(r, 120));
    await launched.capture("pages-zoom");
    await zoom.waitFor({ state: "detached" });
    await until(async () => (await thumbs().count()) === 4);
  });

  // The zoom's timing is a screen's: on Windows' CI runners, whose window is shown only so that it draws, it is not.
  test.skipIf(SHOWN_ON_WINDOWS)(
    "thumbnails are pictured at the preview's size; the zoom lands under the page view",
    async () => {
      const w = launched.window;
      // The cells have the preview's shape, and the pictures are taken at its size (Q142).
      const area = await w.getByTestId("pages-grid").evaluate((el) => {
        const r = (el.parentElement as HTMLElement).getBoundingClientRect();
        return r.width / r.height;
      });
      const cellShape = async () =>
        w.locator('[data-testid="page-thumb"][data-route="/about"] button').evaluate((el) => {
          const r = el.getBoundingClientRect();
          return r.width / r.height;
        });
      await until(async () => Math.abs((await cellShape()) - area) < 0.03);
      const pictureShape = () =>
        w
          .locator('[data-testid="page-thumb"][data-route="/about"] img')
          .evaluate((img: HTMLImageElement) => img.naturalWidth / img.naturalHeight);
      await until(async () => Math.abs((await pictureShape()) - area) < 0.03);
      const zoom = w.getByTestId("preview-zoom");
      await zooming(() => w.locator('[data-testid="page-thumb"][data-route="/about"] button').click());
      // The picture goes only once the page view is in its place over it: nothing shows between them.
      const x = await until(
        async () => {
          const [shown, x] = await Promise.all([zoom.count(), main((u) => u.preview.view.getBounds().x)]);
          return shown ? undefined : { x };
        },
        5000,
        { every: 1 },
      );
      expect(x.x).toBeGreaterThanOrEqual(0);
      expect(await main((u) => u.preview.landings.at(-1))).toMatchObject({ route: "/about" });
      await invoke("preview:set-view", "pages");
      await until(async () => (await thumbs().count()) === 4);
    },
  );

  test("asking the agent about a page starts the message with its address", async () => {
    await click("/menu", "Ask the agent about it");
    const input = launched.window.getByTestId("message-input");
    await until(async () => (await input.inputValue()) === "On the page /menu: ");
    expect(await input.evaluate((el) => el === document.activeElement)).toBe(true);
  });

  test("a page per record, after the others under its datasource's name, named by its title (Q147, Q164)", async () => {
    const w = launched.window;
    mkdirSync(join(path, "data/posts"), { recursive: true });
    mkdirSync(join(path, "pages/blog"), { recursive: true });
    writeFileSync(
      join(path, "data/posts/_datasource.yaml"),
      "label: Posts\nfields:\n  - name: title\n    kind: text\n  - name: date\n    kind: date\nsort: -date\n",
    );
    writeFileSync(join(path, "data/posts/first.md"), "---\ntitle: First post\ndate: 2026-11-01\n---\nHello.\n");
    writeFileSync(join(path, "data/posts/second.md"), "---\ntitle: Second post\ndate: 2026-11-05\n---\nAgain.\n");
    writeFileSync(
      join(path, "pages/blog/[posts].liquid"),
      "<!doctype html><html><head><title>Post</title></head><body><h1>{{ record.title }}</h1></body></html>",
    );
    await until(async () => (await thumbs().count()) === 6);
    expect(await thumbs().evaluateAll((els) => els.map((e) => e.getAttribute("data-route")))).toEqual([
      "/",
      "/about",
      "/menu",
      "/menu-2",
      "/blog/second",
      "/blog/first",
    ]);
    expect(await w.getByTestId("page-group").allTextContents()).toEqual(["Posts"]);
    await expect(
      w.locator('[data-testid="page-thumb"][data-route="/blog/second"] figcaption').textContent(),
    ).resolves.toContain("Second post");
    const groups = await w
      .getByTestId("page-select")
      .evaluate((el) => [...el.querySelectorAll("optgroup")].map((g) => [g.label, g.children.length]));
    expect(groups).toEqual([["Posts", 2]]);
    // Its menu acts on the record's file.
    await click("/blog/second", "Duplicate");
    expect(readFileSync(join(path, "data/posts/second-2.md"), "utf8")).toContain("Second post");
    await until(async () => (await thumbs().count()) === 7);
    await click("/blog/second-2", "Delete");
    expect(existsSync(join(path, "data/posts/second-2.md"))).toBe(false);
    await until(async () => (await thumbs().count()) === 6);
    await expect(w.getByTestId("page-deleted").textContent()).resolves.toContain("Second post deleted");
    const labels = ((await invoke("history:list")) as { label: string }[]).map((e) => e.label);
    expect(labels).toEqual(expect.arrayContaining(["Record duplicated", "Record deleted"]));
  });
});
