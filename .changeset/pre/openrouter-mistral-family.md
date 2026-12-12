---
"@spaka/desktop": patch
---

feat(agent): give each model the instructions and tools of its own family (Q765)

On OpenRouter, GPT and Qwen stream their calls and get OpenAI's instructions; Gemini, Kimi and the Mistral models send a call whole and write long files in parts, as the probe measured. Changing model on one key changes them.
