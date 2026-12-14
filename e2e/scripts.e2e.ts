import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";
import { previewDriver } from "./preview-driver.ts";

// A site's own JavaScript and stylesheet (ADR 0011), with the recorded agent's
// bakery: in visitor mode its modules start, with the files they import, on load,
// on what htmx brings and again after each new rendering; in edit mode none of
// it runs and nothing moves (Q242); a changed script loads the page again, a
// changed stylesheet restyles it in place. And what a script of the page can
// reach of the app: nothing.
describe("a site's scripts", () => {
  let launched: LaunchedApp;
  let path: string;
  const { invoke, until, page, settled } = previewDriver(() => launched);
  const write = (file: string, text: string) => {
    mkdirSync(join(path, file, ".."), { recursive: true });
    writeFileSync(join(path, file), text);
  };
  const module = (version: number) => `import "./lib/marker.js";
export function start(root) {
  window.__version = ${version};
  if (root === document) window.__starts = (window.__starts || 0) + 1;
  // The root is the document, or what htmx brought in: an element that may be the one itself.
  const all = root === document ? [...document.querySelectorAll(".more")] : [root, ...root.querySelectorAll(".more")];
  for (const el of all) if (el.matches(".more")) el.dataset.started = "yes";
}
export function stop() {
  window.__stops = (window.__stops || 0) + 1;
}
`;
  const home = (title: string) =>
    `<!doctype html><html lang="en"><head><title>Home</title></head><body><main>
<h1 class="headline">${title}</h1>
<button id="load" hx-get="/fragments/more" hx-target="#more" hx-swap="innerHTML">More</button>
<div id="more"></div>
</main></body></html>`;
  const moving = () => page("document.documentElement.hasAttribute('data-spaka-moving')");
  const animation = () => page("getComputedStyle(document.querySelector('h1')).animationName");

  beforeAll(async () => {
    launched = await launchApp();
    await launched.window.getByTestId("message-input").waitFor();
    await invoke("conversation:send", "A bakery in Lyon. Warm colours please.");
    await until(() => launched.window.locator('[data-testid="agent-message"][data-status="done"]').count(), 30_000);
    path = (await invoke("projects:current")).path;
    await invoke("preview:set-view", "page");
    write("fragments/more.liquid", `<p class="more">Fresh at seven</p>`);
    // A file of its own the module imports, below scripts/: loaded by the import alone.
    write("scripts/lib/marker.js", "window.__lib = (window.__lib || 0) + 1;");
    write("scripts/site.js", module(1));
    write(
      "styles/site.css",
      "@keyframes rise { from { opacity: 0.2; } to { opacity: 1; } }\n.headline { animation: rise 30s infinite; color: rgb(1, 2, 3); }",
    );
    write("pages/index.liquid", home("Bread since 1952"));
    await invoke("preview:navigate", "/");
    await until(() => page("document.querySelector('h1')?.textContent === 'Bread since 1952'"));
  }, 60_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
  });

  test("in visitor mode, the default, the modules start, with what they import (Q253)", async () => {
    await until(() => page("window.__starts >= 1"));
    expect(await moving()).toBe(true);
    expect(await page("window.__lib")).toBe(1);
    expect(await page("window.__version")).toBe(1);
    expect(await animation()).toBe("rise");
    // The site's stylesheet, compiled in the page with Tailwind's.
    expect(await page("getComputedStyle(document.querySelector('h1')).color")).toBe("rgb(1, 2, 3)");
  });

  test("what htmx brings is started too", async () => {
    // A new rendering of the page, after the files written above, puts #more back as the page has it:
    // the click is made again until what it brought stays.
    await until(async () => {
      await page("document.querySelector('#load')?.click()");
      // Brought and started, on a slow machine too, then still there a moment later.
      const started = () => page("document.querySelector('.more')?.dataset.started === 'yes'");
      for (let i = 0; i < 60 && !(await started()); i++) await new Promise((r) => setTimeout(r, 50));
      await new Promise((r) => setTimeout(r, 300));
      return started();
    }, 15_000 * SLOW);
  });

  test("a new rendering stops the modules and starts them again", async () => {
    const before = await page("({ starts: window.__starts, stops: window.__stops || 0 })");
    write("pages/index.liquid", home("Bread since 1953"));
    await until(() => page("document.querySelector('h1')?.textContent === 'Bread since 1953'"));
    await until(async () => (await page("window.__stops || 0")) > before.stops);
    // As many starts again as stops, without loading the page again.
    await until(
      async () => (await page("window.__starts")) - before.starts === (await page("window.__stops")) - before.stops,
    );
  });

  test("a changed stylesheet restyles the page in place; a changed script loads it again", async () => {
    await page("window.__stayed = true");
    write(
      "styles/site.css",
      "@keyframes rise { from { opacity: 0.2; } to { opacity: 1; } }\n.headline { animation: rise 30s infinite; color: rgb(4, 5, 6); }",
    );
    await until(async () => (await page("getComputedStyle(document.querySelector('h1')).color")) === "rgb(4, 5, 6)");
    expect(await page("window.__stayed")).toBe(true);
    write("scripts/site.js", module(2));
    await until(async () => (await page("window.__version")) === 2, 15_000);
    expect(await page("window.__stayed")).toBeUndefined();
  });

  test("in edit mode no script of the site runs and nothing moves (Q242)", async () => {
    await invoke("preview:set-mode", "edit");
    // Leaving visitor mode loads the page again, for HTML no module has changed.
    await until(async () => (await page("window.__lib")) === undefined && !(await moving()));
    await until(() => page("!!document.querySelector('h1')"));
    expect(await animation()).toBe("none");
    expect(await page("window.__version")).toBeUndefined();
    expect(await page("window.__starts")).toBeUndefined();
    // Not one script of the site in the page, nor fetched.
    expect(await page("document.querySelectorAll('script:not([data-spaka-runtime])').length")).toBe(0);
    expect(
      await page("performance.getEntriesByType('resource').filter((e) => e.name.includes('/scripts/')).length"),
    ).toBe(0);
    await invoke("preview:set-mode", "visitor");
    // Until the page has it, the editor keeps the page's own submits and clicks.
    await until(() => page(`document.querySelector("spaka-editor")?.dataset.mode === "visitor"`));
    await until(() => page("window.__version === 2 && window.__lib === 1"));
    expect(await animation()).toBe("rise");
  });

  test("a page opened just as edit mode begins is the one shown: the page left does not come back (Q818)", async () => {
    write("pages/hours.liquid", home("Opening hours"));
    await until(() => page("fetch('/hours').then((r) => r.ok)"));
    const modules = () => page("window.__version === 2 && document.documentElement.hasAttribute('data-spaka-moving')");
    // The page is busy as it's told to leave visitor mode, for which it's loaded again, and as the next one is ready.
    for (let i = 0; i < 3; i++) {
      await until(modules);
      await launched.app.evaluate(async () => {
        // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
        const { preview } = (globalThis as any).spaka;
        void preview.view.webContents.executeJavaScript(
          "setTimeout(() => { const from = performance.now(); while (performance.now() - from < 400); }), true",
        );
        await new Promise((r) => setTimeout(r, 50));
        preview.setMode("edit");
        await preview.navigate("/hours", true);
      });
      await settled();
      expect(await page("[location.pathname, document.querySelector('h1').textContent]")).toEqual([
        "/hours",
        "Opening hours",
      ]);
      await invoke("preview:set-mode", "visitor");
      await invoke("preview:navigate", "/");
      await until(() => page("location.pathname === '/'"));
    }
    rmSync(join(path, "pages/hours.liquid"));
  });

  // Each is on its way for half a second, as from a server module, when edit mode begins.
  for (const [what, go, ends] of [
    ["the page a link leads to", "Object.assign(document.createElement('a'), { href: '/second' }).click()", "/second"],
    ["the page a form is sent to", "POST", "/second"],
    ["the page another address leads to", "location.assign('/old')", "/second"],
    [
      "an answer without a page",
      "location.assign('/none'); setTimeout(() => history.replaceState(null, '', '#here'), 200)",
      "/",
    ],
  ] as const)
    test(`edit mode begins with ${what} on its way (Q818)`, async () => {
      write("pages/second.liquid", home("Second"));
      await until(() => page("fetch('/second').then((r) => r.ok)"));
      await until(() => page("window.__version === 2 && document.documentElement.hasAttribute('data-spaka-moving')"));
      await settled();
      const restore = await launched.app.evaluateHandle((_electron, form) => {
        // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
        const http = (globalThis as any).spaka.preview.server.server as import("node:http").Server;
        type Answer = (req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse) => void;
        const [answer] = http.listeners("request") as Answer[];
        const slow: Answer = (req, res) => {
          if (!["/second", "/old", "/none"].includes(req.url ?? "")) return answer!(req, res);
          setTimeout(() => {
            if (req.url === "/none") return res.writeHead(204).end();
            if (req.url === "/old") return res.writeHead(303, { location: "/second" }).end();
            // A form's address takes what is sent, and shows no page of itself.
            if (form && req.method !== "POST") return res.writeHead(405).end();
            req.method = "GET";
            answer!(req, res);
          }, 500);
        };
        http.removeAllListeners("request");
        http.on("request", slow);
        return () => {
          http.removeAllListeners("request");
          http.on("request", answer!);
          http.closeAllConnections();
        };
      }, go === "POST");
      try {
        const code =
          go === "POST"
            ? "const f = Object.assign(document.createElement('form'), { method: 'post', action: '/second' }); document.body.append(f); f.submit()"
            : go;
        await page("window.__left = true");
        await launched.app.evaluate(async (_electron, code) => {
          // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
          const { preview } = (globalThis as any).spaka;
          const contents = preview.view.webContents as Electron.WebContents;
          const begun = new Promise<void>((r) =>
            contents.once("did-start-navigation", () => {
              preview.setMode("edit");
              r();
            }),
          );
          await contents.mainFrame.executeJavaScript(`setTimeout(() => { ${code} }), true`);
          await begun;
        }, code);
        // In edit mode, on the page that came, or on the one that stayed, loaded again without what its scripts did.
        await until(() =>
          page(
            "!window.__left && !!document.querySelector('h1') && !document.documentElement.hasAttribute('data-spaka-moving')",
          ),
        );
        expect(await page("[location.pathname, window.__version ?? null]")).toEqual([ends, null]);
      } finally {
        await restore.evaluate((put) => put());
        await invoke("preview:set-mode", "visitor");
        await invoke("preview:navigate", "/");
        await until(() => page("location.pathname === '/'"));
        rmSync(join(path, "pages/second.liquid"));
      }
    });

  test("edit mode keeps the page a link led to, while the one before was still loading (Q818)", async () => {
    // An image that never comes: a page with it never stops loading.
    const silent = createServer(() => {});
    await new Promise<void>((r) => silent.listen(0, "127.0.0.1", r));
    const image = `<img src="http://127.0.0.1:${(silent.address() as AddressInfo).port}/never.png" alt="">`;
    write(
      "pages/first.liquid",
      home("First").replace("</main>", `<a id="next" href="/second">Next</a>${image}</main>`),
    );
    write("pages/second.liquid", home("Second").replace("</main>", `${image}</main>`));
    await until(() => page("fetch('/second').then((r) => r.ok)"));
    // The page's own frame: webContents.executeJavaScript waits for a page to have loaded.
    const inFrame = (code: string) =>
      launched.app.evaluate(async (_electron, code) => {
        // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
        const contents = (globalThis as any).spaka.preview.view.webContents as Electron.WebContents;
        // A document that another replaces never answers: asked again then.
        let replaced = () => {};
        const gone = new Promise<undefined>((r) => {
          replaced = () => r(undefined);
        });
        contents.once("did-navigate", replaced);
        try {
          return await Promise.race([contents.mainFrame.executeJavaScript(code), gone]);
        } finally {
          contents.removeListener("did-navigate", replaced);
        }
      }, code);
    const shows = (title: string, moving: boolean) =>
      until(() =>
        inFrame(
          `document.querySelector("h1")?.textContent === "${title}" && document.documentElement.hasAttribute("data-spaka-moving") === ${moving}`,
        ),
      );
    try {
      await launched.app.evaluate(() => {
        // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
        void (globalThis as any).spaka.preview.navigate("/first", true);
      });
      await shows("First", true);
      await inFrame("document.getElementById('next').click(), true");
      await shows("Second", true);
      await invoke("preview:set-mode", "edit");
      const shown = () =>
        inFrame(
          "!document.documentElement.hasAttribute('data-spaka-moving') && document.querySelector('h1') && [location.pathname, document.querySelector('h1').textContent]",
        );
      expect(await until(shown)).toEqual(["/second", "Second"]);
    } finally {
      silent.closeAllConnections();
      silent.close();
      for (const name of ["first", "second"]) rmSync(join(path, `pages/${name}.liquid`));
      await invoke("preview:set-mode", "visitor");
      await invoke("preview:navigate", "/");
      await until(() => page("location.pathname === '/'"));
    }
  });

  test("a script of the page reaches nothing of the app (ADR 0011)", async () => {
    const reach = await page(`(() => ({
      require: typeof require, process: typeof process, module: typeof module, spaka: typeof window.spaka,
      ipcRenderer: typeof window.ipcRenderer, electron: typeof window.electron, bridge: typeof window.__spakaBridge,
      opener: window.opener === null || window.opener === undefined,
      editorRoot: document.querySelector('spaka-editor') ? 'host' : 'none',
    }))()`);
    expect(reach).toEqual({
      require: "undefined",
      process: "undefined",
      module: "undefined",
      spaka: "undefined",
      ipcRenderer: "undefined",
      electron: "undefined",
      bridge: "undefined",
      opener: true,
      editorRoot: "host",
    });
    // A window it opens is refused.
    expect(await page("window.open('/') === null")).toBe(true);
    // Its own files only: the preview serves nothing above the project.
    expect(await page("fetch('/../../../../etc/hosts').then((r) => r.status)")).toBe(404);
    expect(await page("fetch('/%2e%2e/%2e%2e/etc/hosts').then((r) => r.status)")).toBe(404);
    // The project was not changed by any of it.
    expect(readFileSync(join(path, "pages/index.liquid"), "utf8")).toContain("Bread since 1953");
  });
});
