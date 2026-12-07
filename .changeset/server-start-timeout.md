---
"@spaka/desktop": patch
---

fix(preview): stop a server process that is not ready within 60 seconds

Notes: When a website's server takes too long to start, Spaka stops it and says why, instead of waiting forever.
