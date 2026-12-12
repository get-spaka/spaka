# Antigravity, an account on the maker's Google AI plan

Decisions Q789-Q809 (`docs/v2.0-decisions.md`, section "Antigravity on a Google AI subscription") and Q810 (section "Other models, in Spaka's own harness"). Spike 6's report: `docs/spikes/antigravity.md`; its code on the branch `spike/antigravity`, not merged.

## Status (2026-12-11): slices 0 to 11 built; a real Windows PC and a free Google account to try

| Slice | Done | Commits |
|---|---|---|
| 0. The session in the app | 2026-12-10 | #185 (6eb6f77a) |
| 1. Questions, plans and checks | 2026-12-11 | #186 (e2dc1556) |
| 2. Spaka's copy of the CLI, and a first try on Windows | 2026-12-11 | #187 (ecf559fc) |
| 3. The account, its models, its state | 2026-12-11 | #188 (62478324) |
| 4. Signing in and out | 2026-12-11 | #189 (8b23cef0) |
| 5. The names | 2026-12-11 | #190 (976077ad) |
| 6. Antigravity's own images | 2026-12-11 | #191 (a2b54493), with the sandbox's fix #192 (9a6aa9a5) |
| 7. The visual proposals | 2026-12-11 | #191 (a2b54493; Q803-Q808) |
| 8. The screens | 2026-12-11 | #193 (8ce270fb) |
| 9. Windows | 2026-12-11, Matt's try on a PC to come | #194 (c464519e) |
| 10. The help, the site, privacy | 2026-12-11 (Q810) | #195 (b2991ea2) |
| 11. The real checks and the release | 2026-12-11, real run passed on Matt's plan; Matt's Windows PC try and a free Google account's message to come | #196 (a5609ee5), and the quota read with `agy usage --json`, #197 (ca7c55f6) |

Each pull request that changes the app carries its changeset (AGENTS.md); the one that shows the account to makers carries the `Notes:` paragraph.

## What Matt chose (2026-12-10)

- **Q789**: Antigravity is reopened: Google's terms of 2026-12-01 let an app drive the unmodified Antigravity over ACP on the maker's Google sign-in. Its credentials stay its own.
- **Q790**: the preview shows Antigravity's pages file by file, each file whole; the maker is not told.
- **Q792, Q794**: Antigravity keeps its own tools; Spaka adds its tools over MCP and its instructions through `systemPrompt.append`.
- **Q795**: Google's Antigravity CLI alone, as `agy acp`, with four settings: ACP's elicitation, `_meta.antigravity.forceAllToolsEager`, `--dangerously-skip-permissions` under Spaka's sandbox, `AGY_CLI_FORCE_FILE_TOKEN_STORAGE`. Tried on macOS only.
- **Q796**: a place of its own in Spaka's data: its settings and its sign-in.
- **Q797**: Gemini 4 Neon by default, Carbon and Hydrogen; Claude through Antigravity later, after a trial.
- **Q798**: a slice tries Antigravity's own image tool; if it works, the agent uses it when no account can run `generate_image`.
- **Q799**: Gemini 4 Hydrogen, low, names the websites, in a short session without Spaka's tools, in an empty folder of its own.
- **Q800**: always Spaka's own copy of the CLI, at the pinned version; never the maker's `agy`.
- **Q801**: a plan's quota used up is an account's trouble of its own, with the time it comes back.
- **Q802**: the order in which a new website takes the connected accounts is the maker's to set.

Proposed by the agent, without a question:
- Antigravity's family of instructions is its own, `antigravity` (spike 6's), close to OpenAI's: its tools named as Spaka's, Spaka's tools on the MCP server "spaka".
- The CLI's version is pinned in a file of the repository with each platform's address and sha256; changing it is a pull request with the real checks run again.
- `accounts.antigravity` is true when Antigravity's token file is in Spaka's place: known at start without running the CLI, the CLI telling otherwise when a turn fails.

## What is already there

- **On `spike/antigravity`** (to be taken, cleaned and tested, never merged as it is):
  - `agent/acp/connection.ts`: JSON-RPC over ndjson on the child's stdio.
  - `agent/acp/mcp-http.ts`: Spaka's tools as a Streamable HTTP MCP server on 127.0.0.1, a secret in the path, JSON answers.
  - `agent/acp/session.ts`: `AcpSession implements AgentRunner`. It boots `agy` under `sandbox-exec` with `confinedProfile` (writable: the project, its home, the temporary folders, `/dev/ptmx`), sets the model and `thinking_level`, and maps the calls to Spaka's events. Antigravity's file creation is Write and its terminal Bash; `MCP Tool <name>` and `spaka_<name>` are Spaka's tools. Whole fields go to `tool-input` so that FileTap shows each file. It also handles the elicitation (`elicit()`), the lenient arguments (`parseArgs()`) and real paths (`inside()`).
  - `instructions.ts`: the `antigravity` family and its section of tools.
  - `e2e/agy-measure.e2e.ts`, `spikes/antigravity/*.mjs` (bare probes).
- **In the app**, the places that list the accounts:
  - `AGENT_ACCOUNTS`, `AgentStatus.accounts` and `accountOf()` (`shared/ipc.ts`);
  - `NAMING_DEFAULTS` (`agent/naming.ts`);
  - the trouble of an account (`agent/account-trouble.ts`, `AccountTrouble`, `troubleOf()`: `ended` for a sign-in ended, `refused` for a key, `unreachable`, Q776);
  - `Agent.session()` and `setModel()` (`agent/agent.ts`);
  - `IMAGE_ACCOUNTS` (`shared/image-models.ts`);
  - the Accounts page and `accountLine()` (`renderer/settings/SettingsPanel.tsx`, `renderer/components/AccountsPanel.tsx`);
  - the welcome and start screens' "With your plan" (`renderer/components/Welcome.tsx`, `StartPanel.tsx`, Q782).
- **Spaka's checks of a turn**: `TurnChecks.afterTool` and `beforeStop` (`agent/turn-checks.ts`), run by Pi's session at `pi/session.ts`.

## The slices

### 0. The session in the app

- `agent/acp/` from the spike, cleaned: the connection, the MCP server, the session.
- Boot with Q795's settings: `agy acp --dangerously-skip-permissions`, the elicitation declared, `forceAllToolsEager`, `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1`, `AGY_CLI_DISABLE_AUTO_UPDATE=true` (only the value `true` works, #1046). The automatic update would also unlink a running binary (#2442).
- The place of its own (Q796): Antigravity's settings and token in Spaka's data, through `--gemini-dir` and `--app-data-dir` if they hold everything, or else `HOME`, as the spike did. Either way, the macOS sandbox profile follows it.
- Each call to Spaka's events:
  - Write, Edit and Read from the call's own fields (`Path`, `Content`), since the CLI writes its files itself;
  - Bash with its command and output;
  - Spaka's tools under their own names.
- Paths compared as real paths (`/private/var/folders`).
- The lenient arguments: an object sent as its JSON in a string is read. `true`, `false` or `-1` in place of an object gets the tool's error; whether the model then corrects its call is to be watched in the real checks.
- `session/cancel` for Stop; the model and effort per session.
- To be found, and decided if they fail:
  - **plan mode:** whether the CLI's `plan` mode (one of `agy acp`'s session modes since 1.5.0, per its changelog) keeps Antigravity from writing under `--dangerously-skip-permissions`. In the spike, plan mode held only because Spaka refused the writes, which no longer reach it.
  - **after a restart:** whether the CLI resumes a conversation (`session/resume` or `session/load`), or a new session starts with the conversation's summary.
  - **a message during a turn:** Spaka's runners refuse one today; whether the CLI's steering is worth taking is left for later.
- Tests against a fake ACP agent that replays recorded turns, as Pi's replay does (`e2e/agent-pi-replay.e2e.ts`, `agent/pi/replay.ts`): a whole build, a question, a stop, a failed tool.

**What it found (2026-12-10)**, with the real CLI 1.5.28:
- **Plan mode holds.** Under `--dangerously-skip-permissions`, in the CLI's `plan` mode, Antigravity wrote nothing of the project. It wrote its plan, `implementation_plan.md`, into its own place (`brain/<session>/`), then ended its turn asking for a review. Slice 1's plan card comes from that file.
- **Resuming works.** After the CLI was restarted, `session/resume` with the saved id brought the conversation back: the agent remembered a word from the turn before. Spaka keeps the id in the project's data (`antigravity-session.json`). Starting over forgets it, and an id the CLI no longer knows gives a new session.
- **Questions are in.** The elicitation became Spaka's cards in this slice, not slice 1: in the app, a question answered on the card reached the agent, which built in the language chosen (Hydrogen, low, one page, 89 s).
- **The malformed arguments are corrected.** Hydrogen sent six of Spaka's tools wrong arguments (`queries` for `sections`, ids for blocks); each got the tool's error, and it called again rightly.
- **The calls by name.** The CLI names each call (`write_file`, `edit_file`, `read_file`, `run_command`, `call_mcp_tool` with `ServerName` and `ToolName`, `ask_question`), more surely than its titles. Its own files (its plan, the MCP schemas it reads) are outside the website and are not shown.
- **No file requests.** The CLI reads and writes files itself: Spaka no longer declares ACP's `fs` capability.
- **Steering** a running turn is left for later, as planned.
- Until slices 2 and 3, the session runs only when `SPAKA_AGY` names the CLI.

### 1. Questions, plans and checks

- **Questions:** built in slice 0 (each `elicitation/create` a card; "Skip" declines, a card left at a turn's end cancels). What the maker changed by hand while a question waited (Q294) is not passed on yet: it goes in with the answer here.
- **Plans:** the CLI's plan, `implementation_plan.md` in its own place, becomes Spaka's plan card when a plan-mode turn ends. Build sets the mode back to `default` and asks Antigravity to carry the plan out; the maker's changes go back as a new message in plan mode. How a new turn starts without a message of the maker's is part of this slice.
- **Checks:**
  - `afterTool`'s notes go back in the MCP tool's answer, as in the spike.
  - `beforeStop` runs when `session/prompt` ends. Its notes go back as a new prompt that the conversation does not show, as Pi's session does.
- **Unit tests** for the card's mapping both ways, and for a check sending the turn back.

**What it found (2026-12-11)**, with the real CLI 1.5.28:
- **One turn, several prompts.** The maker's turn stays one turn while Spaka sends the CLI more prompts: Build after the plan, the maker's changes, the checks' notes. The conversation shows none of them, as with Pi.
- **The plan is the CLI's file**, read when a plan-mode prompt ends, if it was written during that prompt (`brain/<session>/implementation_plan.md`); its links to files are read as their names. Spaka tells Antigravity, with the maker's message, to write it for the maker (`acpPlanMessage`), as Spaka's plan instructions say. In the app, Hydrogen at low wrote such a plan in 19 s (pages and sections, style, what it would invent), wrote no file before Build, and built the page 66 s after it.
- **The checks of Antigravity's own writes** cannot go into its tools' answers: their notes are kept and sent back, with the checks before stopping, when its prompt ends; twice at most in a turn.
- The maker's changes while a question or a plan waited (Q294) go with the answer (slice 0).

### 2. Spaka's copy of the CLI, and a first try on Windows

The logic only; what the maker sees waits for slice 8.

- **The pin**: `agent/antigravity-cli.json`, with the version, and each platform's address and sha256. The addresses are Google's GitHub releases of google-antigravity/antigravity-cli, as in the spike, or the archives the ACP registry is moving to (`storage.googleapis.com/antigravity-public/antigravity-cli/…`, agentclientprotocol/registry#834).
- **The download** (Q800): at first use, into Spaka's data, kept across launches, with its progress reported for the screens.
  - It is checked twice: its sha256 against the pin, and on macOS its signature (Google's team EQHXZ8M8AV).
  - The maker's own `agy` is never looked for.
- **A first try on Windows**, before the slices that build on Q795:
  - the CLI's Windows build under `spaka-sandbox.exe` (ADR 0019), driven by a bare probe;
  - whether it reaches Google under the restricted token, whose own TLS fails for Windows tools (Q611);
  - whether it opens its terminal and keeps its token in a file.
  - If it cannot run there, Matt decides before slice 3.
- **Tests**: a refused sha256, a download cut halfway, the pin read.

**What it found (2026-12-11):**
- **The archives** are Google's GitHub releases, each a single program (`antigravity`, or `antigravity.exe` in Windows' zip), 87 to 112 MB; GitHub gives each one's sha256. The macOS program is signed by Google (team EQHXZ8M8AV), checked with a requirement anchored at Apple's root, not the team the signature names itself.
- **On macOS**, in the app with `SPAKA_AGY=1`: downloaded, checked, and a page built with it, 77 s in all.
- **On Windows** (the CI's Windows runner, `antigravity-cli.windows.test.ts`, 2026-12-10): downloaded and checked in 2.7 s; unpacked by Windows' own `tar.exe`. Under `spaka-sandbox.exe` it starts and answers ACP's `initialize` in 0.46 s (0.42 s unconfined), with the same four ways to sign in; `session/new` asks for the sign-in. It writes its settings, its conversations and its logs in `.gemini` under the `USERPROFILE` Spaka gives it. Whether it reaches Google, keeps its token in a file and opens its terminal under the restricted token needs a sign-in: it is slice 9's, on Matt's PC.
- **The same Windows run** found that slices 0 and 1 gave the preview Windows paths (`pages\index.liquid`): fixed here, with `/` as everywhere in Spaka.

### 3. The account, its models, its state

- `antigravity` added in `AGENT_ACCOUNTS`, `AgentStatus.accounts`, `accountOf()` and `NAMING_DEFAULTS`.
- **Its state for the screens**, beside ChatGPT's `{ signingIn, failed }`: signing in, Google's address and the code awaited (slice 4), the CLI's download and its progress, the version used, the plan's name.
- **Its models**, written by hand in `agent/antigravity-models.json` (Q797):
  - Neon (default) and Hydrogen at low, medium, high and extra effort;
  - Carbon at low, medium and high;
  - a project's model id `antigravity/gemini-4-neon`.
- **Troubles:**
  - a sign-in ended or refused is `ended`, as for Claude and ChatGPT (Q776);
  - Google unreachable is `unreachable`;
  - the quota used up is the new `quota` (Q801), with the time `agy usage --json` gives for its return, kept until that time (the CLI's `/usage` reached the model as a message: slice 11).
- **The plan's name** (`Google AI Pro`, `Ultra`): the spike read it only in the registry server's `authenticate` answer, which a kept token no longer calls. Its source with the CLI is to be found: `/usage`, `agy login --status`, or kept from the first sign-in.
- **The order of the accounts** (Q802): a new website takes the first connected account of an order the maker sets, kept in Spaka's settings. The default order comes with the proposals (slice 7).
- **Tests**: `models.test.ts`, the troubles, the order.

**As built** (slice 3):

- The models are in `agent/acp/models.json` (`acp/models.ts`), beside the session they run on.
- The account is `acp/account.ts`: connected when the CLI's token file is in Spaka's place for it (`.gemini/antigravity-cli/antigravity-oauth-token`, Q795); its plan's name and its quota's return time kept beside it in `spaka-account.json`, the plan forgotten with the sign-out.
- **The plan's name** was found in every `session/new` and `session/resume` answer, `_meta.antigravity.tier.name` ("Google AI Pro"): the session tells the account at each start.
- **The quota:** the CLI holds the words "Quota exhausted" and "Quota limit reached". A turn refused with them (or `RESOURCE_EXHAUSTED`, 429) is the `quota` trouble, with its own message to the maker (`errors.agyQuota`), and the account asks `agy usage --json` under the sandbox for the time the Gemini models' limit with nothing left comes back (slice 11's real check: the CLI's `/usage`, sent over ACP, reached the model as a message). Until then the account cannot work; at that time the trouble goes by itself, and with no time known, at the next check of the accounts.
- A sign-in refused is `denied`, the provider not answering `no-answer`, as for the other accounts (`outcomeOf`).
- Starting the CLI under the sandbox moved to `acp/spawn.ts`, for the session, the quota (`agy usage --json`) and the names (slice 5).
- **The order** is `accountOrder` in the app's settings, each account once; `status.models` follows it, so a new website takes the first connected account's default (`usableModel`). Empty, it is Spaka's order, Antigravity after ChatGPT, until the proposals (slice 7).
- `SPAKA_AGY` is no longer needed: a website on an Antigravity model uses Spaka's copy of the CLI; `SPAKA_AGY` still names another CLI for a developer.
- Real check with Matt's sign-in (`e2e`, not committed): the three models listed, a website built on Hydrogen in 73 s, the plan named "Google AI Pro" afterward.

### 4. Signing in and out

The logic only; what the maker sees waits for slice 8.

- **Signing in:** `authenticate` with `oauth-personal`, which opens Google's page in the maker's browser with a redirect to localhost.
  - When the browser does not open, Spaka gives Google's address and a field for the code the page shows afterward. The CLI does that through `agy acp --login`, `agy login --no-browser` or ACP's `terminal-login` method (#1580); which one Spaka drives is found here.
- **Its state:** `agy login --status` in Spaka's place (0 when signed in).
- **Signing out:** `agy logout` in Spaka's place.
- A free Google account (with no AI plan) gets the message the CLI sends.

**As built** (slice 4, `acp/login.ts`):

- **Signing in** runs the CLI's own `login` in Spaka's place for it, outside a website's sandbox: it runs no tool, and it must open the browser and hear Google's answer on localhost.
  - `agy login` opens Google's page itself and prints its address. Spaka keeps the address for the maker (`signInUrl`), in case the browser did not open.
  - The command ends once the browser has come back to it, and the account is then connected.
  - Signing in can be cancelled.
- **With no browser coming back** to this computer: `agy login --no-browser`.
  - It prints Google's address, with a redirect to antigravity.google, whose page shows a code.
  - Spaka sets `awaitingCode` and passes on the code the maker gives it (`agent:antigravity-code`).
  - A wrong code fails in the CLI's words.
- ACP's `authenticate` is no longer called. A session that is not signed in, or whose sign-in ended, fails its turn with the account's trouble, `ended` (Q776). The maker signs in again from Spaka's screens, never in the middle of a message.
- **Signing out** runs `agy logout`, removes the token file even if the CLI could not run, and forgets the plan's name. Antigravity's sessions are stopped and closed.
- `agy login --status` is not used: the token file says as much, without starting the CLI.
- **IPC:** `agent:antigravity-sign-in` (with or without a code), `-code`, `-cancel`, `-sign-out`.
- **Checked by hand on the CLI 1.5.28**, with the `open` command intercepted so that no browser opened:
  - the printed text of `login` and `login --no-browser`;
  - the localhost and antigravity.google redirects;
  - `login --status` (exit 1 signed out, 0 signed in).
- **Left for slice 11 with Matt:** a whole sign-in in the browser, and a free Google account's message.

### 5. The names (Q799)

After slices 2 and 4, which it needs: the CLI on disk and signed in.

- A session of `agy acp` in an empty folder of Spaka's data, under the sandbox, with no MCP server, Hydrogen at low effort, Q407's plain question; closed after the answer.
- Its time, start-up included, measured: if it is much longer than the other accounts' names, Matt hears of it.
- Tests with the fake agent.

**As built** (slice 5): `AgyAccount.name` asks the CLI in a one-shot session.
- The session runs in `spaka-names`, a folder of Antigravity's place, under the sandbox, with no MCP server.
- Spaka's naming instructions go in `systemPrompt.append`, and the maker's description is the prompt.
- The model is the one chosen for names (Hydrogen by default, Q799), at low effort.
- An Antigravity website's name comes from Hydrogen, its account's small model, unless the settings name another model.
- **Measured on Matt's Google AI Pro plan:**
  - About 3 s, start-up included, with no tool called: 0.1–0.25 s to start, 1–1.3 s for the session, 1.6 s for the answer. That is the same order as the other accounts' names, so there was nothing to tell Matt.
  - In the app, a website about a ceramics studio, first named "Un site pour l'atelier de céramique", became "Atelier Céramique Margaux" 7.6 s after the first message, while the website's own session was starting.

### 6. Antigravity's own images (Q798)

- Why `generate_image` failed nine times on five images in spike 6's raw probe: the prompt, the format, the quota, the sandbox, or the model.
- If it works, the agent makes its images with it when no account runs Spaka's `generate_image`: its instructions say so, and the image goes into `media/` with its credit. If it does not, Spaka's instructions keep it unused, and the report says why.

**As built** (slice 6):

- **Why it failed in spike 6.** The CLI's log says Google's server had no room for its image model: "503 No capacity available for model gemini-3.1-flash-image" on all nine tries, five of them at once. The prompt, the format and the sandbox were not the cause.
- **It works.** On 2026-12-11, one try made a good 1152×864 JPEG in 31 s, through a subagent of the CLI. It saved the file in its own place, `.gemini/antigravity-cli/brain/<session>/`, not in the project.
- **When a website has no `generate_image` of Spaka's** (no Gemini, Vertex AI or OpenAI account of the maker's makes images):
  - Antigravity's instructions tell it to make an image with its own `generate_image`, in the same cases and limits as Spaka's (never a real person, a logo or text), at most four a turn;
  - it then gives the file to a new tool of Spaka's, `keep_image` (`acp/keep-image.ts`);
  - `keep_image` adds the image to `media/` as WebP with its alternative text, and records how it was made (model "Antigravity", the prompt, the date), as Spaka's `generate_image` does;
  - `keep_image` takes only a file of the CLI's own place, never one elsewhere, nor one reached through `..`.
- **With a `generate_image` of Spaka's**, the instructions keep the CLI's own unused, as before.
- **In the conversation**, the CLI's own `generate_image` shows as Spaka's image generation, with its prompt.
- **What Spaka reads and writes of the CLI's.** The CLI writes in its home, links included, and Spaka works outside its sandbox. So Spaka never follows a link there:
  - Its images and its plan are read by `acp/brain-file.ts`. The path is built from the home Spaka made and never followed; on macOS it is opened with `O_NOFOLLOW_ANY`. A hard link is refused, and so is a file larger than its limit.
  - A home made a link is removed (the link only) and made a folder again before the CLI starts (`ensureHome`).
  - Spaka's own file for the account and the folders of the one-shot runs (the names) are beside the home, out of the CLI's reach: `antigravity-account.json`, `antigravity-runs/`.
  - A token reached through a link is neither the account's nor removed at sign-out.
  - The sandbox keeps the CLI from removing or replacing its home and the website folder themselves (get-spaka/spaka#192).
- **Real check with Matt's sign-in.** A pottery studio's website, asked for a generated risograph illustration, got `media/hero-wheel-risograph.webp` in 127 s, with its alternative text and "Antigravity" as how it was made.

### 7. The visual proposals

As AGENTS.md asks, one page of two to four versions per screen, in the app's look, light and dark:
- Antigravity in "With your plan" on the welcome and start screens (Q782), with Google's logo and the plan's name;
- its line on the Accounts page: the plan, signing out, the CLI's version;
- signing in: waiting for the browser, then Google's address and the code's field;
- the first download of the CLI (about 95 MB);
- the trouble messages, the quota's among them (Q801);
- the order of the accounts and its default (Q802).

Matt picks; each choice gets its Q number.

**As built** (slice 7): [the proposals](https://claude.ai/artifact/5kWZjBJZ3pYaSBpr85oyyo), six screens of two to three versions each, light and dark. Matt picked:
- B for the welcome: the account is "Google AI" (Q803);
- A for each of the other screens (Q804-Q807);
- A made draggable for the order of the accounts (Q808).

The sign-in ended keeps the bar Claude and ChatGPT have, as the proposals showed in all three versions; only the quota's is new.

### 8. The screens

The versions picked, built, with their strings in `shared/strings/en.ts`, in the voice of VOICE.md. The screens sheet (`e2e/screens-sheet.e2e.ts`) gains them.

**As built** (slice 8):
- **The welcome and start screens.** "Google AI" is third in "With your plan", with Google's logo (`google-color.svg`, from Lobe Icons like the others). Sign in starts at once, as ChatGPT's does.
- **Signing in and the first download.** Both stay in the row (`AgySignIn.tsx`), in Settings › Accounts too:
  - while the CLI downloads, its MB and a thin bar, with Cancel;
  - then "Finish signing in in your browser…", with links to open Google's page again or to use a code instead;
  - with a code, its field, Continue, and Google's page to open or its address to copy.
- **Settings › Accounts.**
  - The section "Google AI" has the plan's name, or "Google AI plan" before a session told it, with Sign out, then "Antigravity CLI 1.5.28".
  - "Order for new websites" sits at the top of the page, with two connected accounts or more. Its rows are dragged, or moved with the arrow keys on their handle, and kept as `accountOrder`.
- **The quota.** The bar over the message box says "Your Google AI plan's quota is used up until 4:46 PM. Or pick another model below.", with no button: the hour Google gave, in the maker's time, with its day when it is another day (`lib/quota.ts`). With Google AI as the only account, the start screen says so, with that hour.
- **macOS only for now.** The account is offered only on macOS: its sandbox is `sandbox-exec`, and on Windows it waits for slice 9 (`AntigravityStatus.available`).
- **The channels.** Slice 4's IPC channels were missing from the preload's list; they are there now, with `agent:antigravity-open-page`.
- **Tests.**
  - `e2e/welcome.e2e.ts` signs in with a code, through a fake of the CLI's `login` (`e2e/fixtures/fake-agy.ts`; in the background, the sign-in runs only with `SPAKA_AGY_FAKE_LOGIN=1`).
  - The screens sheet gains five screens: the sign-in by the browser and by a code, the order and the section, and the quota's bar.
  - The download's bar isn't pictured: the fake skips the download.

### 9. Windows

Following slice 2's first try:
- the CLI's Windows build (`.exe`), its sha256 and its signature, in the pin;
- under Spaka's Windows sandbox, with its own terminal (a pseudo-console) and its paths;
- tried on the Windows CI with the fake agent, and by Matt on a real PC with his sign-in.

As built:
- `spawnAgy` runs the CLI through `spaka-sandbox.exe` (ADR 0019) with `--as antigravity`: a SID of its own (Q809), which writes its home in Spaka's data, its temporary folder beside it (`TEMP`, `TMP`) and each website it works on, and reads its program's folder, the app's and the skills; `APPDATA` and `LOCALAPPDATA` point under its home. Spaka's other confined programs (Claude's and Pi's PowerShell, the server modules) hold Spaka's SID: they can't read its folder, its Google token among it, nor open its process. They still write in the websites, so code planted there runs as Antigravity when it runs it. The sign-in, the sign-out, the names, the quota and the sessions all start it there; with no sandbox, Spaka refuses before downloading anything (`sandboxMissing`).
- Google AI is offered wherever Spaka's sandbox runs the CLI: macOS and Windows, not Linux.
- Spaka reads the CLI's images and plan under its SID too, through PowerShell: a junction it made to a folder of the maker's leads to files that SID can't read.
- Checked on the Windows CI: each SID reaches nothing of the other's files, nor Spaka's SID Antigravity's process; a grant walks no junction, and refuses one put in a folder's place; a sign-in and a name, with fakes run by node under the CLI's SID, write its home and nothing beside it; its files read under its SID, none through a junction; the welcome screen's sign-in by code (`e2e/fixtures/fake-agy.ts` is a node script there, `SPAKA_AGY_SCRIPT`).
- Left to Matt's PC, with his sign-in: Google reached from under the token (Schannel fails there, Q611: the CLI must use its own TLS), its token kept in a file, its terminal (a pseudo-console) under the token and its job's limits, and the browser's sign-in.

### 10. The help, the site, privacy

- A guide in the help (the `writing-help` skill): signing in with a Google AI plan, what the quota allows, the CLI Spaka downloads.
- The account on the site's home and download page, where the accounts are listed.
- The privacy page: what Spaka keeps (Antigravity's token, in a file in Spaka's data) and what goes to Google.

As built: Google AI has its own section in "Connect your AI" (the download, the browser or the code, the quota's bar, Order for new websites), in both languages, and one line in the questions, the install guide, "Windows and security" and the in-app help. On the home page, the grid has eight tiles in two rows of four (Q810); the download page and the privacy page name Google AI, its token's file and Antigravity's download.

### 11. The real checks and the release

- `e2e/agent-antigravity.e2e.ts` with the fake agent on every system, and with Matt's real sign-in on demand (`SPAKA_REAL_AGY=1`): the three requests of `measure.e2e.ts`, and four checks:
  - a question answered after more than 3 minutes;
  - Stop in the middle of a turn;
  - a read and a write outside the project, both refused by the sandbox;
  - nothing of Antigravity's left in the website.
- The time to a done website and the quota used, recorded in the spike's report beside the first rounds.

As built: `e2e/agent-antigravity.e2e.ts` runs on macOS and Windows with the fake of the CLI, under Spaka's sandbox as the real one is. The fake gained two steps for it: an answer to a one-shot request (a website's name), apart from its turns, and a probe that reads one file and writes another as a tool of the CLI's would. The probe's files are in the maker's home, which the sandbox closes to the CLI on both systems. With `SPAKA_REAL_AGY=1`, the same steps run with Google's CLI, signed in once in `.cache/agy-check-data`, where the browser opens the first time. The question waits 200 s for its answer, and Stop comes 20 s into the turn. On macOS the plan's limits are read before and after. Each turn's time goes to `e2e/.runs/agent-antigravity.json`.

The real run, on Matt's plan, passed its seven steps (times and findings in `docs/spikes/antigravity.md`, "The real check, in the app"). It found that the CLI's `/usage` is its terminal interface's alone: over ACP, the model got it as a message, so the app could tell neither when the quota came back nor whether it was used up. Spaka now asks `agy usage --json` under the sandbox, with no model's turn, on macOS and Windows.
