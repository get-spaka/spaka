---
"@spaka/desktop": patch
---

fix(skills): give the agent a skill's name, description and text only

Claude gets what Spaka reads of a skill's front matter, no other field. A description on several lines, or with quotes, is read whole for every agent.

Notes: A skill now gives the AI its name, its description and its text. Spaka ignores the other settings at the top of its `SKILL.md`, except `when_to_use` and `disable-model-invocation`, and no longer runs the commands written in its text with `!`: ask the AI to run them instead.
