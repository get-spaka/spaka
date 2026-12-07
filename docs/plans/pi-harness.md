# Spaka v2: build plan for the Pi harness (ADR 0012, Q268-Q279)

## Status (2026-11-22): complete

| Slice | Done | Commits |
|---|---|---|
| 0. One interface, shared tools and checks | ✅ | 4b4c5b2 |
| 1. The Pi session with a Gemini or OpenAI key | ✅ | a277fce |
| 2. The accounts | ✅ | a277fce |
| 3. The sandboxed shell, the web, connectors, skills | ✅ | 13e7f8b |
| 4. Vertex AI (Q280) | ✅ | ec2740c |
| 5. Checks | ✅ | 13e7f8b (Pi replayed in e2e), bbb35ad (real ChatGPT) |

`agent-pi.e2e.ts` (`SPAKA_REAL_PI=1`) ran in full on 2026-11-23 with Gemini, through an AI Studio key and on Vertex AI. Not tried yet: a turn on an OpenAI key. The harness was then aligned with Claude by the plan [agent-across-providers](agent-across-providers.md).

## Context

You decided (Q268) to have a single agent interface and two adapters:
- Claude, through the Agent SDK, as today;
- a harness of Spaka's own, on Pi's libraries (`@earendil-works/pi-ai` and `pi-agent-core` 1.5.2, MIT).

The design is done: Q269 to Q279, in `docs/v2.0-decisions.md`, section "Other models, in Spaka's own harness".

You said to start the implementation. The Vertex key will come later, to validate the Vertex flow.

## What Pi brings, and what it lacks

**pi-agent-core**
- `Agent`: the agent's loop, its events (`message_update` with `toolcall_delta`, `tool_execution_*`, `agent_end`), `abort()`, and `state.messages`, serializable.
- Hooks:
  - `beforeToolCall` and `afterToolCall` (after a tool);
  - `finishTurn` and `followUp()` (on stopping);
  - `prepareRequest`.
- `toolExecution: "sequential"`: essential, so that an `Append` follows its `Write`.

**pi-ai**
- `createModels()`, `CredentialStore`.
- `models.login("openai", "oauth", interaction, { agentName: "Spaka", getDeviceId })`. This is Sign in with ChatGPT under Spaka's name: `agent_name_hint`, with a stable installation id.
- A key passed per request (`apiKey`) wins over the stored credential.
- `fauxProvider()` for tests: a tool call's arguments arrive there in pieces.

**What pi-ai 1.5.2's catalog lacks**
- Neither Gemini 4 Hydrogen nor Carbon is in it. Spaka declares them itself: `Model` objects modeled on Argon, `api: "google-generative-ai"`, with their prices measured in the spike.
- GPT-6.1 Terra and Sol are in it.

## Technical choices (no new product decision)

**An `AgentRunner` interface**
- It is what `AgentSession` already exposes: start, send, stop, setModel, setEffort, startOver, update, close, refreshExtensions, connectorStatus, signInConnector, busy, problems.
- `Agent` picks the implementation by the account of the project's model.

**A model's id carries its account**
- `chatgpt/gpt-6.1-terra`, `openai/gpt-6.1-terra`, `gemini/gemini-4-hydrogen`.
- Without a prefix, it is Claude, as today: nothing changes for existing projects.
- `ModelChoice` gains `account`.

**The canonical tool names are the ones the app already reads**
- Read, Write, Edit, Bash, Glob, Grep, with `file_path`, `content`, `old_string`, `new_string`, `command`.
- Added to them: `Append` (`file_path`, `content`), for Gemini.
- The Pi harness gives these tools to the model under these names and schemas. FileTap, the activity labels and data-check therefore have nothing to translate.
- Spaka's tools (find_blocks, use_block, find_images, use_image, look_at_preview) are described only once, with their zod schema and their function:
  - the Agent SDK receives them through `createSdkMcpServer`, as `mcp__spaka__*`;
  - Pi receives them through `z.toJSONSchema`, under their short name.

**The end-of-tool and end-of-turn checks are taken out of `index.ts`**
- They become a neutral object, `TurnChecks`: `afterTool(name, input)` → a note, `beforeStop(again)` → notes.
- On Claude's side, they are plugged into the PostToolUse and Stop hooks.
- On Pi's side, they are plugged into `afterToolCall` (the note is added to the result) and into `finishTurn` with `followUp`.

**FileTap learns `Append`**
- An `Append`'s base is the content shown for that file: that of a `Write` still pending, otherwise the disk.
- A call's result hands back to the disk only if no pending call targets that file anymore.

**The Pi harness's memory**
- It is `state.messages`, written to the project's data (`pi-session.json`) at the end of each turn.
- It is picked up again at the next launch. "Start over" clears it.

**Pi's file tools**
- They write in the project only: a path outside the project is refused.
- Read can also read the assembled skills.

**The shell**
- `sandbox-exec`, with a profile of Spaka's own (Q278):
  - write: the project and the temporary folders;
  - read: the project, the system, Spaka's Node and the launcher's readable folders; nothing else under /Users or /Volumes;
  - network allowed, like Claude's sandbox (npm, curl);
  - the assembled skills, read-only.
- On macOS only. Elsewhere, no shell.

## Slices

### 0. One interface, shared tools and checks (no change in behavior)
- `agent/runner.ts`: the interface. `Agent` goes through a factory.
- `agent/spaka-tools.ts`: the definitions of Spaka's tools. `preview-tool.ts` wraps them for the SDK.
- `agent/turn-checks.ts`: the checks, taken out of `index.ts`. The SDK's hooks are derived from them.
- FileTap: `Append`, and pending calls per file.
- The existing tests pass, and new tests cover FileTap `Append` and `TurnChecks`.

### 1. The Pi session with a Gemini or OpenAI key
- `agent/pi/models.ts`: the four models and their accounts; effort translated into a thinking level.
- `agent/pi/tools.ts`: Read, Write, Edit, Append (Gemini), Glob, Grep, sandboxed Bash, WebFetch, plus Spaka's tools.
- `agent/pi/session.ts` (`PiSession`, which implements `AgentRunner`):
  - pi-agent-core's events translated into `AgentEvent`, with a tool's partial input read by `parsePartialInput`;
  - the persisted transcript;
  - the checks;
  - stop through `abort()`.
- `instructions.ts`: one set of instructions per family, with the same rules:
  - for Claude, as today;
  - for Pi: without the SDK's MultiEdit or Skill; for Gemini, a "Writing long files" section (Write then Append).
- The tests go through pi-ai's fake provider: stream, FileTap, checks, resuming.

### 2. The accounts
- `agent/accounts.ts`:
  - a `CredentialStore` encrypted by the Vault (the Sign in with ChatGPT token);
  - the OpenAI and Gemini keys, in the Vault;
  - an installation id.
- `AgentStatus` gains `accounts` (Claude, ChatGPT, OpenAI key, Gemini key: connected or not).
- `models` lists the models of the connected accounts.
- The interface:
  - the first sign-in panel: Claude, ChatGPT, or a key;
  - the settings' Agent page becomes "Accounts";
  - the model picker, grouped by account, with "Connect another account…".
- Changing models:
  - between two Pi models, the conversation continues;
  - between Claude and Pi, the new session receives a summary and a note of what changed (Q274).

### 3. The sandboxed shell, the web, connectors, skills
- The `sandbox-exec` profile and its tests (a write outside the project is refused).
- Web search: OpenAI's `web_search` and Google Search grounding. Before that, I check that they work on a ChatGPT plan and alongside function tools.
- Spaka's MCP client (pi-mcp) for the maker's connectors, OAuth included, with the tokens in the Vault (Q277).
- Skills: their list in the instructions, read by Read.

### 4. Vertex AI
- A call's arguments streamed (`streamFunctionCallArguments`), to validate with your key when you give it to me.

### 5. Checks
- The tests, lint, the e2e in the background.
- With the real Gemini key (the spike's `homes/keys.env`, never displayed): a website from end to end. The page must grow in the preview through Write then Append.
- With ChatGPT Plus: once you are signed in in the app.

## Working rules
- Launches in the background (`SPAKA_BACKGROUND=1`).
- One commit per working slice, with explicit paths and a key check first, then a push.
- Every product question is put to you, from Q280 on.

## Progress (2026-11-14)
- Slices 0, 1 and 2: done (4b4c5b2, a277fce).
- Web search: a WebSearch tool that makes a separate request, with the provider's search as its only tool. Google Search alongside function tools requires "server-side" parts that pi-ai does not keep.
- Connectors: pi-mcp 1.5.2 (stdio outside the sandbox, Streamable HTTP with OAuth through a local callback, tokens encrypted by the Vault). SSE is not supported, and the connector says so.
- Replay: `SPAKA_PI_REPLAY` / `SPAKA_PI_RECORD`, e2e `agent-pi-replay.e2e.ts`.
- Vertex (Q280): measured through ADC on one of Matt's Google Cloud projects (Matt's organization refuses keys), then built. An adapter (pi/vertex.ts) asks for the arguments in pieces, assembles them before pi-ai and reports the call as it goes; Write.content becomes `text` and Edit.new_string `replacement` for Vertex, which sends the arguments in alphabetical order. Accounts: express mode key, or gcloud and a project.
- ChatGPT check done on 2026-11-14 (Matt's plan, dev window): website in 93 s, `web_search` works on the plan. The Pi harness plan is complete.
