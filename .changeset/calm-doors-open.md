---
"@spaka/desktop": patch
---

fix(conversation): drop the sign-in error once Claude is signed in

A turn that failed because Claude was not signed in keeps its error in the conversation. It is no longer shown once Claude is signed in to, or given a key, after it.

Notes: Once you sign in to Claude, the conversation no longer says that you aren't signed in.
