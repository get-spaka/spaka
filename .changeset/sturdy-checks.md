---
"@spaka/desktop": patch
---

fix(preview): show the page just opened when edit mode begins

On a website with scripts, leaving visitor mode loads the page again; asked by the page itself, that cancelled the opening of another one. The checks no longer depend on the speed of the machine they run on (Q818).

Notes: Open another page right after you switch to editing, and the preview now goes there. It could come back to the page you'd just left when your computer was busy.
