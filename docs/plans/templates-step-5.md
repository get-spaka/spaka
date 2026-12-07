# Spaka v2: plan for the templates (step 5)

## Status (2026-11-22): complete

| Slice | Done | Commits |
|---|---|---|
| 0. Visitor mode by default | ✅ | 387a8b7 |
| 1. The runtime: a website's scripts and stylesheet | ✅ | eff3688 |
| 2. The agent and JavaScript | ✅ | b93d509 |
| 3. A template's format and its checks | ✅ | b752ec0 |
| 4. The `making-templates` skill | ✅ | 0086c83 |
| 5. Wave 1: eight templates | ✅ | 88c479e, 6cee5c9, d791c45, c6a6415, f772141, 4627487, b7fbef6, f1fd040 |
| 6. The start screen | ✅ | 55938f3 |
| 7. Starting from a template and adapting it | ✅ | 75363ba |
| 8. The Blocks tab: "This design" | ✅ | 1ca3b0a |
| 9. Distribution and import | ✅ | 21a2f81 |
| 10. All together, the real agent, the packaged app | ✅ | 3952c71 (templates turned into a submodule, Q267) |

After this plan: waves 2, 3 and 4 of templates, that is 28 templates in release v13 (2026-11-22). The briefs are in `docs/template-briefs/`.

## Context

The design is done: Q229 to Q256, in `docs/v2.0-decisions.md`, section "Templates (build step 5)", plus ADR 0011 (a website may have JavaScript).

The goal:
- 30 to 50 templates, in waves, mostly original and animated designs;
- the first four originals come in a first wave of eight;
- a skill to make them, here and by outside authors;
- a start screen where you choose a template, then the agent adapts it.

The discovery tour and the polish of step 5 will come after this plan.

### What exists today

**Starting a website**
- "New website" closes the project (`projects:close`).
- The first message creates the project (`conversation:send`, `projects.create(projectNameFrom(message))`). The agent starts from nothing.

**The page**
- `previewHead` and `exportHead` (`packages/runtime/src/head.ts`) put daisyUI, Tailwind, htmx and the theme in the `<head>`.
- The pages have no script, and the agent's instructions forbid JavaScript.
- The preview is updated by Idiomorph (`preload/preview.ts`, `render`).

**The blocks**
- The gallery lives in `apps/desktop/gallery/<kind>/<id>/`: `block.liquid`, `block.json`, `data/`, `detail.liquid`, `fragments/`.
- It is read by `main/gallery/catalogue.ts` and checked by `gallery.test.ts`.
- Thumbnails and preview go through `/__spaka/block/<id>`.

**The skills**
- Those shipped with the app are in `apps/desktop/skills/`, a project's in `.spaka/skills/`. `main/skills/skills.ts` reads them.

**The preview's modes**
- Visitor by default since Q253 (in progress in this round): a website opens in visitor mode.
- Dragging a block or an image switches to edit mode (Q254).

## Working rules (unchanged)

- Offscreen launches (`SPAKA_BACKGROUND=1`).
- One commit per slice on `main`, without attribution, pushed to `origin/main`.
- Every new design question goes through AskUserQuestion, from Q257 on.
- Checking with the real agent at the end only (it costs your subscription).
- Creating the templates' public repository is an action visible from outside: I ask you first.

## Technical choices made (without a new product decision)

**A website's JavaScript and stylesheet (ADR 0011, Q234, Q237, Q243)**
- `scripts/lib/*.js`: the bundled libraries, loaded first, in order of name.
- `scripts/libraries.json`: the libraries given by address (Q241), with `{ name, url, licence }`.
- `scripts/*.js`: ES modules that export `start(root)`, and optionally `stop(root)`.
- A small Spaka script, `spaka-start.js`, served like htmx:
  - it imports these modules;
  - it calls `start(document)` on load, then `start(cible)` after each htmx swap and after each update of the preview;
  - for this, the preview emits an event of its own after the morph.
- `styles/*.css`: the website's stylesheet, loaded after the theme. At export, it is compiled with Tailwind, so that `@apply` and the theme's variables work in it.
- **Edit mode (Q242)**:
  - the page is rendered without any of these scripts;
  - a Spaka stylesheet stops animations and transitions there;
  - switching to visitor reloads the page with its scripts.
- **The conventions enforced by the skill and the checks**:
  - a hidden "until it appears" state is set by the script, never by the stylesheet alone;
  - `prefers-reduced-motion` is always respected.

**A template on disk (Q240)**
It is an ordinary project folder, plus:
- `template.json`, validated by a zod schema. It contains:
  - `id`, `name`, `description`, `category` (commerce, portfolio, blog, event, launch, app, original…);
  - `author`, `licence`;
  - `pictures`: thumbnails as still images, plus a short animated sequence for hover;
  - the images' credits;
  - the libraries and their licence;
- `blocks/`: its blocks, in the gallery's format, with the freedom of Q256 and its own stylesheet;
- `.spaka/skills/<id>-design/SKILL.md`: its design notes for the agent (Q239);
- its images in `media/`, with their `media/<x>.json` of credits (Q231).
- When a website starts, everything is copied into the new project except `template.json`. The project keeps `template: <id>` in its `.spaka` file, for the check at the end of the adaptation.

**A template's checks (`templates.test.ts` and the `template:check` command)**
- the manifest is valid;
- each page renders without an error note under its theme;
- the images' credits and the libraries' licences are present;
- there is no remote image;
- each module of `scripts/` exports `start`;
- the design notes are present;
- the colors come from the theme (Q234): the stylesheet and the blocks contain no hard-coded color, apart from transparencies and gradients built on the theme's variables.

**A template's pictures (`template:shoot`)**
- The app is launched offscreen.
- Each page is taken at desktop and phone width, in visitor mode.
- The hover sequence is a series of images captured during the animation, assembled into an animated WebP.
- All of it makes a sheet to review.

**Distribution (Q247, Q250)**
- The public repository `get-spaka/templates`, created on 2026-11-13 (`spaka-gg/templates` is the old Spaka's: we do not touch it). Each version publishes:
  - `catalogue.json` (manifests, sha256 fingerprint and size of each .zip);
  - the thumbnails;
  - one .zip per template.
- The repository is the only source of the templates, as a submodule at `apps/desktop/templates` (Q267); its CI builds each version on a tag (catalogue, thumbnails, .zip files attached to the GitHub release). The .zip files are never versioned (Q265).
- The app ships a snapshot of the catalogue and the thumbnails, then looks for the latest version at startup.
- A template is downloaded into the app's cache when it is viewed in large or chosen. Its fingerprint is checked.
- Offline, a message is shown, and starting without a template remains possible.
- An imported template (Q236) is copied into the app's folder. The import shows only its name and its images (Q248).

## Slices

### 0. Visitor mode by default (Q253 to Q255), in progress
- The preview opens in visitor mode, and dragging a block or an image switches to edit mode.
- The e2e tests that assumed editing by default are adapted.
- An e2e test checks the new default and the automatic switch.

### 1. The runtime: a website's scripts and stylesheet (ADR 0011)
- **`head.ts`**:
  - in the preview: the libraries by address, `scripts/lib`, the stylesheet, `spaka-start.js` and the modules, in visitor mode only, plus the stylesheet that stops motion in edit mode;
  - at export, the same.
- **The runtime** serves `scripts/` and `styles/`.
- **The builder** copies `scripts/`, compiles `styles/` with Tailwind and adds `spaka-start.js`.
- **`preload/preview.ts`**:
  - after the morph, it emits the restart event;
  - on a change of mode, it reloads the page.
- **Checking the isolation (ADR 0011)**: an e2e test where a hostile script in the page tries to reach the editor's bridge and the app. We look at what it gets. If it leaks, I fix it before going further and I tell you.
- **Tests**:
  - unit: the head, the export;
  - e2e: a module starts in visitor mode, not in edit mode; it restarts after an htmx swap and after an update; a library by address is loaded.

### 2. The agent and JavaScript
- **`instructions.ts`**: what forbids JS becomes "where it goes and how it starts".
- **A shipped skill, `site-scripts`**:
  - the `start`/`stop` modules;
  - the libraries of the checked list (Motion, Lenis, Splitting, Swiper, OGL: licences checked before listing them);
  - reduced motion;
  - the hidden state set by the script.

### 3. A template's format and its checks
- `main/templates/manifest.ts` (the schema), `reader.ts` (folder or .zip) and `templates.test.ts` on each template of the dev repository (`apps/desktop/templates/`, until the public repository exists).
- The commands `pnpm template:check <folder>` and `pnpm template:shoot <folder>`. They serve Claude Code here and are described for authors.

### 4. The `making-templates` skill (Q232, Q252)
- A skill shipped with the app, used when the project has a `template.json`. It is also exposed to Claude Code in this repository (`.claude/skills/making-templates` points to the same file).
- **Its steps**:
  1. study the trends, for inspiration only, never as a copy of a specific website;
  2. write the brief (concept, typography, palette, motion, pages) and have the author approve it;
  3. write the template's blocks, the stylesheet, the scripts, the pages, the records and the design notes;
  4. look for images with `find_images` and `use_image`, credits included;
  5. run the checks, then the pictures.
- **Before writing it**, I check that Spaka's agent can read the web for the research (the session's current tools). If not, I ask you the question.

### 5. Wave 1: eight templates, made here with the skill
- The four standard ones (local business, portfolio, blog, launch page), then the four originals.
- **For each**:
  - the brief is submitted to you;
  - I build;
  - I make the sheet (desktop, phone, hover sequence) and send it to you;
  - I make corrections;
  - one commit per template.
- This will be the skill's real test bench: I correct it as the wave goes.

### 6. The start screen (Q245, Q249)
- **With no project open**, the window has the sidebar and a single large panel:
  - the grid of templates, with category chips, thumbnails animated on hover and a click to select;
  - "View" opens the template in large in the panel, for real, rendered by a runtime of its own, with its pages browsable;
  - "Import a template";
  - the message box at the bottom center, which shows the chosen template.
- At the first message, the window returns to its usual shape.
- **e2e**: choose, view, send, then check that the layout changes.

### 7. Starting from a template and adapting it (Q229, Q246)
- **At the first message with a template chosen**:
  - the template is copied into the new project;
  - the agent receives the message, the template's name and the adaptation instruction: rewrite everything, replace the images, add or remove pages, keep the design;
  - it reads the design notes.
- **The Stop hook** checks that no text of the template remains: the texts of the pages, the blocks and the records, compared as for lorem ipsum.
- **Tests**: unit (copy, list of remaining texts), then e2e with the recorded agent.

### 8. The Blocks tab: "This design" (Q235)
- The catalogue also reads the project's `blocks/`. They appear first, in a group of their own, with their thumbnails and the preview on hover.
- `find_blocks` offers them to the agent first.
- **e2e**: a block of the design is dragged into a page.

### 9. Distribution and import (Q236, Q247, Q248, Q250)
- Creating the public repository, with your approval, and a script to publish a version (catalogue, thumbnails, .zip files, fingerprints).
- Downloading on demand, the cache, the checked fingerprint and the offline case.
- Importing a folder or a .zip: its checks, its preview (name and images), then the copy.
- **e2e** with a fake catalogue server.

### 10. All together, the real agent, the packaged app
- Tests, lint, all the e2e tests, repackaging.
- **With the real agent**:
  - start from an original template for a real case (for example a ceramics studio), then check that everything is rewritten, that the design and the effects are kept, and that no text of the template remains;
  - ~~have Spaka's agent make a small template~~: removed (Q266). Making templates in the app and submitting them by pull request (a GitHub account required of makers) will be a separate step, designed later.
- I then suggest you try it in the dev window.

## Order

Slices 1 to 3 come before the skill (4), because it describes the format and the scripts they settle. The following waves, of 22 to 42 more templates, will be done after this plan, with the same skill.

## Main files

- **Runtime and export**: `packages/runtime/src/head.ts`, `runtime.ts`, `packages/builder/src/shared.ts`, the new `spaka-start.js`.
- **Preview**: `apps/desktop/src/preload/preview.ts`, `preload/editor/editor.ts`, `main/preview/preview.ts`.
- **Templates** (new): `apps/desktop/src/main/templates/`, and `apps/desktop/templates/` for wave 1.
- **Agent**: `main/agent/instructions.ts`, the hooks in `main/index.ts`, and the skills `skills/site-scripts/` and `skills/making-templates/`.
- **Interface**: the new start screen (`StartPanel.tsx`), `App.tsx`, `BlocksTab.tsx`, `main/gallery/catalogue.ts`.
- **Tests**: `templates.test.ts` (new), and the e2e tests `scripts.e2e.ts`, `start.e2e.ts`, `templates.e2e.ts` (new).
