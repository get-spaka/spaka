---
status: accepted (2026-12-04, Q710)
---

# Apps are styled with Basecoat, websites with daisyUI, one kit per project

The first three app templates (Shim, Dowel, Fingerpost) were built with daisyUI, like every website ([ADR 0006](0006-tailwind-and-daisyui-themed-through-css-variables.md)), and read as websites. An app is a tool a visitor operates: a booking panel, a filter bar, lists with a state on each row, a side sheet, an empty or full state. daisyUI's components are made for websites and have no such pieces. Basecoat, which ADR 0006 set aside as young, has them in the look people know from shadcn/ui: Item, Empty, Sheet, Sidebar, Command, Toast, Progress, Table, Field, Input Group. In December 2026 it is at 1.3.0, MIT, and still maintained.

- **A project has one kit**, decided when it is made: an app (category `app`, or an app the maker asks for without a template) is made with Basecoat, and a website with daisyUI. The two use the same class names (`.btn`, `.card`, `.badge`, `.input`, `.tabs`, `.alert`), so they never share a page.
- **Basecoat takes Spaka's theme** the way daisyUI does. Its variables (shadcn's: `--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--ring`, `--radius`…) are pointed at the theme's (`--theme-color-*`, `--theme-radius`, `--theme-font-body`) by a bridge. Changing the theme in the Theme tab restyles it, in light and dark.
- **Its dark variant is Spaka's own.** Basecoat's sources say `dark:` means `html.dark *`; Spaka compiles them with its own variant, the shown mode's attribute ([ADR 0017](0017-light-and-dark-in-one-theme-css.md)), so a site with Light & dark switches as daisyUI's do.
- **It is compiled from its sources**, which are Tailwind with `@apply`, as daisyUI's plugin is compiled now: once for the preview, which serves it like `daisyui.css`, and for the classes used at export. Its components go below the site's own `@layer components`, as daisyUI's do.
- **Its script** initialises the components that need one (dropdown, select, tabs, popover, toast, command) on whatever enters the page and tears down what leaves it, through a MutationObserver. It holds with htmx swaps and with the preview rendering a page again.
- **Checked on 2026-12-04** with a spike: Basecoat 1.3.0's sources compiled by Tailwind 4.1 with the bridge and Spaka's dark variant, Shim's booking screen drawn with its components on a theme.css with a dark block, in both modes.

## Consequences

- The preview serves the project's kit, and the builders compile it. The agent's instructions, the web-design and site-scripts skills and `template:check` know which kit a project has and say its classes.
- The Theme tab's style values (Q225-Q228: the corners of buttons and fields, relief, density, borders) are translated for Basecoat, or some are not offered for an app; the slice that builds it decides.
- The status colors (Q225) stay derived from the background; Basecoat's `--destructive` and the app's states (free, full, waiting, open, closed) use them.
- The gallery's blocks are written with daisyUI, for websites; the app blocks (Q712) are written with Basecoat.
- A project does not change kits. A maker who wants one would ask the agent to rewrite its classes, which no tool supports.

## Considered options

- **daisyUI for apps too, restyled.** No second kit to maintain. But every app would rebuild the pieces daisyUI lacks, and keep a website's look by default, which is how the first three were built.
- **shadcn/ui itself.** It is React, and a Spaka site is Liquid and htmx with no framework in the page.
- **Both kits on every page under a prefix.** daisyUI 5 has a prefix option, Basecoat has none. Two kits on one page would double the stylesheet and leave the agent two vocabularies to choose from at every element.
- **The maker switches kits in the settings.** A switch would have to rewrite every class of every page. It is left out until a maker needs it.
