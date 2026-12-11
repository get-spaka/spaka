# Changesets

A pull request that changes the app carries a changeset (Q757, [ADR 0024](../docs/adr/0024-versions-and-changelogs-are-made-by-changesets.md)). `pnpm changeset` writes one here: choose `@spaka/desktop` and the bump (patch for a fix, minor for something new; major waits for 1.0; until 0.2.1 is published, patch for everything, Q813), then write it as below. A change no release brings (a refactor, a test) takes an empty one: `pnpm changeset --empty`. CI's check "Changeset" asks for it.

```md
---
"@spaka/desktop": patch
---

fix(preview): wait for the server process to exit before resetting the database

Notes: The preview no longer stops on "database is locked" when you change a server module while its data is reset.
```

- The first paragraph is the change as a Conventional Commits line, as the pull request's title is; lines after it say more. It goes into `apps/desktop/CHANGELOG.md`, followed by the pull request's number.
- The paragraph "Notes:", when a maker sees the change, says what they see in Spaka's voice ([VOICE.md](../VOICE.md)). It goes into the release notes, `docs/releases/X.Y.Z.md`, under "New" (`feat`), "Improved" or "Fixed" (`fix`), which the site's changelog and the GitHub release show.

Each push to main brings the pull request "chore: release" up to date: the next version, its CHANGELOG and its release notes. Merging it chooses the release; the tag `vX.Y.Z` then builds it.
