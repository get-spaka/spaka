---
"@spaka/desktop": patch
---

feat(sandbox): confine the server modules and the Pi harness's shell on Linux

Both run under a bubblewrap of Spaka's own (ADR 0025), tried at start-up, and neither runs where it does not start (Q816). Spaka is not published for Linux yet.
