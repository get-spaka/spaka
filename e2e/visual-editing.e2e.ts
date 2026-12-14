import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { slow } from "../apps/desktop/src/main/test-wait.ts";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";
import { previewDriver } from "./preview-driver.ts";

/** The checks that place or capture the preview's native view: a CI runner's hidden window does not lay it out as a screen does. */
const ON_A_SCREEN = !process.env.CI;

// Editing in the preview (Q90, Q91, Q99), with the recorded agent and the
// pointer and keyboard sent to the preview as input events, in the
// background: hover, select, act, edit a text in place, the shared part's
// marker, the visitor's view, the widths, and the pause while the agent works.
describe("editing in the preview", () => {
  let launched: LaunchedApp;
  let path: string;
  const { invoke, until, page, input, center, click, typeText, key, drawn, picture } = previewDriver(() => launched);
  const home = () => readFileSync(join(path, "pages/index.liquid"), "utf8");
  /** Selects what contains the selected element, and waits for the bar drawn for it: a click too many goes past it. */
  const up = async () => {
    const drawnAgain = page(`new Promise((done) => {
      const bar = document.querySelector('spaka-editor').shadowRoot.querySelector('.bar');
      new MutationObserver((_, seen) => { seen.disconnect(); done(true); }).observe(bar, { childList: true });
    })`);
    await click('[data-testid="editor-parent"]', true);
    await drawnAgain;
  };
  beforeAll(async () => {
    launched = await launchApp();
    await launched.window.getByTestId("message-input").waitFor();
    await invoke("conversation:send", "A bakery in Lyon. Warm colours please.");
    await until(() => launched.window.locator('[data-testid="agent-message"][data-status="done"]').count(), 30_000);
    // The bakery has two pages: the preview went to all of them (Q131); these checks are on one.
    await invoke("preview:set-view", "page");
    path = (await invoke("projects:current")).path;
    await invoke("preview:navigate", "/");
    await until(() => page("!!document.querySelector('spaka-editor') && location.pathname === '/'"));
    // Edit mode: the preview opens in visitor mode (Q253).
    await invoke("preview:set-mode", "edit");
  }, 60_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
  });

  test("hovering outlines an element; a click selects it, and a link does not navigate", async () => {
    const { x, y } = await center("h1");
    await input([{ type: "mouseMove", x, y }]);
    await until(() => drawn(".hover"));
    await click("a[href]");
    await until(() => drawn(".bar"));
    expect(await page("location.pathname + location.hash")).toBe("/");
    expect(
      await page(`!!document.querySelector('spaka-editor').shadowRoot.querySelector('[data-testid="editor-link"]')`),
    ).toBe(true);
  });

  test("a button of the bar shows its tooltip of Spaka's own, not the native title (Q329)", async () => {
    const shadow = "document.querySelector('spaka-editor').shadowRoot";
    const { x, y } = await page(`(() => {
      const r = ${shadow}.querySelector('[data-testid="editor-link"]').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    await input([{ type: "mouseMove", x, y }]);
    await until(() => page(`${shadow}.querySelector('[data-testid="editor-tip"]').style.display === 'block'`));
    expect(await page(`${shadow}.querySelector('[data-testid="editor-tip"]').textContent`)).toBe(
      await page(`${shadow}.querySelector('[data-testid="editor-link"]').getAttribute('aria-label')`),
    );
    expect(await page(`${shadow}.querySelector('[data-testid="editor-link"]').hasAttribute('title')`)).toBe(false);
    await input([{ type: "mouseMove", x: 5, y: 5 }]);
    await until(() => page(`${shadow}.querySelector('[data-testid="editor-tip"]').style.display === 'none'`));
  });

  test("the selection's outline follows its element as the page scrolls", async () => {
    // The recorded page is short: room below it to scroll.
    await page(
      "document.body.insertAdjacentHTML('beforeend', '<div id=\"room\" style=\"height: 3000px\"></div>'), true",
    );
    await click("section:nth-of-type(2) p");
    await until(() => drawn(".selected"));
    const gap = () =>
      page(`(() => {
        const box = document.querySelector('spaka-editor').shadowRoot.querySelector('.selected').getBoundingClientRect();
        const el = document.querySelector('section:nth-of-type(2) p').getBoundingClientRect();
        return Math.abs(box.top - el.top) + Math.abs(box.left - el.left);
      })()`);
    expect(await gap()).toBeLessThan(4);
    await page("window.scrollTo(0, 250), true");
    await until(async () => (await page("window.scrollY")) > 200);
    await until(async () => (await gap()) < 4);
    await page("window.scrollTo(0, 0), document.getElementById('room').remove(), true");
    await key("Escape");
  });

  test("a text edited in place is written into the page's file", async () => {
    await click("h1", false, 2);
    await until(() => page("document.querySelector('h1').isContentEditable"));
    await key("End");
    await typeText(" & co");
    await key("Enter");
    await until(async () => /<h1[^>]*>[^<]* &amp; co<\/h1>/.test(home()));
    expect(await page("document.querySelector('h1').isContentEditable")).toBe(false);
    const entries = await invoke("history:list");
    expect(entries.at(-1)).toMatchObject({ kind: "hand", label: "Text changed" });
  });

  test("Escape gives the text back as it was", async () => {
    const before = home();
    await click("h1", false, 2);
    await until(() => page("document.querySelector('h1').isContentEditable"));
    await typeText("zzz");
    await key("Escape");
    await until(async () => !(await page("document.querySelector('h1').isContentEditable")));
    expect(await page("document.querySelector('h1').textContent")).not.toContain("zzz");
    expect(home()).toBe(before);
  });

  test("a section is reached from its content and moved down", async () => {
    const before = home();
    await click("section h2, section p");
    await until(() => drawn(".bar"));
    // Up to the section itself.
    for (let i = 0; i < 4; i++) {
      const isSection = await page(
        `!!document.querySelector('spaka-editor').shadowRoot.querySelector('[data-testid="editor-down"]')`,
      );
      if (isSection) break;
      await up();
    }
    await picture("editor-section-selected");
    await click('[data-testid="editor-down"]', true);
    await until(async () => home() !== before);
    const order = (src: string) => [...src.matchAll(/<section[^>]*>/g)].map((m) => m[0]);
    expect(order(home())).toEqual([order(before)[1], order(before)[0], ...order(before).slice(2)]);
  });

  test("a section dragged by its handle goes where the line shows", async () => {
    const before = home();
    const order = (src: string) => [...src.matchAll(/<section[^>]*>/g)].map((m) => m[0]);
    // The first section, reached from its heading.
    await click("section h1, section h2");
    await until(() => drawn(".bar"));
    for (let i = 0; i < 4; i++) {
      if (
        await page(`!!document.querySelector('spaka-editor').shadowRoot.querySelector('[data-testid="editor-drag"]')`)
      )
        break;
      await up();
    }
    const from = await center('[data-testid="editor-drag"]', true);
    const bottom = (await page(
      "Math.round(document.querySelector('section:last-of-type').getBoundingClientRect().bottom - 4)",
    )) as number;
    const steps = [0.25, 0.5, 0.75, 1].map((f) => ({
      type: "mouseMove",
      x: from.x,
      y: Math.round(from.y + (bottom - from.y) * f),
      button: "left",
      modifiers: ["leftButtonDown"],
    }));
    await input([
      { type: "mouseMove", ...from },
      { type: "mouseDown", ...from, button: "left", clickCount: 1 },
      ...steps,
    ]);
    await until(() => drawn('[data-testid="insertion-line"]'));
    await picture("editor-drag-line");
    await input([{ type: "mouseUp", x: from.x, y: bottom, button: "left", clickCount: 1 }]);
    await until(async () => home() !== before);
    const was = order(before);
    expect(order(home())).toEqual([...was.slice(1), was[0]]);
    expect(await drawn('[data-testid="insertion-line"]')).toBe(false);
  });

  test("an element of a shared part shows that it changes every page using it", async () => {
    mkdirSync(join(path, "parts"), { recursive: true });
    writeFileSync(join(path, "parts/notice.liquid"), '<p id="notice">Closed on Mondays</p>\n');
    for (const file of ["pages/index.liquid", "pages/menu.liquid"]) {
      const src = readFileSync(join(path, file), "utf8");
      writeFileSync(join(path, file), src.replace(/<body([^>]*)>/, "<body$1>\n  {% render 'notice' %}"));
    }
    await until(() => page("!!document.querySelector('#notice')"));
    await click("#notice");
    await until(() => drawn('[data-testid="editor-shared"]'));
    await picture("editor-shared-part");
    expect(
      await page(
        `document.querySelector('spaka-editor').shadowRoot.querySelector('[data-testid="editor-shared"]').textContent`,
      ),
    ).toBe("Shared part: changes every page that uses it (2 pages)");
  });

  test("in the visitor's view, a link works", async () => {
    await launched.window.getByTestId("mode-visitor").click();
    await until(
      async () => (await launched.window.getByTestId("mode-visitor").getAttribute("aria-pressed")) === "true",
    );
    try {
      await click('a[href="#hours"]');
      await until(() => page("location.hash === '#hours'"));
      expect(await drawn(".bar")).toBe(false);
    } finally {
      await launched.window.getByTestId("mode-edit").click();
    }
  });

  test.runIf(ON_A_SCREEN)(
    "a phone and a tablet at their own size, whole in the column, upright or sideways (Q110)",
    async () => {
      // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
      const bounds = () => launched.app.evaluate(() => (globalThis as any).spaka.preview.view.getBounds());
      const wide = await bounds();
      const sized = async (w: number, h: number) => {
        await until(async () => (await page("innerWidth")) === w && (await page("innerHeight")) === h, 5_000);
        const b = await bounds();
        // Drawn smaller to fit, keeping the device's proportions, centred.
        expect(Math.abs(b.width / b.height - w / h)).toBeLessThan(0.02);
        expect(b.width).toBeLessThanOrEqual(w);
        expect(b.height).toBeLessThan(wide.height);
        expect(Math.abs(b.x + b.width / 2 - (wide.x + wide.width / 2))).toBeLessThanOrEqual(1);
      };
      await launched.window.getByTestId("width-phone").click();
      await sized(393, 852);
      await launched.window.getByTestId("rotate").click();
      await sized(852, 393);
      await launched.capture("preview-phone-sideways");
      await launched.window.getByTestId("width-tablet").click();
      await sized(1180, 820);
      await launched.window.getByTestId("rotate").click();
      await sized(820, 1180);
      // A page loaded anew keeps the device's size.
      await invoke("preview:reload");
      await new Promise((r) => setTimeout(r, 300));
      await sized(820, 1180);
      await launched.capture("preview-tablet");
      await launched.window.getByTestId("width-fit").click();
      await until(async () => (await bounds()).width === wide.width);
      await until(async () => (await page("innerWidth")) === wide.width);
    },
  );

  test.runIf(ON_A_SCREEN)("a computer zoomed out: laid out 1440 wide, drawn in the whole column", async () => {
    // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
    const bounds = () => launched.app.evaluate(() => (globalThis as any).spaka.preview.view.getBounds());
    const column = await bounds();
    await launched.window.getByTestId("width-desktop").click();
    await until(async () => (await page("innerWidth")) === Math.max(1440, column.width), 5_000);
    const b = await bounds();
    expect(b.width).toBe(column.width);
    expect(b.height).toBe(column.height);
    // A computer does not turn.
    expect(await launched.window.getByTestId("rotate").isDisabled()).toBe(true);
    await launched.window.getByTestId("width-fit").click();
    await until(async () => (await page("innerWidth")) === column.width);
  });

  test.runIf(ON_A_SCREEN)(
    "at a larger text size, a device's page still fills its view, no band beside it",
    async () => {
      // By the menu's accelerators: at that text size the bar is compact, its screens in its menu.
      const byMenu = (accelerator: string) =>
        launched.app.evaluate(({ Menu }, accelerator) => {
          const find = (items: Electron.MenuItem[]): Electron.MenuItem | undefined => {
            for (const i of items) {
              if (i.accelerator === accelerator) return i;
              const inner = i.submenu && find(i.submenu.items);
              if (inner) return inner;
            }
          };
          find(Menu.getApplicationMenu()?.items ?? [])?.click();
        }, accelerator);
      const screens = {
        tablet: "Alt+CommandOrControl+2",
        phone: "Alt+CommandOrControl+3",
        desktop: "Alt+CommandOrControl+1",
      };
      const fills = () =>
        launched.app.evaluate(() => {
          // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
          const { view, device } = (globalThis as any).spaka.preview;
          return !!device && Math.abs(device.width * device.scale - view.getBounds().width) <= 1;
        });
      await byMenu("CommandOrControl+Plus");
      try {
        for (const accelerator of Object.values(screens)) {
          await byMenu(accelerator);
          await until(fills, 5_000);
        }
      } finally {
        await byMenu("CommandOrControl+0");
        await launched.window.getByTestId("width-fit").click();
      }
    },
  );

  test("the page at full width hides the sidebar and the conversation; Escape brings them back", async () => {
    const { window } = launched;
    await window.getByTestId("preview-only").click();
    await window.getByTestId("conversation").waitFor({ state: "hidden" });
    await expect(window.getByTestId("sidebar").count()).resolves.toBe(0);
    if (ON_A_SCREEN) {
      // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
      const bounds = () => launched.app.evaluate(() => (globalThis as any).spaka.preview.view.getBounds());
      const full = await window.evaluate(() => innerWidth);
      await until(async () => (await bounds()).width === full);
    }
    await window.keyboard.press("Escape");
    await window.getByTestId("conversation").waitFor();
    await window.getByTestId("sidebar").waitFor();
  });

  test("while the agent works, a pill says so at the bottom of the page, and its Stop stops the agent (Q391)", async () => {
    // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
    await launched.app.evaluate(() => (globalThis as any).spaka.preview.setPaused(true));
    await until(() => drawn(".working"));
    expect(await page("document.querySelector('spaka-editor').shadowRoot.querySelector('.working').textContent")).toBe(
      "Agent working· editing pausedStop",
    );
    await new Promise((r) => setTimeout(r, 400)); // its rise
    await picture("agent-working-pill");
    const stopped = await launched.app.evaluate(async () => {
      // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
      const { agent } = (globalThis as any).spaka;
      const stop = agent.stop;
      let id: string | undefined;
      agent.stop = async (projectId: string) => {
        id = projectId;
      };
      (globalThis as { stopWait?: () => Promise<boolean> }).stopWait = async () => {
        for (let i = 0; i < 1200 && !id; i++) await new Promise((r) => setTimeout(r, 50));
        agent.stop = stop;
        return typeof id === "string" && id.length > 0;
      };
      return true;
    });
    expect(stopped).toBe(true);
    await click(".working button", true);
    expect(await launched.app.evaluate(() => (globalThis as { stopWait?: () => Promise<boolean> }).stopWait!())).toBe(
      true,
    );
    // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
    await launched.app.evaluate(() => (globalThis as any).spaka.preview.setPaused(false));
    await until(async () => !(await drawn(".working")));
  });

  test("while the agent works the page takes no click or key in visitor mode, and still scrolls (Q410)", async () => {
    await invoke("preview:set-mode", "visitor");
    await until(() => page("document.querySelector('spaka-editor').dataset.mode === 'visitor'"));
    // As it was on a retry too: one room, and each event counted once.
    await page(
      `(() => {
        document.getElementById('room')?.remove();
        document.body.insertAdjacentHTML('beforeend', '<div id="room" style="height: 3000px"><input id="field"></div>');
        if (!window.seen) for (const type of ['click', 'keydown']) addEventListener(type, (e) => seen.push(type));
        window.seen = [];
        window.scrollTo(0, 0);
        return true;
      })()`,
    );
    // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
    await launched.app.evaluate(() => (globalThis as any).spaka.preview.setPaused(true));
    await until(() => drawn('[data-testid="page-shield"]'));
    await click("a[href]");
    await key("x");
    const { x, y } = await center("h1");
    // The wheel again until the page moves, as one would: on a busy runner the page in the
    // background can miss a single turn of it (issue #126).
    await until(async () => {
      await input([{ type: "mouseWheel", x, y, deltaX: 0, deltaY: -400, canScroll: true }]);
      return (await page("window.scrollY")) > 100;
    });
    expect(await page("location.pathname")).toBe("/");
    expect(await page("seen")).toEqual([]);
    // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
    await launched.app.evaluate(() => (globalThis as any).spaka.preview.setPaused(false));
    await until(async () => !(await drawn('[data-testid="page-shield"]')));
    await click("#field");
    await key("x");
    await until(async () => (await page("seen.join()")) === "click,keydown");
    await page("window.scrollTo(0, 0), document.getElementById('room').remove(), true");
    await invoke("preview:set-mode", "edit");
    await until(() => page("document.querySelector('spaka-editor').dataset.mode === 'edit'"));
  });

  test.runIf(ON_A_SCREEN)(
    "while the agent works nothing is selected; a capture for the agent leaves the drawings out",
    async () => {
      await invoke("preview:navigate", "/");
      await until(() => page("location.pathname === '/'"));
      // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
      await launched.app.evaluate(() => (globalThis as any).spaka.preview.setPaused(true));
      await click("h1");
      await new Promise((r) => setTimeout(r, 200));
      expect(await drawn(".bar")).toBe(false);
      // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
      await launched.app.evaluate(() => (globalThis as any).spaka.preview.setPaused(false));
      await click("h1");
      await until(() => drawn(".bar"));
      const started = performance.now();
      const shown = await launched.app.evaluate(async () => {
        // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for checks
        const preview = (globalThis as any).spaka.preview;
        let during = "";
        const send = preview.send.bind(preview);
        preview.send = (m: { type: string }) => {
          send(m);
          if (m.type === "chrome") during += m.type;
        };
        await preview.capture();
        preview.send = send;
        return during;
      });
      expect(shown).toBe("chromechrome");
      expect(performance.now() - started).toBeLessThan(slow(1000));
      await until(() => drawn(".bar"));
    },
  );
});
