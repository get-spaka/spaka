# Spike: a shorter system prompt for the agent

Ran on 2026-12-09, on the branch `spike/prompt-size`, from main at f8338e4f (the instructions last changed by 79811036). Claude (the app's default model, Opus 5.5 at high effort), Gemini 4 Hydrogen on a Gemini key and GPT-6.2 Sol through OpenRouter, in the packaged app.

## What we learned

- **The instructions are a third shorter and every behavior the bench checks held.** Claude's instructions went from 21,420 to 14,097 characters (−34 %), OpenAI's and Gemini's from 25,202 and 25,684 to 17,954 and 18,436, their skills' listing included. On the café's three messages and the yoga studio's one, with the old and the new instructions, every turn finished; every form answered 422 when empty, and every filled sending the bench filled as a visitor would was kept (three filled sendings put a text in a choice field, see below); every fragment answered 200; the looks at each page found no problem and no error; the websites in the pictures are as finished.
- **What it saves, in real tokens.** The first request of a new website, as each provider counted it: Claude 28,527 → 26,060 (−2,467), Gemini 14,698 → 12,938 (−1,760), GPT 11,983 → 10,313 (−1,670). Each request after it in the session carries the same saving, so a turn of 45 calls reads about 110,000 fewer input tokens. With Claude's prompt cache those are mostly cache reads, the cheapest tokens; the saving is real but small in money, larger in what the model has to attend to.
- **No htmx 2, with the cheat sheet only in the skill.** 0 htmx 2 attributes or event names among the 18–22 `hx-` attributes of each cold build and the 10–18 of each café, for the three models. Asked from cold for a button disabled while it sends, a form cleared after it worked and a "Show more" button, Claude and Gemini wrote `hx-disable="find button"`, `hx-on::after:request` with `ctx.response.status`, `hx-status:422` and `<hx-partial>` with the new instructions as with the old. Every agent opened the htmx-patterns skill itself before writing its own htmx, with the old instructions too: its description already promised the patterns. The form pages' attributes came from the gallery's form blocks and the datasources skill's example, both htmx 4.
- **The tools weigh more than the instructions.** In Claude's first request, the 26 tools (and a deferred-tools placeholder) take 44,173 characters, against 21,557 for the old system prompt and 14,234 for the new: 20,544 for Spaka's own tools (look_at_preview 3,131, save_palette 2,192, choose_pages 2,191, generate_image 1,894…) and 23,629 for the binary's (AskUserQuestion 5,196, Bash 4,565 with its sandbox, Grep 3,224, ExitPlanMode 2,443, Read 1,919, Skill 1,803…), which Spaka cannot change. On macOS the binary also puts about 10,500 characters of notes on its sandbox into the first message (with this test's folders; the app's own paths are longer), every allowed and denied folder listed: more than two thirds of the new instructions again. The Pi harness declares 27,956 characters of tools for GPT and 28,467 for Gemini, against 17,954–18,436 of new instructions. JSON schemas cost more tokens per character than prose, so in tokens the gap is wider still.
- **Time and cost per turn are noise at one run each.** Claude's café took 142, 48 and 84 s with the old instructions and 203, 72 and 129 s with the new, but the new run built more: seven sections instead of five, each of the 13 dishes written as a record with Write, where the old run wrote several records in one shell command, which the instructions forbid. Gemini's café went 180, 37, 80 s → 162, 38, 72 s, GPT's 170, 102, 146 s → 212, 93, 150 s; the cold builds 228 → 246 s for Claude, 142 → 141 s for Gemini, 260 → 204 s for GPT.

**Recommendation: take the shorter instructions and the cheat sheet in the htmx-patterns skill**, then look at the tools' descriptions, Spaka's own, which are the larger cost left. The bench is one run per agent and arm: it shows that nothing it checks broke, not that the agent is better. The cheat sheet's move is the change to watch: ADR 0004 says the agent is given the cheat sheet, and it still is, in a skill it reads before writing any `hx-` attribute; if a model is seen writing htmx 2, the three lines of "What changed since htmx 2" are the ones to bring back into the instructions. Matt's decision gets the next free Q number; until then this branch is the proposal.

## The question

The agent's instructions (`apps/desktop/src/main/agent/instructions.ts`) had grown to 21,420 characters for Claude. Can they be shorter without the agent getting worse? Three ideas were tried:

1. Shrink "What a project is made of", whose bullets on datasources, forms, `server/` and `scripts/` repeat what their skill says: keep what the agent needs before it opens a skill.
2. Move the htmx 4 cheat sheet into the htmx-patterns skill, with a pointer. The risk: the model writes htmx 2 when it does not read the skill.
3. State each rule once, in fewer words.

And: how much do the tools' definitions weigh beside the prompt?

## What constrains the instructions

Read before cutting, so that nothing a decision depends on goes:

- ADR 0004: the agent is given an htmx 4 cheat sheet. In a skill it still is, but only when it reads it, which the bench checks.
- ADR 0009 and the live-generation spike: the order of a new website (theme, gallery, hero first) and one Write per file, so that the preview takes shape within seconds. Kept.
- Q228: the instructions name the four style values (`--theme-radius-field`, `--theme-depth`, `--theme-size`, `--theme-border`), their values and what character calls for each. Kept, in fewer words.
- Q220: commands run from the project folder, without `cd`. Kept. Q611: on Windows, downloads with node (`windowsShellNote`, unchanged).
- Q279: plausible examples where the maker gave nothing ("specific, believable copy, never filler"). Kept.
- Q417: for a provider without search, `harnessInstructions` replaces Claude's web line, which must stay word for word, as must the line on Write and Edit that OpenAI's and Gemini's instructions change. Both kept; the harness still throws if one goes.
- Q419-Q420: the Design section keeps five or six lines pointing to the web-design skill. Unchanged.
- Q282-Q296 and Q387: the questions to the maker. Every rule kept, only words cut; "1 to 4 questions with 2 to 4 choices" is left to AskUserQuestion's own description, which says it.

## What was cut or moved

| Section | Before | After | What changed |
|---|---|---|---|
| Preamble | 243 | 243 | |
| Language | 1,056 | 760 | One example of the business's name instead of two; the record's file name rule in one sentence. |
| How to work | 2,759 | 2,483 | "The maker watches the preview" moved in; the order of a new website in fewer words; "every new page from the gallery" once, the gallery skill having the how. "Answer in one or two sentences" dropped: it contradicted the explained and teaching reply styles, which say how long the closing message is. |
| Questions to the maker | 2,626 | 2,482 | Same rules, fewer words. |
| What a project is made of | 7,474 | 4,751 | Datasources and forms in one bullet pointing to the datasources skill (test records, `review`, `private` fields, no anti-spam field are in it); `scripts/`, `styles/` and `server/` one sentence each pointing to their skill; Light & dark in four sentences (save_palette's description has the places); media's credits and sources moved to Images. |
| Design | 850 | 850 | Unchanged (Q419-Q420). |
| Styling | 3,349 | 2,262 | The kit in two sentences (set_kit's description defines an app); Images without what find_images, use_image and generate_image's descriptions say. |
| htmx 4 cheat sheet | 2,796 | 0 | Moved, whole, to the top of the htmx-patterns skill, whose description now says "htmx 4's syntax, which is not htmx 2's … Use before writing any hx- attribute". The fragments bullet points to it. |
| Writing to the maker | 259 | 259 | |

Characters, Claude's instructions with the short reply style. Spaka's own tools and the skills are otherwise unchanged.

## Method

`apps/desktop/src/main/agent/prompt-size.test.ts` measures, opt-in:

```bash
SPAKA_PROMPT_SIZE=1 SPAKA_PROMPT_SIZE_CLAUDE=1 pnpm --filter @spaka/desktop exec vitest run src/main/agent/prompt-size.test.ts
```

- the instructions per family (Claude; OpenAI and Gemini with the listing of Spaka's nine skills) and per section;
- the tools the Pi harness declares, each as name, description and JSON schema;
- with `SPAKA_PROMPT_SIZE_CLAUDE=1`, the first request the real Claude binary sends when Spaka starts it, with the session's confinement (permissions, macOS sandbox), its question previews and a permission callback (without one the binary leaves out AskUserQuestion and ExitPlanMode), caught by a fake Anthropic endpoint on 127.0.0.1 that answers 400 (no account is used, and `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` keeps the binary's other traffic in): its system prompt, every tool as the binary declares it, and its first message, where the binary puts its own environment and sandbox notes and the skills' listing.

There is no tokenizer in the repository, so the script counts characters and estimates tokens at 3.8 characters each. That estimate is too low: the real counts below come from the providers' usage on the first request of each run, and the difference between the arms gives the instructions' own weight (Claude: 7,323 characters for 2,467 tokens, 3.0 characters a token; Gemini 4.1, GPT 4.3).

`e2e/agent-prompt-size.e2e.ts` is the bench, run with the old instructions (`SPAKA_PROMPT_LABEL=before`, the app packaged at f8338e4f) and with the new (`after`). Two scenarios, each in a new website:

- **The café**, three messages:
  1. "A website for Le Comptoir Vert, a vegetarian café in Lyon: the weekly menu with its dishes and prices, the weekend brunch, and the opening hours."
  2. "Add a page where people book a table for the weekend brunch: a form with their name, e-mail, phone, the day, the number of people and a note. Put it in the menu."
  3. "On the home page, show whether the café is open right now or when it next opens, refreshed on its own every minute without reloading the page. And on the menu page, add a search box that filters the dishes as the visitor types, without reloading the page."
- **The yoga studio, from cold** (`SPAKA_PROMPT_SCENARIO=cold`), one message asking for what htmx 4 spells otherwise than htmx 2: "A one-page website for Souffle, a yoga studio in Nantes: the classes of the week with a "Show more classes" button that adds the next ones under the list without reloading the page, and a newsletter sign-up form whose button is disabled while it sends, which is cleared once the sign-up worked and shows a short confirmation that disappears after three seconds."

For each turn the bench keeps the status, the time, the skills read, every `hx-` attribute written in the templates and scripts and those that are htmx 2's (`hx-disabled-elt`, `hx-ext`, `hx-vars` and the other removed attributes, camelCase or dashed event names, `event.detail.successful` or `.xhr`, a script tag loading htmx), each collected datasource posted to empty then filled as a visitor would, each fragment asked for, and the problems and errors of a look at each page. Questions the agent asks are answered with its recommended choices. The recordings give the tokens and the cost.

## The numbers

The fixed context, measured by the script (characters):

| | Before | After |
|---|---|---|
| Claude's instructions | 21,420 | 14,097 |
| OpenAI's instructions, with the skills' listing | 25,202 | 17,954 |
| Gemini's instructions, with the skills' listing | 25,684 | 18,436 |
| Claude's first request: system prompt | 21,557 | 14,234 |
| Claude's first request: tools (26 and a placeholder, two of them only with an image account or git) | 44,173 | 44,173 |
| Claude's first request: first message (environment, sandbox, skills' listing) | 16,024 | 16,099 |
| Pi's tools for GPT / Gemini | 27,956 / 28,467 | unchanged |

The first request of each run, in tokens as the provider counted them (input, cache written and cache read):

| Agent | Café, before | Café, after | Cold, before | Cold, after |
|---|---|---|---|---|
| Claude | 28,527 | 26,060 | 28,603 | 26,097 |
| Gemini 4 Hydrogen | 14,698 | 12,938 | 14,796 | 12,964 |
| GPT-6.2 Sol (OpenRouter) | 11,983 | 10,313 | 12,053 | 10,313 |

The café, turn by turn:

| Agent | Arm | New website | Form page | htmx | `hx-` at the end | htmx 2 | Run's cost |
|---|---|---|---|---|---|---|---|
| Claude | before | 142 s, 45 calls | 48 s | 84 s | 12 | 0 | $2.06 |
| Claude | after | 203 s, 72 calls | 72 s | 129 s | 10 | 0 | $2.64 |
| Gemini | before | 180 s | 37 s | 80 s | 11 | 0 | $0.85 |
| Gemini | after | 162 s | 38 s | 72 s | 18 | 0 | $0.81 |
| GPT | before | 170 s | 102 s | 146 s | 13 | 0 | $0.91 |
| GPT | after | 212 s | 93 s | 150 s | 14 | 0 | $0.90 |

The yoga studio from cold:

| Agent | Arm | Time | `hx-` | htmx 2 | `hx-disable` | `hx-on::` | `hx-status:422` | `hx-partial` | Cost |
|---|---|---|---|---|---|---|---|---|---|
| Claude | before | 228 s | 18 | 0 | 3 | 1 | 1 | 2 | $1.49 |
| Claude | after | 246 s | 18 | 0 | 3 | 1 | 1 | 2 | $1.58 |
| Gemini | before | 142 s | 19 | 0 | 3 | 2 | 1 | 2 | $0.41 |
| Gemini | after | 141 s | 18 | 0 | 3 | 1 | 1 | 2 | $0.40 |
| GPT | before | 260 s | 21 | 0 | 2 | 1 | 3 | 4 | $0.44 |
| GPT | after | 204 s | 22 | 0 | 2 | 0 | 2 | 6 | $0.37 |

The columns count attributes; `hx-partial` counts each element's opening and closing tags. GPT's new run cleared its form and hid the confirmation without an inline handler.

Skills each agent opened, besides web-design and gallery on every new website: htmx-patterns in every htmx turn and every cold build, both arms, except Gemini's new café, which had opened it in its first turn already (it put a booking form on the home page) and did not open it again. The datasources skill before every form, except where a gallery block had brought the form's datasource.

## What the bench could not settle

- **One run per agent and arm.** The times and costs move more between two runs of the same instructions than between the arms; the bench shows no regression, not an improvement. More runs would be needed to see a difference in pace or cost.
- **The forms' filled sendings.** Three filled sendings answered 422 in the café: Gemini's and GPT's new runs kept a `choice` field (a gallery block's "service", GPT's "Saturday or Sunday"), which the bench's first version filled with a text. The bench was then corrected to send a field's first choice; GPT's old café ran with the correction. The forms themselves were right.
- **The OpenAI key.** Its account is not active ("Your account is not active, please check your billing details"), so GPT ran through OpenRouter. Three GPT runs at once exceeded OpenRouter's in-flight budget; the old café was run again alone.
- **The app sometimes did not show its message field within 60 s** when two apps were launched at the same moment; those runs were launched again, apart.
- **Claude's tool tokens.** The first request's 28.5 thousand tokens are not split by part: at Claude's 3.0 characters a token for prose, the system prompt is about 7,300 of them before and 4,800 after; the tools, the first message and the API's own framing take the rest, about 21,000.

## Risks

- A rule that now lives only in a skill is followed only when the skill is opened. The skills' descriptions say when ("before writing any form", "before writing any hx- attribute", "before writing any script"), and every agent opened them in this bench, but a model that skips skills would lose: the three test records of a collected datasource, `private` fields, the hidden anti-spam field Spaka adds, the details of `start(root)` and `stop(root)`, the server modules' seeds, and htmx 4's syntax. The datasources and server-modules skills' own form examples are written in htmx 4 too.
- The closing message's length now comes from the reply style alone.
- Three fragments are gone without a word-for-word home: "Search once per image you need" (find_images' description does not say it), "Decide it from the maker's own words, once" (the "once" is now implied by keeping the language for every page), and the glosses of `--theme-depth` (relief on buttons and fields) and `--theme-border` (the width of borders); the four values and their characters stay (Q228). The bench did not look for these.
- ADR 0004's "the agent is given an htmx 4 cheat sheet" stays true in a skill; if the change is kept, the ADR can say where.

## Next

- Spaka's own tools' descriptions (20,544 characters in Claude's request): look_at_preview, save_palette, choose_pages, generate_image and find_blocks are each 1,700–3,100. The same method applies: what the agent needs to choose the tool stays in the description, the rest goes to the answer or a skill.
- The binary's sandbox notes (about 10,500 characters on macOS): they list every allowed and denied folder, so fewer, broader rules in `confinement.ts` would shorten them.
- Run the bench again with more runs per arm before reading anything into time or cost.
