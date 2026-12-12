---
"@spaka/desktop": patch
---

fix(sandbox): keep the programs spaka confines on windows out of the maker's other programs

Notes: On Windows, the commands an agent runs and your website's server code can no longer read the memory of your other programs, your browser among them.
