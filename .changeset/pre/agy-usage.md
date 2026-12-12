---
"@spaka/desktop": patch
---

fix(agent): read google ai's quota with agy usage, not a message to the model

Notes: When your Google AI plan's quota runs out, the bar over the message box now says when it comes back. Spaka asks Antigravity for your plan's limits directly, which takes a few seconds and none of your quota.
