---
"@spaka/desktop": patch
---

feat(linux): package Spaka as a .deb, installed and checked by CI

It brings the AppArmor profiles Chromium's sandbox and Spaka's need, and an update under the running app leaves them in place. electron-updater is off on Linux, where the system updates Spaka (Q815). Spaka is not published for Linux yet.
