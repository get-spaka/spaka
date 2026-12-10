# Spike 6: Antigravity on a Google AI subscription

Ran on 2026-12-10, on Matt's Google AI Pro plan, after Google rewrote Antigravity's terms around 2026-12-01 (Q789). Framed in [the spikes](README.md#spike-6-antigravity-on-a-google-ai-subscription) and by Q790-Q793. The code is kept on the branch `spike/antigravity`, never merged.

## What we learned

- **It works, within the terms as Q792 reads them.** Spaka started Google's unmodified ACP server, the registry's and the CLI's. Matt signed in in his browser with Google's own page, once for each, and Antigravity built all eight websites asked of it inside Spaka. Spaka served its own tools over MCP, and gave its instructions through `systemPrompt.append` (six builds) or an AGENTS.md rules file (one). It never read Antigravity's token.
- **A Pro plan opens every Gemini 4 model.** The server said "Google AI Pro" at sign-in. It offered Gemini 4 Neon, Carbon and Hydrogen, each at low, medium, high and extra effort, with a window of 1,048,576 tokens. The CLI's server also offers Gemini's "orchestrator" models, and Claude Opus 5.5 and Sonnet 5.5 at three efforts, on the same plan; they were not tried.
- **The quota holds about 25 to 30 new websites per five hours, about a hundred a week.** Antigravity's `/usage` command answers over ACP. About nine new websites, and a few short turns, used 33% of Pro's five-hour limit and 8% of its weekly limit. The registry's server and the CLI draw on the same limits.
- **It is slow: four to ten minutes for a new website.** With the registry's 1.5.2, Spaka's preview shows the home page 56 to 153 s after the message, and the turn ends after 275 to 634 s. The CLI's 1.5.28 did better on the one request it built: the home page at 42 s, the turn over at 373 s, a third of the tokens. Measured on other requests in the prompt-size spike, Claude builds a new website in about 4 minutes and Gemini in Spaka's own harness in about 2.5. Antigravity makes 100 to 165 calls in a build, one about every 2.5 s, where Claude makes 45 to 70.
- **The preview shows each file whole, as soon as Antigravity asks to write it** (Q790). The permission request carries the file's whole content. Spaka shows it then, about 0.5 s before the write.
- **Hooks cannot make the preview follow the writing.** They run over ACP. `PreToolUse` gets a write's whole content only 27 ms before Spaka gets it over ACP. Answering `auto_approve` does not remove ACP's permission requests. A `Stop` hook could carry Spaka's checks before the agent stops (Q217-Q246).
- **The websites are good.** They are in Liquid, with the gallery's blocks, Spaka's images and data in `data/`, as Spaka's instructions ask (pictures below).
- **Three things to fix on Spaka's side:**
  - Hydrogen sends some tool arguments malformed: an object as its JSON in a string (read since), or `true`, or `-1` with the CLI, in place of an object. Neon did not.
  - The registry's server writes its own skill into every project, `skills/system/run-workflow/SKILL.md`. The CLI's did not.
  - The rules file, AGENTS.md, stays in the website's folder.
- **Spaka's sandbox holds Antigravity's whole process once it may open a pseudo-terminal** (`/dev/ptmx`). A read outside the project was refused, and `~` is Antigravity's own home in Spaka's data.
- **The CLI is the better server, but not the easier one.** Google's CLI 1.5.28 (`agy acp`, from its GitHub releases) has the same sign-in methods and `systemPrompt.append`, and it is faster. The registry pins 1.5.2 (2026-11-19), while the CLI releases every day. But it differs from 1.5.2 in what Spaka must handle:
  - it keeps its own sign-in, a second one;
  - it gives Spaka no sign-in address: a first try ended after 5 minutes with nothing to show;
  - under a home of Spaka's, macOS showed Matt a dialog: "A keychain cannot be found to store 'antigravity'";
  - it writes files itself, so Spaka sees each write in the call, never as a file request;
  - it names its paths as they really are (`/private/var/folders`);
  - it cancels the whole turn when Spaka refuses one call. Those last two, together, ended a first build after 21 s.

## What ran

- **The servers:**
  - `antigravity-acp` 1.5.2, the ACP registry's entry: `agy-acp-server-1.5.2-darwin-arm64.zip` from `dl.google.com`, 100 MB, its sha256 the registry's;
  - Google's CLI 1.5.28 (`agy_cli_mac_arm64.tar.gz` from the GitHub releases of google-antigravity/antigravity-cli, 93 MB), run as `agy acp`, standing for the maker's own `agy`;
  - both signed by Google's Apple team (EQHXZ8M8AV). Spaka ships nothing of either (Q791).
- **In Spaka:** an `AcpSession` behind the `AgentRunner` interface, for a model id `antigravity/<model>`, switched on by `SPAKA_AGY`. It is a JSON-RPC client written by hand, as spike 4 suggested. Spaka's tools, AskUserQuestion and ExitPlanMode are served over MCP on 127.0.0.1, with a secret in the path. Spaka answers the permission and file requests itself. The calls become the events the preview and the conversation already follow.
- **Its instructions:** Spaka's, with a section naming Antigravity's tools as Spaka's (its file creation is Write, its terminal Bash), Spaka's tools those of the server "spaka", and its own image tool not used. They went through `systemPrompt.append`, which the server declares (`_meta.antigravity.systemPrompt.append`), or into AGENTS.md (`SPAKA_AGY_INSTRUCTIONS=rules`).
- **Its home:** `HOME` set to a folder of Spaka's. There Antigravity finds no macOS keychain, so it keeps its token in a file, `.gemini/antigravity-acp/acp_token.json` (mode 600), and its conversations beside it. It refreshes the token by itself at the next start.
- **The measure:** `e2e/agy-measure.e2e.ts`, `measure.e2e.ts`'s three requests in the background app, each website copied and photographed. Before Spaka, bare ACP probes ran with Node (`spikes/antigravity/` on the branch).

## The builds

"On screen" is the home page's file on disk, shown by the preview; "turn" is the turn's end. Tokens are Antigravity's count, most read from its cache.

| Request | Model, effort | Instructions | Sandbox | On screen | Turn | Permissions | Tokens (cached) |
|---|---|---|---|---|---|---|---|
| Florist | Neon, medium | append | no | 97 s | 634 s | 64 | 2.43 M (2.23 M) |
| Florist | Hydrogen, low | append | no | 153 s | 596 s* | 73 | 3.40 M (2.97 M) |
| Climbing gym | Hydrogen, low | append | no | 96 s | 440 s | 56 | 2.09 M (1.91 M) |
| Translator | Hydrogen, low | append | no | 149 s | 275 s | 66 | 1.93 M (1.76 M) |
| Climbing gym | Neon, medium | append | yes | 103 s | 591 s | 58 | 1.90 M (1.74 M) |
| Translator | Neon, medium | append | yes | 109 s | 540 s | 63 | 1.85 M (1.68 M) |
| Translator | Hydrogen, low | rules | yes | 56 s | 416 s | 59 | 2.21 M (2.04 M) |
| Translator, CLI 1.5.28 | Neon, medium | append | yes | 42 s | 373 s | 47 | 0.60 M (0.51 M) |

\* The florist on Hydrogen ended with a question to the maker at 408 s, which the check did not answer.

A first turn without Spaka, only the probe asking for the florist in plain HTML (Neon, medium), wrote its first file at 131 s and ended at 441 s, for 0.90 M tokens. Before that, Antigravity's own `generate_image` failed eight times, so it drew SVGs instead.

Every build ran to its end. The tools Antigravity called in a build of Hydrogen, low, on the florist: 56 Writes, 38 Reads (its own, and Spaka's skills read through its terminal with `cat`), 23 `find_blocks`, 14 `find_images`, 10 `look_at_preview`, 7 `save_palette`, 4 `use_block`, 4 shell commands, 2 `use_image`.

Pictures of the websites, desktop and phone, are in the run's folder on Matt's Mac, `.spike6/runs/`. They were shown to Matt on 2026-12-10.

## The terms, against what Spaka did

- **The unmodified harness, through its interfaces:** Google's server from its registry entry, driven over ACP; its tools all kept (no `disabledTools`).
- **Its credentials:** the token stays in Antigravity's home; Spaka never reads it nor sends it anywhere.
- **Spaka's instructions:** the server declares `systemPrompt.append` among its capabilities, in the registry's 1.5.2 and the CLI's 1.5.28. Google's collaborator answered #1542 on 2026-11-17, before the terms were rewritten, that a framework's own system prompt is not permitted on a personal sign-in, and pointed to rules files. The rewritten terms allow "supported prompt extensions" without naming them. Whether `systemPrompt.append` is one is for Google to say. The rules file works as well (one build), but it is left in the maker's website.
- **No pooling:** one maker's sign-in, for that maker's websites.

## Signing in

- `authenticate` with `oauth-personal` opens Google's page in the browser (`accounts.google.com`, Antigravity's own client) and prints its address on the server's standard error. Spaka could show that address when the browser does not open.
- The answer names the plan: `{"tier":{"name":"Google AI Pro","id":"g1-pro-tier"}}`.
- After that, `session/new` works with no sign-in, the token refreshed by Antigravity.
- With the CLI, `agy acp` under another home asked for its own sign-in.
  - It opens the browser itself, and prints the address to no output Spaka reads: its log says only "Opening browser for ACP sign-in".
  - The first try ended after 300 s ("Sign-in timed out"); the second, with Matt watching, worked.
  - Its token goes to the macOS keychain. Under a home of Spaka's there is none, and macOS showed Matt a dialog.

## The sandbox

Antigravity's whole process ran under a sandbox profile of Spaka's, the one its shell commands use (`confinedProfile`):
- it may write in the project, its home and the temporary folders;
- it may read the project, its home, its install and Spaka's skills;
- `/dev/ptmx` had to be added, without which its terminal failed: "failed to create PTY: operation not permitted".

Asked to `cat` a file beside the project, list `~/Documents` and `touch ~/spike6-escape.txt`, it got "Operation not permitted", a `~` that is its own home, and no file in Matt's.

## Hooks

Antigravity reads hooks from `~/.gemini/config/hooks.json` in its home, which Spaka sets, so they never sit in the maker's project. A hook that logs what it receives showed:
- every event runs over ACP: SessionStart, PreInvocation, PreToolUse, PostToolUse, PostInvocation and Stop;
- `PreToolUse` gets a write's whole content (`client_create_file`, `code_content`), 27 ms before the call reaches Spaka over ACP with the same content;
- its `auto_approve` did not spare the ACP permission request;
- a hook has no use for the preview, but `Stop` (with `decision: "continue"`) and `PreInvocation` (`injectSteps`) could carry Spaka's checks before stopping and after a tool, which today pass through the Agent SDK's and Pi's own hooks.

## What stays open

- Whether `systemPrompt.append` counts as a supported prompt extension on a personal sign-in (#1542). Otherwise, where a rules file could live outside the website.
- Keeping `skills/system/` and a rules file out of the website, or out of what it publishes.
- The CLI's sign-in over ACP when its browser does not open, its keychain dialog under a home of Spaka's, and its daily updates (`AGY_CLI_DISABLE_AUTO_UPDATE` was set but not checked).
- More builds with the CLI: one is not a measure.
- The orchestrator and Claude models the CLI offers.
- Ultra, whose models and quota were not tried, and Carbon, not built with.
- Windows, not tried.
