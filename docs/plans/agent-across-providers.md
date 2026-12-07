# Spaka v2: plan for the agent, the same from one provider to another

## Status (2026-11-23): complete, checked with the real accounts

| Slice | Done | Commits |
|---|---|---|
| 1. Pi 1.6.0 | ✅ | 0fe7886 |
| 2. Search, portable and within the terms (and Q437) | ✅ | 1d9dd14, 347494b |
| 3. Pi's tools, at Claude's level (Q433) | ✅ | 88ddeed |
| 4. Pi's turns: compaction and retries (Q434, Q435) | ✅ | 44e0df0 |
| 5. Plan mode, the same on both sides (Q436) | ✅ | a577513 |
| 6. generate_image | ✅ | 5dc14a6 |
| 7. The web-design skill | ✅ | 4da1971; before/after bench with Claude (`e2e/agent-design.e2e.ts`) |
| 8. Generated images in templates (Q432) | ✅ | 98b3362 (templates b283147) |

Checked on 2026-11-23 with Matt's keys, read from the repository's `.env` (Q438): `generate.real.test.ts` with Gemini and OpenAI; Pi's Google search; `agent-pi.e2e.ts` in full (6/6) with Gemini 4 Hydrogen, through an AI Studio key and on Vertex AI; the web-design bench with Gemini (pastry shop 266 s, studio 188 s, against 448 s and 373 s for Claude). `agent-pi.e2e.ts` now answers the question cards, and edits the file that holds the heading, a shared part when the page is made of blocks. Not tried yet: generate_image on Vertex.

## Context

You asked four questions after reading the system prompt:
- does web search work whatever the model;
- a tool that generates images;
- Claude going through Pi;
- a prompt that pushes toward modern design and animation.

The design was settled on 2026-11-21, from Q417 to Q436. It is recorded in the section "The agent across providers" of `docs/v2.0-decisions.md`.

Three research tasks fed it:
- web search and image generation at each provider;
- reusable Pi extensions;
- a read-only audit of the gaps between Claude's harness and Pi's.

### What is decided

**Web search (Q417, Q424)**
- It stays native on each side.
- If a provider has no search, the instructions name only WebFetch.
- For Gemini and Vertex, the activity shows Google's "Search Suggestions", as their terms require.

**Design (Q418 to Q421, Q430, Q431)**
- Movement follows the site's character.
- The rules go in a built-in skill, `web-design`, with five or six essential lines in the instructions.
- The rules are stated in the positive, with a short list of named clichés.
- No study of trends before building.
- `making-templates` points to this skill.

**Claude stays on the Agent SDK (Q422)**
- We align both sides, taking Claude as the reference:
  - Pi's tools (Q433);
  - compaction (Q434);
  - retries (Q435);
  - Plan mode (Q436).

**`generate_image` (Q423, Q425 to Q429)**
- It is there as soon as a Gemini, Vertex or OpenAI (by key) account is connected, whatever the site's model.
- The agent chooses according to the site's style.
- What is forbidden: the team, real people, a logo, text in the image.
- It generates without asking, at 2K at most and 8 images per turn at most.
- A setting "Model for images" is on Automatic by default.
- The prompt and the model are kept in `media/*.json`, with the mark "Generated".
- Up to 4 images as references or to edit.

**Templates (Q432)**
- They can mix generated images with open-license photos, with `pnpm template:image generate`.

### What the research set aside

**`pi-claude-agent-sdk`**
- It connects with Pi's OAuth token, which Anthropic's terms and ADR 0002 forbid.

**`pi-claude-bridge`**
- It launches the binary with `tools: []`. Claude would then lose its search and its sandbox.

**The image extensions**
- They are `@amaster.ai/pi-image-gen`, `@abhishek944/pi-image-gen` and `pi-codex-image-gen`.
- They serve as a reference, not a dependency.
- We take up pi-ai's `images` form (`createProvider({ images })`), so that Pi and Claude's MCP server call the same code.

**ChatGPT through the subscription**
- Nothing confirms that a third-party app is entitled to image generation there. It stays out of the plan.

**GSAP**
- Its license excludes tools "that let you build visual animations without code". The rule "never GSAP" stays.

## Working rules (unchanged)

**Launches and commits**
- The app is launched in the background (`SPAKA_BACKGROUND=1`), and `dev:live` is stopped during builds.
- One commit on `main` per slice that works, then a push.
- `git add` by explicit paths, after a scan for keys.

**Keys**
- Never a key in a file.
- The real checks read `GEMINI_API_KEY` or `OPENAI_API_KEY` from your terminal.

**Questions**
- Every new design question is put to you, from Q437 on.

## Slices

### 1. Pi 1.6.0

**The version bump**
- `@earendil-works/pi-ai` and `pi-mcp` go from 1.5.2 to 1.6.0 (released on 2026-11-20, with GPT-6.2 in the catalog).

**To check afterward**
- `pi/vertex.ts`: streamed arguments.
- `pi/session.ts`: the loop.
- `models.json`: the models "declared like another", perhaps now in the catalog.

**Done when**
- `vitest` is green on `src/main/agent`.
- The replayed Pi e2e passes.

### 2. Search, portable and within the terms

**`pi/web-search.ts`**
- For Google, it keeps `groundingMetadata.searchEntryPoint.renderedContent` beside the sources.

**The "Searching the web" activity**
- It shows this block in an isolated `iframe` (`sandbox`, with no script and no access to the page), below the sources.
- The HTML comes from Google; it is never injected into the rendering.

**`instructions.ts`**
- The line "The web" names WebSearch only if the model has it (`canSearch`). Otherwise, it says that only WebFetch reads the web.
- The instruction "facts, never the texts" is kept.

**Tests**
- Unit: the block kept for Google, absent for OpenAI.
- The instructions, with and without search.
- Replayed e2e: the activity shows the suggestions.

**To reread**
- Google's exact terms, with you, before closing the slice (Q424).

### 3. Pi's tools, at Claude's level (Q433)

In `pi/tools.ts`, each tool follows the binary, parameter by parameter.

**Read**
- `cat -n` numbering, `offset` and `limit`, 2,000 lines by default.
- Lines that are too long are cut.
- Images are shrunk (sharp, already there) below the provider's limit.
- PDFs are read as text, page by page (`pages`).

**Read before write**
- An existing file must have been read in the session before Edit or Write.
- If it changed on disk since it was read (an edit by the maker, Q294), the tool says so and asks to reread it.

**Glob**
- It sees `.spaka/` but not `.git` or `node_modules`.
- It sorts by modification date and caps at 100.

**Grep**
- `output_mode`: `files_with_matches` by default, `content` or `count`.
- Also `-i`, `-n`, `-A`, `-B`, `-C`, `type`, `multiline` and `head_limit`.

**Bash**
- `timeout`, up to 600,000 ms.

**WebFetch**
- It takes `url` and `prompt`, switches to https, caches for 15 minutes and reports redirects to another host.
- The page is converted to Markdown, then summarized according to the `prompt` by the account's small model (the one in `naming.ts`).

**A shared contract**
- `agent/tool-contract.test.ts` describes each tool: inputs, outputs, errors.
- It runs on Pi's tools.
- For Claude, a real check (`SPAKA_REAL_CLAUDE=1`) takes the same cases, when the binary exposes them.

**The small gaps found**
- A failing `readSkill` is reported in `problems` instead of being kept quiet.

**Done when**
- The contract is green.
- The replayed Pi e2e passes.
- A real Gemini turn (`GEMINI_API_KEY`) edits a page edited by hand, and sees the warning.

### 4. Pi's turns: compaction and retries (Q434, Q435)

**Pictures**
- A `look_at_preview` image, once the next response is received, is replaced in the history sent by a line: "picture of /about, phone, taken at turn 3".
- The history shown and saved for the maker stays whole.

**Compaction**
- `models.json` gains `context` (each model's window).
- Beyond 75% of the window, the oldest turns are summarized by the model itself: what was done, the maker's decisions, the files touched.
- This summary replaces those turns in what is sent.
- The conversation shown does not change. A discreet line says "Earlier turns summarized".

**Retries**
- On a 429, 5xx or network error: up to 3 tries, spaced 2, 8 then 20 s apart, respecting `retry-after`.
- The conversation shows "Retrying… (2/3)".

**"length" stop**
- The turn resumes with a message "continue where you stopped".
- If the stop falls in the middle of a tool call, the call is replayed.

**Tests**
- Unit, with a fake stream: replacement of pictures, threshold, summary, retries, resumption.
- An e2e replay of a cut-off turn.

### 5. Plan mode, the same on both sides (Q436)

**On Claude's side (`session.ts`)**
- A mode change made during a turn is kept pending.
- It is applied by `setPermissionMode` at the end of the turn, before the next message.

**On Pi's side (`pi/session.ts`)**
- Same thing: it is no longer applied in the middle of the turn.

**The mode selector**
- It shows the pending mode ("Plan after this turn").

**choose_pages**
- It is refused in Plan on both sides (`PLAN_WRITERS`).
- I check in the real test that `use_block` and `use_image` do go through `canUseTool` in Plan, as the real test of 29dc1e0 shows for `use_block`.

**Tests**
- Unit tests of both sessions.
- A real check with the binary: Build → Plan during a turn, then a write refused on the next turn.

### 6. generate_image (Q423, Q425 to Q429)

**The models**
- New `agent/image-models.json`, listed by hand:
  - Gemini and Vertex: `gemini-nano-banana-2.1` by default, `gemini-3.1-flash-image`;
  - OpenAI: `gpt-image-2` by default.
- For each model: the account, the ratios and the largest size.

**New `main/images/generate.ts`**
- One provider per account, in pi-ai's `images` form:
  - Gemini by its key, Vertex by its express key or ADC (like `pi/vertex.ts`);
  - OpenAI by its key, at `medium` quality.
- The inputs: `prompt`, `aspect` (`1:1`, `4:3`, `3:4`, `16:9`, `21:9`, `9:16`), up to 4 `references` taken from `media/`.
- 2K at most.

**The tool in `spaka-tools.ts`**
- `generate_image` takes `prompt`, `aspect`, `file` (short name), `alt`, and `references` (optional).
- It writes `media/<file>.webp`, at most 2,400 px like `use_image`.
- Its `.json` carries `generated: { model, prompt, date, references }`, with no credits.
- It answers with the address.
- It is given to both sides only when an account that generates is connected.

**The cap**
- 8 generations per turn.
- The 9th is refused with a message that says to ask the maker.

**The setting and the display**
- The setting "Model for images" (`imageModel`) goes in `app-settings.ts` and `SettingsPanel.tsx`.
  - Automatic: the site's account if it generates, otherwise the first connected account that generates.
- The activity: "Generating an image", with the prompt and the thumbnail once ready.
- The images panel marks "Generated".
- The site's credits page leaves these images out.

**The instructions**
- When to generate: according to the site's style, as an open-license photo or a generated image.
- What is never generated.
- No text in the image.
- The same style brief from one image to the next, the references for consistency.
- The alt text.

**Tests**
- Unit, with a fake `fetch`: the route per account, the cap, the `.json`, the references.
- Replayed e2e: the activity, the panel, the credits page.
- Real check: a Gemini image (`GEMINI_API_KEY`) and an OpenAI image (`OPENAI_API_KEY`), then an edit with a reference.

### 7. The web-design skill (Q418 to Q421, Q430, Q431)

**New `apps/desktop/skills/web-design/SKILL.md`**
- Written following writing-for-agents.
- Its description, as a pointer: "Spaka's rules for a website's design — read before a new page, a change of style, or a script."
- Its content:
  - choosing for this business;
  - a strong aesthetic bet;
  - one or two Google fonts (OFL) and their scale;
  - four to six colors in the theme;
  - the layout and the rhythm of sections;
  - movement by character, with a short list that goes from calm to lively and a single orchestrated moment, through Motion, Lenis, Splitting, Embla, OGL or CSS (scroll-driven, `@starting-style`);
  - never GSAP;
  - reduced motion as a floor;
  - the short list of named clichés.

**`instructions.ts`**
- Five or six essential lines and the pointer to the skill.
- The sentence "Most sites need none of it" is rewritten according to Q418.

**`skills/site-scripts/SKILL.md`**
- Its opening "Most sites need neither" is rewritten the same way.
- It points to `web-design` for when to move.

**`.claude/skills/making-templates/SKILL.md`**
- `web-design` enters "Read first".
- The duplicated rules are removed.

**Real check**
- The same brief without a template (a pastry shop, then an architecture studio), with Claude then Gemini.
- `template:shoot` is not made for this: I use the pictures from `look_at_preview` and a sheet.
- I show you the before/after sheet.

### 8. Generated images in templates (Q432)

**`pnpm template:image generate`**
- The command: `pnpm template:image generate <template> <file> "<prompt>" "<alt>" [--aspect 16:9] [--ref media/x.webp]`.
- It goes through `main/images/generate.ts`, with `GEMINI_API_KEY` or `OPENAI_API_KEY` from the terminal.

**`template:check`**
- It accepts a `generated` image without credits, provided it has its model and its prompt.
- It requires `app` ≥ the version that can read `generated` (Q368).

**The documentation**
- `FORMAT.md` and `making-templates` describe the command.
- They say when a generated image serves the style better than an open-license photo.

**The release script**
- It is regenerated (`pnpm template:release-script`) in the submodule.

## Outside this plan

- Generation through the ChatGPT subscription: to revisit if OpenAI allows it.
- A third-party search (Brave, Exa): only if reading Google's terms (slice 2) requires it.
- Bash in the background: the binary's output tools are not given to Claude either.

## Main files

**The agent (`apps/desktop/src/main/agent/`)**
- `instructions.ts`, `session.ts`, `questions.ts`, `spaka-tools.ts`.
- `pi/session.ts`, `pi/tools.ts`, `pi/web-search.ts`, `pi/models.json`.
- New: `image-models.json`, `tool-contract.test.ts`.

**The rest of the main process (`apps/desktop/src/main/`)**
- New: `images/generate.ts`.
- `app-settings.ts`, `media/library.ts`.

**Shared, renderer and skills**
- `src/shared/ipc.ts`.
- Renderer: the activity, the images panel, `SettingsPanel.tsx`.
- `apps/desktop/skills/web-design/SKILL.md`, `skills/site-scripts/SKILL.md`, `.claude/skills/making-templates/SKILL.md`.

**Scripts and templates**
- `scripts/template.mjs`.
- `templates/FORMAT.md`.

## Checking

**The tests**
- `pnpm lint`, typecheck and `vitest run` at each slice.
- The replayed e2e tests, Pi included.

**The real checks, run offscreen**
- Gemini: editing after a hand edit, search with suggestions, generated image.
- OpenAI: generated image.
- Claude: Plan mode changed mid-turn, the tools' contract.
- Both: a site without a template with the `web-design` skill, whose sheet I show you.

**Not verified yet**
- I update the section "Not verified yet" of `docs/v2.0-decisions.md` and the memory.
