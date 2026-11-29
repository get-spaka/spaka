---
status: accepted (2026-11-29, Q564-Q569)
---

# A site's light and dark palettes live in one theme.css, the visitor's choice in their browser

Until now a project had one palette, the `:root` block of its theme.css (ADR 0006). A dark palette asked of the agent replaced it. Since Q564 a website has one mode or two, **Light & dark**. That needs three things: a place for the second palette, a way for each page to show the right one, and a place to keep a visitor's choice when the site lets them choose (Q568).

- **The second palette is a second block of theme.css**: `:root[data-spaka-mode="dark"] { … }`, holding the twelve `--theme-color-*` values only. Fonts, roundness and the style values stay in `:root`, shared by both modes (Q567). A theme.css without that block is a site with one mode, as every site was before. The theme's variable names do not change, so every block and template follows without a change; the gallery's blocks are already checked under a light and a dark palette (Q203).
- **Spaka writes the rules that choose the block** in `themeStyle()` (`packages/runtime/src/theme.ts`), the function that already adds `color-scheme` to the theme for the preview, for the exports and for `/theme.css`. It repeats the dark block inside `@media (prefers-color-scheme: dark) { :root:not([data-spaka-mode="light"]) { … } }` and gives each block its `color-scheme`. A visitor with no choice made therefore sees their device's mode, with no script at all.
- **The visitor's choice is the attribute `data-spaka-mode="light|dark"` on `<html>`**, kept in their browser's `localStorage`. A small synchronous script of Spaka's own, placed first in the head (`previewHead` and `exportHead`, `packages/runtime/src/head.ts`), reads it and sets the attribute before anything is drawn. It also sets `data-spaka-mode-shown="light|dark"`, the mode the page shows, the device's when the visitor chose none, and answers the controls the agent writes for it: an element with `data-spaka-mode-set="light|dark|device|toggle"` (its `aria-pressed` says which is chosen), or a `<select data-spaka-mode>` with the options light, dark and device. So a switch or a menu needs no module of the site's own. It knows a site has Light & dark from a property `themeStyle()` sets (`--spaka-modes: 2`), so on a site with one mode it sets nothing. It is the first script of Spaka's that runs in published pages, and an export of a site with one mode does not have it.
- **Tailwind's `dark:` variant follows `data-spaka-mode-shown`**, so what a site shows in one mode only (a switch's sun or moon) follows the visitor's choice too, and never applies on a site with one mode. No site or template used `dark:` before.
- **The preview spares the two attributes.** On each new render, `syncAttributes` (`apps/desktop/src/preload/preview.ts`) keeps them, as it keeps `data-spaka-moving`. The preview's head always holds the mode script, since the Theme tab can give a site its dark block without a reload; the Theme tab's Light / Dark selector shows a mode through it (`preview.showMode`) without keeping it.

## Considered options

- **A cookie for the visitor's choice.** A cookie would be useful only if a server rendered the page from it, and no page is: the static export has no server, and under Node and Cloudflare a page's rendering sees only its path and query (`runtime.ts`). It would also travel with every request. `localStorage` is read just as early by the head script.
- **daisyUI's own `data-theme` themes.** daisyUI ships `[data-theme=dark]` rules that set its own colors, which would fight the theme's. The agent is told never to write `data-theme`, and the template check refuses it; that stays.
- **A file per mode** (theme.css and theme-dark.css). It is one more file for the agent, the Theme tab and the exports to keep in step, and the shared values would have to be repeated or split from the colors.
- **A setting for how the site chooses** (device, switch, menu). It is the site's markup, which the agent writes from the web-design skill after asking the maker (Q568), so a setting would only describe what the page already does.
- **Applying the choice from a site module.** Site modules start after the first paint (`spaka-start.js` is deferred), so the page would show the other mode first and then switch.

## Consequences

- `theme/theme-file.ts` reads and writes two blocks: `:root` for the values and the light colors, `:root[data-spaka-mode="dark"]` for the dark colors. The Theme tab's `theme:get` and `theme:apply` take the mode being set.
- The agent's instructions and the web-design skill describe the second block, the attribute and the two controls. The agent saves the palettes it makes with a `save_palette` tool, which writes them into the right block and keeps them among the website's palettes, a file kept for each website in Spaka's data beside its Site's own palette (Q566).
- A visitor's choice belongs to one site's address, as `localStorage` does. In the preview, whose address changes at each launch, it is forgotten from one launch to the next, which is harmless.
- A choice the visitor made is not a cookie and is not used for tracking, so it asks for no consent.
