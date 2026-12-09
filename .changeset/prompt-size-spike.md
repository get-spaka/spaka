---
"@spaka/desktop": patch
---

perf(agent): shorten the agent's instructions and move the htmx 4 cheat sheet into the htmx-patterns skill

The instructions keep what the agent needs before it opens a skill, each rule once: 14,097 characters for Claude instead of 21,420, about 2,500 tokens fewer on every request (docs/spikes/prompt-size.md).
