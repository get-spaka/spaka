---
"@spaka/desktop": patch
---

fix(sandbox): close spaka's own processes to the programs it confines on windows

Notes: On Windows, the commands an agent runs and your website's server code can no longer read Spaka's memory, where the keys of your other accounts and your Git sign-in are kept.
