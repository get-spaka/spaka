# Spaka v2: build plan for the agent's look at a page

## Status (2026-11-22): complete

The design (Q314-Q324) is in [`docs/design/look-at-preview.md`](../design/look-at-preview.md) (af3edf1).

| Slice | Done | Commits |
|---|---|---|
| 0. Probe | ✅ | 4c2f80e (results in `docs/spikes/`) |
| 1. The agent's view | ✅ | b72b247 |
| 2. The steps and the answer | ✅ | ca3ebf0 |
| 3. The measurements | ✅ | 36ad94d |
| 4. The tool and the two agents | ✅ | 36ad94d |
| 5. Checks | ✅ | da1223e; templates v6 (Beacon, Folio, Marquee 1.1.1) |

## Context

You settled the design on 2026-11-15, from Q314 to Q324. It is recorded in `docs/design/look-at-preview.md` and in the section "The agent looks at a page" of `docs/v2.0-decisions.md` (commit `af3edf1`).

**The problem.** Today, `look_at_preview` moves your preview and only photographs its first screen, at the width of your column.

**The goal.** The agent looks in a view of its own, hidden, and it can:
- choose the screen (desktop 1440×900, tablet, phone);
- go down to a part of the page;
- chain actions whose state is kept until the end of the turn: hover, click, scroll, keys, typing, without ever sending a form, following the website's links;
- receive, with the image, the problems measured on the screen looked at, each with the element's file and line.

## What exists

**The preview.** `main/preview/preview.ts` holds the `Preview` class.
- Its `WebContentsView` uses the preload `preload/preview.cjs` and the partition `preview`.
- Renders reach it through `render` messages, merged into the page (morph, ADR 0009). When the website's scripts change, the page is reloaded.
- `look()` and `lookNow()` navigate in the maker's view, then call `capture()`, that is `Page.captureScreenshot` with no option: only the visible screen is taken.
- The errors come from `console-message`, and the notes from `renderRoute`, `dataNotes` and `pageNotes`.
- `emulate()` already emulates a device through `Emulation.setDeviceMetricsOverride`, with `mobile: true`.
- The view can be "parked" outside the window and stay drawn (Q142).

**The "All pages" grid** (`main/preview/grid.ts`) has two reusable mechanisms:
- a live view, another `WebContentsView` with the same preload, merged at each render;
- an offscreen window (`offscreen: true`) for the images. `capturePage` does not work there: the images come from the `paint` event.

**The tool.**
- `main/agent/spaka-tools.ts` defines `look_at_preview`, with a single field, `route`.
- It is wired in `main/index.ts:372` by `look: (route) => preview.look(route)`. The same tool serves Claude (MCP) and Pi.
- `activity.ts` shows "Looking at the preview", with no detail.

**Each rendered element** carries `data-spaka-src="fichier:ligne:offset"`, added by `injectTrace` in `packages/runtime/src/template.ts`.

**The tests and the instructions.**
- `e2e/preview.e2e.ts:107` checks that a look with an address moves the preview. It has to be rewritten.
- The instructions name the tool in `templates/adapt.ts` (adaptation) and in `skills/site-scripts/SKILL.md` (module errors).
- In the real tests, the agent looked 0 to 6 times per website.

## Working rules (unchanged)

- Every opening of the app happens offscreen (`SPAKA_BACKGROUND=1`), without taking the focus.
- One commit per slice on `main`, without attribution, pushed. `git add` with explicit paths, after a key check.
- `pnpm lint` stays clean. The e2e run in the background.
- Every new design question goes through AskUserQuestion, from Q325 on.
- The checks with the real agent are done in the packaged app for Claude, and with Pi (Gemini).

## Technical choices made (with no new product decision)

**The agent's view**: `main/preview/agent-view.ts`, class `AgentView`, owned by `Preview`.
- It is an offscreen window (`BrowserWindow`, `offscreen: true`, never shown, 60 frames/s), with the same preload and the same partition, in visitor mode, without editing tools. The probe (`spikes/looks/REPORT.md`) preferred it to a parked view: a parked view drops to 4–6 frames/s as soon as your window is hidden or minimized (18 to 104 s per look), the offscreen window keeps 60 frames/s in every case.
- The images come from `Page.captureScreenshot` (`capturePage` does not work offscreen).
- A part is reached by jumping to one screen above it, then doing the last screen with the wheel (1.7 to 2.8 s per look).
- It receives its renders by the same path as the preview and as the grid's live view. `pushNow` sends it the render of its own route, merged in place, which keeps the state (Q324). When the website's scripts change, it reloads the page, like the preview.
- It never takes the keyboard from the interface: no `focus()`. `Emulation.setFocusEmulationEnabled` makes the page believe it has the focus, for Tab and `:focus-visible`.
- Navigation:
  - links to the website are followed (Q323) and the route is updated;
  - any other link, and `window.open`, are refused without opening anything.
- No form is sent (Q322). Any request other than GET coming from this view is refused at the network level (`session.webRequest.onBeforeRequest`, filtered by `webContentsId`). The tool's answer says so: "a form would be sent here; nothing was sent".
- Its own console errors are kept apart from those of your preview.
- The screens:
  - desktop: 1440×900, at scale 1;
  - tablet: 820×1180 at scale 1, `mobile: true` (scale 2 gave a 3.9 Mpx image, scaled down by Claude and 5 to 10 times slower to take);
  - phone: 393×852 at scale 2, `mobile: true`, like Q110.
  - An image is about 1,500 tokens with Claude.
- Life cycle:
  - opened at the first look;
  - marked "to start again from scratch" at the end of each turn (Q324);
  - closed after 5 minutes without use, or when the website closes;
  - 230 to 320 MB while it is open (measured by the probe on Pocket, Reel and Ember).
- Your preview is no longer moved by the agent (Q314). What the adaptation hears of the page you are looking at (Q303) is therefore no longer muddled.

**The steps**, run through the DevTools protocol (`webContents.debugger`).
- **Pointing at an element (Q321)**:
  - `parts/x.liquid` gives the first element whose `data-spaka-src` starts with that file;
  - `parts/x.liquid:14` gives the first element of that line;
  - otherwise, it is a CSS selector.
- **Before acting on an element**, it is brought on screen, then checked: it exists, it is visible, it is not disabled, and it is not covered (`elementFromPoint` at the center). If a check fails, the sequence stops and the answer says why.
- **The actions**:
  - `hover`: `Input.dispatchMouseEvent mouseMoved`;
  - `click`: `mousePressed` and `mouseReleased`;
  - `scroll`: `mouseWheel`, down to the part (which Lenis and pinned sections follow), or one screen up or down;
  - `press`: `Input.dispatchKeyEvent`, for Tab, Shift+Tab, Escape, Enter and the arrows;
  - `type`: a click in the field, then `Input.insertText`.
- **Waiting for the page to settle**, after each step and before the image: two frames, then scrolling stable for 200 ms, no finite animation still running (`document.getAnimations`, apart from scroll-linked animations) and no `style` or `class` attribute changed for 150 ms (Motion's JavaScript animations), with a maximum of 2 s. Endless animations (Pocket's glow, Ember's light) do not block: the probe checked it.

**The answer**, besides the image:
- the page, the screen, "screen n of m";
- the parts present on screen (files of `data-spaka-src` of the visible sections);
- the steps done;
- the page's errors, the render notes, the problems measured.

**The measurements (Q318)**, on the screen looked at only. A script run in the page once it has settled looks for:
- **a sideways overflow**: `scrollWidth > innerWidth`, and the widest element that sticks out;
- **a cut-off text**: a box in `overflow: hidden` or `clip` whose content sticks out. Intended `line-clamp` and `text-overflow: ellipsis` are excluded;
- **elements visible on screen but still hidden**: zero opacity or inherited `visibility: hidden`, while they have text or an image. Excluded are closed `<details>`, `[hidden]`, `aria-hidden`, and what only shows on hover;
- **images not loaded**;
- **links to an address with no page**, checked by `runtime.resolve` on the main side.

Each problem comes with its file and its line (the nearest `data-spaka-src`). The noise is tuned on the eight templates (slice 3).

**The tool** `look_at_preview` keeps its name. Its inputs:
- `route`;
- `screen` (`desktop` by default);
- `steps`: a list of `{ hover | click | scroll | press | type }`;
- `at`: a part or a selector where to end, shorthand for a final `scroll`;
- `fresh`.

A single call runs the steps in order and answers with a single image. The tool stays read-only, plan mode included: it writes neither file nor record.

## Slices

### 0. Probe (`spikes/looks/`, with a `REPORT.md`)
- **Two views compared**: a parked `WebContentsView` and an `offscreen` window. For each, we check:
  - that Motion, Lenis and the scroll timelines run;
  - that `Page.captureScreenshot` renders the right image;
  - that the simulated wheel moves Pocket's pinned story and Reel's reel forward;
  - that `setFocusEmulationEnabled` gives Tab and `:focus-visible` without taking the focus from the window.
- **The times**: loading, scrolling, waiting, image, at the three screens.
- **Memory**: what the view costs.
- **The choice of the view** is noted in the report. If a product question has to be settled, I ask you (Q325).

### 1. The agent's view
- **`agent-view.ts`**:
  - the screens;
  - the renders merged in place;
  - the website's links followed, the others refused;
  - the requests other than GET refused;
  - the errors kept apart;
  - the focus never taken;
  - the reset at the end of the turn and the closing without use.
- **`Preview.look`** goes through it. Your preview no longer moves.
- **`index.ts`** wires the end of the turn.
- **e2e `preview.e2e.ts`**, rewritten: a look at `/menu` leaves your preview where it was; a look on a phone gives an image 786 px wide.

### 2. The steps and the answer
- **The running**: the pointing (part, line or selector), the checks, the five actions, the wait and `at`.
- **The kept state**: it lasts until the end of the turn and survives a file written, which is merged in place. Another route or `fresh` starts again from a new page.
- **The answer**: "screen n of m", the parts on screen, the steps done, the stop on an impossible step.
- **Unit tests**: the pointing, the reading of the steps, the answer's text.

### 3. The measurements
- **The measuring script and its exclusions**, and the links checked on the main side.
- **A fixtures page** with one problem of each kind.
- **The eight templates**, each page at each of the three screens, must give zero measured problems. A real defect is fixed in the template, then a v6 release on your OK. A false positive is fixed in the script.

### 4. The tool and the two agents
- **`look_at_preview`**: the new schema and its description for the agent, which describes the screens, the steps, `at` and the measurements. Nothing says when to look on the phone (Q319).
- **Pi**: the same tool, and its list of tools in `pi/tools.test.ts`.
- **The activity line (Q320)**: "Looking at Menu on a phone", "… after opening the menu". The page's name comes from the page's title, and the action from the last `click` or `hover`. The labels go in `en.ts`.
- **The instructions**:
  - `adapt.ts` says to look at each page down to the bottom with `at`, instead of the first screen alone;
  - `site-scripts/SKILL.md` describes the errors and the steps for animations.
- **The replays** (Claude and Pi) run the tool for real. A made-up recording covers a look with steps.

### 5. Checks
- **An e2e `looks.e2e.ts`** on a fixtures website. It checks:
  - the burger menu opened on a phone;
  - a `<details>` opened;
  - a link followed;
  - a form filled in but not sent (no test record);
  - an element still hidden and an overflow, measured with file:line;
  - the state kept across a file written;
  - the reset at the end of the turn;
  - your preview still, and no focus taken.
- **Tests, lint, all the e2e, repackaging.**
- **The check with the real agent** (packaged Claude, and Pi Gemini):
  - the fixtures website has a header that overflows on a phone and a menu that does not open;
  - the message is "Check the website on a phone and fix what is wrong";
  - we check that the agent looks on a phone, opens the menu, finds both problems by their file and line, fixes them, then looks again;
  - we measure the time of each look.
- **Then I suggest you try it** in the dev window.

## Main files
- `apps/desktop/src/main/preview/agent-view.ts` (new), `preview.ts`, `server.ts` if needed.
- `apps/desktop/src/main/agent/spaka-tools.ts`, `activity.ts`, `pi/tools.ts`, `index.ts`.
- `apps/desktop/src/shared/strings/en.ts`.
- `apps/desktop/src/main/templates/adapt.ts`, `apps/desktop/skills/site-scripts/SKILL.md`.
- `e2e/preview.e2e.ts`, `e2e/looks.e2e.ts` (new), `e2e/fixtures/looks/` (new).
- `spikes/looks/` (new).

## Overall check
- **Unit tests**: pointing, steps, answer, activity line.
- **e2e in the background**: `preview.e2e.ts` and `looks.e2e.ts`; the eight templates at zero problems at the three screens.
- **The real agent**, with Claude and Pi, on the case of the header broken on a phone.
- **The times**: a look after the first load aimed under 3 s. It is measured at slice 0, and reviewed with you if we are far from it.
