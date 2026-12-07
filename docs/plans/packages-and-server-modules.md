# Spaka v2: build plan for packages and server modules (Q490-Q535)

## Status (2026-11-29): the probe and slices 1 to 7 and 9 done, 8 set aside

| Slice | Done | Commits |
|---|---|---|
| 0. The probe: pnpm 12, Vite, wrangler and Node under permissions | ✅ | e762c96 (results in [`docs/spikes/packages.md`](../spikes/packages.md)); fix found along the way, the Pi shell's `node` under `/Users`: get-spaka/spaka#4 |
| 1. Spaka's pnpm and the project's `node_modules` | ✅ | 999d123 |
| 2. `add_package`, its rules and the Packages section | ✅ | 0cc63a3 |
| 3. Packages in the browser | ✅ | 7936aee; on Windows, Rolldown alone (Q557) ec86e33 |
| 4. The 37 templates move to packages | ✅ | aed0742; get-spaka/templates 6fa8752 (branch `template/packages`) |
| 5. Server modules in the preview | ✅ | 57c1276 |
| 6. Secrets | ✅ | 3ea6df4 |
| 7. The static, Node and Cloudflare exports | ✅ | 75fb817 |
| 8. Deploying to Cloudflare from Spaka | set aside (2026-11-29) | |
| 9. The surf school template | ✅ | get-spaka/templates#8 (611b02a); here, PR #32 |
| 10. Private registries and git repositories | | |
| 11. Checks with the real agents | | |

## Context

You found that a website could install no package and could not run its own server code, and you asked for a plan (Q490). The design is done: Q490 to Q535, in `docs/v2.0-decisions.md`, section "Packages and server modules". It is completed by three ADRs:
- [0013](../adr/0013-packages-installed-by-spakas-own-pnpm.md): packages;
- [0014](../adr/0014-server-modules-run-by-spakas-node.md): server modules;
- [0015](../adr/0015-the-cloudflare-builder-deploys-with-spakas-wrangler.md): deploying to Cloudflare.

The glossary gains Package, Server module and Secret; Builder and Published site are revised.

The order follows Q490: first the browser side (slices 1 to 4), which sets up installation, then the server (5 to 8), which reuses it. Then come the template that proves it all (9), the other package sources (10) and the end-to-end checks (11).

## What the research established (2026-11-27)

**pnpm 12**
- It is a native executable in Rust (`@pnpm/exe.<plateforme>`, about 55 MB). The npm package `pnpm` contains only a launcher, which downloads this binary if it is missing. Spaka therefore runs the binary itself, by its absolute path.
- The last version in JavaScript is pnpm 11.29.
- `.npmrc` now only serves for registries, tokens, TLS and proxies; all the other settings live in `pnpm-workspace.yaml` or in a global `config.yaml`.
- `--ignore-workspace` sets aside any `pnpm-workspace.yaml`. Nothing allows ignoring the project's `.npmrc`: Spaka deletes it itself.
- `minimumReleaseAge` is counted in minutes and applies to all dependencies. When the latest version is too young, pnpm takes the most recent one that is old enough, and `--config.minimum-release-age-strict=true` makes it strict.
- `trustPolicy=no-downgrade` refuses a version that has lost the provenance of the previous ones, and `blockExoticSubdeps` (on by default) blocks subdependencies that come from git or a URL.
- The isolated layout lays relative links that stay inside the project. `clone-or-copy` clones the files on macOS and copies them on Windows; a write in `node_modules` never touches the store.
- `--reporter=ndjson` gives the chosen version (`pnpm:root.added.version`).
- pnpm 12 runs `node --version` once from the PATH: it needs a PATH without the maker's Node managers.
- The probe checked it (2026-11-27, [the report](../spikes/packages.md)): the traps laid in the home folder and in the project changed nothing, but the token of a project `.npmrc` does go to the registry. It must therefore be deleted.

**Electron 45's Node (Node 24.22.2), measured**
- With `--permission` and reading and writing limited to the project, these are refused: the home folder, `child_process`, workers, `process.binding`, addons and an `import()` from elsewhere.
- Still open: the network, environment variables, and a symbolic link laid in the project that points elsewhere (a documented limit).
- `--allow-net` only arrives with Node 25.
- "Erasable" TypeScript passes without a flag. `enum` and constructor properties require `--experimental-transform-types`, and pass with it. Imports write `.ts`.

**Public signals**
- npm's search score is 1 for every package: it is no longer of use.
- The useful signals: downloads, the registry's dates (`time.created` for the package, `time[version]` for the version), Sigstore attestations (`dist.attestations`), deps.dev (vulnerabilities, license, repository, OpenSSF Scorecard) and OSV.

## Technical choices (with no new product decision)

**Spaka's folders** (`<userData>` is the app's data folder)
- `tools/pnpm-<version>/pnpm`, plus `tools/vite/` for Vite (and a folder of its own for wrangler), installed by this pnpm from a `package.json` and a lockfile shipped with the app.
  - Vite weighs 20 MB without its native programs (slice 3), and comes with the first package.
  - Wrangler does not start without workerd: with it, the whole weighs about 300 MB, downloaded on the first export for Cloudflare. sharp (17 MB) is not needed; how to leave it out is settled in slice 7.
- `pnpm/home`, `pnpm/config` (a Spaka `config.yaml`, without `auth.ini`), `pnpm/store`, `pnpm/cache`, `pnpm/state`, `pnpm/run` and an empty `npmrc`.
- `server-files/<project id>/`: the server modules' writable folder in the preview (Q528).
- The secrets, next to the accounts, encrypted by `safeStorage` (like `agent/auth.ts`).

**Calling pnpm**
- The environment is a cleaned copy: without `npm_config_*`, `pnpm_config_*`, `PNPM_HOME`, `PNPM_CONFIG_HOME`, `XDG_*`, `CI`, `COREPACK_*` or `NODE_OPTIONS`. Then `PNPM_HOME`, `PNPM_CONFIG_HOME` and `XDG_RUNTIME_DIR` point to Spaka's folders, and the PATH contains only the system's folders and Spaka's `node`.
- The command, as the probe ran it (the settings that `pnpm add` has no flag for go through `--config.<name>`):

  ```
  pnpm add <name> --save-exact --dir <project> --ignore-workspace
    --store-dir … --config.cache-dir=… --state-dir … --npmrc-auth-file <empty npmrc>
    --registry=https://registry.npmjs.org/ --config.strict-ssl=true
    --ignore-scripts --ignore-pnpmfile --config.pm-on-fail=ignore --config.runtime=false
    --config.minimum-release-age=10080 --config.minimum-release-age-strict=true
    --config.minimum-release-age-ignore-missing-time=false
    --config.trust-policy=no-downgrade --config.trust-lockfile=false
    --config.node-linker=isolated --config.virtual-store-type=project
    --config.package-import-method=clone-or-copy
    --config.update-notifier=false --reporter=ndjson   < /dev/null
  ```

- `pnpm install` takes the same flags. Without a terminal, a too-young version asked for by name is refused instead of being offered; without a version, pnpm takes the most recent one that is old enough.
- Before each installation, Spaka cleans `package.json`:
  - it removes `devEngines`, which still makes pnpm resolve a Node despite `runtime=false`;
  - it sets `"type": "module"`, without which Node reads each server module twice.

  The agent is told, as for the `.npmrc`.
- Spaka validates the name and the version first: `npm`, `node`, `yarn`, `bun` and `deno` have a special meaning for pnpm 12, as do the prefixes `jsr:`, `gh:`, `crate:`, `pypi:` and the others.

**The agent's tools**
- `add_package(name)`, `remove_package(name)` and `ask_secret(name, purpose, where_to_find)`, for Claude (`spaka-tools.ts`) and for the Pi harness (`pi/tools.ts`), like `find_images`.
- The gray-zone card and the secret's card are question cards (Q283), with a masked field for the secret.

**The preview's server process**
- One process per open website: `ELECTRON_RUN_AS_NODE=1 <Electron> --permission --allow-fs-read=<project> --allow-fs-write=<server-files> --experimental-transform-types <host>`.
- The host is a small Spaka module that loads `server/*.ts|js` and talks to the main process's runtime over a local channel (`load`, `action` and `route` requests, and JSON or `Response` replies).
- On macOS, the whole runs under `sandbox-exec`, in a profile drawn from the Pi harness's shell's (`agent/pi/shell.ts`). It writes only in `server-files/<id>/`, and runs nothing other than Electron.
  - It allows reading the metadata of the folders on the app's path, without which Electron dies at startup when the app is under `/Users` (a development checkout, or an app in `~/Applications`).
  - It gives Electron its real path, not a path that goes through a symbolic link.
- The host must be readable under `--permission`: `--allow-fs-read` allows it, or it is read outside the archive (`app.asar.unpacked`).
- It restarts when a file in `server/`, `package.json` or the lockfile changes.
- Its errors and its `console` arrive among the page's errors (`look_at_preview`, the end-of-turn checks).

**In the runtime**
- The `{% load nom … %}` tag waits for the process's reply, and rendering becomes asynchronous everywhere (`parseAndRender`).
  - The probe measured it: 3 to 6% slower, the same HTML, and 0.1 to 0.2 ms per `load` to a child process.
  - `runtime.fetch` is already asynchronous. About 13 direct calls to rendering follow, with 6 test files.
  - The notes and the datasources read move from the runtime instance to the render itself, since two renders can then interleave.
- `/_server/<name>` (action and route) goes through `collected.ts`'s trap field and per-visitor limit.
- The `data` API reuses `Datasources` and form validation.

## The slices

### 0. The probe

Goal: check, before building, what has only been read.
- Download pnpm 12 (the platform's binary, its sha256) and run the call above on a throwaway project. Read the effective configuration (`pnpm config list --json`), and see a strict installation without a TTY, a too-young version and a trapped `.npmrc`.
- Install Vite and wrangler with this pnpm. Run Vite (SSR build and build of a package for the browser) and `wrangler deploy --dry-run --outdir`, with Electron's Node. Try wrangler without its optional dependencies (without workerd).
- Run a server module that imports an installed package (the isolated links), under `--permission`, in the macOS sandbox.
- Measure what an asynchronous render costs for `{% load %}` in LiquidJS.
- A report in `docs/spikes/` if something changes the plan.

### 1. Spaka's pnpm and the project's `node_modules`

- `main/packages/pnpm.ts`: download on first request (version and sha256 in a file pinned in the app), cleaned environment, call, reading the ndjson.
- `node_modules` is excluded from exports, template archives and both agents' Glob and Grep. The history already excludes it ([history.ts:33](../../apps/desktop/src/main/history/history.ts)), and the preview already ignores it.
- Both agents' file tools refuse to write in `node_modules`.
- A project `.npmrc` is deleted before each installation, and the agent is told.
- Unit tests: the environment, the flags, parsing the ndjson, the exclusions.

Done on 2026-11-27:
- **`main/packages/pnpm.ts`**:
  - The download checks the sha512 integrity that the registry gives, rather than a sha256: `pnpm.json` pins it for six systems, with version 12.23.0.
  - The program is read from the `.tgz` by a small tar reader, then written to `tools/pnpm-<version>/` in one go. A single download serves all simultaneous calls.
  - The environment is cleaned, the settings all go through `--config.<name>` (they apply to `add`, `remove` and `install`), and the call is made without a terminal.
  - `packageSpec` accepts only a name from the npm registry, with an exact version or without a version.
  - `readReport` reads the ndjson: the packages added and removed, the warnings (including those in plain text) and the errors with their code.
- **`main/packages/project.ts`**, before each call:
  - the `.npmrc` is deleted, `devEngines` removed and `"type": "module"` set, and the agent receives a sentence for each change;
  - a `.ignore` lists `node_modules/`. Being a hidden file, it enters neither the history nor the exports.
- **Excluding `node_modules`**:
  - The exports (through `published`), the template archives, the adaptation and the Pi harness's Glob and Grep already excluded it.
  - Claude's Grep reads the `.ignore`. Its Glob reads it too once `CLAUDE_CODE_GLOB_NO_IGNORE=false` is set in the agent's environment.
  - A limit, seen with ripgrep on the binary's actual arguments: a pattern that designates the folder itself, such as `**/*`, still goes into it, because a ripgrep `--glob` takes precedence over the ignore files.
- **Writes** in `node_modules` are refused:
  - for Claude, by an `Edit(<project>/node_modules/**)` rule;
  - for the Pi harness, in its `Write`, `Edit` and `Append`.

  Reading stays allowed: a README or types help the agent.
- **Checked**: the unit tests, and `pnpm.real.test.ts` (`SPAKA_REAL_PNPM=1`). The latter downloads pnpm, adds it to a trapped project (a `.npmrc` with a token, a `pnpm-workspace.yaml`, a `.pnpmfile.cjs`, `devEngines`), then removes it, in 4.5 s.

### 2. `add_package`, its rules and the Packages section

- `main/packages/rules.ts` reads the signals: downloads (npm's downloads API), `time` and `dist.attestations` (the registry), whether there is an install script, deps.dev and OSV, the linked repository. It also compares the name to the most downloaded packages.
- The result is "accepted", "refused" (a vulnerability, or a required install script) or "to ask" (under 90 days, under 1,000 downloads a week, a name close to a known package, no repository).
- `add_package` and `remove_package` for both agents, and the card to the maker for the gray zone.
- A `package.json` changed by hand is installed, with the same rules.
- In the website's settings, a Packages section: name, version, license, source, side, weight served to visitors, and a Remove button.
- Vulnerabilities: when a website opens and before an export, the installed versions are compared with OSV. A vulnerability gives a card that offers the agent an update, and the export warns about it.
- Unit tests of the rules on recorded responses; e2e check of the card.

Decided along the way (Q536 to Q540, in `docs/v2.0-decisions.md`):
- What the agent writes itself in `package.json`'s dependencies is put back as installed, and the agent is sent back to `add_package`; what the maker writes by hand outside a turn is installed, the gray zone with a notice (Q536).
- The vulnerability at opening is a notice with an "Ask for the update" button (Q538).
- Only a package that compiles native code at installation is refused; the other scripts do not run, and the agent knows it (Q539).
- A refused line is removed from `package.json` before installing the rest, with a notice (Q540).

Done on 2026-11-27:
- **`main/packages/rules.ts`**:
  - The version: the most recent in the requested range (a version, a range or a tag), otherwise no more recent than `latest`, neither a pre-release nor deprecated, published at least 7 days ago.
  - That version's signals: the registry's full document (the abbreviated one has no `time`), downloads, OSV, and deps.dev for the license and the repository, which deps.dev checks through provenance. deps.dev is optional; the registry, downloads and OSV out of reach make the agent get the answer to try again.
  - The verdict follows Q500 and Q539. `node-gyp-build` counts among the compilers: its script compiles when no prepared binary fits.
- **`main/packages/osv.ts`**: a package's vulnerabilities, read once with all the versions they affect (OSV's ranges), hence the version that fixes them; and the batch of installed versions (`querybatch`, then each vulnerability read once).
- **`main/packages/names.ts`**: a name one letter away (added, removed, changed, two neighbors swapped) from one of the 15,913 most downloaded packages (`well-known.json`, drawn from npm-high-impact 1.13.0, MIT), from 5 characters on, or the same name without its hyphens, dots or scope. None of the 100 common web libraries tried is taken for a typosquat.
- **`main/packages/lockfile.ts`** reads `pnpm-lock.yaml`: the project's packages with their range, and each installed package with the project's packages that bring it in. `node_modules/.pnpm/lock.yaml` says whether `node_modules` is up to date (a folder copied without it is reinstalled).
- **`main/packages/packages.ts`**: `add`, `remove`, putting things back after the agent, syncing a `package.json` changed by hand, the settings' list and the vulnerabilities. One installation at a time per project. A website without packages never runs pnpm or downloads anything.
- **The agents**: `add_package` and `remove_package` in `spaka-tools.ts`, for Claude and for the Pi harness, refused in plan mode. The card is a Spaka question card (`agent.askQuestions`, which shares the wait of the pages card), with no recommended choice; the replayed agent runs these two tools for real.
- **The interface**: the Packages section of the website's settings (name, version, license, source, side, Remove with confirmation), the notices after a change by hand, the notice of a vulnerability with its button, a notice said only once, and the export's warnings.
- **Checked**:
  - 27 unit tests, on recorded responses (nanoid, lodash, sqlite3, core-js) and a real lockfile (Vite and wrangler), including the one for the end-of-tool checks;
  - `rules.real.test.ts` (`SPAKA_REAL_PACKAGES=1`) against the real services, in 2 s;
  - `e2e/packages.e2e.ts`: the card, refused then accepted, the section, the vulnerability on reopening and its button, Remove, with a pnpm that installs nothing (not on Windows for the installation, where pnpm is a program).
- **Left to slice 3**: the weight served to visitors (the section shows it as soon as it is known), and the description of `add_package` and the site-scripts skill that say how to import a package. The modules in `scripts/` cannot import it in the browser yet.
- **A limit**: updating one of the project's packages does not update a dependency already resolved in the lockfile. The notice of a vulnerability brought in by another package asks for the update of that one, but the agent may have to remove it and add it again.

### 3. Packages in the browser

- For each package imported by `scripts/*.js` (read from the imports), Vite makes an ES module served at `/_spaka/packages/<name>@<version>.js`, with its license notice, cached per version.
- Vite's entry also re-exports the default export (`export *` leaves it out). Spaka adds the license notice at the top of the module itself: Vite's `build.license` only lists the licenses in `.vite/license.md`.
- The page receives an import map, in the preview (`preview/server.ts`) as in the three exports.
- `scripts/libraries.json` and `scripts/lib/` are no longer read (`runtime/scripts.ts`, `head.ts`). `template:check` refuses them.
- The site-scripts skill is rewritten: packages instead of libraries, and imports instead of globals (`import { animate } from "motion"`).
- Check: a website that adds embla-carousel, in the preview and in a static export served offline.

Decided along the way (technical choices, with no new question):
- **Rolldown as WebAssembly.** The published app is signed with macOS's hardened runtime, which refuses to load a native library signed by someone else: rolldown's native binding, downloaded by pnpm, would not load. Rather than removing this protection (`disable-library-validation`), Vite is installed without its optional packages, with `@rolldown/binding-wasm32-wasi`, and the build host runs under Node's permissions, which refuse all native code. Measured: two to six times slower than native, but under a second (three.js in 0.3 to 0.5 s, Motion in 0.2 to 0.4 s), and cached. The same path holds on every system and in development.
- **The address** is `/assets/packages/<name>@<version>[/<path>].js` rather than `/_spaka/packages/`: `/_spaka/` is the published websites' management route, where Cloudflare's Worker goes first.
- **Vite's entry is the imported name itself**, resolved as a browser resolves it, with `preserveEntrySignatures: "strict"`: the module exports what the package exports, its default export included, with no entry file to write. A CommonJS package has only its default export.
- **`scripts/libraries.json` and `scripts/lib/` are still read until slice 4**, and `template:check` does not refuse them yet: the 37 templates use them, and the CI's template check would fail. The skill and the instructions now speak only of packages; a website that still has them keeps them.

Done on 2026-11-27:
- **`main/packages/vite.ts`**: Spaka's pnpm installs Vite 8.3.8 in `tools/vite/` from `vite/package.json` and `vite/pnpm-lock.yaml` (made with Spaka's flags, so with no version under 7 days old), with a frozen lockfile and without optional packages (`pnpmFlags(…, { tools: true })`). The installation is done in place, because on Windows pnpm's junctions keep absolute paths that a moved folder would break; a mark written after pnpm (`installed.txt`, the lockfile's hash) says it went all the way through, and an interrupted installation is redone. The copy of the lockfile that pnpm keeps in `node_modules` cannot be used: it omits the optional packages left out. A single installation serves all calls.
- **`main/packages/build-host.mjs`**, run by Spaka's Node with `--permission --allow-fs-read=* --allow-wasi --allow-worker`: it reads, but writes nothing, runs no program and loads no native code. It receives the list of modules on stdin and returns their code on stdout, and a rolldown error on one line, without the project's folder.
- **`main/packages/modules.ts`**: one module per imported name or path, made in batches (a single host for all those missing).
  - The rest of the import map is left external to it, except a package of which it brings in another version: `three/addons/…` imports the page's `three`.
  - At the top, one notice per bundled package (found from the files rolldown read): name, version, license, and the text of the license file when the package ships one (embla-carousel and ogl do not).
  - Kept in `package-modules/` for all websites, under a hash of what it is made of: the imported name, the version of the package and of everything it brings in (the lockfile), what it leaves external, and the tools of this version of Spaka. An error is never kept.
- **`runtime/scripts.ts`**: `packageImports` reads the imports of `scripts/**/*.js` (except `scripts/lib/`) and the version installed in `node_modules`, hence the import map's entries (`SiteAssets.packages`). A package imported but not installed, or a name that is not one, is a note. The import map goes in the head before the startup script, in the preview as once exported, and in `site.json`.
- **The preview** serves the modules at their address, makes the first one requested along with all those missing, and a module that Spaka could not make throws an error that the preview reads in the console. It no longer serves `node_modules`, `package.json` or the lockfile, like an export. The page reloads when the import map changes. A website's modules are made ahead of time after each installation, and Vite is installed with the first package.
- **The exports** receive the app's modules (`BuildOptions.packageModules`), write them in `assets/packages/`, and warn about a missing module. `package.json`, the lockfile and `node_modules` never go into them.
- **The agent**: a note as soon as a script it writes imports a package that is not installed; the description of `add_package` says how to import it; the site-scripts skill and the instructions speak of packages and imports.
- **The settings**: the weight served to visitors, compressed, for each package whose modules are made.
- **Checked**:
  - the unit tests: the imports and the import map, the modules made with the repository's Vite (the notice, the default export, the path that shares its package, CommonJS, the cache, the errors), the preview's route, the exports, the note to the agent;
  - `e2e/browser-packages.e2e.ts` (it replaces `libraries.e2e.ts`, and needs the network): the skill's five packages written in `package.json`, installed by the real pnpm under the rules, made by the real Vite under Node's permissions, each at work in visitor mode without errors, the skill's example module included; then the static export, served with every other address refused, where they work the same. In 10 s, downloads included.
- **Limits**: a package's stylesheet is not imported (the agent copies what is needed into `styles/`, the skill says so); a package's module contains all of it, whatever is imported from it.

Taken up again on 2026-11-28 (Q557): on Windows, no package had a module. Vite gave Rolldown as WebAssembly `D:/…` paths, which it takes for relative and never reads ("Cannot resolve entry module"), and the native Rolldown, which reads them, is blocked by Smart App Control (rolldown/rolldown#10801).
- **`build-host.mjs`** calls Rolldown itself, without Vite: `platform: "browser"`, the conditions and fields that Vite takes for a browser in production, `process.env.NODE_ENV` replaced, `es2022`, minified, legal comments kept, and a package's stylesheet left out by a plugin.
- **`wasi-drives.mjs`**, loaded before it in each of its threads (`--import`): on Windows, each drive is opened in the WASI as `/c`, `/d`…, and a link's target is returned in that form: that of a junction (an absolute Windows path) as well as that of a relative symbolic link, which Spaka's pnpm 12 makes when Windows allows it (with `\`); elsewhere it does nothing. The translation applies only to Rolldown as WebAssembly: the unit tests take the repository's native Rolldown, which reads Windows paths.
- **`main/packages/rolldown.ts`** (which replaces `vite.ts`): Spaka's pnpm installs Rolldown 1.2.19 and its WebAssembly build in `tools/rolldown/`, from `rolldown/package.json` and `rolldown/pnpm-lock.yaml` (the same rolldown packages as before, without Vite or its dependencies).
- **Checked**: the unit tests (the message for a non-exported path now comes from Rolldown), and `e2e/browser-packages.e2e.ts` on macOS and Windows; this test now stops at the page's errors and shows them.

### 4. The 37 templates move to packages

- Carried over from slice 3: `scripts/libraries.json` and `scripts/lib/` are no longer read (`runtime/scripts.ts`, `head.ts`, `START_JS`), and `template:check` refuses them.
- **The template shown large shows its pictures, rather than the running website (Q541, Q544)**: the full-length picture of each page, the desktop one, with a Desktop / Phone choice for the phone one, and the list of pages as before. The cards keep their cover and their hover. A template's view (`templates/viewer.ts`) and its `WebContentsView` go away: a template has no `node_modules`, and its packages are only installed once a website is made from it.
- **The pages' pictures go into the template's .zip (Q545)**, downloaded when the template is shown large.
- **`template:check` accepts any npm package under Spaka's rules (Q542, Q546)**: no vulnerability, no native compilation, no gray zone; an exact version, an open license, never GSAP; a lockfile and no `node_modules`. The imports are names listed in `package.json` or relative paths, never an address. The check needs the network.
- **Templates with packages declare `"app": "0.2.0"` (Q543)**, and the app stays at 0.2.0: no Spaka app has been published yet.
- A website made from a template installs its packages before the agent looks at it.

- In get-spaka/templates: each template replaces `libraries.json` with packages (Motion, Lenis, Splitting, Embla, OGL) and its modules with imports, with its lockfile.
- `FORMAT.md` is updated.
- `template:shoot` and `templates-again.e2e.ts` check that nothing moves (the pictures should not change).
- A release of the templates, published with an app that knows packages.

Decided along the way (Q541 to Q546 in `docs/v2.0-decisions.md`, and technical choices with no new question):
- **`scripts/lib/` becomes a folder like any other**, files of the website that its modules import by a relative path: no template used it. A website that still has `scripts/libraries.json` receives a note that tells the agent how to move to packages; nothing is loaded from it.
- **`pnpm template:install <folder>`** installs a template's packages with Spaka's pnpm and settings, and writes the lockfile it ships. Its `node_modules` only serves the author: `.gitignore` leaves it out, as does the `.ignore` that pnpm writes.
- **The online check** is in `templates/check-packages.ts`, called by `template:check` and by the release; `checkTemplate` stays offline (exact versions, the lockfile, the imports) for the tests. Each version is judged only once per pass, and `template:check` takes several folders at once: the 37 templates share five packages, and npm's download counts answer 429 beyond a few questions per minute. A 429 answer is asked again after the wait it requests, twice at most, for the app too. `template:release --offline` skips this check, for Spaka's checks only (`templates-download.e2e.ts`), never for a published release.
- **A template's packages are installed before the website opens**, the start screen staying on its sending in progress: its pages load with them, with no import error on the first load, and the agent finds them.
- **Reading imports only takes `import` and `export` statements**: Saucer's `"lunch-from"` passed for an import.
- **The migration**: the `Motion` members used, imported by their name (`import { animate, inView } from "motion";`), under another name where the module already has its own (Covered's `animate` becomes `motionAnimate`); Lenis, Splitting and Embla by their default export; OGL by `"ogl"` instead of its jsDelivr address. The guards on globals go away (Chalk, Earshot, Taper, Transfer). Each template goes up one minor version.

Done on 2026-11-27:
- **`runtime/scripts.ts`**: `moduleSpecifiers` reads the imports of `import` and `export` statements (and `import()`), `specifierPackage` draws the package and its path from them. Without a module, no tag; otherwise the import map, then the startup script, which no longer loads a library.
- **`templates/check.ts`**: the packages section. `package.json` has only `name`, `private`, `type` and `dependencies`, in exact versions, without GSAP; the lockfile, in format 9, matches `package.json` (`lockfileOf`); the modules import only what it lists, and never an address; a template with packages declares `"app": "0.2.0"`.
- **`templates/check-packages.ts`**: each package judged as `add_package` judges it (`readSignals`, `judge`), a question to the maker becoming an error; an open license, alone or among the choices of an SPDX expression; then OSV for what the lockfile brings in, naming the package that brings it in.
- **`pnpm template:install <folder>`** and **`template:check`** on several folders (`templates/cli.ts`); the release (`release.ts`, `scripts/release.mjs` in get-spaka/templates) checks online and puts `pictures/pages/` in the .zip.
- **The start screen**: `templates/large.ts` gives the pages shown and the picture of each (`templates:pages`, `templates:page-picture`), `StartPanel.tsx` shows them with the Desktop / Phone choice; `templates/viewer.ts` and its channels go away.
- **In get-spaka/templates** (branch `template/packages`, 6fa8752): 36 templates move to packages (Ruled has no script), same versions as before (motion 14.9.0, lenis 1.3.27, splitting 1.1.0, embla-carousel 8.6.0, ogl 1.0.11); `FORMAT.md`, the README, `.gitignore`.
- **Checked**:
  - `pnpm template:check apps/desktop/templates/*/ --finished`: 37 templates, no error, no warning, the packages checked online in 17 s; on a copy with `lodash 4.17.20` and `left-pad 1.3.0`, lodash's four vulnerabilities and left-pad's abandonment;
  - a dry-run release with the redone `release.mjs`: the 37 in 24 s, .zip files up to 21 MB;
  - `templates-again.e2e.ts`: the 37 copied pass the after-change check, with their packages installed;
  - `template:shoot` of Ember (four packages, OGL included) and of Overhead (Embla): the 14 pictures of Overhead's pages identical to the pixel; Ember's differ only by the scroll-linked parallax (up to 4% of the pixels) and a form label on two lines instead of three. The pictures in place are kept;
  - `start.e2e.ts`, `templates-download.e2e.ts`, `scripts.e2e.ts`, `browser-packages.e2e.ts`;
  - the unit tests: the online check on written responses, the 429 asked again, the rules of `package.json`, of the lockfile and of the imports, the pages' pictures in the .zip, a release stopped by a refused package, the pages shown large.
- **Not yet**: the templates' release (v17), which waits for an app that knows packages.

### 5. Server modules in the preview

- The server process (technical choices above), with the `{% load %}` tag, `/_server/<name>` for `action` and `route`, and `export const cache`.
- The `data` API, SQL on the website's database (`node:sqlite` in the preview), and the migrations in `server/migrations/`, applied in order and recorded in a Spaka table.
- The writable folder outside the project.
- A new skill, `server-modules`, with the TypeScript rule, the three functions, secrets, SQL and the cache. A word in both agents' instructions.
- E2e check: a `load` that calls an API, an `action` with its trap field, a `route`, a migration, and an error that reaches the agent.

Decided along the way (technical choices, with no new question):
- **The host is bundled with the two published servers** (`scripts/bundle-hosts.mjs` → `out/hosts/modules.mjs`, shipped in the app's resources): it is readable under `--permission` and in the sandbox without being written anywhere, and it reuses the runtime's code (`moduleHost`, the migrations), which the Node export will take up.
- **The channel is Node's IPC** (`stdio: "ipc"`), which works under `--permission`; `console` is sent back over this channel, and a module's standard output is read there too.
- **The preview's database** is `<userData>/server-db/<id>/data.sqlite`, next to the writable folder `server-files/<id>/`. It has the `records` table, empty: in the preview, what visitors send stays test records, which the `data` API reads and SQL does not see. The skill says so.
- **The process only starts at the first `load`, `action` or `route`** that names an existing module: a website without `server/` never runs one.
- **A `load` error is a note of the page** (`load weather: … (server/weather.ts:12)`), like a tag that fails; an `action` or `route` error, what the modules print and a migration that fails are page errors in `look_at_preview` (`server/book: …`, `server console: …`). A migration that fails is repeated at each look until it changes.
- **A call that lasts more than 30 s** stops the process (an infinite loop would block it entirely), which restarts on the next one.
- **The preview does not limit the maker**: it passes no visitor address, as for `/_data/`, and the per-visitor limit only applies once published.
- **The system's Node 26 no longer has `--experimental-transform-types`**: the tests take the repository's Electron (Node 24), like the app.

Done on 2026-11-28:
- **`runtime/server.ts`**: the modules' types, `moduleHost` (the lazy import, redone after a failure; the cache by arguments, 500 entries at most; the data made plain, a date as ISO text), `durationMs` and `VisitorLimiter`.
- **`runtime/runtime.ts`**: rendering becomes asynchronous, each render with its state (file, notes, datasources read) and its Liquid instance (0.02 ms); the `{% load nom arg: valeur %}` tag; `/_server/<name>` (the action through htmx, with the trap field and the per-visitor limit, its `answer` fragment; the route otherwise); the `data` API (`list`, and `add` validated like a form). Everything that rendered in the app, the builder and the tests now waits for the render.
- **`runtime/hosts/modules.ts`** (the modules of `server/`, the migrations of `server/migrations/` in the `spaka_migrations` table, one per transaction, stopped at the first that fails; SQL on `node:sqlite`) and **`hosts/modules-main.ts`**, the host, with **`modules-protocol.ts`** for the messages.
- **`preview/server-process.ts`**: one process per website, run by `sandbox-exec` on macOS with a profile drawn from the Pi shell's (`confinedProfile` in `agent/pi/shell.ts`: reading the project, the host and the app's bundle, writing in the website's two folders, no other program), under `--permission` everywhere; the environment holds only the website's secrets (empty until slice 6); restarted when `server/`, `package.json` or the lockfile change.
- **The agent**: the `server-modules` skill (the three functions, the context, the tag, the form, the database and its migrations, the TypeScript rule, packages, what a module cannot do); the instructions and the htmx-patterns skill speak of it.
- **Checked**:
  - the unit tests: 8 for the tag, the cache, `/_server/` and the `data` API; 4 for the real process (TypeScript, migrations, permissions and sandbox, located errors, `console`, restart after a blocked module);
  - `e2e/server-modules.e2e.ts`: a `load` that calls a local API, cached; a booking by `action` until "full", the robot ignored; a calendar by `route`; the error of writing in the project and the `console.log` in the agent's look; a migration that fails; a changed module rerun.

### 6. Secrets

- One store per website, encrypted by `safeStorage`, and a Secrets section in the website's settings.
- `ask_secret`: a card with a masked field. The agent only learns "provided" or "refused".
- The server process receives the website's secrets, and nothing else, in its environment. A missing secret gives a clear error.
- Check: the value never appears in the conversation, the files, the logs or the history.

Decided along the way (Q558 and Q559, on visual proposals, and technical choices with no new question):
- **The Secrets section never shows a value again** (Q558): a secret is replaced or removed; those that the modules read without a value are "Missing", with their field in place. Spaka finds them by reading `server/` (`env.NOM`, `env["NOM"]`, and the names drawn from `env` by destructuring).
- **`ask_secret`'s card is a question card with a masked field** (Q559). The value goes through its own channel (`secrets:provide`); the conversation keeps only "given". Words typed in the message box while it waits stay there: they could be the key.
- **A secret read without a value throws a clear error** in the module (a `Proxy` on `env`), which reaches the agent with the page's notes.
- **The server process restarts** when a secret changes, with the new values.
- **`ask_secret` is refused in plan mode**, like `add_package`. A secret already given is not asked for again: the agent learns that it exists.

Done on 2026-11-28:
- **`main/secrets/site-secrets.ts`**: a `site-secrets.bin` file encrypted by the vault (`safeStorage`, or the checks' fake vault), per website: value, what it is for, where to find it, date; and the secrets read by the modules.
- **The agent**: `ask_secret(name, purpose, where_to_find)` for Claude and the Pi harness; Spaka's card (`agent.askSecret`); the answer says "given" or "not given", never the value; the `server-modules` skill has a Secrets section.
- **The interface**: `SecretCard.tsx` and the Secrets section of `SiteSettings.tsx`.
- **Checked**: the unit tests (the store, the secrets read by the modules, the card in the conversation, the error of a missing secret in the real process); `e2e/secrets.e2e.ts` on a replayed recording (`fixtures/secrets-recording.ts`) whose `ask_secret` runs for real: the error before, the card, the words kept in the box, "given" for the agent, the module that reads the key; the refusal; the section (missing given in place, replaced, removed); and the value absent from all of Spaka's data folder and the project (except `site-secrets.bin`), as from the conversation shown.

### 7. The static, Node and Cloudflare exports

- **Static**: each `load` runs at export (through the server process). `action` and `route` are refused, with the export's message.
- **Node**: Spaka's Rolldown (`platform: "node"`, as for the browser since Q557, rather than Vite's SSR build) bundles `server/` and its packages next to `server.mjs`. The server applies the migrations at startup, and the writable folder lives next to `data.sqlite`. The export warns about a package that does not bundle.
- **Cloudflare**: wrangler bundles the Worker at export, with the D1 migrations from `server/migrations/`, the secrets in `.env` for `wrangler secret`, and the warning about the missing writable folder.
  - Wrangler runs with a preload that sets `process.defaultApp = true`: without it, yargs takes Electron run as Node for a packaged app and reads the script's path as a command.
  - `WRANGLER_SEND_METRICS=false`, and `XDG_CONFIG_HOME` in Spaka's wrangler folder, where its logs go.
- Check: the three exports of slice 5's website, Node run and Cloudflare with `wrangler dev`.

Decided along the way (technical choices, with no new question):
- **Spaka's Rolldown bundles `server/` for Node as for Cloudflare**, in slice 3's build host (a "server" mode, still under Node's permissions, as WebAssembly). It outputs `modules.mjs`, which imports each module on its first call, and their chunks in `server/`, packages included. For Cloudflare it resolves packages as workerd does (`workerd`, `worker`, `browser`), leaves Node's modules to the Worker's Node.js compatibility, and wrangler wraps it all at deployment.
- **Rolldown starts from the project's real path**: the bundled code names each file `server/book.ts`, and nothing of the machine's folders.
- **A bundling that fails stops the export**, with Rolldown's reason (a package with native code, a missing file): a website published without its modules would break silently. Its warnings arrive with the export's.
- **Static**: the `load`s run through the preview's server process, with its data. A module that has an `action` or a `route` does not block the export: the export says it has no server there (Q503), as it says of a form without a service. `server/` is never copied into the published files.
- **`site.json` gains `server`**: the modules' names, the secrets' names, and the migrations. The Node server applies the migrations at startup; the Worker receives those from `server/migrations/` after `0001_records.sql` (`0002_places.sql`…), which `wrangler d1 migrations apply` applies once each.
- **The secrets in `.env`**: those Spaka keeps replace those of a previous export; those the modules read without a value are in it as comments, to be given there. For Cloudflare, they are also in `.dev.vars` (for `wrangler dev`) and in `secrets.required`. An empty secret counts as absent.
- **The files folder**: `data/files` on Node (next to `data.sqlite`, in the `/data` volume with Docker). For Cloudflare, the export warns when a module takes `files`.
- **A `load` cut off by a restart of the preview's process** (a changed module, a secret given) is redone once on the new process; an `action` or a `route` never, it may have written.
- **Postponed to slice 8**: wrangler's preload and its variables, which only serve to run Spaka's wrangler; and the singular word "table" in the database step of the Publish guide, which changes with deploying from Spaka (visual proposal).

Done on 2026-11-28:
- **The runtime**: `hosts/node.ts` (the migrations at startup, `data/files`, the secrets read from the environment) and `hosts/worker.ts` (SQL on D1, the secrets from the bindings) run `modules.mjs`; `secretsEnv` and `modulesAmong` are shared with the preview.
- **The builders**: `BuildOptions.server` (the preview's process, the bundling, the secrets); `writeServerModules` and the `.env` lines in `shared.ts`; the Node and Cloudflare guides speak of them; the `server-modules` skill has a "Once published" section.
- **The app**: `PackageModules.server` and the server mode of `build-host.mjs`; `export:run` passes them the preview's process, the bundling and the secrets.
- **Checked**: the unit tests (the published runtime on Node and on a fake D1; the real bundling for Node, executed, and for a Worker; the three builders, `.env` stable from one export to the next; a `load` that survives a restart); `e2e/server-exports.e2e.ts`: the static export with the `load`'s answer in the page and the `action`'s warning; the Node server run (migrations, secret from `.env`, booking, calendar, `data/files`); the Worker under `wrangler dev` on a local D1; and `servers`, `export`, `server-modules`, `secrets` still green.

### 8. Deploying to Cloudflare from Spaka

- The Cloudflare account connects through the browser, like `wrangler login`, with Spaka's own wrangler folder.
- Publishing to Cloudflare: creating the D1, migrations, sending the secrets, deployment. The address wrangler gives becomes the published site's.
- The publish dialog (Q392) offers deployment and keeps the export to a folder for each builder.
- Check: a real deployment on your account, then a second deployment of the same website.

### 9. The surf school template

- With the making-templates skill: a brief that you approve first. Then Open-Meteo's swell and wind as a cached `load`, booking a lesson as an `action` with places limited in SQL, the lessons' calendar as `.ics` through a `route` (package ical-generator), and a browser-side package if the design calls for it.
- Its guide (`TEMPLATE.md`) says what the template does on the server side; it needs no secret.
- **Done (2026-11-29).** Swash, brief approved ([`docs/template-briefs/swash.md`](../template-briefs/swash.md)):
  - Fogline Surf School at Linda Mar, Pacifica, in a split screen; the swell line (`swell.js`) follows the day's height and period.
  - Four modules:
    - `conditions`: a `load` cached 30 min, which calls Open-Meteo's marine and forecast APIs;
    - `schedule`: a `load`, the week minus the places taken in SQL;
    - `book`: an `action`, which takes the places in a query that cannot overbook, then adds the booking to `bookings`;
    - `calendar`: a `route` with `ical-generator`, in the beach's time zone.
  - Q562: Open-Meteo's free API is non-commercial. The `OPEN_METEO_KEY` key stays optional, and the CC BY credit is shown next to the data.
  - `template:check` renders the pages with each `load` silent and checks `server/` (imports, files, `"app": "0.2.0"`); `server` is part of a template.
  - Measuring the looks no longer takes a link to `/_server/…` for a missing page.
  - Tried for real: Open-Meteo, a booking refused beyond the places, an `.ics` at 16:30 UTC for 8:30 in Pacifica. The browser package is Motion, for the levels' scale.

### 10. Private registries and git repositories

- A private registry or a scope (`@acme/*`), with its token in Accounts, given to pnpm through Spaka's `npmrc`.
- A git repository, at a fixed commit.
- These packages escape the public registry's rules and are marked as such in the Packages section.

### 11. Checks with the real agents

- Claude and the Pi harness (GPT-6.2 Sol, Gemini on Vertex): add a browser-side package, write a server module that calls an open API, ask for a secret, export.
- On Windows, your try: pnpm, the server process under `--permission` alone, the deployment.

## To check, or risks

- **Wrangler's weight**: about 300 MB on the first export for Cloudflare, workerd included (slice 0).
- **Signing** on macOS: a binary downloaded by the app is not quarantined, but this must be checked in a packaged app.
- **The store and the project on two different volumes**: pnpm copies instead of cloning (more disk).
- **The network open** to server modules, and the environment that may contain secrets (ADR 0014).
- **The modules' SQL can modify `records`** (Q518): Spaka's checks must tolerate a table changed without their knowing.
