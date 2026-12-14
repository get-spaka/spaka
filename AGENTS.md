# Working on Spaka

## Changes to the interface

Every change to what the maker sees (a component, an indicator, a dialog, a colour, a layout) starts as **visual proposals**: an HTML page, published as an artifact, with two to four versions drawn side by side in the app's own look (light and dark when it matters), the recommended one first. The maintainer picks one; only the picked version is built.

## Decisions and their records

- A product decision gets the next free number, `Q###`, in `docs/v2.0-decisions.md`, under the section of its subject, with who decided and the date. Code comments and test names cite that number. Before taking a number, search every open branch and pull request for it too: two pieces of work in parallel have taken the same one.
- A hard-to-reverse choice with real alternatives gets an ADR in `docs/adr/`.
- A build plan lives in `docs/plans/` with a status table, updated at each slice with its commits, and a row in `docs/plans/README.md`.
- The product's words are the ones in `GLOSSARY.md`; its English is American ("colorful").
- Every text the public reads (the site, the blog, the help, the release notes, the app's words) is written in the voice of `VOICE.md`.

## Checking

- The app launched for a check runs in background mode (`SPAKA_BACKGROUND=1`, as `e2e/app.ts` does): no window shown, no focus taken from the person working on the same machine.
- A test makes its temporary files with `os.tmpdir()`, which names the run's own folder, removed when the run ends (Q563), and removes them itself when it can (`afterEach`, `afterAll`, a launched app's `close()`).
- A test waits for what happens, never for a time, with `until` and `slow` of `apps/desktop/src/main/test-wait.ts`: its limit ends what is stuck, not what is slow (Q818). A new or changed whole-app check passes on a bad machine too: `scripts/linux-e2e.sh --slow e2e/<file>`.
- The templates are the `apps/desktop/templates` submodule, published from get-spaka/templates.

## Pull requests

`main` is protected: every change goes through a pull request. Its body ends with the unticked box `- [ ] Run the checks on macOS and Windows`, which runs those systems' CI when ticked.

- Each commit message and each pull request's title follow Conventional Commits, `fix(preview): wait for the server process`, a verb in the imperative right after the colon (never "a", "the" or "waits"), lowercase, 100 characters at most (Q756, Q759): a hook checks the commits, CI the title, which the squash merge makes main's commit.
- A pull request that changes the app (its code, scripts, skills, dependencies, `packages/builder`, `packages/runtime`) carries a changeset, `pnpm changeset`: its Conventional Commits line for `apps/desktop/CHANGELOG.md`, and a paragraph `Notes: …` in the voice of `VOICE.md` when a maker sees the change; `pnpm changeset --empty` when no release brings it (Q757, `.changeset/README.md`). The pull request "chore: release" makes the versions; nobody edits a version or a CHANGELOG.md by hand.
- In the templates' submodule, a pull request that changes a template carries a changeset naming `@spaka-templates/<id>` (Q758).
- Every pull request an agent opens, here or in the templates' submodule, is reviewed by a fresh subagent once it is open (Q779). The reviewer gets the diff, what the change is meant to do and where to look, never the author's conclusions, and reports each finding with a concrete failure scenario. In a stack, each pull request gets its own reviewer, on its own diff against the one below. The author fixes each finding that holds, with a test where one can show it, gives each finding it rejects a line saying why, both under **After review:** in the pull request's description, and pushes; a later push that changes what the code does (more than a CI fix or a merge of main) is reviewed again. Only then does the author say the pull request is ready to merge.
