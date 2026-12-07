# Changesets and Conventional Commits in get-spaka/spaka and get-spaka/templates

## Status (2026-12-05): Done (#146, templates#25, then the submodule)

| Slice | Done | Commits |
|---|---|---|
| 1. Conventional Commits in spaka: `commitlint.config.mjs`, Lefthook's commit-msg hook (also installed in existing clones by `scripts/hooks.mjs`), the PR title check (`pr-title.yml`), the PR template and AGENTS.md (Q756) | ✅ #146 (`17a296d`) | `eda14b3` |
| 2. Changesets for the app: `.changeset/` (config, CHANGELOG generator with the PR number, README), `pnpm changeset`, the release notes put together from the "Notes:" paragraphs (`scripts/release-notes.ts`), the CI's "Changeset" check (`scripts/changeset-check.ts`), the "chore: release" PR (`version.yml`) (Q757) | ✅ #146 | `b0aae6e`, `c1ca434` |
| 3. The checks of Spaka's templates accept Changesets: a changeset instead of a new version in the PR, the `### … Changes` headings in a CHANGELOG.md, `name` and `version` in package.json (the version equal to template.json's), removed from the package.json copied into a site; the making-templates skill (Q758) | ✅ #146 | `51268f9`, `d98e490`, `52127bc`, `4acf8f5` |
| 4. get-spaka/templates: root `package.json` and pnpm workspace (`sharedWorkspaceLockfile: false`), one `package.json` `@spaka-templates/<id>` per template with its version, `.changeset/`, syncing the versions to template.json, the "chore: release templates" PR, commitlint and the title check, `scripts/publish.mjs` redone, FORMAT.md and README.md | ✅ templates#25 (`3b87bb3`) | `d541a88`, `6c81b61`, `87c3786`, `d697ebf` |
| 5. spaka's submodule on this version of get-spaka/templates | ✅ this commit | |

Left for Matt, the organization's administrator: allow GitHub Actions to create pull requests in get-spaka's settings (Settings, Actions, General, "Allow GitHub Actions to create and approve pull requests"), then in those of both repositories; the organization refuses it today, and changesets/action cannot open the "chore: release" PR without it. The title of squash merges is set to "Pull request title" in both repositories (2026-12-05).

## Context

Matt wants changelogs that are simpler to produce in both repositories, and to adopt Conventional Commits. His choices (2026-12-05):

- Templates: real Changesets, one `package.json` per template whose version is authoritative, copied into template.json.
- Spaka: a technical CHANGELOG and product-oriented release notes, for the site's public changelog; these notes are written in each changeset ("Notes:").
- Conventional Commits: the PR title checked by CI, and a commit-msg hook with commitlint in both repositories.
- Versions: a "Version" PR opened and kept up to date by changesets/action; for spaka, Matt then pushes the tag; for the templates, the merge publishes as it does today.

The reasons and the options set aside are in [ADR 0024](../adr/0024-versions-and-changelogs-are-made-by-changesets.md).

## How it is done

### Spaka

- Only one package is versioned, `@spaka/desktop`; `@spaka/site`, `@spaka/builder` and `@spaka/runtime` are ignored (`ignore`), the last two being shipped in the app: a PR that changes them requires a changeset for `@spaka/desktop`. `privatePackages: { version: true, tag: false }`: the app is private, Changesets would not version it otherwise, and the tag stays Matt's.
- The generator `.changeset/changelog.mjs` writes the changeset's Conventional Commits line, without a hash, followed by the PR read from the squash commit's title ("… (#145)"), and leaves out the "Notes:" paragraph. `format: false`: Changesets would otherwise run Biome on CHANGELOG.md, which Biome cannot format.
- `pnpm release:version` runs `scripts/release-notes.ts` before `changeset version`, which deletes the changesets: it reads `changeset status --output`, takes the notes from the app's changesets and writes `docs/releases/X.Y.Z.md`. In pre-release mode, nothing: the changesets stay there from one pre-release to the next.
- `scripts/changeset-check.ts` reads the PR's files from GitHub's API, like the "What changed" job: a file of the app (its code, its scripts, its skills, its build files, its package.json, the `src/` of builder and runtime; not its tests) requires an added changeset that names `@spaka/desktop`, or an empty one. The `changeset-release/main` PR does not require one.
- A PR opened with GitHub's token starts no workflow: `version.yml` therefore requests `ci.yml` on `changeset-release/main`, like `ci-box.yml`.

### Templates

- The repository's root becomes a pnpm workspace in which each folder is a package; `pnpm install --filter spaka-templates` installs only Changesets, without the templates' dependencies, and `sharedWorkspaceLockfile: false` keeps one `pnpm-lock.yaml` per template. Spaka's pnpm installs a template with `--ignore-workspace`: nothing changes for `pnpm template:install`.
- After `changeset version`, `scripts/sync-versions.mjs` copies the version of each `package.json` into its `template.json`.
- The CHANGELOG generator writes Q561's lines; Changesets adds `### Patch Changes` (or Minor, Major) above the lines, which `changelogProblems` now accepts. An existing CHANGELOG.md keeps its title and its introduction: Changesets inserts above the first `## `.
- Adding `name` and `version` to the 44 `package.json` files changes no template: the PR check leaves out a `package.json` that changes only by `name`, `version` and `private` (`releaseFieldsAlone`), otherwise the templates' PR would have required a new version of each.
