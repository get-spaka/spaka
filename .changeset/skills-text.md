---
"@spaka/desktop": patch
---

fix(skills): give the agent a skill's name, description and text only

Of a skill's front matter, Claude no longer gets the fields other than its name and description.

Notes: A skill now gives the AI its name, its description and its text. Any other setting at the top of its `SKILL.md` is ignored.
