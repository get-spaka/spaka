# Antigravity, an account on the maker's Google AI plan

Decisions Q789-Q799 (`docs/v2.0-decisions.md`, section "Antigravity on a Google AI subscription"). Spike 6's report: `docs/spikes/antigravity.md`; its code on the branch `spike/antigravity`, not merged.

## Status (2026-12-10): planned

| Slice | Done | Commits |
|---|---|---|
| 0. The session in the app | | |
| 1. Questions, plans and checks | | |
| 2. Finding and fetching the CLI | | |
| 3. The account, its models, the names | | |
| 4. Signing in and out | | |
| 5. Antigravity's own images | | |
| 6. The visual proposals | | |
| 7. The screens | | |
| 8. Windows | | |
| 9. The help, the site, privacy | | |
| 10. The real checks and the release | | |

## What Matt chose (2026-12-10)

- **Q789**: Antigravity is reopened: Google's terms of 2026-12-01 let an app drive the unmodified Antigravity over ACP on the maker's Google sign-in. Its credentials stay its own.
- **Q790**: the preview shows Antigravity's pages file by file, each file whole; the maker is not told.
- **Q792, Q794**: Antigravity keeps its own tools; Spaka adds its tools over MCP and its instructions through `systemPrompt.append`.
- **Q795**: Google's Antigravity CLI alone, as `agy acp`: the maker's own `agy`, otherwise the CLI downloaded from Google at a pinned version. Four settings: ACP's elicitation, `_meta.antigravity.forceAllToolsEager`, `--dangerously-skip-permissions` under Spaka's sandbox, `AGY_CLI_FORCE_FILE_TOKEN_STORAGE`.
- **Q796**: a place of its own in Spaka's data, even beside the maker's own `agy`: one more sign-in, once.
- **Q797**: Gemini 4 Neon by default, Carbon and Hydrogen; Claude through Antigravity later, after a trial.
- **Q798**: a slice tries Antigravity's own image tool; if it works, the agent uses it when no account can run `generate_image`.
- **Q799**: Gemini 4 Hydrogen, low, names the websites, in a short session of `agy` without tools.

Proposed by the agent, without a question:
- Antigravity's family of instructions is its own, `antigravity` (spike 6's), close to OpenAI's: its tools named as Spaka's, Spaka's tools on the MCP server "spaka".
- In a new website's fallback order (Q413-Q414), Antigravity comes after ChatGPT, before the accounts with a key: it is a plan's account.
- The CLI's version is pinned in a file of the repository with each platform's address and sha256; changing it is a pull request with the real checks run again.
- The maker's own `agy` is used only from the pinned version's minimum on (1.5.28: `login --no-browser`, eager MCP tools, HTTP MCP in one process); an older one is passed over for Spaka's copy.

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
  - the trouble of an account (`agent/account-trouble.ts`, `AccountTrouble`);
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
- The lenient arguments: an object sent as its JSON in a string is read. `true`, `false` or `-1` in place of an object gets the tool's error, which the model corrects.
- Steering a running turn (the CLI takes another prompt), `session/cancel` for Stop, the model and effort per session, `session/resume` after a restart of the app.
- Tests against a fake ACP agent that replays recorded turns, as Pi's replay does (`e2e/agent-pi-replay.e2e.ts`, `agent/pi/replay.ts`): a whole build, a question, a stop, a failed tool.

### 1. Questions, plans and checks

- **Questions:** each `elicitation/create` becomes Spaka's question card.
  - Each field `qN`'s `oneOf` gives the choices, and `qN_other` the maker's own words; a field of kind `array` is a question with several answers.
  - "Skip" answers `decline`, and a card left at the end of a turn answers `cancel`.
  - Spaka's MCP AskUserQuestion is not served.
- **Plans:** plan mode is Antigravity's own (`session/set_mode` `plan`). How it proposes its plan with `--dangerously-skip-permissions` is to be found (the flag no longer approves plans, per the CLI's changelog): through ExitPlanMode served over MCP, as in the spike, or its own artifact. The plan card follows from that.
- **Checks:**
  - `afterTool`'s notes go back in the MCP tool's answer, as in the spike.
  - `beforeStop` runs when `session/prompt` ends. Its notes go back as a new prompt that the conversation does not show, as Pi's session does.
- **Unit tests** for the card's mapping both ways, and for a check sending the turn back.

### 2. Finding and fetching the CLI

- **The maker's own `agy`**: on the PATH and in `~/.local/bin`, where `agy install` puts it. Its version is read from `agy --version` or its changelog, and must be at least the pinned minimum.
- **Spaka's copy**, otherwise: the pinned version from Google's archives (`storage.googleapis.com/antigravity-public/antigravity-cli/…`, or the GitHub releases of google-antigravity/antigravity-cli).
  - It is checked twice: its sha256 against the pin, and on macOS its signature (Google's team EQHXZ8M8AV).
  - It is downloaded at first use into Spaka's data, with a progress the screens show, and kept across launches.
- **The pin**: `agent/antigravity-cli.json` (version, address and sha256 per platform).
- **Tests**: finding, the version's minimum, a refused sha256.

### 3. The account, its models, the names

- `antigravity` added in `AGENT_ACCOUNTS`, `AgentStatus.accounts`, `accountOf()`, the fallback order, `NAMING_DEFAULTS` and the account's troubles.
- Its models, written by hand in `agent/antigravity-models.json` (Q797):
  - Neon (default) and Hydrogen at low, medium, high and extra effort;
  - Carbon at low, medium and high;
  - a project's model id `antigravity/gemini-4-neon`.
- **Names (Q799):** a short session of `agy` (Hydrogen, low, no MCP server, the plain question of Q407), in the account's place, then closed.
- **Quota and errors:**
  - the plan's quota exhausted (the CLI reports a turn's specific error since 1.5.9) is the trouble `ended`;
  - a sign-in refused or expired is `refused`;
  - Google unreachable is `unreachable`.
  - `/usage` may give the reset time for the message.
- **Tests**: `models.test.ts`, `naming.test.ts`, the troubles.

### 4. Signing in and out

- **Signing in:** `authenticate` with `oauth-personal`, which opens Google's page in the maker's browser with a redirect to localhost.
  - When the browser does not open, Spaka shows Google's address and a field for the code the page gives afterward. The CLI does that through `agy acp --login`, `agy login --no-browser` or ACP's `terminal-login` method (#1580); which one Spaka drives is found in this slice.
- **Its state:** `agy login --status` in Spaka's place (0 when signed in).
- **Signing out:** `agy logout` in Spaka's place.
- **The plan:** the tier `authenticate` names (`Google AI Pro`, `Ultra`) is shown on the Accounts page. A free account (with no AI plan) gets the message the CLI sends.

### 5. Antigravity's own images (Q798)

- Why `generate_image` failed nine times on five images in spike 6's raw probe: the prompt, the format, the quota, the sandbox, or the model.
- If it works, the agent makes its images with it when no account runs Spaka's `generate_image`: its instructions say so, and the image goes into `media/` with its credit. If it does not, Spaka's instructions keep it unused, and the report says why.

### 6. The visual proposals

As AGENTS.md asks, one page of two to four versions per screen, in the app's look, light and dark:
- Antigravity in "With your plan" on the welcome and start screens (Q782), with Google's logo and the plan's name;
- its line on the Accounts page: the plan, signing out, the CLI used (the maker's or Spaka's copy, its version);
- signing in: waiting for the browser, then Google's address and the code's field;
- the first download of the CLI (100 MB);
- the trouble messages (quota exhausted until a time, signed out).

Matt picks; each choice gets its Q number.

### 7. The screens

The versions picked, built, with their strings in `shared/strings/en.ts`, in the voice of VOICE.md. The screens sheet (`e2e/screens-sheet.e2e.ts`) gains them.

### 8. Windows

- The CLI's Windows build (`.exe`), its sha256 and its signature.
- Under Spaka's Windows sandbox (ADR 0019, `spaka-sandbox.exe`), with its own terminal (a pseudo-console) and its paths.
- The token kept in a file there too.
- Tried on the Windows CI with the fake agent, and by Matt on a real PC with his sign-in.

### 9. The help, the site, privacy

- A guide in the help (the `writing-help` skill): signing in with a Google AI plan, what the quota allows, the CLI Spaka downloads.
- The account on the site's home and download page, where the accounts are listed.
- The privacy page: what Spaka keeps (Antigravity's token, in a file in Spaka's data) and what goes to Google.
- A changeset with its `Notes:` paragraph.

### 10. The real checks and the release

- `e2e/agent-antigravity.e2e.ts` with the fake agent on every system, and with Matt's real sign-in on demand (`SPAKA_REAL_AGY=1`), on the three requests of `measure.e2e.ts`:
  - a question answered after more than 3 minutes;
  - Stop in the middle of a turn;
  - a read and a write outside the project, both refused by the sandbox;
  - nothing of Antigravity's left in the website.
- The time to a done website and the quota used, recorded in the spike's report beside the first rounds.
