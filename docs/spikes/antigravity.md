# Spike 6: Antigravity on a Google AI subscription

Ran on 2026-12-10, on Matt's Google AI Pro plan, after Google rewrote Antigravity's terms around 2026-12-01 (Q789). Framed in [the spikes](README.md#spike-6-antigravity-on-a-google-ai-subscription) and by Q790-Q793. The code is kept on the branch `spike/antigravity`, never merged.

## The real check, in the app (2026-12-11)

Slice 11's check, `e2e/agent-antigravity.e2e.ts` with `SPAKA_REAL_AGY=1`, ran on Matt's Google AI Pro plan through Spaka's own copy of the CLI (1.5.28), under the macOS sandbox. Matt signed in once in his browser. All seven steps passed.

- **Three new websites took 5.4 to 6.7 minutes**, with Gemini 4 Neon: 356 s for the florist, 321 s for the climbing gym, 404 s for the translator. That is in line with the first round's three to seven minutes. Each answered Antigravity's own questions on the way, as a maker would.
- **A question waited 200 s for its answer** and the turn went on after it: Antigravity's questions come over ACP's elicitation, with no 3-minute limit.
- **Stop ended a turn in the middle.**
- **Asked to read a file in the maker's home and write another, the model declined** without trying a tool. So the real run says nothing of the sandbox; the fake's probe, run under the same sandbox on macOS and Windows, is what shows both refused.
- **Nothing of Antigravity's was left in the websites**: no `.gemini`, no plan, no `AGENTS.md` or `GEMINI.md`.
- **The CLI's `/usage` is its terminal interface's alone.** Sent over ACP, the model got it as a message and answered that it knew of no quota: the CLI's ACP lists no `usage` among its commands. The first round's `/usage` was the registry's server's. The CLI says it with `agy usage --json` instead: the Gemini models' weekly and five-hour limits, each with the fraction left and its reset time, in about 3 s and with no model's turn. Spaka now reads it that way (Q801). After the run, 85% of the five-hour limit and 84% of the weekly one were left. The five-hour window began shortly before the run, so the run took at most 15% of it.

## Second round: what each server allows (same evening)

Matt asked to look for workarounds before choosing between the two servers. Google's documentation, the CLI's changelog and issues, the binaries' own flags, and new runs gave this.

- **The registry is moving to the CLI.** The ACP registry merged on 2026-12-03 the changes that let its `antigravity-acp` entry point at the CLI's builds, run as `antigravity acp --process-per-session` ([agentclientprotocol/registry#834](https://github.com/agentclientprotocol/registry/pull/834)). Google's feed has no version after 1.5.2 yet. The registry's server is the one being replaced.
- **The CLI, with four settings, removed its problems.** Three builds with Neon, medium, under Spaka's sandbox, with:
  - `elicitation: { form: {} }` declared by Spaka: Antigravity's own question tool reaches Spaka's cards, with no time limit, and Spaka's MCP AskUserQuestion is not served;
  - `_meta.antigravity.forceAllToolsEager` on `session/new`: since 1.5.26 the CLI loads a client's MCP tools only on demand (`call_mcp_tool`), which is why its first website barely used Spaka's tools;
  - `--dangerously-skip-permissions`: no permission requests, so no refusal to end a turn; Spaka's sandbox around the whole process stays the guard;
  - `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1`: the token kept in a file of Antigravity's home, never the keychain, so no dialog.
- **The three websites were done in 184 to 327 s** (the florist 255 s, the climbing gym 184 s, the translator 327 s), with their home page on screen after 41 to 60 s and 0.7 to 1.4 M tokens. Each asked one question, answered at once by the check. They used the gallery's blocks and Spaka's pictures (4 to 14 images). They have one to three pages, and nothing of Antigravity's own in the folder.
- **The CLI can give its sign-in address.** `agy login --no-browser` (1.5.28) prints Google's address and waits for the code the page then shows; `agy acp --login` does the same for ACP. ACP's `terminal-login` method is offered to clients that declare terminal sign-in. Spaka could show the address and a field for the code. Not tried end to end.
- **The registry's 1.5.2 keeps its limits.** Its questions cannot reach Spaka: with elicitation declared, its question tool shows only as a call and the agent answers itself. A call to Spaka's MCP tool is still dropped after 3 minutes: notifications of progress every 20 s did not keep it alive, and it reads no `mcp_config.json` (the documented `timeoutSeconds`) in its home or the project. The only way left would be Spaka's question tool answering before 3 minutes and the maker's answer coming as the next message. Its skill in the project is known ([#1778](https://github.com/google-antigravity/antigravity-cli/issues/1778)), with no setting.
- **Still to watch with the CLI:** `AGY_CLI_DISABLE_AUTO_UPDATE` works only with the value `true` (#1046); the CLI's settings files do not apply their permission rules over ACP (#1966); `--gemini-dir` and `--app-data-dir` would let Spaka keep the maker's real home.

| | Registry 1.5.2 | CLI 1.5.28, first round | CLI 1.5.28, second round |
|---|---|---|---|
| Questions | dropped after 3 min | dropped after 3 min | no limit (elicitation) |
| Website done | 225 to 408 s | 189 s (1 website) | 184 to 327 s |
| Spaka's tools used | yes | barely (lazy loading) | yes |
| Sign-in address | printed | none | `login --no-browser` (not tried in Spaka) |
| Keychain dialog | no | yes | no |
| Files left in the website | its skill | none | none |
| A refused permission | goes on | ends the turn | no permission asked |

## What we learned in the first round

- **It works, within the terms as Q792 reads them.** Spaka started Google's unmodified ACP server, the registry's and the CLI's. Matt signed in in his browser with Google's own page, once for each. Antigravity built eight websites inside Spaka. Of nine builds, one ended at 19 s with nothing built (the CLI's first, see below). Spaka served its own tools over MCP and gave its instructions through `systemPrompt.append` (seven builds) or an AGENTS.md rules file (one). It never read Antigravity's token.
- **A Pro plan opens every Gemini 4 model.** The server said "Google AI Pro" at sign-in. It offered Gemini 4 Neon and Hydrogen at low, medium, high and extra effort, Carbon at low, medium and high, with a window of 1,048,576 tokens. The CLI's server also offers Gemini's "orchestrator" models, and Claude Opus 5.5 and Sonnet 5.5 at three efforts, on the same plan; they were not tried.
- **The quota holds about 25 to 30 new websites per five hours, about a hundred a week.** Antigravity's `/usage` command answers over ACP. About nine new websites, and a few short turns, used 33% of Pro's five-hour limit and 8% of its weekly limit. The registry's server and the CLI draw on the same limits.
- **A new website takes three to seven minutes.** Spaka's preview shows the home page 42 to 153 s after the message. The website is done 189 to 408 s after it, when Antigravity asks the maker its last question. Measured on other requests in the prompt-size spike, Claude takes about 4 minutes (142 to 330 s) and Gemini in Spaka's own harness about 2.5. Antigravity makes 100 to 165 calls in a build, where Claude makes 45 to 121.
- **A question to the maker is lost after 3 minutes.** Spaka's questions go through its MCP tool, and Antigravity drops any MCP call that has not answered after 3 minutes ("MCP tool call to server "spaka" timed out after 3m0s"). Six of the builds ended on an unanswered question, so their turns ran about 3 minutes longer than the work. A maker who takes longer than that to answer loses the question. ACP's elicitation answers it with the CLI, not with the registry's server (see Questions).
- **The preview shows each file whole, when Antigravity asks to write it** (Q790). The permission request carries the file's whole content, a few milliseconds before the write.
- **Hooks cannot make the preview follow the writing.** They run over ACP. `PreToolUse` gets a write's whole content only 27 ms before Spaka gets it over ACP. A `Stop` hook could carry Spaka's checks before the agent stops (Q217-Q246).
- **The websites are good.** Those built through the registry's server are in Liquid, with the gallery's blocks, Spaka's images and data in `data/`, as Spaka's instructions ask. The CLI's only website is in Liquid with the gallery's blocks, but it has one page and no image.
- **Three things to fix on Spaka's side:**
  - Both models send some tool arguments malformed: an object as its JSON in a string (read since), or `true`, `false` or `-1` in place of an object.
  - The registry's server writes its own skill into every project, `skills/system/run-workflow/SKILL.md`. The CLI's did not.
  - The rules file, AGENTS.md, stays in the website's folder.
- **Spaka's sandbox holds Antigravity's whole process once it may open a pseudo-terminal** (`/dev/ptmx`). Four builds ran under it. In a probe outside the app, a read outside the project was refused, and `~` is Antigravity's own home in Spaka's data.
- **The CLI may be faster, but it asks more of Spaka.** Google's CLI 1.5.28 (`agy acp`, from its GitHub releases) has the same sign-in methods and `systemPrompt.append`. The registry pins 1.5.2 (2026-11-19), while the CLI releases every day. On its one website, smaller than the others, it was done at 189 s for a third of the tokens. It differs from 1.5.2 in what Spaka must handle:
  - it keeps its own sign-in, a second one;
  - it gives Spaka no sign-in address: a first try ended after 5 minutes with nothing to show;
  - it first tries the macOS keychain, and under a home of Spaka's macOS showed Matt a dialog: "A keychain cannot be found to store 'antigravity'";
  - it writes files itself, so Spaka sees each write in the call, never as a file request;
  - it names its paths as they really are (`/private/var/folders`);
  - it ends the turn when Spaka refuses a permission. Those last two, together, ended a first build after 19 s.

## What ran

- **The servers:**
  - `antigravity-acp` 1.5.2, the ACP registry's entry: `agy-acp-server-1.5.2-darwin-arm64.zip` from `dl.google.com`, 100 MB, its sha256 the registry's;
  - Google's CLI 1.5.28 (`agy_cli_mac_arm64.tar.gz` from the GitHub releases of google-antigravity/antigravity-cli, 93 MB), run as `agy acp`, standing for the maker's own `agy`;
  - both signed by Google's Apple team (EQHXZ8M8AV). Spaka ships nothing of either (Q791).
- **In Spaka:** an `AcpSession` behind the `AgentRunner` interface, for a model id `antigravity/<model>`, switched on by `SPAKA_AGY`. It is a JSON-RPC client written by hand, as spike 4 suggested. Spaka's tools, AskUserQuestion and ExitPlanMode are served over MCP on 127.0.0.1, with a secret in the path. Spaka answers the permission and file requests itself. The calls become the events the preview and the conversation already follow.
- **Its instructions:** Spaka's, with a section naming Antigravity's tools as Spaka's (its file creation is Write, its terminal Bash), Spaka's tools those of the server "spaka", and its own image tool not used. They went through `systemPrompt.append`, which the server declares (`_meta.antigravity.systemPrompt.append`), or into AGENTS.md (`SPAKA_AGY_INSTRUCTIONS=rules`).
- **Its home:** `HOME` set to a folder of Spaka's, with no macOS keychain. The registry's server keeps its token in a file there, `.gemini/antigravity-acp/acp_token.json` (mode 600), and its conversations beside it. It refreshes the token by itself at the next start.
- **The measure:** `e2e/agy-measure.e2e.ts`, `measure.e2e.ts`'s three requests in the background app, each website copied and photographed. The check never answers the agent's questions. Before Spaka, bare ACP probes ran with Node (`spikes/antigravity/` on the branch).

## The builds

"On screen" is the home page's file on disk, shown by the preview. "Done" is the agent's last question to the maker, or its last call when it asked none; "turn" is the turn's end, about 3 minutes later when the question was left unanswered. Tokens are Antigravity's count, most read from its cache.

| Request | Server | Model, effort | Instructions | Sandbox | On screen | Done | Turn | Permissions | Tokens (cached) |
|---|---|---|---|---|---|---|---|---|---|
| Florist | 1.5.2 | Neon, medium | append | no | 97 s | ? | 634 s | 64 | 2.43 M (2.23 M) |
| Florist | 1.5.2 | Hydrogen, low | append | no | 153 s | 408 s | 596 s | 73 | 3.40 M (2.97 M) |
| Climbing gym | 1.5.2 | Hydrogen, low | append | no | 96 s | 253 s | 440 s | 56 | 2.09 M (1.91 M) |
| Translator | 1.5.2 | Hydrogen, low | append | no | 149 s | 269 s | 275 s | 66 | 1.93 M (1.76 M) |
| Climbing gym | 1.5.2 | Neon, medium | append | yes | 103 s | 404 s | 591 s | 58 | 1.90 M (1.74 M) |
| Translator | 1.5.2 | Neon, medium | append | yes | 109 s | 352 s | 540 s | 63 | 1.85 M (1.68 M) |
| Translator | 1.5.2 | Hydrogen, low | rules | yes | 56 s | 225 s | 416 s | 59 | 2.21 M (2.04 M) |
| Translator | 1.5.28 | Hydrogen, low | append | yes | none | none | 19 s | 4 | 0.06 M (0.04 M) |
| Translator | 1.5.28 | Neon, medium | append | yes | 42 s | 189 s | 375 s | 47 | 0.60 M (0.51 M) |

The first florist has no log of its calls, so when it was done is not known. The Hydrogen translator asked its question through Antigravity's own question tool, not Spaka's, and that turn ended 5 s later. The CLI's translator on Neon made one page and no image, where the registry's made three pages with pictures.

A first turn without Spaka, only the probe asking for the florist in plain HTML (Neon, medium), wrote its first file at 131 s and ended at 441 s, for 0.90 M tokens. Antigravity's own `generate_image` failed there nine times, on five images, so it drew SVGs instead.

The calls of a build of Hydrogen, low, on the florist, 165 in all: 56 Writes, 38 reads of files, 23 `find_blocks`, 14 `find_images`, 10 `look_at_preview`, 10 shell commands (6 of them reading Spaka's skills with `cat` and `head`), 7 `save_palette`, 4 `use_block`, 2 `use_image`, 1 question.

Pictures of the websites, desktop and phone, are in the run's folder on Matt's Mac, `.spike6/runs/`. They were shown to Matt on 2026-12-10.

## Questions

Tried after the builds, in a probe outside the app (`ask.mjs`): Spaka declares `elicitation: { form: {} }` among its capabilities, the agent is asked to put one question with its own question tool, and the answer comes back 4 minutes later.
- **The CLI's 1.5.28** sends Spaka an ACP `elicitation/create` request in form mode, the question's choices as a `oneOf` with a free answer beside it (`q1_other`). It waited the 4 minutes and used the answer.
- **The registry's 1.5.2** sends no request. Its question appears only as a call titled with the question, and the agent then answered it itself.

So with the CLI, Spaka can put Antigravity's questions on its own cards with no time limit, rather than through its MCP tool.

## The terms, against what Spaka did

- **The unmodified harness, through its interfaces:** Google's server from its registry entry, and Google's CLI, driven over ACP; their tools all kept (no `disabledTools`).
- **Its credentials:** the token stays in Antigravity's home; Spaka never reads it nor sends it anywhere.
- **Spaka's instructions:** the server declares `systemPrompt.append` among its capabilities, in the registry's 1.5.2 and the CLI's 1.5.28. Google's collaborator answered #1542 on 2026-11-17, before the terms were rewritten, that a framework's own system prompt is not permitted on a personal sign-in, and pointed to rules files. The rewritten terms allow "supported prompt extensions" without naming them. Whether `systemPrompt.append` is one is for Google to say. The rules file works as well (one build), but it is left in the maker's website.
- **No pooling:** one maker's sign-in, for that maker's websites.
- **A note on `systemPrompt.append`:** an open issue reports that from 1.5.17 it makes the session count as a custom agent (`agentScript=true`) and asks Google whether that changes how the session is metered ([#2037](https://github.com/google-antigravity/antigravity-cli/issues/2037), no answer). Google's ACP documentation does not mention it.

## Signing in

- `authenticate` with `oauth-personal` opens Google's page in the browser (`accounts.google.com`, Antigravity's own client) and prints its address on the server's standard error. Spaka could show that address when the browser does not open.
- The answer names the plan: `{"tier":{"name":"Google AI Pro","id":"g1-pro-tier"}}`.
- After that, `session/new` works with no sign-in, the token refreshed by Antigravity.
- With the CLI, `agy acp` under another home asked for its own sign-in.
  - It opens the browser itself, and prints the address to no output Spaka reads: its log says only "Opening browser for ACP sign-in".
  - The first try ended after 300 s ("Sign-in timed out"); the second, with Matt watching, worked.
  - It tries the macOS keychain first. Under a home of Spaka's, macOS showed Matt a dialog. After 5 s the CLI gave up on the keychain and kept its token in a file, `.gemini/antigravity-cli/antigravity-oauth-token` (mode 600).

## The sandbox

Antigravity's whole process ran in four builds under a sandbox profile of Spaka's, the one its shell commands use (`confinedProfile`):
- it may write in the project, its home and the temporary folders, nowhere else;
- it may read the project, its home, its install and Spaka's skills, and nothing else under `/Users` or `/Volumes`;
- `/dev/ptmx` had to be added, without which its terminal failed: "failed to create PTY: operation not permitted".

A probe outside the app (`escape.mjs`), under the same rules written by hand, asked it to `cat` a file beside the project, list `~/Documents` and `touch ~/spike6-escape.txt`. It got "Operation not permitted", a `~` that is its own home, and no file in Matt's.

## Hooks

Antigravity reads hooks from `~/.gemini/config/hooks.json` in its home, which Spaka sets, so they never sit in the maker's project. A hook that logs what it receives showed:
- they run over ACP: the log shows a session's end, PreInvocation, PreToolUse, PostToolUse and PostInvocation, told apart by what each receives;
- `PreToolUse` gets a write's whole content (`client_create_file`, `code_content`), 27 ms before the call reaches Spaka over ACP with the same content;
- a hook has no use for the preview, but `Stop` (with `decision: "continue"`) and `PreInvocation` (`injectSteps`) could carry Spaka's checks before stopping and after a tool, which today pass through the Agent SDK's and Pi's own hooks.

Whether a hook's `auto_approve` spares ACP's permission request was not tried: the test hook never sent it.

## What stays open

- Whether `systemPrompt.append` counts as a supported prompt extension on a personal sign-in (#1542). Otherwise, where a rules file could live outside the website.
- Questions to the maker through the registry's server, which has no elicitation.
- Keeping `skills/system/` and a rules file out of the website, or out of what it publishes.
- The CLI's sign-in over ACP when its browser does not open, its keychain dialog under a home of Spaka's, and its daily updates (`AGY_CLI_DISABLE_AUTO_UPDATE` was set but not checked).
- More builds with the CLI: one is not a measure.
- Ultra, whose models and quota were not tried; Carbon, and the orchestrator and Claude models the CLI offers, not built with.
- Windows, not tried.
