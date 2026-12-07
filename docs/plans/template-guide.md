# Spaka v2: a template's guide (Q297 to Q301)

## Status (2026-11-22): complete

| Slice | Done | Commits |
|---|---|---|
| 0. The decisions | ✅ | fd33191 |
| 1. The app | ✅ | cc78a44 |
| 2. The templates | ✅ | cc78a44 (templates af8a934) |
| 3. Checks with the real agents | ✅ | 0dbf940 |

## Context

While trying the templates' questions, you found that they hurt the start screen's readability. The design is redone in Q297 to Q301 (`docs/v2.0-decisions.md`, section "The agent asks the maker"). The glossary gains two terms, Template guide and Design notes, and loses Template question.

What changes:
- **The start screen** shows only the templates and the message box.
- **Each template has a guide**, `TEMPLATE.md`, at its root. It says what the template is and whom it suits, how it is made, how to adapt it, and what to ask before building, in a `## Before building` section.
- **The guide is read only once.** Spaka puts it in the adaptation's first message and does not copy it into the website.
- **The design notes** (the `<id>-design` skill) stay in the website, for what holds for its whole life: the type, the colors, the effects, how the lists work.
- **The agent reads the message first.** Before building, it asks in a card the "Before building" choices that the message leaves open. When the message settles everything, it builds right away.
- **The closing card stays**, as for any new website (Q301). An adaptation can therefore have two cards in its turn.
- **`questions` goes away from `template.json`.** No release has published this field yet, and the wave 1 templates are redone.

## Working rules (unchanged)

- The app is launched in the background (`SPAKA_BACKGROUND=1`). The dev window of the "dev window" tab stays open for you.
- One commit per slice on `main`, without attribution, then pushed. The templates' submodule is pushed to its `main`, with no tag or release.
- Before staging, I scan for keys, then add the files by explicit paths. `keys.env` and the `auth.json` files are never added.
- `pnpm lint` stays clean.

## Slices

### 0. The decisions (done: fd33191, pushed)
- `docs/v2.0-decisions.md`: Q297 to Q301. Q287 and Q293 are marked as replaced.
- `GLOSSARY.md`: the two terms added and the term removed.

### 1. The app

**The format** (`main/templates/`)
- `reader.ts`: `TEMPLATE.md` joins `TEMPLATE_ENTRIES`, and `projectFiles` leaves it out of the website, like the README.
- `manifest.ts`: `TemplateQuestion` and `questions` go away. An old `template.json` that still has the field is read without error, since the unknown key is ignored.

**The adaptation** (`main/templates/adapt.ts`)
- `copyTemplate` also returns the guide's text.
- `adaptMessage(manifest, message, guide)` puts the whole guide in the message, under a heading, before "Adapt it". There the agent receives these instructions:
  - read the maker's message against "Before building";
  - ask in a single card, before writing anything, the choices the message leaves open: in the maker's language, each option with what it changes, the template as built first and recommended;
  - when the message settles everything, build right away;
  - with Skip, build with the recommended choices.
- The closing card stays, with one clarification: "the choices asked before building are settled".
- The pieces tied to the start screen's answers go away: `TemplateAnswer`, `templateAnswers` and the answers paragraph.
- In plan mode, the card comes first, then the plan.

**The instructions** (`main/agent/instructions.ts`, section "Questions to the maker")
- A sentence adds the exception: an adaptation starts with its guide's card, which does not count toward "one card per turn".

**Sending** (`index.ts`, `shared/ipc.ts`, `templates/library.ts`)
- `answers` goes away from `conversation:send`, along with `answersOf`.
- `questions` goes away from `TemplateSummary` and from the catalog summary.

**The start screen** (`renderer/components/StartPanel.tsx`, `en.ts`)
- `TemplateQuestions`, the `answers` state, `labelsOf`, `sentAnswers` and `t.start.questions` go away.
- The message box gets back its former spacing.

**The check** (`templates/check.ts`)
- It warns when `TEMPLATE.md` is missing, or when it has no `## Before building`.
- The check "the notes say what each answer changes" goes away.

**The tests**
- `adapt.test.ts`:
  - the guide is in the message, with the instruction for the before-building card;
  - a template without a guide speaks of neither a card nor Before building.
- `templates.test.ts`:
  - `TEMPLATE.md` is not copied into the website;
  - the check warns without `Before building`.
- `e2e/start.e2e.ts`:
  - the test of Reel's questions is replaced: no question under the message box once Reel is picked, and the first message sent contains its guide.

### 2. The templates (submodule `apps/desktop/templates`)

**The eight wave 1 templates**
- Each one gains a `TEMPLATE.md`, with:
  - what it is and whom it suits: the "It was written for… it suits…" paragraph, moved from the notes;
  - how it is made: its pages and what each one shows, with a pointer to the notes for the lists;
  - `## When adapting`, moved from the notes;
  - `## Before building`: its current questions (`template.json` and "Template questions"), rewritten as prose, with each option and the files it changes.
- The design notes lose "When adapting" and "Template questions".
  - They keep the lasting rules, each placed under its subject. For example, for Ember: "when the hours change, change together the `hours` records, the open tonight lines and the form's times", or "a single oxblood band per page".
- `questions` goes away from each `template.json`. The version stays 1.1.0, which was never published.
- Method:
  - one subagent per template, in parallel, with the same instructions and the `template:check` check as the judge;
  - I reread each diff, to check that nothing is lost between the two documents.

**The rest of the repository**
- `FORMAT.md` describes `TEMPLATE.md` (its role, `Before building`, what rather goes in the design notes) and removes `questions`.
- `scripts/release.mjs` is rebuilt from the app's code. I check that the release's archives contain `TEMPLATE.md`.

**In the app**
- `.claude/skills/making-templates/SKILL.md`:
  - the brief says "what varies", no longer "its questions";
  - the build step writes `TEMPLATE.md` then the notes, each with its role.

### 3. Checks
- Unit tests, lint, then the e2e `start`, `plan`, `questions` and `templates`.
- `template:check --finished` on the eight templates.
- **With the real agent**, in `e2e/agent-questions.e2e.ts` (opt-in):
  - **Claude, Ember case.** The message is « un bar à vins à Lyon, réservation par téléphone uniquement ». The first card asks only about the private rooms and the events, not about booking. Once the card is answered, the website has the call button without a form, then comes the closing card. With Skip, the website is built with the recommended choices.
  - **Pi (Gemini), same case.** This is what shows whether Pi's families obey "only what remains open".
- I then relaunch the dev window for you to try it. The templates' v5 release still awaits your approval.

## Progress

- 2026-11-15, slices 1 and 2 built:
  - **The app**: the guide is read and put in the first message, is not copied, and is checked. The start screen no longer has questions.
  - **The eight guides** are written by four subagents, then reread. The corrections from the review:
    - Ember "Events only" points the links to the private rooms page elsewhere;
    - Beacon: the preorders keep the offers;
    - Corner "No" keeps the form for messages;
    - Folio: the availability line is in the hero;
    - Marquee names where the number of days is written;
    - Margin: the `author` rule stays in the notes.
  - **The first option is the recommended one**, most often the template as built, marked `(as built)`. For Reel, "No open roles" is recommended, because made-up job offers are not the maker's.
  - The eight templates pass `template:check --finished` with no error or warning. Lint, typecheck and the unit tests (1860) pass.
- 2026-11-15, slice 3 (checks with the real agents): passed.
  - **Claude** (packaged app), in 550 s: one card before any change, on the private rooms and the events only; the website is built according to the answer; then the closing card. Claude put "Events only" first, the choice the message suggested.
  - **Gemini 4 Hydrogen via Pi**, in 241 s: the same sequence, with a card reduced to the two choices left open.
  - The opt-in tests now have their own timeout (40 min). The plan is complete.
