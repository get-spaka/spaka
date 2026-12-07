# Git sync: a project kept up to date with a git repository, both ways

## Status (2026-12-04): designed, screens chosen; slice 1 in review, slices 2 and 3 built

| Slice | Done | Commits |
|---|---|---|
| 0. The visual proposals and Matt's choices (Q736, Q737) | ✅ | [proposals](https://claude.ai/artifact/6d7PKUrEXvrDrRHViwJ6WR) |
| 1. The decisions (Q720-Q731, Q736-Q737, Q739), ADR 0023, the glossary, this plan | ⏳ | #104 |
| 2. The git engine: the maker's git, isomorphic-git as a fallback, a single interface | ✅ | #109; `engine.test.ts` (both engines against `git http-backend`), `synced.test.ts` |
| 3a. Connecting a repository, app side: the address, the credentials, the empty repository, the first push; disconnecting, reconnecting | ✅ | #112; `git-sync.test.ts` (both engines), `engine.test.ts` |
| 3b. Connecting a repository, the screen: the website settings' Git sync group, the IPC, the e2e `git-sync-connect` | ✅ | #112; `e2e/git-sync-connect.e2e.ts` |
| 4. Sending: one commit per snapshot, pushed at once, queued offline | ✅ | this PR; `syncer.test.ts` (both engines), `e2e/git-sync.e2e.ts` |
| 5. The commits' title written by the agent | ✅ (the try with a real agent is still to do, slice 9) | this PR; `pi/tools.test.ts`, `syncer.test.ts`, `session.real.test.ts` |
| 6. Coming back: checking, merging, applying between two turns; conflicts the Lovable way; files too large | ✅ | this PR; `syncer.test.ts`, `e2e/git-sync.e2e.ts` |
| 7. Switching branches | ✅ | `syncer.test.ts` (both engines), `e2e/git-sync.e2e.ts` |
| 8. Opening a project from a git repository | ✅ | `git-sync.test.ts` (both engines), `e2e/git-sync-open.e2e.ts` |
| 9. The help, and a real try on GitHub and GitLab, macOS and Windows | ⏳ the help ✅; the real try is still to do, with Matt | `apps/site/src/content/docs/{,fr/}docs/git-sync.md` |

## Context

Matt wants makers at ease with git to be able to give a repository's address and have their project sync to it. We studied Lovable ([GitHub](https://docs.lovable.dev/integrations/github), [git sync](https://docs.lovable.dev/integrations/git-sync-overview)) and Bolt ([git](https://support.bolt.new/integrations/git)):

- **What Lovable does.**
  - It always creates a new repository and cannot import one.
  - It syncs one branch both ways: each change becomes a commit by its bot, with the member as co-author, and a push to GitHub comes back by webhook.
  - When both sides have moved, its work goes to a `lovable-sync` branch, and the project takes GitHub's version.
- **What people complain about with it.** Changes overwritten by a push from GitHub, a sync that does not go out, and being unable to import a repository.
- **What Bolt does.** It imports an existing repository, checks GitHub about every 30 s, and has the maker choose in case of conflict.

Spaka differs on two points:

- **A local app.** Spaka receives no webhook: it goes and looks at the repository.
- **A history without git.** Spaka already has its history in snapshots, which stays as it is. The Git sync is added to it.

## What is decided

See `docs/v2.0-decisions.md`, section "Git sync" (Q720-Q731), and [ADR 0023](../adr/0023-git-sync-runs-the-makers-git-on-a-repository-kept-outside-the-project.md). In short:

- **The repository.**
  - Any host, given by its address. The repository already exists and it is empty (Q720, Q721).
  - Reconnecting is allowed to a repository that already holds this same project, that is, the same identifier.
- **The engine** (Q722):
  - the maker's git if it is there;
  - otherwise isomorphic-git, over HTTPS, with a token kept in the keychain, or GitHub Pages' GitHub connection for github.com (Q587 amended);
  - an SSH address with no git installed is refused.
- **The `.git`** is in Spaka's data, outside the project folder (Q723).
- **The content** (Q724):
  - what the history keeps, plus `.spaka/project.json`, `skills/`, `connectors.json` and `plugins.json`;
  - never `node_modules`, the secrets, the collected or test records, nor Spaka's working files.
- **The pace** (Q725):
  - one commit per snapshot, pushed at once;
  - a check on opening, then every 5 minutes, plus a **Sync** button;
  - "Synced 2 min ago" shown;
  - what comes back is applied between two of the agent's turns, as a snapshot of its own.
- **The commits** (Q726):
  - author Spaka, the maker as `Co-authored-by`; Spaka signs with the Spaka Publish bot on github.com, `noreply@spaka.app` elsewhere (Q739);
  - a short title given by the agent, with the maker's message in the body;
  - "Edited by hand in Spaka" and "Restored …" for the other snapshots.
- **The branch** (Q727): a single one, `main` by default, changeable afterwards.
- **Conflicts and refusals** (Q728, Q729):
  - a conflict is settled the Lovable way, on `spaka-sync` or `spaka-sync-<date>`, and the state before stays in the history;
  - a refused push, to a protected branch for example, takes the same path;
  - a file too large stops the sync, naming it.
- **Opening from a repository** (Q730, Q731):
  - Spaka clones into `Documents/Spaka/<name>` and keeps the repository's identifier;
  - it refuses a repository without a Spaka project, or a project already on this computer.

## What is built

### 2. The git engine

In `apps/desktop/src/main/git-sync/`:

- **`synced.ts`**: `synced(path)` and `syncedFiles(dir)`. It is the history's rule (`tracked()`), without the test records, with `.spaka/project.json`, `skills/`, `connectors.json` and `plugins.json` (Q724). The maker's `.gitignore` decides nothing: both engines add the list with `force`.
- **`engine.ts`**: the `GitEngine` interface (`probe`, `init`, `head`, `commit`, `fetch`, `merge`, `push`), the outcomes of a merge (`up-to-date`, `fast-forward`, `merged`, `conflict` with its files) and of a push (`behind`, `refused` with the host's words). It also holds `GitSyncError` and its kinds (`not-found`, `refused`, `unreachable`, `ssh-without-git`, `failed`).
- **`system-git.ts`**:
  - `findGit()` looks for the maker's git in the PATH, then in the usual places (Homebrew, Git for Windows). On macOS, `/usr/bin/git` counts only if the developer tools are there.
  - `SystemGit` runs that git with `--git-dir` and `--work-tree`, and `-c` options that set aside the maker's config: line endings, signing, hooks, fsmonitor.
  - It passes `GIT_TERMINAL_PROMPT=0`: nothing waits for input.
  - A merge in conflict is aborted (`merge --abort`).
- **`iso-git.ts`**: `IsoGit`, over HTTPS only, with `auth` (a token, or the GitHub connection); a refused credential is never asked for again. A merge in conflict touches nothing (`abortOnConflict`), and a successful merge updates the folder by a `checkout`.
- **`open.ts`**: `openEngine()` takes the maker's git if it is there, otherwise isomorphic-git, and refuses an SSH address if there is no git.
- **`test-git-server.ts`**, for tests only: bare repositories served over HTTP by `git http-backend`, with a token required if wanted.

The same tests pass on both engines:
- an empty or missing repository;
- what the first commit contains;
- no commit without a change, and a removed file that is removed from the repository;
- the maker's `.git` left as it is;
- the fast-forward, the merge, the conflict aborted and pushed to `spaka-sync`;
- the push that is behind, and the push refused by a hook;
- for isomorphic-git, the token right, wrong or missing.

### 3a. Connecting, disconnecting, app side

- **`git-sync.ts`**, the `GitSync` class:
  - `connect(project, { url, branch, token, github, maker })` probes the repository, makes the local repository on the chosen branch (`main` by default), then:
    - **an empty repository** receives the first commit, "Start syncing with Spaka", by Spaka with the maker as `Co-authored-by`, pushed at once (`started`);
    - **a non-empty repository** is accepted only if it holds the same identifier in `.spaka/project.json` (Q721, Q731). Otherwise, `not-empty` or `other-project`, and nothing is kept;
    - **the same project**: Spaka looks, among the branch's last 200 commits, for the one whose files are exactly those of the folder. It is the tip (`in-step`), an older commit (`behind`: the rest comes back at the next sync, slice 6), or none (`diverged`: the project's state is committed separately, and the next sync takes the conflict path, Q728). Nothing is pushed;
    - **a branch the repository does not have** is made from the project as it is, on top of the state found or of the tip of the branch looked at (Q727).
  - The maker's identity comes from their git's config (`user.name`, `user.email`). With isomorphic-git, or if their git does not give it, it is asked for (`identity`) and kept in the settings.
  - The token is sealed by the keychain in `git-sync-token.bin`; the GitHub connection is read again at each opening, its token lasting only 8 hours. The user that goes with a token depends on the host (`x-access-token`, `oauth2` for GitLab, `x-token-auth` for Bitbucket).
  - Spaka signs with the address of the Spaka Publish bot on github.com, for its avatar, and `noreply@spaka.app` elsewhere (`spakaFor(url)`, Q739).
  - `disconnect` forgets the local repository, the settings and the token; the repository and the folder stay as they are.
  - `engine(project)` reopens the kept engine, signed as at connection.
  - A single operation at a time per project.
- **The engine** gains `init(branch)`, `identity()`, `log`, `files`, `read` and `adopt` (the local branch points to a commit, the index too, the folder does not move), and `blobId` computes the git identifier of a content without a repository.

### 3b. Connecting, disconnecting, the screen

- **`GitSyncSettings.tsx`**, the **Git sync** group of the website's settings, between **Published website or app** and **Advanced** (Q736):
  - with the maker's git: the address, **Connect**, which checks without keeping anything (`check`), then the ticks ("The repository is empty." or "already holds this website or app", "Your git (2.54.0) reaches it with your own keys."), the branch, the co-author read from their git (or asked for), and **Connect and send this website or app**;
  - without git: the address over HTTPS, the GitHub connection for github.com or a token, the name and e-mail, then the same button;
  - connected: the address, the ··· menu (**Copy address**, **Disconnect…** with its confirmation), the branch, the state ("In step · synced …") and, after a reconnection that is behind or diverged, what will happen at the next sync.
- **The IPC**: `git-sync:state`, `git-sync:check`, `git-sync:connect`, `git-sync:disconnect`. The service's refusals are said in the app's words (`strings/en.ts`, `site.gitSync.errors`), and the repository's in its own words.
- **`e2e/git-sync-connect.e2e.ts`**, the app in the background, the machine's git, bare repositories given by their path: the repository checked then sent (author `Spaka <noreply@spaka.app>`, the maker as co-author, read from a `GIT_CONFIG_GLOBAL` of the test); disconnected then reconnected ("already holds"); a non-empty repository refused.
- **Not yet**: the preview bar's button and its popover (Q736) come with sending (slice 4), when there is a state to show; **Sync** with coming back (slice 6); the branch choice as a menu with slice 7. The connected group's caption ("Checks the repository every 5 minutes…") only becomes true with slices 4 and 6.

### 4 and 6. Sending and coming back

- **`syncer.ts`**, the `Syncer` class, one per open and connected project, all its work queued:
  - **sending**: each `History` snapshot (except `sync`) becomes a commit of the tracked files, pushed at once. The repository's files that Spaka does not send (`.github`, a `README` added by a developer…) stay in its commits;
  - **the message** (`commitMessage`): for a turn, the agent's title (slice 5) or, meanwhile, the first line of the maker's message, cut at 72 characters, the whole message as body; "Edited by hand in Spaka"; "Restored "…""; "Changes made outside Spaka". Always `Co-authored-by: <maker>`;
  - **out of reach**: the commits wait in the local repository (the queue is the branch being ahead), the state goes to `waiting` ("2 waiting"), new attempts at 15 s, 30 s, 1 min, 2 min then 5 min;
  - **coming back**: on opening, every 5 minutes, on a click on **Sync** and when a push is behind. An "outside" snapshot first, then `fetch` and merge; if the agent is in the middle of a turn, the merge waits for the end of the turn (`turnEnded`). A successful merge is written into the folder, becomes a `sync` snapshot titled after the commit received ("From the repository: …" in the history), reloads the preview, starts the install again if `package.json` changed, and the agent is told (`AgentNotes.fromRepository`);
  - **a conflict, a refused push, a diverged reconnection** (Q728): the project's state goes to `spaka-sync`, `spaka-sync-<date>` or `spaka-sync-<date>-<time>`; the folder takes the repository's version, as a `sync` snapshot; the state goes to `conflict` with the snapshot from before, for **Get mine back** (Q737), which restores that snapshot, and its restoration is a commit pushed like any other;
  - **a file too large** (Q729): GitHub's limit (100 MB) is checked before committing; elsewhere, the push's error is read ("File X is N MB"). The sync stops and the notice names the file.
- **The screen** (Q736, version A; Q737): `GitSyncBar.tsx`, the preview bar's button, to the left of Publish (the branch and the green, orange or red dot; "Syncing…"; "2 waiting"), its popover (the state, **Sync**, the address and the branch, the last three commits with their authors, "Checks every 5 minutes", **Settings…**); the notice below the bar, for a conflict (**Get mine back**, **Copy branch name**, **Dismiss**) or for a stopped sync (**Sync**, **Settings…**).
- **The IPC**: `git-sync:status` (and its event), `git-sync:sync`, `git-sync:dismiss`, `git-sync:mine-back`.
- **`e2e/git-sync.e2e.ts`**: the button and its popover; a file changed outside Spaka sent on a click on Sync; a developer's commit come back into the folder and into the history; a conflict, `spaka-sync` in the repository, the repository's version in the folder, then **Get mine back**.
### 5. The title given by the agent

- **The `title_turn(title)` tool**, in `spaka-tools.ts`, so for both harnesses, is given only to a website connected to a repository: the tools' key (`toolsKey`) gains `git`, and the session restarts with it on connection or disconnection. Its description serves as the instruction: a commit title, in English, in the imperative, 72 characters at most, once at the end of a turn that changes files. Nothing is added to the other projects' instructions.
- **The title** is kept until the end of the turn, then passed to the `turn` snapshot (`{ title }`), and forgotten at the next message. The sync cuts it at 72 characters; without a title, it is the first line of the maker's message.
- The activity line says "Titling the commit: …".
- **The try with a real agent** is written (`session.real.test.ts`, three turns in French, two titles in English expected) but not yet done: it needs the real-checks account. It moves to slice 9, with Gemini through Pi.

### 4 and 6, what follows

- **Not yet**: GitLab's and Bitbucket's limits checked before the commit, rather than read in the error.

### 7. Switching branches

- **`Syncer.switchTo(branch)`**, never during a turn (`busy`): a sync first (the folder committed, what waits pushed, what came back merged). If something still waits, nothing changes (`unsent`). Then:
  - **a branch of the repository**: the folder takes its version, as a `sync` snapshot ("The branch …"), and the preview reloads;
  - **a new branch** starts from the project as it is and is pushed at once.
  The settings remember the branch; a conflict under way is forgotten.
- **`GitSync.branches`** reads the repository's branches (`probe`).
- **The screen**, as in the proposal (Q727): in the settings' **Git sync** group, the branch becomes a menu: the repository's branches, the current one ticked, then **New branch from this version…**, which opens a field for its name, and the sentence "Switching shows the branch's version…". The menu is grayed out during a turn.
- **The IPC**: `git-sync:branches`, `git-sync:switch`.
- **Tests**: moving to a branch of the repository (what was waiting gone to main), committing there, coming back; a new branch; refused during a turn or for a name git does not take; and the e2e, from the settings.

### 8. Opening from a repository

- **`GitSync.clone(request, place)`** (Q730, Q731): a temporary local repository reads the branch (the one asked for, the repository's default branch, `main`, or the first) and its `.spaka/project.json`. An empty repository or one without a Spaka project is refused ("This repository doesn't hold a Spaka website or app."). `place` gives the folder, or refuses a project already on this computer ("This website or app is already on this computer, in Documents › Spaka › …"). The tip's files are written there, the repository's included (a `.github`), then the project is connected like the others and is in step. Nothing remains after a refusal or a failure. The connection of a folder that is no longer on this computer is forgotten.
- **The folder**: `<projects folder>/<website name>`, `<name> 2` if it is taken (Q730). The project opens through `openFolder`, which keeps the identifier.
- **Fixed along the way**: the search for the project's state among the commits compares only the files Spaka sends. A repository with a `.github` no longer looks diverged on reconnection.
- **The screen**, as in the proposal: **Open from a git repository…** in the sidebar, below **Open a folder…**, and its dialog (the address, "It goes in Documents › Spaka, and stays in step with the repository.", without git the GitHub connection or a token and the name and e-mail, **Cancel**, **Open**).
- **The IPC**: `git-sync:opening`, `git-sync:open`.
- **Tests**: `git-sync.test.ts`, opened on "another computer" (its own data) with a developer's `.github`, in step; refused when empty, without a project, or already there, leaving nothing. The e2e `git-sync-open`: two apps, the second opens the first's website, both sync through the repository; a repository without a project and a project already there refused.

### 9. The help

- **The guide** "Keep your website or app in a git repository" (`git-sync.md`), in English and French, written with the `writing-help` skill: connecting (with or without git), following the sync, what becomes a commit, coming back and conflicts, switching branches, opening from a repository, disconnecting, and the limits. It takes place 9; Windows and security and the questions move to 10 and 11.
- **The guide's card** in the index, **a question** in the FAQ ("Can a developer work on my website or app too?"), and a **Git sync** section in the agent's help in the app (`spaka-help`).
- **Not yet**: no picture in the guide, for lack of Git sync views in `site-captures`; the real try (a real GitHub and GitLab repository, macOS and Windows, the agent titling its commits with Claude then Gemini) is done with Matt.

**What remains open:**

- With isomorphic-git and the GitHub connection, the Spaka Publish app reaches only the repositories it created or that the maker gave it (Q587 amended). The screen (3b) must say so and lead to the app's installation page when GitHub refuses.

## The slices

### 0. The visual proposals

An HTML page published as an artifact, in the app's look, light and dark. Two to four versions side by side for each screen, the recommended one first:

- **where one connects**:
  - the website's advanced settings (today the only advanced setting is the base path);
  - a "Git" tab of the website's settings;
  - a line of the Publish dialog;
- **the connection**:
  - the address and its check (reachable, empty);
  - the branch;
  - the engine found;
  - the token, or the choice of the GitHub connection, when isomorphic-git is used;
  - the first push and its real steps;
- **the state**: "Synced 2 min ago", "Syncing…", "3 changes waiting" offline, an error, the Sync button. Its place must also be chosen: the preview bar next to Publish, or the settings only;
- **the conflict notice**: the `spaka-sync` branch and the possible return in the history;
- **the branch switch**;
- **the notice of a file too large**;
- **"Open from a git repository"** in the start screen or the File menu, with its refusals;
- **the snapshot come from the repository in the history**.

Matt chose version A (Q736): a button in the preview bar, to the left of Publish, and a popover; the connection in a **Git sync** group of the website's settings. He also keeps **Get mine back** on the conflict banner (Q737).

### 1. The documents

`docs/v2.0-decisions.md` (Q720-Q731, Q587 amended), `docs/adr/0023-…`, `GLOSSARY.md` (**Git sync**), this plan and its row in `docs/plans/README.md`.

### 2. The git engine

A module `apps/desktop/src/main/git-sync/` in two parts.

**The `GitEngine` interface**, with two implementations:

- **The operations**: `probe(url)`, reachable and empty or not; `clone`, `fetch`, `merge` (successful or in conflict, without markers), `commit(files, message, author, coAuthor)`, `push(branch)`, `pushTo(newBranch)`, `branches`, `checkout`.
- **`SystemGit`** runs the `git` found (`git --version`) with `--git-dir`/`--work-tree` and complete options (`-c core.autocrlf=false`, `-c merge.ff=…`, `-c user.*`); nothing depends on the maker's config, except their credentials.
- **`IsoGit`** uses isomorphic-git and its Node http client, with an `onAuth` that reads the keychain or the GitHub token from `github-account.ts`.
- **The choice of implementation** is made automatically, per project, at connection. It is kept with the sync's settings.

**What is tracked** (Q724): the local repository's `info/exclude` file is written from `tracked()` (`history/history.ts`), with the exceptions of `.spaka`. A single test checks that the history and the sync keep the same files.

**Tests**:

- both engines, against a local bare repository: over `file://` for the system git, behind a small `git http-backend` server for isomorphic-git;
- in `os.tmpdir()`, removed in `afterEach`;
- the cases: empty repository, non-empty, unreachable, SSH address without git.

### 3. Connecting, disconnecting

- **Where the settings are kept**: the address, the branch, the engine and the date of the last sync are in Spaka's data, under `projects/<id>/git-sync.json`, not in the project folder. The token is in the keychain.
- **Connecting**:
  1. `probe`. A non-empty repository is accepted only if it holds the same identifier in `.spaka/project.json` (Q721).
  2. With isomorphic-git, Spaka asks for the maker's identity (name, e-mail) once. With the system git, it reads it from its config.
  3. The first commit, "Start syncing with Spaka", which contains the current state, is pushed to `main` (or the chosen branch).
- **Disconnecting** forgets the local `.git`, the settings and the token.
- **IPC and screens**: those chosen in slice 0.
- **e2e `git-sync-connect`**: the app in background mode, a local bare repository, the connection then the first commit read in the repository.

### 4. Sending

- **From a snapshot to a commit**: `History` emits an event at each snapshot, and the sync makes a commit of the tracked files from it.
- **The message**: the title (slice 5, meanwhile the first line of the maker's message), the body and `Co-authored-by: <maker>`.
- **A persistent queue** of commits to push: a push at each addition, attempts with growing delay offline, the state exposed to the interface ("3 changes waiting").
- **Restorations**: a return to a snapshot is a commit like any other ("Restored …"). There is never a force-push.
- **Tests**: unit tests on the queue and the message; an e2e where a replayed agent turn and an edit by hand give two commits in the bare repository.

### 5. The title given by the agent

- **A `title_turn(title)` tool** in both harnesses: for Claude, through Spaka's MCP server; for Pi, a tool of Spaka's.
- **A line in the instructions**: at the end of a turn that changed files, give a short title in the imperative, in English, that says what changed. It is asked for only when the Git sync is connected, so as to cost the other projects nothing.
- **The title** is kept with the snapshot (a `title` field). Without a title, it is the first line of the maker's message, cut at 72 characters.
- **Tests**: `tools.test.ts`, `session.test.ts`, and a check with a real agent (Claude then Gemini) over three turns.

### 6. Coming back

- **When to check**: when the project opens, every 5 minutes while it is open, and on a click on Sync. A `fetch`, then nothing if the branch has not moved.
- **When to apply**: only between two turns. During a turn, what comes back waits for the end.
- **A merge without conflict** is made, then written into the folder. A snapshot of a new kind, `sync`, is then taken, named after the commits received. The preview reloads, and a changed `package.json` starts the existing install (Q536). The merge's result is pushed.
- **A conflict, or a refused push** (Q728):
  1. the project's commits are pushed to `spaka-sync`, or `spaka-sync-<date>` if that branch holds someone else's commits;
  2. the folder takes the repository's state, as a `sync` snapshot;
  3. the notice chosen in slice 0 shows.
- **A file too large** (Q729): the host's limit is known for GitHub (100 MB), GitLab and Bitbucket. Elsewhere, it is read in the push's error. The sync stops, and the notice names the file.
- **Tests**: unit tests on the choice of merge, `spaka-sync` or `spaka-sync-<date>`. The e2e `git-sync-pull` covers:
  - a commit pushed by another clone, which comes back into the preview;
  - a conflict, which gives the branch, the repository's state and the possible return in the history;
  - a push refused by a `pre-receive` hook of the bare repository.

### 7. Switching branches

The switch is done in four steps:

1. Spaka pushes what waits.
2. It does a `checkout` of the chosen branch, or creates one from the current state.
3. The folder takes that branch's state, as a `sync` snapshot.
4. The settings remember the new branch.

It is not allowed during a turn.

**Test**: an e2e that moves to a branch, then comes back.

### 8. Opening from a repository

"Open from a git repository" goes like this:

1. The maker gives the address, then the choice of engine and credentials is made as in slice 3.
2. Spaka clones into a temporary folder and checks that `.spaka/project.json` exists.
3. It refuses an identifier already known on this computer, saying where that project is (Q731).
4. It moves the clone into `Documents/Spaka/<name>` (`<name> 2` if the name is taken).
5. It opens the project with a `start` snapshot, and the sync stays connected.

**The refusal for a repository without a Spaka project**: "This repository doesn't hold a Spaka website or app."

**Test**: an e2e where a project pushed by a first app opens in a second app, with its own data, and where both sync.

### 9. The help and the real try

- **The help**: a guide "Sync your website or app with a git repository", in English and French, written with the writing-help skill, in the voice of `VOICE.md`. It says:
  - who it is made for;
  - that an empty repository is needed;
  - what goes out and what never goes out;
  - what a `spaka-sync` branch means.
- **The real try**, by Matt:
  - a GitHub repository over SSH with the Mac's git;
  - a GitLab repository over HTTPS with a token, without git (isomorphic-git);
  - Windows without Git for Windows, with the GitHub connection;
  - a developer who pushes from their editor while the agent works.

## Outside this plan

- Choosing a non-empty repository that does not hold this project, and importing a website that is not a Spaka project.
- Webhooks: they would need a relay on Spaka's servers.
- Resolving a conflict by the agent, or by a choice of the maker as Bolt does.
- Git LFS for large media.
