# Light and dark: two modes, the website's palettes, the visitor's choice

## Status (2026-11-29): slices 0 to 7 done; to commit

| Slice | Done | Commits |
|---|---|---|
| 0. The visual proposals and Benjamin's choices | ✅ | [proposals](https://claude.ai/artifact/N5Xvaqx9GDYB3vdvLM2wRN), [placement of Modes](https://claude.ai/artifact/5CLU5urNKzrFSz6x2QGNiT), [Save as a palette](https://claude.ai/artifact/RdwnE9FU3LqUNyf9dtMuNb) |
| 1. The decisions (Q564-Q570), ADR 0017, this plan | ✅ | (to commit) |
| 2. The runtime: the dark block unfolded by `themeStyle()`, the head script, the attributes spared by the preview | ✅ | (to commit); `modes.test.ts`, `theme.test.ts`, `scripts.test.ts`, e2e `modes` (static export on a light then a dark device, visitor's choice kept from one visit to the next, preview's mode kept on a new render) |
| 3. Reading and writing the theme: two blocks in `theme-file.ts`, the IPC with the mode | ✅ | (to commit); `theme-file.test.ts`, e2e `modes` (reading and writing each mode; a website whose dark block is removed no longer shows a mode) |
| 4. The website's palettes: their file, the IPC, the thumbnails, "Save as a palette" and the Undo note | ✅ | (to commit); `palette-library.test.ts`, `history.test.ts`, e2e `theme-palettes` |
| 5. The Theme tab: the Modes section, the requests to the agent, the Light / Dark switcher, "Both modes" | ✅ | (to commit); e2e `modes` (the switcher, the filtered thumbnails, the preview that shows the set mode then its own) and `theme-palettes` (one mode: one list, the two palette requests, the two-modes button at the top) |
| 6. The agent: `save_palette`, the instructions, the web-design skill (the question to the maker, the switch and the menu) | ✅ | (to commit); `save-palette.test.ts`, `tools.test.ts`, `session.test.ts` |
| 7. A try with a real agent | ✅ Claude, ✅ Gemini | e2e `agent-modes` (see below) |

## Context

A website had only one palette. The "Ask for a dark palette" button asked the agent to replace it, and the dark palette appeared nowhere among the thumbnails: a click on another one erased it. Benjamin asked for three things:

- two requests, a light palette and a dark palette;
- palettes that are kept;
- websites that offer both modes, with each one's setting in the Theme tab.

## What is decided

See `docs/v2.0-decisions.md`, section "Light and dark" (Q564-Q570), and [ADR 0017](../adr/0017-light-and-dark-in-one-theme-css.md). In short:

- **The two states.** A website has a single mode, or Light & dark: that is all there is to set. How the visitor gets their mode is written into the website by the agent; it is not a setting.
- **The Modes section**, at the top of the tab:
  - one mode: "This website has one mode.", the "Give the website light & dark" button, and a line that says what visitors see and what the agent does;
  - Light & dark: the Light / Dark switcher, and "To go back to one mode, ask in the conversation.".
- **Going back to a single mode** is not done in the tab. The maker asks for it in the conversation, and the agent removes the dark block as well as the website's switch or menu.
- **The palettes**, in two groups:
  - "This website's": Site's own, then those the agent or the maker saved;
  - "Spaka's": Spaka's twelve.

  Never those of another website. On a Light & dark website, only the palettes of the set mode are shown; a moon marks the dark palettes.
- **The requests to the agent, under the palettes**: on a one-mode website, "Ask for a light palette" and "Ask for a dark palette", which replace the website's palette; on a Light & dark website, a single request, for the set mode.
- **Edited colors** (Q570):
  - "Save as a palette", to the right of Colors, keeps them among the website's palettes;
  - the website's palettes are edited in place;
  - picking another palette replaces the unsaved edits, with a "… · Undo" note.
- **The visitor's choice.** The agent asks the maker how visitors get their mode: by following the device, or through a light/dark switch, or through a light/dark/device menu, in the header or in the footer. The visitor's choice is kept in `localStorage` and applied before the first paint.

## What is built

### 2. The runtime

- `packages/runtime/src/theme.ts`, `themeStyle()`:
  - repeats the `:root[data-spaka-mode="dark"]` block in `@media (prefers-color-scheme: dark) { :root:not([data-spaka-mode="light"]) }`, with its `color-scheme`;
  - adds `--spaka-modes: 2`, which tells the script that the website has two modes;
  - Tailwind's `dark:` variant follows `data-spaka-mode-shown`.

  `darkBlock()` and `hasLightAndDark()` read `theme.css`.
- `packages/runtime/src/modes.ts`:
  - a synchronous script that reads `localStorage["spaka-mode"]` in a try/catch;
  - it sets `data-spaka-mode` (the visitor's choice) and `data-spaka-mode-shown` (the mode shown);
  - it responds to `[data-spaka-mode-set="light|dark|device|toggle"]` and to `select[data-spaka-mode]`;
  - `window.__spakaMode` serves the preview.
- `head.ts`: the script comes right after the theme. It is always present in the preview; in an export, only when the theme has a dark block (`exportHead(theme, assets)`). Its callers are `hosts/site.ts` and the static builder.
- `apps/desktop/src/preload/preview.ts`:
  - a new render keeps both attributes;
  - a `{ type: "mode" }` message shows a mode without keeping it;
  - `setTheme` recomputes the mode.

### 3. Reading and writing the theme

- `apps/desktop/src/main/theme/theme-file.ts`:
  - `readTheme(css, mode)`: in dark, the dark block's colors over the common values;
  - `writeTheme(css, values, mode)`: in dark, the colors go into the dark block and the rest into `:root`. The dark block is written at the end of the file, at the first dark color;
  - `hasDarkMode` and `themeColors`.
- `apps/desktop/src/main/index.ts`:
  - `theme:get(mode)` also tells `lightAndDark`;
  - `theme:show(values, mode)`, `theme:apply(values, own, mode)` and `theme:show-mode`.

### 4. The website's palettes

- **The library.** `apps/desktop/src/main/theme/palette-library.ts` manages one `palettes.json` file per website, in `projects.dataFor(id)`, next to `own-palette.json` (`paletteLibraryFor` in `index.ts`):
  - each palette has an id, a name, dark or not, only its `--theme-color-*` colors, and its date;
  - the last one saved comes first;
  - the same colors are not kept twice, and a name already taken gets a number;
  - `update` edits a palette without changing its name or its place.
- **The IPC**: `palettes:list`, `palettes:save(colors, name)` (dark or not according to the background's lightness) and `palettes:update(id, colors)`.
- **Site's own** has its dark version, `own-palette-dark.json`. By default, these are the colors of the first dark block written by the agent (`firstByAgent(path, hasDarkMode)` in `history.ts`).
- **In `ThemeTab.tsx`**:
  - the two groups "This website's" and "Spaka's";
  - "Save as a palette" in the Colors heading when no thumbnail matches the colors. The copy is named after the Spaka palette the edit starts from ("Forest, edited"), otherwise "My palette";
  - the note "Your changes to Forest were replaced · Undo", which calls `history:undo` and closes after 8 seconds.

### 5. The Theme tab

- **The Modes section**, at the top of `apps/desktop/src/renderer/components/ThemeTab.tsx`:
  - one mode: `one-mode`, then `ask-both` ("Give the website light & dark") and its line;
  - Light & dark: the switcher (`mode-light`, `mode-dark`) and `modes-back`.
- **The requests under the palettes**: `ask-light` and `ask-dark` side by side on a one-mode website; `ask-mode` (the set mode) on a Light & dark website.
- **"Both modes"** is placed above Shape and the fonts, which serve both modes.
- **The preview** shows the set mode and returns to its own when the maker leaves the tab.
- **The texts**: `apps/desktop/src/shared/strings/en.ts` holds the messages to the agent; `Conversation.tsx` sends the one the tab passes to it and goes back to the conversation.

### 6. The agent

- **The `save_palette({ name, place: "root" | "dark", colors })` tool**, in `apps/desktop/src/main/agent/spaka-tools.ts` and `apps/desktop/src/main/theme/save-palette.ts`:
  - it requires the twelve colors, otherwise nothing is written;
  - it writes the right block of `theme.css` and files the palette among the website's;
  - it names the colors that are hard to read.

  The tool has its label in the activity. It is refused in plan mode, like the other tools that write, and a replay does it again for real.
- **`apps/desktop/src/main/agent/instructions.ts`**:
  - one mode or Light & dark, and the second block;
  - always go through `save_palette`;
  - what each of the tab's requests means;
  - how to go back to a single mode.
- **`apps/desktop/skills/web-design/SKILL.md`, "Light & dark"**:
  - the second palette keeps the character of the first;
  - the question to the maker fits in one card of four choices (the device, recommended; a switch in the header; a switch in the footer; a menu in the footer), and anything else they say is written as is;
  - the markup of the switch and the menu, without a script;
  - `dark:` is reserved for what changes beyond the colors.

### 7. The try with a real agent

The e2e `agent-modes.e2e.ts` is run on demand: `SPAKA_REAL_AGENT=1` for Claude, in the packaged app; `SPAKA_REAL_PI=1` for Gemini. It writes `e2e/.runs/agent-modes/<agent>.json` and screenshots.

With Claude (Opus 5.5), on 2026-11-29, both tests pass, in 9 minutes.

- **A light bakery.** "Give the website light & dark", and the maker answers « switch dans le header ».
  - The agent keeps the light palette and writes a dark block of 12 colors, saved as the website's dark palette.
  - It puts up the four-choice card, then writes a sun/moon switch next to "Call the shop". The turn takes 23 s.
  - The export shows the device's mode, light or dark. With the device in dark, a click on the switch then a reload: the page stays light.
- **A dark bar.** First "Ask for a light palette": the palette is replaced and the website keeps a single mode. Then "Give the website light & dark", with the recommended choice: the original dark palette comes back in the dark block, and the agent adds neither a switch nor a menu.
- **Observed:**
  - while building the bakery, Claude saved its light palette twice ("… morning" and "… morning 2", only the accent differs);
  - in the bar in light, it deliberately kept sections with a fixed dark background.

With Gemini (4 Hydrogen, Spaka's own harness), on 2026-12-07, both tests pass, in 6 minutes.

- **The bakery.** Its light palette kept, a dark block of 12 colors written ("Chez Margot dark", espresso and terracotta), saved among the website's palettes; the four-choice card, then a switch in the header. The export shows the device's mode, and the visitor's choice is kept.
- **The bar.** "Ask for a light palette" replaced it ("Minuit Quinze daylight", 44 s), the website keeping one mode. "Add light & dark" with the recommended choice (25 s) gave it a dark block, no switch nor menu.
- **Observed:** Gemini wrote a new dark palette for the bar ("Minuit Quinze dark", #121010) where Claude brought the original one back ("night", #0C0E14): the check asks for a dark block, not for the original colors.

## Remaining

- Renaming and removing a website palette: nothing of it has been designed.
- The palettes saved during building, when the agent edits the same palette (see slice 7).

## Checks

- `pnpm check`; the tests named above.
- The e2e `modes`, `theme-palettes`, `theme`, `export`; `agent-modes` with a real agent.
