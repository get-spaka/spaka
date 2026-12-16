---
"@spaka/desktop": patch
---

feat(linux): keep the secrets without a keyring, encrypted with a key of Spaka's own

On a Linux computer without a keyring, where Electron would encrypt with a key every computer shares, Spaka encrypts the keys and sign-ins it keeps with a key of its own, in its data and hidden from every confined program, and Settings › Accounts says that a keyring keeps them safer (Q820). Spaka is not published for Linux yet.
