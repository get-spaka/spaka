---
"@spaka/desktop": patch
---

fix(conversation): drop the sign-in error once the account works again

A failed turn keeps its error in the conversation. One that tells of an account (Claude not signed in, a refused key, an ended sign-in) is no longer shown once that account works.

Notes: Once you connect your AI account again, the conversation no longer says that it isn't connected.
