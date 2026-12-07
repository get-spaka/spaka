<!--
What this changes, and how it was checked. The title follows Conventional
Commits, as main's commit will: `fix(preview): wait for the server process`, a verb in the imperative first (Q756, Q759).
-->

- [ ] Run the checks on macOS and Windows

<!--
Ticked, CI runs on macOS and Windows too, at once and at each push: the unit
tests, the packaged app and the whole-app checks, eight long jobs on the most
costly runners. Unticked, only on Linux: lint, types and unit tests; the
pre-push hook runs the whole-app checks this change calls for when they are
ten at most, and names more, run by hand (pnpm e2e, or SPAKA_PUSH_E2E=1 git push). main runs everything after each
merge.
-->
