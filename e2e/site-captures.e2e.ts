import { execFileSync } from "node:child_process";
import { linkSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { describe, expect, test } from "vitest";
import { type LaunchedApp, launchApp, SLOW } from "./app.ts";
import { fakeHosting } from "./fake-hosting.ts";
import { previewDriver } from "./preview-driver.ts";

// The real app photographed for the public site (public site plan, slice 4):
// a website made from Spindle with a played-back agent, each view pictured in
// the dark appearance and the light one, the interface and the page's native
// views laid at their places, into apps/site/src/assets/app/<appearance>/;
// then two short videos in the dark appearance, recorded frame by frame, into
// apps/site/public/videos/. Run only when asked, after building the app as
// `pnpm e2e` does:
//   SPAKA_SITE_CAPTURES=1 pnpm exec vitest run --config e2e/vitest.config.ts e2e/site-captures.e2e.ts
const asked = process.env.SPAKA_SITE_CAPTURES === "1";
const sharp = createRequire(join(import.meta.dirname, "../apps/desktop/package.json"))("sharp");
const site = join(import.meta.dirname, "../apps/site");
const PICTURES = join(site, "src/assets/app");
const VIDEOS = join(site, "public/videos");
const FFMPEG = process.env.SPAKA_FFMPEG || "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg";
/** The window's content, as a maker's 15-inch screen shows it. */
const SIZE = { width: 1440, height: 900 };
const VIDEO = { width: 1280, height: 800 };
/** A picture heavier than this is written again at a lower quality. */
const PICTURE_BUDGET = 600 * 1024;
const VIDEO_BUDGET = 2.5 * 1024 * 1024;
const APPEARANCES = ["dark", "light"] as const;

// The played-back agent: the website's first turn, then the change the
// building video shows. Its writes are done again in the website's folder.
const ROOT = "/recorded/halinas";
const MESSAGE =
  "A website for Halina’s, our lunch counter on Lincoln Avenue in Milwaukee. Pierogi every day, a fish fry on Fridays.";
const CHANGE = "Make it warmer: tomato red instead of the teal. And we’re open on Mondays now.";
const NEW_TAGLINE = "Pierogi every day. Fish fry on Fridays.";

type Line = { t: number; m: Record<string, unknown> };
const event = (t: number, e: Record<string, unknown>): Line => ({
  t,
  m: { type: "stream_event", parent_tool_use_id: null, event: e },
});
/** The agent's words, streamed a word every `every` milliseconds. */
function say(t: number, text: string, every = 20): Line[] {
  const words = text.split(/(?<= )/);
  return [
    event(t, { type: "message_start", message: {} }),
    event(t + 5, { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }),
    ...words.map((word, i) =>
      event(t + 10 + i * every, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: word } }),
    ),
    event(t + 20 + words.length * every, { type: "content_block_stop", index: 0 }),
  ];
}
/** A tool call: shown at `t`, done (its write applied) 400 ms later. */
function call(t: number, id: string, name: string, input: Record<string, unknown>): Line[] {
  return [
    event(t, { type: "message_start", message: {} }),
    event(t + 10, { type: "content_block_start", index: 0, content_block: { type: "tool_use", id, name, input: {} } }),
    event(t + 100, {
      type: "content_block_delta",
      index: 0,
      delta: { type: "input_json_delta", partial_json: JSON.stringify(input) },
    }),
    event(t + 300, { type: "content_block_stop", index: 0 }),
    {
      t: t + 400,
      m: {
        type: "assistant",
        parent_tool_use_id: null,
        message: { role: "assistant", content: [{ type: "tool_use", id, name, input }] },
      },
    },
    {
      t: t + 500,
      m: {
        type: "user",
        parent_tool_use_id: null,
        message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: "done" }] },
      },
    },
  ];
}
const edit = (file: string, old_string: string, new_string: string) => ({
  file_path: `${ROOT}/${file}`,
  old_string,
  new_string,
  replace_all: false,
});
const result = (t: number, text: string): Line => ({
  t,
  m: { type: "result", subtype: "success", is_error: false, result: text, duration_ms: t, total_cost_usd: 0 },
});

function writeRecording(file: string) {
  const end1 =
    "Your home page is ready. I kept your hours and the Friday fish fry. The family behind the counter, the Sobczaks, is my guess: tell me the real name.";
  const end2 = "Done: the counter is tomato red now, and lunch runs every day, Mondays included.";
  const turns: Line[][] = [
    [
      {
        t: 100,
        m: {
          type: "system",
          subtype: "init",
          session_id: "replay-site-captures",
          cwd: ROOT,
          model: "claude-opus-5-5",
          tools: ["Read", "Write", "Edit", "Glob", "Grep", "Bash"],
          mcp_servers: [],
          skills: [],
          apiKeySource: "none",
          claude_code_version: "2.1.321",
        },
      },
      ...say(
        200,
        "Spindle already reads like a lunch counter, so I kept its ticket rail and its time card, and wrote Halina’s into them.",
      ),
      ...call(800, "r1", "Read", { file_path: `${ROOT}/pages/index.liquid` }),
      ...call(
        1400,
        "e1",
        "Edit",
        edit("parts/hero.liquid", "under the same sign since 1961.", "run by the Sobczak family since 1961."),
      ),
      ...call(
        2000,
        "e2",
        "Edit",
        edit(
          "data/specials/pierogi-of-the-day.md",
          'line: "Sweet cabbage and bacon, browned onions"',
          'line: "Potato and farmer’s cheese, browned onions, sour cream"',
        ),
      ),
      ...say(2600, end1),
      result(3400, end1),
    ],
    [
      ...say(300, "Tomato red it is. I’ll warm up the theme’s main color, then put Mondays on the hours.", 60),
      ...call(
        1700,
        "e3",
        "Edit",
        edit(
          "theme.css",
          "  --theme-color-primary: oklch(0.615 0.105 190);\n  --theme-color-primary-content: oklch(0.225 0.035 210);\n  --theme-color-secondary: oklch(0.88 0.06 190);",
          "  --theme-color-primary: oklch(0.62 0.19 32);\n  --theme-color-primary-content: oklch(0.22 0.05 30);\n  --theme-color-secondary: oklch(0.9 0.05 40);",
        ),
      ),
      ...call(
        3500,
        "e4",
        "Edit",
        edit("parts/hero.liquid", "<p>Lunch · Tue&ndash;Sun<br>", "<p>Lunch · Every day<br>"),
      ),
      ...call(
        4400,
        "e5",
        "Edit",
        edit(
          "data/hours/monday.md",
          'hours: "Closed"\nnote: "private parties"',
          'hours: "11–2:30"\nnote: "lunch only"',
        ),
      ),
      ...say(5300, end2, 50),
      result(6300, end2),
    ],
  ];
  writeFileSync(
    file,
    `${turns
      .flat()
      .map((l) => JSON.stringify(l))
      .join("\n")}\n`,
  );
}

type Layer = { input: string | Buffer; x: number; y: number; width: number; height: number };
type Frame = { t: number; layers: (Layer & { input: string })[] };

/** The interface's window, in the main process: not the hidden ones that draw thumbnails. */
const INTERFACE = /renderer\/index\.html|localhost/;

/**
 * Lays the native views over the interface's picture at `scale`: the base
 * resized to the window's size, each view at its place, cut to the window.
 */
async function compose(layers: Layer[], width: number, height: number, scale: number) {
  const W = Math.round(width * scale);
  const H = Math.round(height * scale);
  const [base, ...views] = layers;
  const over = [];
  for (const view of views) {
    const left = Math.round(view.x * scale);
    const top = Math.round(view.y * scale);
    const w = Math.round(view.width * scale);
    const h = Math.round(view.height * scale);
    if (left >= W || top >= H || w <= 0 || h <= 0) continue;
    let image = sharp(view.input).resize(w, h, { fit: "fill" });
    if (left + w > W || top + h > H || left < 0 || top < 0) {
      const cut = await image.png().toBuffer();
      const x = Math.max(0, -left);
      const y = Math.max(0, -top);
      image = sharp(cut).extract({
        left: x,
        top: y,
        width: Math.min(w - x, W - Math.max(left, 0)),
        height: Math.min(h - y, H - Math.max(top, 0)),
      });
    }
    over.push({ input: await image.png().toBuffer(), left: Math.max(left, 0), top: Math.max(top, 0) });
  }
  const canvas = await sharp(base!.input).resize(W, H, { fit: "fill" }).png().toBuffer();
  return sharp(canvas).composite(over);
}

describe.skipIf(!asked)("the public site's captures of the app", () => {
  const written: string[] = [];
  const missed: string[] = [];
  const report: string[] = [];
  let launched: LaunchedApp;
  const { invoke, until, page, input, center, click, typeText, key, drawn } = previewDriver(() => launched);
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  /** The interface and every native view shown over it, each as a PNG with its place. */
  const grab = () =>
    launched.app.evaluate(async ({ BrowserWindow }, source) => {
      const win = BrowserWindow.getAllWindows().find((w) => new RegExp(source).test(w.webContents.getURL()));
      if (!win) throw new Error("no interface window");
      const [width, height] = win.getContentSize();
      const layers = [];
      const base = await win.webContents.capturePage();
      layers.push({ png: base.toPNG().toString("base64"), x: 0, y: 0, width: width!, height: height! });
      for (const view of win.contentView.children) {
        // biome-ignore lint/suspicious/noExplicitAny: a WebContentsView among the window's views
        const contents = (view as any).webContents as Electron.WebContents | undefined;
        const b = view.getBounds();
        if (!contents || !view.getVisible() || b.width === 0 || b.x + b.width <= 0 || b.x >= width!) continue;
        const image = await contents.capturePage();
        layers.push({ png: image.toPNG().toString("base64"), x: b.x, y: b.y, width: b.width, height: b.height });
      }
      return { width: width!, height: height!, layers };
    }, INTERFACE.source);

  async function setAppearance(appearance: "light" | "dark") {
    await invoke("settings:set", { appearance });
    await launched.window.waitForFunction(
      (dark) => matchMedia("(prefers-color-scheme: dark)").matches === dark,
      appearance === "dark",
    );
    // The page's overlays and the interface's transitions settle.
    await wait(700);
  }

  /** The view as it is, in each appearance, as WebP pictures for the site. */
  async function shoot(name: string) {
    for (const appearance of APPEARANCES) {
      await setAppearance(appearance);
      const { width, height, layers } = await grab();
      const decoded = layers.map((l) => ({ ...l, input: Buffer.from(l.png, "base64") }));
      const pixels = (await sharp(decoded[0]!.input).metadata()).width as number;
      // Device scale 2 when the screen gives it; never less than the window's own size.
      const scale = Math.max(1, Math.round(pixels / width));
      const png = await (await compose(decoded, width, height, scale)).png().toBuffer();
      const file = join(PICTURES, appearance, `${name}.webp`);
      mkdirSync(join(PICTURES, appearance), { recursive: true });
      let quality = 88;
      for (;;) {
        await sharp(png).webp({ quality, effort: 6, smartSubsample: true }).toFile(file);
        if (statSync(file).size <= PICTURE_BUDGET || quality <= 70) break;
        quality -= 6;
      }
      written.push(file);
    }
  }

  /** A view: pictured if it can be reached, named among the missed ones if not. */
  async function view(name: string, reach: () => Promise<unknown>) {
    try {
      await reach();
      await shoot(name);
    } catch (error) {
      missed.push(`${name}: ${String(error).slice(0, 300)}`);
    }
  }

  /** The page in the preview drawn whole: its fonts, and the images in sight. */
  const pageSettled = () =>
    until(
      () =>
        page(`(async () => {
          await document.fonts.ready;
          return [...document.images].every((i) => {
            const r = i.getBoundingClientRect();
            return r.bottom < 0 || r.top > innerHeight || (i.complete && i.naturalWidth > 0);
          });
        })()`),
      20_000,
    );
  /** The interface's pictures in sight, loaded. */
  const interfaceSettled = () =>
    until(
      () =>
        launched.window.evaluate(() =>
          [...document.images].every((i) => {
            const r = i.getBoundingClientRect();
            return r.width === 0 || r.bottom < 0 || r.top > innerHeight || (i.complete && i.naturalWidth > 0);
          }),
        ),
      20_000,
    );
  const turnsDone = (n: number) =>
    until(
      async () => (await launched.window.locator('[data-testid="agent-message"][data-status="done"]').count()) >= n,
      30_000,
    );

  /**
   * Frame by frame, in the main process: the interface and its views, at the
   * video's size, as JPEG files in `dir`, until `stopFrames`.
   */
  const startFrames = (dir: string) =>
    launched.app.evaluate(
      ({ BrowserWindow }, { dir, width: outWidth, source }) => {
        const { writeFileSync } = process.getBuiltinModule("node:fs");
        const win = BrowserWindow.getAllWindows().find((w) => new RegExp(source).test(w.webContents.getURL()))!;
        const state = {
          on: true,
          frames: [] as {
            t: number;
            layers: { input: string; x: number; y: number; width: number; height: number }[];
          }[],
          done: undefined as Promise<void> | undefined,
        };
        // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for this script
        (globalThis as any).siteFrames = state;
        const started = Date.now();
        state.done = (async () => {
          while (state.on) {
            const t = Date.now() - started;
            const [width, height] = win.getContentSize();
            const k = outWidth / width!;
            const shots = [
              { image: await win.webContents.capturePage(), b: { x: 0, y: 0, width: width!, height: height! } },
            ];
            for (const view of win.contentView.children) {
              // biome-ignore lint/suspicious/noExplicitAny: a WebContentsView among the window's views
              const contents = (view as any).webContents as Electron.WebContents | undefined;
              const b = view.getBounds();
              if (!contents || !view.getVisible() || b.width === 0 || b.x + b.width <= 0 || b.x >= width!) continue;
              shots.push({ image: await contents.capturePage(), b });
            }
            const n = state.frames.length;
            const layers = shots.map(({ image, b }, i) => {
              const w = Math.round(b.width * k);
              const h = Math.round(b.height * k);
              const input = `${dir}/${String(n).padStart(5, "0")}-${i}.jpg`;
              writeFileSync(input, image.resize({ width: w, height: h, quality: "best" }).toJPEG(94));
              return { input, x: Math.round(b.x * k), y: Math.round(b.y * k), width: w, height: h };
            });
            state.frames.push({ t, layers });
          }
        })();
        return started;
      },
      { dir, width: VIDEO.width, source: INTERFACE.source },
    );
  const stopFrames = () =>
    launched.app.evaluate(async () => {
      // biome-ignore lint/suspicious/noExplicitAny: the main process's globals, set for this script
      const state = (globalThis as any).siteFrames;
      state.on = false;
      await state.done;
      return state.frames as Frame[];
    });

  /**
   * The frames as a video at a steady rate (30 a second when they came that
   * fast, else 15), in WebM (VP9) and MP4 (H.264), and the poster: the frame
   * shown at `posterAt` (milliseconds into the recording).
   */
  async function encode(name: string, frames: Frame[], posterAt: number, work: string) {
    if (frames.length < 2) throw new Error(`${name}: ${frames.length} frames`);
    const composed: string[] = [];
    for (const [i, frame] of frames.entries()) {
      const file = join(work, `c-${String(i).padStart(5, "0")}.png`);
      await (await compose(frame.layers, VIDEO.width, VIDEO.height, 1)).png({ compressionLevel: 1 }).toFile(file);
      composed.push(file);
    }
    const span = frames.at(-1)!.t - frames[0]!.t;
    const rate = (frames.length - 1) / (span / 1000);
    const fps = rate >= 24 ? 30 : 15;
    // Each tick of the steady rate shows the last frame taken by then.
    const ticks = Math.floor((span / 1000) * fps) + 1;
    const sequence = join(work, "sequence");
    mkdirSync(sequence);
    let at = 0;
    for (let tick = 0; tick < ticks; tick++) {
      const time = frames[0]!.t + (tick * 1000) / fps;
      while (at + 1 < frames.length && frames[at + 1]!.t <= time) at++;
      linkSync(composed[at]!, join(sequence, `s-${String(tick).padStart(5, "0")}.png`));
    }
    mkdirSync(VIDEOS, { recursive: true });
    const frameInput = ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", join(sequence, "s-%05d.png")];
    const webm = join(VIDEOS, `${name}.webm`);
    const mp4 = join(VIDEOS, `${name}.mp4`);
    // As sharp as the budget allows: the interface's small text blurs first.
    for (const crf of [28, 32, 36, 40]) {
      execFileSync(FFMPEG, [
        ...frameInput,
        ...["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", String(crf), "-row-mt", "1", "-deadline", "good"],
        ...["-cpu-used", "2", "-pix_fmt", "yuv420p", "-an", webm],
      ]);
      if (statSync(webm).size <= VIDEO_BUDGET) break;
    }
    for (const crf of [19, 22, 25, 28]) {
      execFileSync(FFMPEG, [
        ...frameInput,
        ...["-c:v", "libx264", "-preset", "slow", "-crf", String(crf), "-profile:v", "high"],
        ...["-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", mp4],
      ]);
      if (statSync(mp4).size <= VIDEO_BUDGET) break;
    }
    const posterFrame = frames.findLastIndex((f) => f.t <= posterAt);
    const poster = join(VIDEOS, `${name}.webp`);
    await sharp(composed[Math.max(0, posterFrame)]!).webp({ quality: 85, effort: 6 }).toFile(poster);
    written.push(webm, mp4, poster);
    report.push(
      `${name}: ${frames.length} frames in ${(span / 1000).toFixed(1)} s (${rate.toFixed(1)} a second), encoded at ${fps} fps`,
    );
  }

  /** Records `act` as the video `name`; `poster` marks the moment its poster shows. */
  async function video(name: string, act: (poster: () => void) => Promise<void>) {
    const work = mkdtempSync(join(tmpdir(), `spaka-site-${name}-`));
    let recording = false;
    try {
      await setAppearance("dark");
      const started = await startFrames(work);
      recording = true;
      let posterAt = 0;
      await act(() => {
        posterAt = Date.now() - started;
      });
      const frames = await stopFrames();
      recording = false;
      await encode(name, frames, posterAt, work);
    } catch (error) {
      missed.push(`video ${name}: ${String(error).slice(0, 300)}`);
    } finally {
      if (recording) await stopFrames().catch(() => {});
      rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  }

  test(
    "Spindle's website: the views in both appearances, then the videos",
    async () => {
      const hosting = await fakeHosting();
      const replay = mkdtempSync(join(tmpdir(), "spaka-site-replay-"));
      writeRecording(join(replay, "agent.jsonl"));
      launched = await launchApp({
        followAppearance: true,
        env: {
          SPAKA_AGENT_REPLAY: join(replay, "agent.jsonl"),
          SPAKA_AGENT_REPLAY_SPEED: "1",
          SPAKA_NAME_REPLY: "Halina’s",
          SPAKA_HOSTING_API: hosting.url,
        },
      });
      const w = launched.window;
      try {
        await launched.app.evaluate(
          ({ BrowserWindow }, { size, source }) => {
            const win = BrowserWindow.getAllWindows().find((w) => new RegExp(source).test(w.webContents.getURL()));
            win?.setContentSize(size.width, size.height);
          },
          { size: SIZE, source: INTERFACE.source },
        );
        // One line per step of the agent's, as the conversation shows them in its normal style.
        await invoke("settings:set", { outputStyle: "normal" });

        // The start screen, its templates unfolded.
        await w.getByTestId("start").waitFor();
        await until(() => w.getByTestId("template-card").count(), 20_000);
        await view("start", async () => {
          await w.getByTestId("start-way-template").click();
          await wait(800);
          await interfaceSettled();
        });

        // A website from Spindle, the agent's first turn played back.
        await w.locator('[data-testid="template-card"][data-template="spindle"] button[aria-pressed]').click();
        await w.getByTestId("message-input").fill(MESSAGE);
        await w.getByTestId("message-input").press("Enter");
        const project = (await until(() => invoke("projects:current"), 120_000)) as { id: string; path: string };
        // The adaptation page by page (Q302-Q313) is not what these views show: the website as adapted.
        rmSync(join(project.path, ".spaka/adaptation"), { recursive: true, force: true });
        rmSync(join(project.path, ".spaka/template-texts.json"), { force: true });
        await turnsDone(1);
        await invoke("projects:close");
        await w.getByTestId("start").waitFor();
        await invoke("projects:open", project.id);
        await w.getByTestId("conversation").waitFor();
        await until(() => page("!!document.querySelector('spaka-editor') && location.pathname === '/'"), 30_000);
        await until(() => w.locator('[data-testid="agent-message"][data-status="done"]').count());
        await pageSettled();
        await wait(1500);

        await view("conversation", async () => {
          await w.getByTestId("tab-conversation").click();
          await pageSettled();
        });

        // Editing by hand: the tagline selected, its bar over it.
        const tagline = "main section p.font-heading";
        await view("editing", async () => {
          await invoke("preview:set-mode", "edit");
          await wait(500);
          await click(tagline);
          await until(() => drawn(".bar"));
          await wait(500);
        });
        await key("Escape");

        // A comment on the plate, its card open again from its pin.
        await view("comments", async () => {
          await w.getByTestId("mode-comment").click();
          await wait(400);
          await click("img[data-dish]");
          await until(() => drawn('[data-testid="comment-card"]'));
          await typeText("Could the plate be the potato pancakes? They sell more on Fridays.");
          await click('.card [data-act="save"]', true);
          await until(async () => !(await drawn('[data-testid="comment-card"]')));
          await click('[data-testid="comment-pin"]', true);
          await until(() => drawn('[data-testid="comment-card"]'));
          await wait(400);
        });
        await key("Escape");
        await invoke("comments:discard");
        await w.getByTestId("mode-edit").click();

        await view("theme", async () => {
          await w.getByTestId("tab-theme").click();
          await w.getByTestId("theme-color").first().waitFor();
          await interfaceSettled();
        });
        await view("blocks", async () => {
          await w.getByTestId("tab-blocks").click();
          await until(() => w.locator('[data-testid="block"] img').count(), 20_000);
          await wait(800);
          await interfaceSettled();
        });
        await view("content", async () => {
          await w.getByTestId("tab-content").click();
          await w.getByTestId("datasource").first().waitFor();
          await interfaceSettled();
        });
        await w.getByTestId("tab-conversation").click();

        await view("publish-dialog", async () => {
          await w.getByTestId("export-open").click();
          await w.getByTestId("export-dialog").waitFor();
          await w.getByTestId("spaka-card").waitFor();
          // The address the name gives ("halina-s") typed as a maker would want it.
          await w.getByTestId("spaka-name").fill("halinas");
          await until(async () => (await w.getByTestId("spaka-name-check").textContent()) === "This address is free");
          await w.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
          await wait(500);
        });
        await w.keyboard.press("Escape");
        await w.getByTestId("export-dialog").waitFor({ state: "detached" });
        // The focus back on the Publish button would draw its ring in the videos.
        await w.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

        // The videos: editing the tagline by hand, then the agent changing the page.
        await invoke("preview:set-mode", "edit");
        await page("window.scrollTo(0, 0), true");
        await wait(800);
        await video("editing", async (poster) => {
          await wait(600);
          const { x, y } = await center(tagline);
          await input([{ type: "mouseMove", x: x + 60, y: y - 120 }]);
          await wait(300);
          await input([{ type: "mouseMove", x, y }]);
          await wait(700);
          await click(tagline);
          await until(() => drawn(".bar"));
          await wait(900);
          poster();
          await click(tagline, false, 2);
          await until(() => page(`document.querySelector(${JSON.stringify(tagline)}).isContentEditable`));
          await wait(500);
          await page(
            `(() => { const el = document.querySelector(${JSON.stringify(tagline)}); getSelection().selectAllChildren(el); return true; })()`,
          );
          await wait(700);
          for (const c of NEW_TAGLINE) {
            await typeText(c);
            await wait(45);
          }
          await wait(600);
          await key("Enter");
          await until(() =>
            page(
              `document.querySelector(${JSON.stringify(tagline)}).textContent.includes(${JSON.stringify(NEW_TAGLINE)})`,
            ),
          );
          await wait(1800);
        });
        await key("Escape");
        await wait(500);

        await video("building", async (poster) => {
          await wait(500);
          await w.getByTestId("message-input").pressSequentially(CHANGE, { delay: 22 });
          await wait(400);
          poster();
          await w.getByTestId("message-input").press("Enter");
          await turnsDone(2);
          await pageSettled();
          await wait(1500);
        });
      } finally {
        await launched.close();
        await hosting.close();
        rmSync(replay, { recursive: true, force: true });
      }
      // What was written and what was not, on the run's own output (vitest keeps a passing test's console to itself).
      const root = join(import.meta.dirname, "..");
      for (const file of written) report.push(`${relative(root, file)}  ${Math.round(statSync(file).size / 1024)} KB`);
      for (const line of missed) report.push(`not taken: ${line}`);
      process.stderr.write(`\n${report.join("\n")}\n`);
      expect(written.length).toBeGreaterThan(0);
    },
    900_000 * SLOW,
  );
});
