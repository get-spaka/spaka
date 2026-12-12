---
"@spaka/desktop": patch
---

fix(runtime): read a tag to its end when a quoted attribute holds ">"

Notes: A form whose handler compares or uses an arrow function, such as `if (status >= 200)` or `() => …`, now works in the preview and once published. Before, part of the handler showed as text above the form, the form lost its style, and the handler never ran. An image with such a handler gets its alt text and its smaller copies again.
