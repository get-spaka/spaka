# Spaka v2: adapting a template page by page (Q302 to Q313)

## Status (2026-11-22): complete

| Slice | Done | Commits |
|---|---|---|
| 0. The decisions | ✅ | a5225c9 |
| 1. The adaptation's state and the format | ✅ | f6de3e2 |
| 2. The card of pages | ✅ | f6de3e2 |
| 3. The adaptation turns | ✅ | f6de3e2 |
| 4. Elsewhere in the app | ✅ | 81256ad |
| 5. The eight templates | ✅ | dff1691 (templates 12ccfef) |
| 6. Checks | ✅ | 794738c, d448d82 (the language of the maker's message) |

## Context

With the guide, a template is adapted in a single turn: Claude took 550 s on Ember before the maker saw anything, and the whole website is handled at once. The design is redone in Q302 to Q313 (`docs/v2.0-decisions.md`, section "Adapting a template, page by page", commit a5225c9). The glossary gains Adaptation and Page type.

What changes:
- **A website started from a template is adapted page type by page type**, the home page first. A page type groups the pages of one same first folder of `pages/`, with their records.
- **The first turn starts with two cards**:
  - the card of pages: each page type with its thumbnail, checked or not according to the message, the home page always kept, the new pages marked;
  - then, if any are left, the open choices for the home page and for the whole website.
- **The home page is done first, with everything the pages share**: header, footer, navigation and the website's name. The page types not kept are deleted at the same time.
- **After each page type, the agent stops** on one or two sentences that say what it made up. Spaka then shows the list and the button "Continue: <page>". A click on a page to do makes it the next one.
- **The pages to do keep the template's contents**, marked "To adapt". The check of the template's texts only looks at the pages done and the shared parts.
- **The adaptation resumes when the website is reopened**, and ends with the last page. Publishing during the adaptation brings up a warning.
- **No Plan mode with a template.**
- **The guide is arranged by page type.** During the adaptation, it is kept in `.spaka/`. For each page type, the agent receives the general part of the guide and that type's section.

## Working rules (unchanged)

- The app is launched in the background (`SPAKA_BACKGROUND=1`). The dev window of the "dev window" tab is stopped during builds, then relaunched for you.
- One commit per slice on `main`, without attribution, then pushed. The templates' submodule is pushed to its `main`, without a tag or a release.
- Before staging, I scan for keys, then add the files by explicit paths. `keys.env` and the `auth.json` files are never added.
- `pnpm lint` stays clean.

## The guide's format

```
# Ember
What the template is, who it suits.
## How it is made        the shared parts, the theme, the lists
## When adapting         the rules that hold for the whole website
## Pages
### Home (`/`)
What the page shows.
#### <a choice for the home page or the whole website>
- **Option** (as built): what it means. What to change.
### Menu (`/menu`)
What the page shows.
#### <a choice for this page>
### Private dining (`/private-dining`)
What the page shows.
When removed: what to change elsewhere (the links that led to it, its sources).
```

- **The order of the sections is the order of the adaptation.** The home page comes first.
- **`template:check`**:
  - warns when a page type has no section, or when a section matches no type;
  - warns when the home page is not first;
  - warns when `## Pages` is missing.
- **Gone**:
  - `## Before building`;
  - the choices that decide whether a page exists ("Private dining and events?"). The card of pages replaces them, and the `When removed:` line of each section says what to change.

## Slices

### 0. The decisions (done: a5225c9, pushed)

### 1. The adaptation's state and the format

**The page types** (`main/templates/reader.ts`, new `pages.ts`)
- `pageTypes(files)`: the routes grouped by first folder. `index.liquid` alone gives `/`, and `events/[events].liquid` as well as `events/index.liquid` give `/events`.
- `guideSections(guide)`: the general part, then one section per type, each with its route.

**The state** (new `main/templates/adaptation.ts`)
- It is kept in `.spaka/adaptation/`: `state.json` and `TEMPLATE.md`.
- `state.json` holds the template and the steps `{ type, name, line, status: "todo" | "doing" | "ready" | "done" | "removed", new? }`, where `ready` means "done, being reviewed".
- Its functions:
  - `startAdaptation(root, manifest, guide, types)` is called by `copyTemplate`;
  - `choosePages(answer)`;
  - `next()` and `pick(type)`;
  - `remove(type)`;
  - `finish()`, which deletes the folder.
- A page type's files are worked out this way:
  - its pages;
  - the sources its pages read (the `RenderResult.datasources` of each rendered page);
  - the parts that only its pages render;
  - everything else is shared.

**The check** (`templates/check.ts`)
- It applies the format's warnings described above. `BEFORE_BUILDING` goes away.

**The unit tests**
- The page types of the eight templates.
- The guide's sections.
- The state transitions.
- A page type's files.
- The check's warnings.

### 2. The card of pages

**The agent's tool `choose_pages`** (`agent/spaka-tools.ts`, for Claude as for the Pi harness)
- What it receives: `pages: [{ type, label, line, checked }]` and `new: [{ label, line, route }]`, all in the maker's language.
- Spaka refuses:
  - an unknown type;
  - the home page unchecked;
  - a call outside the first turn of an adaptation.
- The card waits for the answer, like the questions: the notification, editing by hand during the wait (Q294) and Skip, which keeps the agent's checks.
- The answer is saved in `state.json`.
- The agent receives the list kept, in the guide's order, with the new pages at the end.

**The card** (new `renderer/components/PagesCard.tsx`)
- One thumbnail per page type, drawn from the project's pages by the mechanism of the block thumbnails, with the website's theme.
- The checkboxes, one line of description per page, the home page locked, the "new" mark.
- The buttons "Keep these pages" and Skip.
- In the history, it stays folded: "5 pages kept".

**The tests**
- Unit: the tool and its refusals.
- e2e with the fake agent: the card, the checks, the confirmation, the state written.

### 3. The adaptation turns

**The first message** (`adaptMessage`, rewritten)
- It contains:
  - the general part of the guide and the list of types with their line;
  - the instruction to show `choose_pages` before any change;
  - then, if any are left, an AskUserQuestion card with the open choices of the home page and the website.
- Then the agent adapts only the home page and the shared parts, and deletes the types not kept as their `When removed:` lines say.
- It ends on one or two sentences that say what it made up, without a card.

**The following turns**
- "Continue" sends the agent a message for the next type:
  - that type's section and the general rules;
  - the instruction to adapt only that type;
  - the card before building, only for the choices that the messages leave open.
- In the conversation, the maker sees "Continue: Menu".
- A new page is built with the gallery's blocks, in the template's design, and gets a link in the navigation.
- A type taken off the list is deleted at the start of the next turn, or right away if none is left.
- A message written during the review keeps the current type: the agent makes the change without moving on.

**The adaptation bar** (new `renderer/components/AdaptationBar.tsx`, under the conversation)
- It shows the list (✓ done, ● in progress, ○ to do, struck through for a type taken off) and the button "Continue: <page>".
- A click on a page to do makes it the next one. A "Remove" appears on hovering a page to do.
- It is disabled while the agent works.
- It disappears at the end, with a word: "Your website is adapted".
- It comes back when a website being adapted is reopened.

**The check of the template's texts** (`agent/turn-checks.ts`, `adapt.ts`)
- It only covers the types done and in progress, and the shared files.

**The instructions** (`agent/instructions.ts`)
- The clause about the template is replaced by the adaptation's: a card of pages on the first turn, one type per turn, no closing card.
- The other requests, made during the adaptation, are handled as usual.

**IPC** (`shared/ipc.ts`)
- `adaptation:state`, `adaptation:continue`, `adaptation:pick` and `adaptation:remove`.
- An event that signals each change of state.

**The tests**
- Unit: the messages per type, the limited check.
- e2e with the fake agent:
  - the path home page → Continue → next page;
  - a click that picks the next one;
  - a type taken off;
  - resuming after closing;
  - the end.

### 4. Elsewhere in the app

- **The Pages tab** (`PagesGrid.tsx`): the "To adapt" mark on the pages of the types still to do.
- **Publishing** (`publish/`, dialog): when pages are still to do, the warning names them and offers "Continue the adaptation" or "Publish anyway".
- **The start screen** (`StartPanel.tsx`): the Build / Plan choice is hidden when a template is chosen.
- **The e2e**: `start.e2e.ts` (no Plan mode with a template), publishing and the Pages.

### 5. The eight templates (submodule `apps/desktop/templates`)

- **The eight guides move to the format by page type.** The method is the one from last time:
  - one subagent per template, in parallel, with `template:check` as the judge;
  - each diff reviewed, so that no instruction gets lost.
- The choices that decided whether a page existed become `When removed:` lines. Examples:
  - Ember, "Private dining and events?";
  - Pocket, the "Free" pricing for the pricing page.
- `FORMAT.md`, `scripts/release.mjs` (rebuilt) and the fixture `e2e/fixtures/templates/atelier/TEMPLATE.md`.
- **The `making-templates` skill**: the brief states the page types and what varies in each. The building step writes the guide by page.

### 6. Checks

- Unit tests, lint and typecheck, then the e2e.
- `template:check --finished` on the eight templates.
- **With the real agent** (`e2e/agent-questions.e2e.ts`, opt-in), the Ember case: "un bar à vins à Lyon, réservation par téléphone uniquement, des soirées flamenco le jeudi".
  - **The card of pages** arrives before any change. The private dining rooms are unchecked or left to choose, and the events are checked.
  - **The home page's card** asks nothing about booking.
  - **The home page is done, and the website stops there.** We measure the time until the home page, to compare with today's 550 s.
  - **After Continue:**
    - the Visit page has the call button;
    - the other pages still have the template's contents;
    - there is no closing card.
  - Claude in the packaged app, then Gemini through Pi.
- I then relaunch the dev window for you to try. The templates' v5 release is still waiting for your go-ahead.

## Progress

- Slices 1 to 3: done, `f6de3e2` (pushed).
- Slice 4: done, `81256ad` (pushed).
- Slice 5: done, `dff1691`, templates `12ccfef` (pushed, without a tag).
- Slice 6: done. `794738c`: `e2e/adaptation.e2e.ts` (made-up recording, the card of pages played for real) passes; the real Ember case is rewritten. Then the language: Claude wrote the card in Spanish for a message in English about a bar in Seville; `choose_pages` first asks for `language`, the message's language. Real Ember case with Claude (packaged app): home page 152 s (550 s before for the whole website), Visit 64 s, card in English. Pi Gemini, with `language`: home page 131 s, Visit 69 s (241 s before for the whole website), card in English.
