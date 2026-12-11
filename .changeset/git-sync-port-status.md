---
"@spaka/desktop": patch
---

fix(git-sync): read an http status only as a number of its own, never inside a port or an address

Notes: When your repository can't be reached, Git sync now waits and sends your changes once it can, instead of sometimes stopping and saying the repository refused Spaka.
