# Spaka v2: build plan for the agent's questions and plan mode (Q281-Q296)

## Status (2026-11-22): complete

| Slice | Done | Commits |
|---|---|---|
| 0. The probe and the shared model | ✅ | 96831ba |
| 1. Questions with Claude | ✅ | bdfa3fc |
| 2. Questions with the Pi harness | ✅ | d575f10 |
| 3. The card in the conversation | ✅ | 4f3774a |
| 4. Plan mode | ✅ | 4f3774a |
| 5. The agent's rules | ✅ | 0fdd984 |
| 6. The templates' questions | ✅, then replaced | 47aaad9; replaced by the `TEMPLATE.md` guide (Q297-Q301, plan [template-guide](template-guide.md)) |
| 7. Checks with the real agents | ✅ | 67b0bb9 |

Afterwards: the cards of several questions show one at a time, as in Claude Desktop (Q387-Q390, 9f3339f).

## Context

You chose to build the agent's questions now (Q281). The design is done: Q282 to Q296, in `docs/v2.0-decisions.md`, section "The agent asks the maker". The glossary has three new terms: Question, Plan mode and Template question. The commit is `e4cf933`.

The goal:
- the agent asks questions in cards in the conversation, and waits for the answer;
- a plan mode, at any moment;
- template questions on the start screen;
- all of it for Claude and for the Pi harness.

## What Claude's SDK brings (0.3.321, according to its documentation)

**AskUserQuestion**
- It is a tool of the binary, to add to `tools`.
- Each call arrives in `canUseTool`, whatever the mode, even `acceptEdits`, and waits there with no limit.
- The app answers `{ behavior: "allow", updatedInput: { questions, answers } }`. `answers` maps a question's text to the label chosen, or to the maker's text. One can also answer with `response`, a free answer ("The user responded: …").
- An answer can say that a question was skipped, if the binary announces the capability `ask_user_question_unanswered_v1`.
- The setting `dialogExpiry` is 5 min by default for a dialog "passed on to a remote client". I set it to `never`, just in case.
- `toolConfig.askUserQuestion.previewFormat` adds a `preview` field to each choice.

**Plan mode**
- `permissionMode: "plan"`, changed during the session by `setPermissionMode()`.
- `planModeInstructions` replaces the binary's flow, designed for code, with Spaka's.
- The plan is handed in by ExitPlanMode.
- The setting `useAutoModeDuringPlan: false` sends the commands that are not read-only to our `canUseTool` instead of the classifier.

**To check with a probe (slice 0):**
- what `canUseTool` receives for ExitPlanMode (the plan's text);
- where the binary writes its plan file;
- Spaka's MCP tools in plan mode;
- the return to `acceptEdits` in the same turn after "Build";
- a wait of more than 5 minutes;
- resuming after the app was quit during a question.

## Technical choices (with no new product decision)

**A question in the conversation's model**
- `shared/conversation.ts` gains a `question` part in an agent turn: `{ id, questions, state: "waiting" | "answered" | "skipped" | "unanswered", answers? }`.
- It also gains a `plan` part: `{ id, text, state: "proposed" | "approved" | "replaced" | "unanswered" }`.
- The new events are `question`, `question-settled`, `plan` and `plan-settled`.
- `isWaiting(items)` says that a turn is waiting for the maker.
- The reducer stays shared between the main process and the interface, as today.

**`AgentRunner` gains:**
- `answer(id, réponse)`, where the answer is either choices, or one's own words, or "Skip";
- `approvePlan(id)`;
- `setMode("build" | "plan")`.
- Both adapters implement them. A message sent during a wait becomes the answer in one's own words (`response`), never a new turn.

**The previews (Q291)**
- `previewFormat: "markdown"`, and the instructions say that a preview is only `block:<id>` or the path of an image of the website.
- The card draws the first with the block's thumbnail, rendered with the website's theme by `thumbnails.ts`, and the second with the website's image. Any other preview is ignored.
- The Pi harness has the same field, under the same name.

**What the maker changed during the wait (Q294)**
- AskUserQuestion's PostToolUse hook (`TurnChecks.afterTool`) adds the note of the changes made by hand. It is the note that a following message already carries.
- On Pi's side, it is `afterToolCall`.

**The app quit or the website closed during a question**
- The turn ends, and the card keeps "Not answered".
- For Pi, a result "The maker did not answer: Spaka was closed" closes the pending call in the memory.
- For Claude, what to do depends on the probe.

**Plan mode on Claude's side**
- `setPermissionMode("plan")`, then, on "Build", the return to the building mode of `confinement()`.
- ExitPlanMode is added to `tools`, like AskUserQuestion.
- In plan mode, Spaka's tools arrive in `canUseTool` even when they are allowed (seen by the probe). `canUseTool` lets through those that only read and refuses use_block and use_image. So there is no PreToolUse hook.
- Changing the plan in one's own words becomes a refusal of ExitPlanMode that carries those words. The agent then hands in a new plan, and the old card moves to "Replaced".

**Plan mode on Pi's side**
- The read-only tools (Read, Glob, Grep, WebSearch, WebFetch, find_blocks, find_images, look_at_preview), plus AskUserQuestion and an ExitPlanMode tool (`plan`).
- The plan mode's instructions are the same as for Claude.
- On "Build", the tool answers "The maker approved the plan: build it now", and the full tools come back for the rest of the turn.

**The Build / Plan selector**
- `ProjectInfo.mode` is kept in project.json, like the effort (Q296).
- It is disabled while the agent works or waits, and applies to the next message.

## Slices

### 0. The probe and the shared model (no change of behavior)
- The probe, with the real binary and Spaka's Claude connection, in the background: all the "to check" points above. I report on it to you, and I ask you a question if it reveals a gap with the design.
- `conversation.ts`: the parts, the events and `isWaiting`, with their tests.
- `runner.ts`: `answer`, `approvePlan` and `setMode`.

### 1. Questions with Claude
- `session.ts`:
  - AskUserQuestion in `tools`, and `canUseTool` that waits for the answer (one promise per question);
  - Stop interrupts the wait;
  - `dialogExpiry: "never"` and `previewFormat: "markdown"`.
- `stream.ts`: the AskUserQuestion call makes no activity line, since the card replaces it.
- The note of the changes added by the PostToolUse hook.
- Recording and replay (`replay.ts`) keep the questions and the answers. On replay, `canUseTool` is called again with the recorded question and waits for the answer.
- Unit tests: an answer by a choice, in one's own words, Skip, and Stop during the wait.

### 2. Questions with the Pi harness
- `pi/tools.ts`: an AskUserQuestion tool with Claude's schema, preview included, that waits for the answer. It returns the same result text as Claude.
- `pi/session.ts`: Stop and the call left open when the app was quit. `pi/replay.ts` keeps the answers.
- Tests on pi-ai's fake provider.

### 3. The card in the conversation
- `QuestionCard` in the agent's turn:
  - the header chips;
  - the choices as buttons, the recommended one first and marked "Recommended" (a "(Recommended)" written by the model is removed from the label);
  - the previews;
  - "Skip".
- A single single-choice question is answered with one click. Otherwise, one chooses, then clicks "Answer".
- Once settled, the card is folded: the question and its answer, or "Skipped", or "Not answered".
- The message box, during a wait, carries the text "Answer in your own words…".
- Editing by hand comes back during the wait (Q294): Q91's pause looks at "working and not waiting".
- Q292:
  - a notification "The agent has a question", under the `notifyDone` setting;
  - a `waiting` status per website, and a mark in the sidebar.
- The texts in `en.ts`.
- e2e `questions.e2e.ts`, in the background, on the replays of Claude and Pi:
  - answering by a choice, in one's own words, Skip;
  - changing a text during the wait;
  - the notification;
  - the mark in the sidebar.

### 4. Plan mode
- The Build / Plan selector in the conversation and on the start screen, kept per website.
- Claude: the mode, the plan's instructions, the hook, ExitPlanMode, then "Build" and the return to the building mode.
- Pi: the reading tools, the ExitPlanMode tool, then "Build".
- `PlanCard`: the plan as formatted text, with the "Build" button. To change it, one answers in one's own words, and the card becomes "Replaced". Once approved, the plan is folded.
- A first message in plan mode, from the start screen, with or without a template.
- e2e `plan.e2e.ts` on the replays: a plan, a change, Build, then the building; the selector back to Build; the mode kept on reopening.

### 5. The agent's rules
- A "Questions" section in `instructions.ts`, for Claude and Pi's families:
  - when to ask on its own (Q289);
  - the card at the end of the first website, on what it guessed and what matters, and nothing otherwise (Q288);
  - the recommended choice first;
  - the previews `block:<id>` or the image;
  - what Skip and an answer in one's own words mean;
  - always in the maker's language.
- `adaptMessage`: the same card at the end of a template's adaptation.

### 6. The templates' questions
- The format:
  - `questions` in template.json (from 1 to 4, in the AskUserQuestion format, the first choice being the recommended one);
  - checked by `template:check`;
  - documented in `FORMAT.md` of the spaka-templates repository: the design notes say what each answer changes.
- The catalog carries the questions, so that the start screen shows them before any download.
- `StartPanel`: when a template is chosen, its questions show under the message box, as choices preset to the recommended answer.
- `adaptMessage` receives the answers, each marked "chosen by the maker" or "left on the recommended one". The message wins over an answer left as it is.
- Wave 1:
  - 1 to 3 questions for each of the eight templates, with their design notes;
  - I show them to you together before the v5 release;
  - the making-templates skill asks for them for the next ones.
- e2e `start.e2e.ts`, extended.

### 7. Checks with the real agents, packaged app, in the background
- **Claude (Sonnet 5.5)**, three cases:
  - a website from a short message, then the card at the end of the first website: we answer, and the agent applies the answer;
  - a bigger website in plan mode: the questions, the plan, Build, then the building following the plan;
  - Ember with its questions answered on the start screen.
- **The Pi harness** (Gemini 4 Hydrogen with the AI Studio key, or GPT-6.1 Terra with ChatGPT): a question and a plan.
- Then I suggest you try it in the dev window.

## Progress
- Slice 0, 2026-11-14 (96831ba): the probe ([its report](../spikes/questions.md)) confirms the design.
  - The questions go through `canUseTool` in `acceptEdits`, and the choices, the maker's words and "Skip" reach the agent as they are.
  - The previews asked for (`block:` and image path) come back as they are.
  - ExitPlanMode brings `plan`, a refusal with the maker's words gives a new plan, and `setPermissionMode` goes back to building in the same turn.
  - A question left when the app closes becomes "rejected" on resuming.
  - The shared model is done: `conversation.ts` (cards, `waitingFor`, `isWaiting`, `answerText`), the handover summary, and `answer` / `settlePlan` / `setMode` in `AgentRunner`.
- Slice 2, 2026-11-14 (d575f10): the Pi harness's AskUserQuestion tool, with Claude's result text; closing Spaka during a turn now keeps what it did, a question left open read as "not answered, Spaka closed".
- Slice 1, 2026-11-14 (bdfa3fc): Claude asks its questions (`questions.ts`, `canUseTool` in `session.ts`, the note of the changes by hand through a PostToolUse hook, the replay that asks the app).
  - Found with the real binary under the app's confinement (`session.real.test.ts`): `denyInsteadOfPrompting` removes AskUserQuestion from the tools. It is no longer set; `canUseTool` refuses everything but the questions, and a write outside the project is still refused outright.
- Slices 3 and 4, 2026-11-14 (4f3774a), in one commit since they touch the same files:
  - the question cards (`QuestionCard.tsx`), the mark in the sidebar, the notification, editing by hand during the wait;
  - plan mode: the Build / Plan selector kept per website, `permissionMode: "plan"` with Spaka's instructions for Claude (the permission hooks step aside in Plan), the writing tools blocked and an ExitPlanMode tool for Pi, the plan's card (`PlanCard.tsx`) with Build;
  - e2e `questions.e2e.ts` and `plan.e2e.ts` on made-up recordings; the real binary builds after a plan changed then approved.
- Slice 5, 2026-11-14 (0fdd984): the "Questions to the maker" section of the instructions, for Claude and Pi's families; a template's adaptation ends with the same card.
- Slice 6, 2026-11-14 (47aaad9, templates 454a6dd): `questions` in template.json, checked by `template:check`, carried by the catalog, shown under the message box of the start screen, and passed to the agent with the first message. The eight templates of wave 1 ask 2 questions each and move to 1.1.0, pushed without a release: to show Matt before v5.
- Slice 7, 2026-11-14 (67b0bb9): `e2e/agent-questions.e2e.ts`, with the real agents.
  - Claude, in the packaged app: the closing card (129 s), plan mode with a change then Build (209 s), and Ember with its questions set to "By phone" and "Events only", served from a local release (490 s). All pass.
  - Gemini 4 Hydrogen: the closing card and the plan pass. Two fixes: the plan is written for the maker, without files, block ids or addresses; and made-up contact details, hours or prices always count.
  - The plan is complete. Left: show Matt wave 1's questions before the v5 release, and suggest he try it in the dev window.

## Working rules
- Launches in the background (`SPAKA_BACKGROUND=1`).
- One commit per working slice, with explicit paths and a key check before, then a push.
- `pnpm lint` stays clean.
- The questions of wave 1's templates are shown to you before any release.
- Every product question is asked to you, from Q297 on.
