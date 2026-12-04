import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { PALETTES } from "../apps/desktop/src/shared/palettes.ts";
import { type LaunchedApp, launchApp, runsDir, SLOW } from "./app.ts";
import { previewDriver } from "./preview-driver.ts";

// The gallery's review sheets (Q203): each block of a kind drawn by the app's
// own thumbnails under three palettes, light, dark and colorful, side by
// side, one picture per kind in e2e/.runs/gallery-sheets/. Run only when asked:
//   SPAKA_GALLERY_SHEET=1 (every kind) or SPAKA_GALLERY_SHEET=hero,faq
// An app's blocks (Q717) are drawn in a project made with Basecoat:
//   SPAKA_GALLERY_SHEET=app (every app kind) or SPAKA_GALLERY_SHEET=app-lists,app-states
const asked = process.env.SPAKA_GALLERY_SHEET ?? "";
/** An app's one interface family, in both roles. */
const GEIST = '"Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
const APP_FONTS = { "--theme-font-heading": GEIST, "--theme-font-body": GEIST };
const app = asked === "app" || asked.split(",").some((k) => k.startsWith("app-"));
const SHEET_PALETTES = ["paper", "midnight", "citrus"];
const outDir = join(runsDir, "gallery-sheets");

describe.skipIf(!asked)("the gallery's review sheets", () => {
  let launched: LaunchedApp;
  const { invoke, until } = previewDriver(() => launched);

  beforeAll(async () => {
    launched = await launchApp();
    await launched.window.getByTestId("message-input").waitFor();
    await invoke("conversation:send", "A bakery in Lyon. Warm colours please.");
    await until(() => launched.window.locator('[data-testid="agent-message"][data-status="done"]').count(), 30_000);
    if (app) {
      const path = (await invoke("projects:current")).path as string;
      const manifest = JSON.parse(readFileSync(join(path, "package.json"), "utf8"));
      writeFileSync(join(path, "package.json"), JSON.stringify({ ...manifest, spaka: { kit: "basecoat" } }, null, 2));
      await until(async () =>
        ((await invoke("gallery:list")) as { kind: string }[]).some((b) => b.kind.startsWith("app-")),
      );
    }
  }, 60_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
  });

  test(
    "one sheet per kind, every block under three palettes",
    async () => {
      type Block = { id: string; kind: string; name: string; data?: { name: string; family: string } };
      const blocks = ((await invoke("gallery:list")) as Block[]).filter(
        (b) => asked === "1" || (asked === "app" && b.kind.startsWith("app-")) || asked.split(",").includes(b.kind),
      );
      expect(blocks.length).toBeGreaterThan(0);
      const path = (await invoke("projects:current")).path as string;
      const drawn = new Map<string, string[]>();
      for (const id of SHEET_PALETTES) {
        const colors = PALETTES.find((p) => p.id === id)!.colors;
        // An app has one interface family for both roles (Q708): its blocks are drawn in Geist, as Shim is.
        await invoke("theme:apply", { ...colors, ...(app ? APP_FONTS : {}) });
        await until(
          async () => readFileSync(join(path, "theme.css"), "utf8").includes(colors["--theme-color-primary"]),
          5_000,
        );
        for (const b of blocks) drawn.set(b.id, [...(drawn.get(b.id) ?? []), await invoke("gallery:thumbnail", b.id)]);
      }

      mkdirSync(outDir, { recursive: true });
      const kinds = [...new Set(blocks.map((b) => b.kind))];
      for (const kind of kinds) {
        const rows = blocks
          .filter((b) => b.kind === kind)
          .map(
            (
              b,
            ) => `<div class="row"><p><b>${b.name}</b> · ${b.id}${b.data ? ` · data: ${b.data.name} (${b.data.family})` : ""}</p>
<div class="cols">${drawn
              .get(b.id)!
              .map((src) => `<img src="${src}">`)
              .join("")}</div></div>`,
          )
          .join("\n");
        const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;padding:24px;font:14px system-ui;background:#e5e5e5;color:#111}
h1{font-size:20px;margin:0 0 4px} .legend{margin:0 0 16px;color:#555}
.row{margin-bottom:28px} .row p{margin:0 0 6px} .cols{display:grid;grid-template-columns:repeat(3,480px);gap:12px;align-items:start}
img{width:480px;display:block;border:1px solid #bbb;background:#fff}
</style></head><body><h1>${kind}</h1><p class="legend">${SHEET_PALETTES.join(" · ")}</p>${rows}</body></html>`;
        const file = join(outDir, `${kind}.html`);
        writeFileSync(file, html);
        // A window of its own, never shown, pictured whole.
        const opened = launched.app.waitForEvent("window", (page) => page.url().endsWith(`/${kind}.html`));
        await launched.app.evaluate(async ({ BrowserWindow }, target) => {
          const win = new BrowserWindow({ show: false, width: 1560, height: 900 });
          await win.loadFile(target);
        }, file);
        const page = await opened;
        await page.screenshot({ path: join(outDir, `${kind}.png`), fullPage: true });
        await page.close();
      }
    },
    600_000 * SLOW,
  );

  // An app's blocks on a phone (Q717): each at 390 px, under the last palette, side by side, one picture per kind,
  // and the blocks wider than the screen named in e2e/.runs/gallery-sheets/phone-overflow.json.
  test.runIf(app)(
    "an app's blocks on a phone, none wider than the screen",
    async () => {
      const ids = ((await invoke("gallery:list")) as { id: string; kind: string }[]).filter(
        (b) => (asked === "app" && b.kind.startsWith("app-")) || asked.split(",").includes(b.kind),
      );
      const origin = new URL(
        await launched.app.evaluate(() =>
          (
            globalThis as unknown as { spaka: { preview: { view: { webContents: { getURL(): string } } } } }
          ).spaka.preview.view.webContents.getURL(),
        ),
      ).origin;
      mkdirSync(outDir, { recursive: true });
      const wide: Record<string, { width: number; out: string[] }> = {};
      const shots = new Map<string, string[]>();
      for (const b of ids) {
        const shot = (await launched.app.evaluate(
          async ({ BrowserWindow }, { url }) => {
            const win = new BrowserWindow({ show: false, width: 390, height: 844 });
            await win.loadURL(url);
            // The page styled by Tailwind in the page, which takes a moment after the load.
            await new Promise((r) => setTimeout(r, 1500));
            const width = (await win.webContents.executeJavaScript("document.documentElement.scrollWidth")) as number;
            // What sticks out, for a block wider than the screen: its innermost elements past the right edge.
            const out = (await win.webContents.executeJavaScript(
              "[...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > 391 && (e.parentElement?.getBoundingClientRect().right ?? 0) <= 391).slice(0, 3).map((e) => e.outerHTML.slice(0, 160))",
            )) as string[];
            const height = (await win.webContents.executeJavaScript(
              "Math.min(1600, document.documentElement.scrollHeight)",
            )) as number;
            win.setContentSize(390, height);
            await new Promise((r) => setTimeout(r, 200));
            const image = await win.webContents.capturePage();
            win.destroy();
            return { width, out, png: image.toDataURL() };
          },
          { url: `${origin}/__spaka/block/${b.id}` },
        )) as { width: number; out: string[]; png: string };
        if (shot.width > 390) wide[b.id] = { width: shot.width, out: shot.out };
        shots.set(b.kind, [
          ...(shots.get(b.kind) ?? []),
          `<figure><img src="${shot.png}"><figcaption>${b.id}</figcaption></figure>`,
        ]);
      }
      writeFileSync(join(outDir, "phone-overflow.json"), JSON.stringify(wide, null, 2));
      for (const [kind, figures] of shots) {
        const file = join(outDir, `${kind}-phone.html`);
        writeFileSync(
          file,
          `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:16px;font:12px system-ui;background:#e5e5e5}
.g{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start} figure{margin:0;width:390px} img{width:390px;display:block;border:1px solid #bbb}</style></head>
<body><div class="g">${figures.join("")}</div></body></html>`,
        );
        const opened = launched.app.waitForEvent("window", (page) => page.url().endsWith(`/${kind}-phone.html`));
        await launched.app.evaluate(async ({ BrowserWindow }, target) => {
          const win = new BrowserWindow({ show: false, width: 1660, height: 900 });
          await win.loadFile(target);
        }, file);
        const page = await opened;
        await page.screenshot({ path: join(outDir, `${kind}-phone.png`), fullPage: true });
        await page.close();
      }
      expect(wide).toEqual({});
    },
    600_000 * SLOW,
  );
});
