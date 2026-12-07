# Spaka v2: plan for the distribution (0.2.1, macOS and Windows beta)

## Status (2026-12-07): slices 0 to 5 done, slice 6 in progress (secrets set, candidates as pre-releases)

| Slice | Done | Commits |
|---|---|---|
| 0. The repository ready to be public | ✅ | 79dcd94 (MIT license "Spaka contributors", Q377; README; `.gitattributes`). A new gitleaks scan, on 2026-11-21, found nothing. The message to Anthropic is sent, Matt says on 2026-11-25 |
| 1. The minimum app version per template (Q368, Q380) | ✅ | 46e0d15, merged in 0f45cdc; app at 0.2.0; templates v10 |
| 2. Automatic updates (Q367, Q378) | ✅ | 11a687b |
| 3. macOS signed and notarized (Q369, Q379) | ✅ in configuration | 3de4898. No app has been signed or notarized with the real secrets yet: that is checked in slice 6 |
| 4. Windows (Q361, Q365, Q372, Q375) | ✅ | 884a0fd; then, gated Git Bash for the Pi harness (Q381-Q382, 1078df6) |
| 5. CI and the release | ✅ | c13b17d, 9f7af89, b968702; CI green on macOS and Windows since 4de9819. `release.yml`, `docs/releasing.md` and the notes (`docs/releases/0.2.0.md`, become `0.2.1.md` by Q766) are written |
| 6. The candidates and 0.2.1 (Q766) | 🔄 | Set aside on 2026-11-21 for the change of name. On 2026-12-07: the five signing secrets set by Matt, from the Apple team Nendo (Q767); the first public version becomes 0.2.1, its candidates made by Changesets' pre-release mode (Q766, this PR). Left: `v0.2.1-rc.0`, an `rc.1` to try the update, Matt's try on Windows, then `0.2.1` |

On 2026-11-25, Matt asks for the release, then answers that the name will change and that the repository stays private: nothing is tagged. That day, gitleaks finds nothing in the 335 commits of main, and the repository has no signing secret yet. The same day, the project takes the name Spaka and the repository becomes get-spaka/spaka, public (Q479-Q481): releases are published there, and automatic updates as well as the download page read the latest one there.

Left for slice 6 (updated on 2026-12-07, Q766): `v0.2.1-rc.0`, `v0.2.1-rc.1` (update from rc.0) and `v0.2.1`. Before that, the old plan had: Matt creates the signing secrets (done on 2026-12-07); then `v0.2.0-rc.1`, `v0.2.0-rc.2` (update from rc.1) and `v0.2.0`, with Matt's try on Windows. The name, the identifier (`app.spaka.desktop`), the repositories and the notes (37 templates) are done by the move to get-spaka.

## Context

You chose to prepare the app's distribution. The design is done: Q361 to Q375, section "Distributing the app" of `docs/v2.0-decisions.md` (commits 2091f51 and 86f63eb).

What is decided:
- **0.2.0**, for macOS on Apple Silicon (signed and notarized with your Apple Developer account) and an unsigned Windows x64 beta, with a per-user NSIS installer.
- **The editor's repository becomes public**, with all its history, after a scan for secrets. You are the one who makes it public.
- **Releases** are built by GitHub Actions on a `vX.Y.Z` tag. Their GitHub page serves for downloading and feeds the updates.
- **Updates** are downloaded in the background, with the note "Update ready — Restart", or installed on quitting.
- **Each template states the minimum app version** it needs.
- **On Windows, Git for Windows is required**, so that Claude's shell is Git Bash. The Pi harness has no shell there.
- **I write the message to Anthropic**, and you send it before 0.2.0.
- **Windows goes through CI**, then through your try on a PC or a VM.
- **The public site** comes last, designed separately.

### What exists today

**The package**
- `apps/desktop/package.json` contains `package`: `electron-builder --mac --arm64 --publish never`.
- The target is `dir`, with `mac.identity: null`, so the app is neither signed nor notarized.
- The version is 0.1.0.

**What is missing**
- No automatic updates: no electron-updater and no `publish` config.
- No workflow at the root (`.github/` absent). No `LICENSE`, `README.md` or `.gitattributes` at the root.

**The templates**
- `main/templates/library.ts` reads `<releases>/latest/download/catalogue.json` without looking at the app's version.
- `release.ts` builds the catalogue (`CatalogueEntry` = manifest, zip, images).

**What would block on Windows** (inventory made by a subagent, read-only)
- `confinement.ts`:
  - the binary `…/claude` instead of `claude.exe` (:117);
  - the sandbox with `failIfUnavailable: true` (:75-85);
  - rules in POSIX paths;
  - the `node` launcher as `#!/bin/sh` (:127).
- `index.ts:368` splits the PATH by `:` and keeps duplicate `Path` and `PATH` keys.
- Window chrome: `titleBarStyle: hiddenInset` and the traffic lights (`index.ts:177`), which leaves no window button on Windows. The renderer reserves a space on the left (`pl-20`).
- `agent/replay.ts:118` replaces paths in JSON without escaping the `\`.
- `scripts/template.mjs` runs `pnpm` and `npx` without `shell`. `dev:live` sets an environment variable the bash way.
- `scripts/icon.mjs` only makes an `.icns`.
- Atomic writes by `renameSync` throw EPERM on Windows.
- `connectors.ts:319` (`splitCommand`) eats the `\`. `npx` is run without `cmd /c` for Claude.
- Minor:
  - the app's menu is specific to macOS;
  - shortcuts are shown with ⌘;
  - the text says "Show in Finder";
  - `Documents` is taken from `homedir()`;
  - no `setAppUserModelId`;
  - no handling of `second-instance`.
- e2e: `scripts/background-electron.ts` only knows `dist/mac-arm64/Spaka.app`, and a few tests are specific to macOS.

## Working rules (unchanged)

- Launches in the background (`SPAKA_BACKGROUND=1`). `dev:live` is stopped during builds.
- One commit on `main` per working slice, then a push.
- `git add` by explicit paths, after a scan for keys. Never `homes/keys.env`, `auth.json` or any key.
- **The signing secrets** (.p12 certificate and its password, App Store Connect API key):
  - you are the one who creates them and enters them in the repository's secrets;
  - I never read, type or display them;
  - I only give you their names and the steps to follow.
- Any new design question is put to you, starting at Q376.

## Slices

### 0. The repository ready to be public
- **The scan for secrets**: `gitleaks` (installed by Homebrew) runs over the whole history (`gitleaks git --log-opts=--all`), plus a targeted search for `keys.env`, `auth.json`, `sk-`, `AIza` and the e-mail in all commits. I show you the report.
  - **If a secret shows up**: I tell you, without displaying its value. You decide: revoke the key, rewrite the history (Q376), or both.
- **`LICENSE`**: MIT, in the name you give me.
- **`README.md`**:
  - what Spaka is;
  - the download (latest release);
  - Windows in beta, with the SmartScreen warning and Git for Windows;
  - building from source.
- **`.gitattributes`**: `* text=auto eol=lf`, so that Windows CI does not see every file as changed.
- **Ignored files**: I check `.gitignore` (`homes/`, `e2e/.runs`, `dist`, `out`).
- **The message to Anthropic** (ADR 0002): written in English, for you to send.

### 1. The minimum app version per template (Q368)
- **`manifest.ts`**: `app`, optional, a minimum version `x.y.z`. `template:check` checks that a template using the `images` field declares `app` ≥ 0.2.0.
- **`release.ts`**:
  - each catalogue entry keeps `app`;
  - the catalogue gains `earlier`, the earlier versions of each template that need an older app, with their release's tag.
  - The release script reads the previous release's catalogue to carry these entries over.
- **`library.ts`** compares `app.getVersion()`:
  - it takes the latest compatible entry, downloaded by its release's tag;
  - if there is none, the template is not shown.
- **Tests**: `release.test.ts` and `library.test.ts`, with Aspect 1.1.0 (`app: 0.2.0`) and Aspect 1.0.0 in v8.
- **On the templates' side**: Aspect 1.1.1 declares `app: "0.2.0"`. The release script is regenerated. Release v10 happens after your approval.

### 2. Automatic updates (Q367)
- **Dependency**: `electron-updater`, with the GitHub provider (`get-spaka/spaka`) in `build.publish`.
- **New `main/update.ts`**:
  - a check at launch, then every 4 h;
  - `autoDownload` and `autoInstallOnAppQuit`;
  - on `update-downloaded`, an event to the renderer.
  - It is off outside the packaged app, in e2e and when `SPAKA_BACKGROUND` is set.
- **The renderer**: a discreet note "Update ready — Restart", which calls `quitAndInstall`. The texts go in `en.ts`.
- **Statistics**: an `update_installed` event (Aptabase), with the version alone.
- **Tests**: unit tests with a fake updater (schedule, events, nothing outside the package). The real check happens in slice 6.

### 3. macOS signed and notarized
- **`build.mac`**:
  - targets `dmg` and `zip` (the zip serves the updater), arm64 only;
  - `hardenedRuntime`, `entitlements` (Electron's JIT and executable memory);
  - `notarize: true`, through the App Store Connect API.
- **Claude's official binary stays as published** (ADR 0002). It is excluded from signing (`signIgnore`), since its code is already signed and notarized by Anthropic.
  - I check that notarization accepts it that way. Otherwise, I ask you the question (Q377).
- **sharp, libvips and the hosts** are signed with your identity.
- **A first local try**: `pnpm package:mac` signs with the Developer ID certificate in your keychain (codesign reads it itself, I don't touch it), then notarizes if the variables are set in your terminal.
  - We check with `codesign --verify --deep --strict`, `spctl -a -vv` and `xcrun stapler validate`.
- **"The agent in a signed and notarized app"** (in "Not verified yet"): `e2e/agent-sandbox.e2e.ts` and a real agent turn run on the signed app, the app being launched offscreen.

### 4. Windows
- **Agent (`confinement.ts`)**:
  - `claude.exe` on win32;
  - the sandbox off on Windows, in `auto` mode (ADR 0007);
  - `CLAUDE_CODE_GIT_BASH_PATH` to the bash found, and `CLAUDE_CODE_USE_POWERSHELL_TOOL=0` to have only one shell;
  - the `Edit()` and `denyRead` rules in Windows paths;
  - the `node` launcher as `.cmd`.
- **Git for Windows (Q375)**:
  - new `main/agent/git-bash.ts`: it looks for bash in the usual locations, then `where git`;
  - if it is not found, the sign-in panel shows "Spaka needs Git for Windows", with the download link and "Check again";
  - the agent does not start without it.
- **`index.ts`**:
  - `path.delimiter` and a single `PATH` key;
  - `app.getPath("documents")`;
  - `setAppUserModelId`;
  - `second-instance`, which brings the window back;
  - the window with `titleBarStyle: "hidden"` and `titleBarOverlay` (Windows' buttons, in the colors of the light or dark theme). The renderer reserves the space on the right instead of the left (class `platform-win` on `html`).
- **Menu and shortcuts**:
  - the Windows menu: File, Edit, View, Help, with Settings in File, hidden and reachable with Alt;
  - `keysOf` shows Ctrl, Alt and Shift;
  - "Show in Explorer".
- **Files**: a shared `replaceFile(tmp, file)` function, which retries on EPERM and EBUSY, replaces the `renameSync` of atomic writes.
- **Connectors**:
  - `splitCommand` no longer treats `\` as an escape on Windows;
  - for Claude, `npx` and `.cmd` files go through `cmd /c`.
- **`replay.ts`**: it replaces on the objects, not in the JSON text.
- **Scripts**:
  - `cross-env` in `dev:live`;
  - `shell: true` for pnpm and npx on win32 in `template.mjs`;
  - `icon.mjs` also produces `build/icon.ico` (16 to 256 px, the art without macOS's shadow);
  - `build.win` as per-user NSIS (`oneClick`, `perMachine: false`), x64.
- **e2e**:
  - `background-electron.ts` knows `dist/win-unpacked/Spaka.exe`;
  - the tests specific to macOS are marked;
  - the replayed fixture works with Windows paths.

### 5. CI and the release
- **`.github/workflows/ci.yml`**, on push and PR, on macOS and Windows:
  - checkout with the submodule, pnpm with cache;
  - lint, typecheck, `vitest run`;
  - packaging without signing, then the replayed e2e on the packaged app.
- **`.github/workflows/release.yml`**, on a `v*` tag:
  - a macOS job, which builds, signs, notarizes and uploads to a draft release;
  - a Windows job, which builds the NSIS and adds it to the same release;
  - when both succeed, the release is published with the notes I write, `latest-mac.yml` and `latest.yml` included.
- **The secrets to create**: `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_API_KEY`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`. I give you the steps to follow; you enter them yourself.

### 6. The candidates and 0.2.0
- **You make the repository public** and create the secrets.
- **I set `v0.2.0-rc.1`** (pre-release). We check:
  - the DMG opens without a Gatekeeper warning;
  - the Windows installer shows the expected SmartScreen warning, then asks for Git for Windows. You try it on a PC or a VM.
- **`v0.2.0-rc.2`** checks the automatic update from rc.1, on Mac and on Windows.
- **Then `v0.2.0`**, after your approval, with its notes and the README up to date.
- **Updates** to "Not verified yet" and to the memory.

### Outside this plan
- The public site with its download page, designed separately and done last (Q373).
- Linux.
- Windows signing.

## Main files

**At the root**
- `.github/workflows/ci.yml` and `release.yml`.
- `LICENSE`, `README.md`, `.gitattributes`.

**App** (`apps/desktop`)
- `package.json` (version, `build.mac`, `build.win`, `build.publish`, scripts).
- `build/entitlements.mac.plist`, `build/icon.ico`.
- `scripts/icon.mjs`, `scripts/template.mjs`.

**Main process** (`apps/desktop/src/main`)
- `index.ts`, `menu.ts`, `environment.ts`.
- New: `update.ts`, `agent/git-bash.ts`.
- `agent/confinement.ts`, `agent/replay.ts`, `connectors/connectors.ts`.
- `templates/manifest.ts`, `release.ts`, `library.ts`.

**Shared and renderer**
- `shared/shortcuts.ts`, `shared/strings/en.ts`.
- The renderer's headers (`StartPanel.tsx`, `Conversation.tsx`, `Sidebar.tsx`).

**Tests and templates**
- `scripts/background-electron.ts`.
- `apps/desktop/templates/aspect/template.json`, `scripts/release.mjs`.

## Verification

- **Unit tests**:
  - the catalogue's compatibility (`release.test.ts`, `library.test.ts`);
  - `update.ts` with a fake updater;
  - `confinement.test.ts` on win32 (exe, sandbox off, Git Bash variables);
  - `git-bash.test.ts`;
  - `splitCommand` with Windows paths;
  - `replay` with a Windows `cwd`.
- **CI** is green on macOS and Windows: lint, typecheck, vitest, replayed e2e on the packaged app.
- **Signed Mac**: `codesign`, `spctl`, `stapler`, then the real agent and `agent-sandbox.e2e.ts` on the signed app, launched offscreen.
- **The rcs**: clean install, update rc.1 → rc.2 on Mac and on Windows, and your Windows try with Git for Windows.
- **The catalogue**: a 0.2.0 app sees Aspect 1.1.x. An older app (simulated in a test) takes Aspect 1.0.0.
