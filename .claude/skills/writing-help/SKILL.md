---
name: writing-help
description: How to write or update a guide of Spaka's help (spaka.app/docs), in English and French: one task per guide, the app's labels and steps taken from its code, Spaka's voice. Use when asked to write, update, correct or translate the help or the docs, and when a change to the app changes what a guide says.
---

# Writing the help

The help is at `spaka.app/docs`, made with Starlight: about ten guides, each one a task a maker sets out to do (Q601), and a page of questions. Its readers are makers at work, at ease with a computer but not necessarily with code, with Spaka open beside the guide. They read a guide to get something done, so each guide is a **how-to**: it follows the reader's task, step by step, in the order they do it.

Read `VOICE.md` first and keep it open: the voice, the reader as **you**, the revision pass and the French. This skill adds only what is the help's own.

Work through the steps in order. Each ends on a condition; move on only once it holds.

## 1. Find out how the app really does it

A guide describes the app as it is today, which only the code knows for sure.

- `apps/desktop/src/shared/strings/en.ts`: the words of every label, button, tooltip, message and state. A string's words are not enough: follow its key into `apps/desktop/src/renderer/components/` to see where and when it shows, as a visible label, as a tooltip, under a condition, or not at all.
- `apps/desktop/src/main/templates/` and `apps/desktop/src/main/agent/instructions.ts`: what the agent is asked to do, turn by turn.
- `apps/desktop/src/shared/shortcuts.ts`: the keyboard shortcuts, on a Mac and on Windows.
- `docs/v2.0-decisions.md`: why it works that way, and what is deliberately left out.
- The e2e checks in `e2e/` that drive the same task: the order of the clicks and what appears after each. Their agents replay recordings, so the texts those agents write are made up; quote a real template's `TEMPLATE.md` (`apps/desktop/templates/<id>/`) for an example instead.

When the code leaves a doubt, launch the app and look, in background mode (`SPAKA_BACKGROUND=1`, as `e2e/app.ts` does), or leave the point unsaid and name it at the end.

What the app enforces (a card, a button, a state) is written as fact. What the agent is only asked to do, the guide says it does, without promising a result: "the agent says what it had to invent", never "the agent always gets your prices right".

**Done when** every label, shortcut, state and message the guide will name is found in the code with its exact text and where it shows, and every step is in the order the app imposes.

## 2. Shape the guide

- **Title**: the task in the reader's words, as an imperative: "Start from a template", "Publish your website or app".
- **Description**: one sentence on what the reader can do after reading it, for search results and the guides' index.
- **Opening**: one to three sentences saying what this is and when you'd use it. No heading before it.
- **Sections**: one per part of the task, headed by what the reader does there ("Choose the pages").
- **Steps**: a numbered list where the order matters, one action per step, starting with its verb. What the reader sees after the step, when it isn't obvious. A condition comes before its instruction: "If the template has no blog, …".
- **The app's words** marked as `VOICE.md` says, exactly as `en.ts` writes them; a label with a part that changes, as the reader would see it (**Continue: Menu**).
- **Pictures**: `<AppPicture view="…" alt="…" />` where seeing the screen saves a paragraph; the views are those of `apps/site/src/assets/app/` (taken by `e2e/site-captures.e2e.ts`). When the view a guide needs isn't there, describe it in words and name the missing view at the end.
- **Good to know**: a last section for edge cases and limits, when there are some.
- **Links** to the guide that owns a subject, never a copy of it: `[Publish your website or app](/docs/publish/)`.

How Spaka works inside stays out of the help, as it does of the blog (`VOICE.md`, "The reader's side of things"): a guide keeps one or two sentences of *why* where they prevent a mistake.

**Done when** the outline holds the title, the description, the opening, the headings, and the steps of each section.

## 3. Draft and revise in English

Draft in the voice of `VOICE.md`, speaking to **you**. Then run its revision pass, and walk the guide once more against step 1: each label, each step, each result.

**Done when** no tell of the revision pass is left and every step matches the app.

## 4. Write it in French

The same guide, written in French as `VOICE.md` says ("In French"). The app's labels stay in English and in bold, as the app shows them. Run the revision pass on the French text.

**Done when** both guides hold the same steps in the same order, and the French one passes its own revision.

## 5. Put it in place and check it

A guide is a file per language, with the same name:

```
apps/site/src/content/docs/docs/<name>.md      (or .mdx, to use AppPicture)
apps/site/src/content/docs/fr/docs/<name>.md
```

```markdown
---
title: Start from a template
description: Pick one of Spaka's templates, describe your business, and let the agent adapt the template to it page by page.
sidebar:
  order: 3
---
```

- `sidebar.order` places the guide among the others, which the sidebar lists by themselves.
- A new guide also gets its card in the index (`index.mdx`, in both languages).
- French links point to French guides: `/fr/docs/publish/`.
- A renamed heading changes its anchor: search `apps/site/src/content/` for links to the old one, in both languages.
- When a fact changes, look for it beyond the guide: the questions page (`faq.md`), the other guides that mention it, and the in-app agent's help (`apps/desktop/skills/spaka-help/SKILL.md`), which answers makers' questions inside the app.

Build the site and run its checks, which follow every link of every page:

```bash
pnpm --filter @spaka/site build && pnpm --filter @spaka/site check
```

**Done when** the build and the checks pass, and every other place that stated the changed fact says the same thing.

Then name what is still open: the points the code left in doubt, the missing pictures, and any difference found between the old text and the app.
