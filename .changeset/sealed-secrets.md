---
"@spaka/desktop": patch
---

refactor(secrets): use safestorage's async api in place of the deprecated sync one

The keys, sign-ins and tokens are read once when the app starts and written behind each change; the app waits for them before it quits. Secrets kept by earlier versions are read as they are.
