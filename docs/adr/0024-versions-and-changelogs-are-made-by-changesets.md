---
status: accepted (2026-12-05, Q756, Q757, Q758)
---

# Versions and changelogs are made by Changesets, from changes written as Conventional Commits

Until now, a version was written by hand. The app's 0.2.0 was set in `apps/desktop/package.json`, and its notes, `docs/releases/0.2.0.md`, were written once, from memory and the decisions. Each template's version is bumped in `template.json` by the pull request that changes it, with an entry in its CHANGELOG.md in Q561's lines. Nothing gathers what changed in the app between two tags. Matt wants changelogs made with less hand work, in both repositories. The app also needs two texts per release, which a commit log cannot give: a technical one for whoever reads the code, and release notes for the site's public changelog, in Spaka's voice.

**Changesets.** Each pull request adds a changeset, a small Markdown file in `.changeset/`. It names the packages the change releases, with a bump (patch, minor, major), and describes the change. A pull request "chore: release", kept up to date by changesets/action at each push to main, turns the changesets into versions and CHANGELOG.md entries. Merging it is the release decision. In get-spaka/spaka the one package released is `@spaka/desktop`; in get-spaka/templates, every template becomes a private package of a pnpm workspace, `@spaka-templates/<id>`, whose `package.json` holds the version that `template.json` repeats for the app.

**Conventional Commits.** A changeset's first paragraph, each pull request's title and each commit are written `type(scope): what to change`, a verb in the imperative first (`fix(preview): wait for the server process`, Q759). CI checks the title, which a squash merge makes main's commit; a commit-msg hook checks each commit. In the app's changesets, a paragraph `Notes: …` carries the maker's side of a change, and the version step assembles those paragraphs into `docs/releases/X.Y.Z.md`.

## Consequences

- A pull request that changes the app or a template carries a changeset; CI says so when it is missing. A change no release brings takes an empty one.
- Versions and CHANGELOG.md files are no longer edited by hand. Two pull requests on one template no longer have to agree on its next version: the release PR combines their bumps.
- The release notes are drafted by the people who make each change, when they make it, and read over once before the tag. The tag stays Matt's step: a release builds, signs and publishes the app.
- The template's checks in Spaka accept a changeset in place of a new version, Changesets' headings in a CHANGELOG.md, and a package.json with a name and version, which a project made from the template does not copy.
- The release PR is opened by GitHub's token, which needs the repository's setting "Allow GitHub Actions to create and approve pull requests", and which starts no workflow: the version workflow asks for its checks itself.
- The templates repository gets a root `package.json` and a pnpm workspace for Changesets alone. Its lockfiles stay per template (`sharedWorkspaceLockfile: false`); Spaka's own pnpm ignores the workspace when it installs a template's packages.

## Considered options

- **Versions computed from commits** (semantic-release, release-please): no extra file per change, but the commit is the only place to write, so the release notes would be commit messages, or a second text squeezed into each commit's body. release-please would also list each of the 44 templates in its configuration, and every new one.
- **Keeping hand-written versions and generating only the changelog** from the commits of each template's folder: less to change, but the race on versions stays, and a template's CHANGELOG.md would list every commit, typo fixes included.
- **A Changesets-like tool of Spaka's own** for the templates, reading changesets but keeping `template.json` as the only version: no package.json name or version, no workspace; but a second tool to keep up for what Changesets does, and no changesets/action.
- **Release notes written apart**, in a file each pull request appends to, or by hand at release time: the second loses what each change meant to its author; the first conflicts in every pull request.
