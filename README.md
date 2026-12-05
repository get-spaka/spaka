# Spaka

Build websites by talking to an agent, on your own computer. Spaka is a desktop app: you describe the website, or pick a template, the agent writes it, and you watch the page take shape as it writes. MIT licensed, free, no account.

A website is a folder of plain files (Liquid templates, records in Markdown and YAML, a theme, Tailwind and daisyUI classes, htmx 4) that Spaka serves in a live preview and exports as a static site, a Node app or a Cloudflare Worker.

## Download

Get the latest version from the [releases page](https://github.com/get-spaka/spaka/releases/latest):

- **macOS**, Apple silicon: the `.dmg`, signed and notarized.
- **Windows**, x64, beta: the `.exe` installer. It is not signed yet, so Windows SmartScreen warns of an unknown publisher at the first launch: choose "More info", then "Run anyway".

The app updates itself.

## What it does

- A conversation with the agent: Claude, through the official Claude binary, signed in with a Claude subscription through its own sign-in or with an API key; or other models (ChatGPT, OpenAI, Gemini, Vertex AI) through a harness of Spaka's own. The agent can ask you questions and propose a plan, and looks at the pages it builds.
- A live preview that follows the file being written, before it is saved, and a history of every version, with undo.
- Templates to start from, adapted to your business page by page, and a gallery of nearly two hundred ready-made sections.
- Editing by hand in the preview: texts, links, images, sections, with a visitor's view and phone and tablet widths. Comments on the page's elements, sent to the agent together.
- Content: collections and lists of records, edited in a Content tab or in place in the page; a media library; forms whose answers are kept in the website.
- A Theme tab: palettes with contrast warnings, corner radius, open fonts copied into the website.
- Export as a static site, a Node app or a Cloudflare Worker, each with a guide to putting it online.
- Skills and connectors to extend the agent.

The agent runs its shell inside a sandbox: it writes only in your websites' folder and its temporary folder, reads none of your other files, and never asks for permissions, since what it may not do is refused. On macOS that is the operating system's own sandbox, with bash; on Windows, a restricted token of Spaka's own, with Windows PowerShell. The websites' server modules run inside it too.

## Working on it

Requires Node 24 and pnpm 10, on macOS (Apple silicon) or Windows, and [zig](https://ziglang.org/download/) to build the Windows app, whose sandbox launcher is written in C.

```bash
pnpm install
```

```bash
pnpm --filter @spaka/desktop dev
```

| Command | What it does |
|---|---|
| `pnpm test` | Unit tests |
| `pnpm lint` | Biome, here and in the templates' submodule (each with its own `biome.json`) |
| `pnpm format` | Biome's fixes, here and in the templates |
| `pnpm typecheck` | TypeScript, every package |
| `pnpm e2e` | Builds the app and checks it whole, launched in the background (no window, never takes the focus), with a recorded agent |
| `scripts/linux-e2e.sh [files]` | The same checks on Linux, as CI runs them on each pull request: in a Docker container (Ubuntu 24.04, xvfb), with its own `node_modules` |
| `pnpm --filter @spaka/desktop package` | The packaged app in `apps/desktop/dist` |

`pnpm install` also installs the Git hooks (Lefthook, `lefthook.yml`), here and in the templates' submodule, which gets them after the next checkout or pull if it is checked out later: before each commit, Biome's fixes on the staged files, staged again, and what it cannot fix stops the commit; a commit that moves the submodule also checks the templates it points to. `git commit --no-verify` skips them once.

Checks with the real agent spend a little of a Claude subscription, so they run only when asked: sign in once with `CLAUDE_CONFIG_DIR=.cache/agent-config` and the agent binary's `auth login`, then run the e2e checks with `SPAKA_REAL_AGENT=1`.

The templates live in their own repository, [get-spaka/templates](https://github.com/get-spaka/templates), checked out at `apps/desktop/templates` (`git submodule update --init`).

## Layout

```
apps/desktop/       the Electron app: main process, interface, shipped skills, gallery
packages/runtime/   renders a project: pages, shared parts, fragments, records, theme
packages/builder/   exports a project as a static site, a Node app or a Cloudflare Worker
e2e/                checks of the whole app
docs/               decisions (v2.0-decisions.md) and ADRs
```

The words used across the code and the docs are defined in [GLOSSARY.md](GLOSSARY.md); what was decided, and what has not been verified yet, is in [docs/v2.0-decisions.md](docs/v2.0-decisions.md).

## License

[MIT](LICENSE).
