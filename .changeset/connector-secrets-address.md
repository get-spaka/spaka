---
"@spaka/desktop": patch
---

fix(connectors): tie a remote connector's secrets to the address they were given for

Notes: When a website's connector changes address, Spaka asks for its secrets again before using them there.
