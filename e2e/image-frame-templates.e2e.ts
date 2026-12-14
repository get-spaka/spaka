// The image frame (Q547) on the templates' own images: a zoomed image keeps
// its corners, an arch (Corner's rounded-t-full) as a rounded box (Aspect's).
// The cut carries them alone: the image's own would be scaled with it.
import { cpSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";
import { previewDriver } from "./preview-driver.ts";

const templates = join(import.meta.dirname, "../apps/desktop/templates");
const CASES = [
  { id: "corner", route: "/story", src: "/media/scored-crust.jpg", file: "pages/story.liquid", round: "9999px 9999px" },
  { id: "aspect", route: "/brokers", src: "/media/office.jpg", file: "pages/brokers/index.liquid", round: "2.96px" },
];

describe("the image frame on the templates' images", () => {
  let launched: LaunchedApp;
  const { invoke, until, page, click, input, drawn, settled } = previewDriver(() => launched);
  beforeAll(async () => {
    launched = await launchApp();
  }, 60_000 * SLOW);
  afterAll(async () => {
    await launched?.close();
  });

  for (const c of CASES)
    test(
      `${c.id}: a zoomed image keeps its own corners`,
      async () => {
        const project = (await invoke("projects:create", c.id)) as { id: string; path: string };
        cpSync(join(templates, c.id), project.path, {
          recursive: true,
          filter: (p) => !/[\\/](pictures|node_modules|CHANGELOG\.md|template\.json)$/.test(p),
        });
        await invoke("projects:close");
        await invoke("projects:open", project.id);
        await until(() => page("!!document.querySelector('spaka-editor')"), 60_000);
        await settled();
        await invoke("preview:set-mode", "edit");
        await invoke("preview:navigate", c.route);
        await until(() => page(`location.pathname === ${JSON.stringify(c.route)}`));
        await settled();
        const img = (read: string) =>
          page(
            `(() => { const el = document.querySelector(${JSON.stringify(`img[src^="${c.src}"]`)}); return ${read}; })()`,
          );
        await until(() => img("!!el?.complete"), 60_000);
        expect(await img("getComputedStyle(el).borderRadius")).not.toBe("0px");
        const select = async () => {
          await img("(el.scrollIntoView({ block: 'center' }), true)");
          const at = (await until(() =>
            img(
              "(() => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()",
            ),
          )) as { x: number; y: number };
          await input([
            { type: "mouseMove", ...at },
            { type: "mouseDown", ...at, button: "left", clickCount: 1 },
            { type: "mouseUp", ...at, button: "left", clickCount: 1 },
          ]);
        };
        await select();
        await until(() =>
          page(`!!document.querySelector('spaka-editor').shadowRoot.querySelector('[data-testid="editor-frame"]')`),
        );
        await click('[data-testid="editor-frame"]', true);
        await until(() => drawn('[data-testid="frame-pop"]'));
        await click('[data-testid="frame-pos-100-0"]', true);
        await click('[data-testid="frame-zoom"]', true);
        await until(() => img("el.style.transform.startsWith('scale(')"));
        // While it is set, the cut rounds it, its own corners squared: they would be scaled with it.
        expect(await img("getComputedStyle(el).borderRadius")).toBe("0px");
        expect(await img("el.style.clipPath")).toContain(" round ");
        const before = readFileSync(join(project.path, c.file), "utf8");
        await click('[data-testid="frame-save"]', true);
        await until(async () => readFileSync(join(project.path, c.file), "utf8") !== before, 20_000);
        // Written with the corners read before the panel squared them.
        const tag = new RegExp(`<img src="${c.src}[^>]*>`).exec(readFileSync(join(project.path, c.file), "utf8"))?.[0];
        expect(tag).toContain("rounded-none!");
        expect(tag).toContain(`_round_${c.round.replace(/ /g, "_")}`);
        // Set again at once, before the page is drawn again with what was saved: the corners
        // read then are still the template's, not the squared ones the panel left on the image.
        const saved = readFileSync(join(project.path, c.file), "utf8");
        // On a slow machine the page may be drawn again in the middle of it, which closes the panel: set once more then.
        const written = () => readFileSync(join(project.path, c.file), "utf8") !== saved;
        const soon = async (done: () => Promise<boolean>) => {
          for (let i = 0; i < 40 && !(await done()); i++) await new Promise((r) => setTimeout(r, 50));
          return done();
        };
        await until(async () => {
          if (written()) return true;
          const open = () => drawn('[data-testid="frame-pop"]') as Promise<boolean>;
          if (!(await open())) {
            // Its place in the file moved as it was saved: another element may be selected in its stead, or none.
            const button = `document.querySelector('spaka-editor').shadowRoot.querySelector('[data-testid="editor-frame"]')`;
            if (!(await drawn(".bar")) || !(await page(`!!${button}`))) {
              await select();
              if (!(await soon(() => page(`!!${button}`) as Promise<boolean>))) return false;
            }
            await click('[data-testid="editor-frame"]', true);
            if (!(await soon(open))) return false;
          }
          await click('[data-testid="frame-pos-0-0"]', true);
          await click('[data-testid="frame-save"]', true);
          return soon(async () => written());
        }, 20_000);
        const again = new RegExp(`<img src="${c.src}[^>]*>`).exec(
          readFileSync(join(project.path, c.file), "utf8"),
        )?.[0];
        expect(again).toContain("[transform-origin:0%_0%]!");
        expect(again).toContain(`_round_${c.round.replace(/ /g, "_")}`);
        expect(again?.match(/rounded-none!/g)).toHaveLength(1);
        await until(() => img("el.style.transform === '' && getComputedStyle(el).transform !== 'none'"), 20_000);
        expect(await img("getComputedStyle(el).clipPath")).toContain(` round ${c.round}`);
        await invoke("projects:close");
      },
      120_000 * SLOW,
    );
});
