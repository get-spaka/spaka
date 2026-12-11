---
"@spaka/desktop": patch
---

fix(git-sync): wait when the repository is out of reach, and read an http status only as a number of its own

Notes: When your repository can't be reached, Git sync now waits and sends your changes once it can, instead of sometimes stopping, saying the repository refused Spaka or showing git's error. The same goes for a connection that drops in the middle of a sync.
