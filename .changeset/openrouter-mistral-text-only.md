---
"@spaka/desktop": patch
---

feat(agent): offer no effort for a model that does not think, and say which models read no image

Devstral 2 neither thinks nor reads images: its effort menu is left out rather than falling back to every effort, and pi-ai hands it the look's pictures and the maker's images as a line saying they were left out, as the probe showed.
