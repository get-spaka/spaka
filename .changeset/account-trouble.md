---
"@spaka/desktop": patch
---

feat(accounts): show an account that no longer works, with its fix, on the start screen and over the message box

Notes: When an AI account stops working, Spaka says which and how to fix it. If none works, the start screen becomes the list of accounts, the broken one first with **Sign in again** or **Replace the key…**. If another still works, or the connection is down, a bar above the message box says so, with **Sign in again**, **Replace the key…** or **Try again**. Spaka also tries your OpenAI and Gemini keys when it starts, so a refused key shows before you write.
