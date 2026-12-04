---
status: accepted (2026-12-04, Q722, Q723)
---

# Git sync runs the maker's git, else isomorphic-git, on a repository kept outside the project

A Git sync (Q720) keeps a project in step, both ways, with a git repository at any host, given by its address. Spaka had no git of its own: its history is snapshots kept in its data, "without touching the maker's own git repository" (decisions, Editing; [ADR 0001](0001-project-is-a-folder-of-plain-files.md)), and since Q608 nothing of Spaka's needs Git for Windows. Two choices follow, both hard to undo once projects are synced.

**Which git.** Spaka runs the git it finds on the computer. A maker at ease with git has one, set up with their SSH keys, their keychain and their credential helpers: any host and any address work as they do in a terminal, and Spaka never sees a credential. When there is none, Spaka falls back by itself on isomorphic-git, a git written in JavaScript that it carries: HTTPS only, with an access token the maker pastes (kept by the vault, as secrets are) or, on github.com, the GitHub connection made for GitHub Pages. Both sit behind one interface of Spaka's (clone, fetch, merge, commit, push), which the tests run against each.

**Where the repository lives.** The local repository is in Spaka's data, beside the project's history and tied to it by the project's identifier: `git --git-dir=<data>/projects/<id>/git --work-tree=<project folder>`. The project folder holds no `.git` of Spaka's. The agent, which has a shell in that folder ([ADR 0007](0007-agent-has-a-shell-in-auto-mode-inside-the-os-sandbox.md)), cannot read, change or break it, and a `.git` the maker keeps in the folder for their own use is left alone. What is tracked is written in the repository's own exclude file from the history's rule (`tracked()`), with Spaka's folder's parts that make the project (Q724), not from a `.gitignore` in the project.

## Consequences

- Spaka spawns a git it did not ship: its version varies, and every call names its options in full (no reliance on the maker's `config` for merge, pull or line endings; `-c` for what matters). The maker's identity is read from their git for the `Co-authored-by` line (Q726).
- Two engines are two ways to be wrong. Conflict handling stays the plainest git can do: a merge that succeeds or not, and on failure the Lovable way, a `spaka-sync` branch (Q728), so neither engine has to write conflict markers.
- isomorphic-git cannot use SSH: an SSH address with no git on the computer is refused, saying why (Q722).
- Copying a project folder does not copy its Git sync, as it does not copy its history. Opening a project from its repository (Q730) clones it again.
- On Windows, git runs from Spaka's main process, outside the agent's confinement ([ADR 0019](0019-on-windows-the-agents-shell-is-powershell-under-a-restricted-token.md)); the agent never calls it.

## Considered options

- **isomorphic-git alone.** Nothing to find on the computer and one engine. But HTTPS only and a token to paste for every host, when the maker this is for already has git set up.
- **A git shipped with Spaka (dugite).** A real git everywhere, SSH included, for 30 to 50 MB more per platform; the maker's credentials would still have to be found and handed to it.
- **The maker's git alone.** One engine, but a maker without git (most on Windows since Q608) could not sync at all.
- **A `.git` in the project folder.** The maker would see the repository in their editor and could commit by hand in the same place. But the agent could read and damage it, Spaka would have to live with whatever the maker does there, and a maker's own repository in the folder would be taken over.
