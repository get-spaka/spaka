---
name: web-design
description: Spaka's rules for a website's design — read before a new page, a change of style, or a script.
---

# A website's design

The maker should open their site and feel it was made for their business, by a studio, this year. A site reaches that by a **direction** held everywhere: decided once, before theme.css, and kept by every later page, section and script.

These rules are a website's. An app, written with Basecoat (package.json's `"spaka": { "kit": "basecoat" }`), follows the app-design skill instead; only this skill's rules for contrast and for light and dark hold for it too.

## 1. The direction

Before the theme, decide from what the maker said (and guess the rest):

- **The business's character**: who comes, what for, and how the place feels. A notary's calm, a bakery's warmth at dawn, a tattoo studio's edge, a wedding's tenderness.
- **The direction**, in three or four words that follow from it: "graphic and loud", "bright and playful", "warm, handmade, generous", "precise and airy", "dark and intimate", "quiet and literary". Two businesses of different characters never share a direction.
- **One strong move**: the thing a visitor remembers, chosen from the list below by the character. Everything around it stays quiet, so the move carries. Each move is a hero of the gallery, which carries it among its tags: the home page opens on it.

The move follows the business's character, never its trade alone: every trade fits several moves, and two businesses of one trade open differently when their characters differ. Read the character in the maker's words (what they stress, who comes, how they speak of the place): a barbershop with loud music and a crowd opens on giant type, a family hairdresser on its local details; a vineyard that receives guests on picture first, a winemaker of natural wines among friends on a dark statement.

| Move | For a character that is | For example | The hero made for it |
|---|---|---|---|
| giant type | loud, graphic, sure of itself | a blackwork tattoo studio, a record shop, a boxing gym, a street-food stand | one huge headline across the width, no picture |
| full-bleed photo | generous, sensory, about a place | a restaurant, a hotel, a farm, a wedding in a garden | a photograph filling the first screen, the text over its foot |
| picture first | open, scenic, unhurried | a gîte, a vineyard, a wedding in the mountains, a sailing school | a wide picture, the headline below it |
| split screen | bright, bold in one color | a children's activity, a festival, a juice bar, an ice-cream shop | half picture, half a panel in the primary color |
| dark statement | nocturnal, intimate, edgy | a cocktail bar, a club, a cinema, a late-night tattoo parlour | a dark screen, one statement, one accent |
| index | precise, methodical, sober | a notary, an architect, an accountant, a dental clinic | the services as a numbered index |
| overlap | layered, creative, artful | a design studio, a gallery, a florist, a hair salon with a signature style | a panel over the picture's edge |
| magazine serif | quiet, literary, refined | a bookshop, a fashion label, a tea room, a winemaker's estate | a very large serif beside a tall picture |
| picture mosaic | abundant, with much to show | a bakery, a photographer, a tattoo studio known for its portfolio, a market stall | the headline beside a mosaic of pictures |
| local details | neighbourly, practical, everyday | a corner bakery, a hairdresser, a cobbler, a pharmacy | the headline beside the hours and address |
| friendly checklist | reassuring, helpful, warm | a dog walker, a tutor, a cleaner, a climbing gym for children | the headline over three promises with ticks |

**Done when** you can say the direction and its move in one sentence, and each choice below follows from it.

## 2. Type

- One or two Google Fonts under the OFL, loaded by the `@import` on theme.css's first line: a heading font with the direction's character (a grotesque with quirks for graphic, a condensed or extended sans for loud, a rounded or humanist sans for friendly, a slab for sturdy and practical, a mono as an accent for technical, a high-contrast serif for literary or luxurious), and a body font made for reading, or one family in two weights. A serif is one voice among these, not the default for a site that should look careful. Choose among Google Fonts' many families for this character, as a type designer would, and give each a fallback stack.
- A contrasted scale: the hero's headline far larger than the body (`text-5xl md:text-7xl` and beyond for a display move, `tracking-tight` at that size), section headings a clear step below, body text at `text-base` or `text-lg` in lines of 60 to 75 characters (`max-w-prose`).
- Headings say something about this business ("Bread out of the oven at 6"), with a small label above them when a reader needs the section's name.

## 3. Color

- Four to six colors in the theme, each with a role: the surface and its alternate, the text, the primary that carries the brand, and a secondary and accent used sparingly. One color dominates; the accent is rare (one button, a mark, a rule).
- Light or dark by character: daylight businesses on a light surface; a bar, a cinema, a night event on a dark one.
- A light surface follows the direction too, like the fonts: pure white or a cool grey for the precise and the graphic, a pale tint of the primary's own hue for the bright and the playful, a warm paper only for the warm or the literary. Its alternate (`--theme-color-surface-alt`) is a step of the same family.
- Text on its surface, and each `-content` on its color, reads at a contrast of 4.5:1 or more.
- The four style values (`--theme-radius-field`, `--theme-depth`, `--theme-size`, `--theme-border`) follow the direction too: square and flat for precise, pill and raised for friendly, fine borders for quiet, bold ones for graphic.

### Light & dark

When the maker asks for a light and a dark mode, the second palette is the same site at another hour, not another brand: the same hues in their roles, the primary a little lighter on a dark surface (a deeper one on a light surface), a dark surface tinted by the primary's hue rather than pure black, text off-white rather than pure white. Each palette is written with `save_palette`: the light one at `root`, the dark one at `dark`.

Then ask the maker, in one question card, how visitors get one mode or the other:

1. Their device's mode (recommended): nothing to add, the site follows the phone or computer.
2. A switch in the header, light or dark.
3. A switch in the footer.
4. A menu in the footer: light, dark, or the device's.

A maker may also want the switch in a menu of the header, or the menu in the header: write what they say. The control goes in the shared header or footer part, so it is on every page, with its words in the page's language. It needs no script: Spaka keeps the visitor's choice and shows it from the first frame.

```html
<!-- A switch: the moon shows in the light mode, the sun in the dark. -->
<button type="button" data-spaka-mode-set="toggle" class="btn btn-ghost btn-circle btn-sm" aria-label="Light or dark mode">
  <svg class="size-5 dark:hidden" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/></svg>
  <svg class="hidden size-5 dark:block" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
</button>

<!-- A menu. -->
<select data-spaka-mode class="select select-sm w-auto" aria-label="Appearance">
  <option value="device">Device</option>
  <option value="light">Light</option>
  <option value="dark">Dark</option>
</select>
```

Buttons of their own work too: `data-spaka-mode-set="light"`, `"dark"` or `"device"`, each told `aria-pressed` when chosen. Tailwind's `dark:` follows the mode shown: use it only for what differs beyond the colors (an icon, a picture), since the colors already come from the theme.

## 4. Layout and rhythm

- Ask for the hero by its move, the move's own words first: `{ kind: "hero", query: "giant type hero, graphic and loud" }`, and place the block made for it. When the move you chose needs a layout no hero has, place the nearest and rewrite its structure for the move: the hero is the one block whose structure you may change (the gallery skill).
- Choose the other blocks by the direction: put its words in each `find_blocks` query, so the sections share one character. They keep their structure (the gallery skill); the theme and `styles/site.css` make them this site's.
- Sections alternate in density and background: text sections on the surface and its alternate, then a band of color or a full-bleed image. Generous space between them (`py-20 md:py-32`), more for a calm direction.
- One section breaks the grid, on the home page: asymmetric columns, an oversized number or word, or the overlap hero when it is the move.
- Text sits on a strong left edge; a centered column suits the hero and the closing call. One primary action per screen.
- On a phone the page is designed, not shrunk: headings sized for it, tap targets of 44 px, nothing wider than the screen.
- Every `<img>` narrower than the page says its width on each screen in `sizes`, so the browser downloads the copy that fits: `sizes="(min-width: 768px) 50vw, 100vw"` in one of two columns, `sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"` in a grid of three, `sizes="96px"` for an avatar. A full-width image needs none.
- The top image of a page, the largest thing on its first screen, gets `fetchpriority="high"` so it arrives first; every other image below it may wait with `loading="lazy"`.

## 5. Movement, by character

How much a site moves follows its character, from still to orchestrated:

| Character | Examples | Movement |
|---|---|---|
| Still | a notary, an accountant, a clinic | hover and focus states only, 150 to 200 ms transitions |
| Gentle | a café, a salon, a florist, a shop | sections rising softly as they scroll into view (CSS `view()` timeline), images fading in |
| Expressive | a restaurant at night, a portfolio, a studio | smooth scrolling (Lenis), a heading arriving word by word (Splitting), a carousel by touch (Embla) |
| Orchestrated | an event, a launch, an architecture or design studio | one moment the page is built around: the hero's letters arriving, a WebGL background (OGL), an image moving with the scroll (`Motion.scroll`); calm everywhere else |

- One orchestrated moment a page at most; durations of 0.4 to 0.9 s, easing out.
- CSS first (scroll-driven animations, `@starting-style`, transitions), then the libraries the site-scripts skill lists: Motion, Lenis, Splitting, Embla, OGL. GSAP stays out: its licence excludes tools like Spaka.
- Reduced motion is the floor: under `prefers-reduced-motion: reduce` the page is complete and still.
- The site-scripts skill has the rules every script and stylesheet keeps: read it before writing one.

## 6. What reads as generic

Each of these makes a site look like any site; write its alternative instead:

- **The gradient of every AI site** (purple into blue, gradient text in a heading): one flat brand color, a gradient only between the theme's own colors when the direction calls for it.
- **The tasteful default** (cream paper, a very large serif headline, a muted dark red or brown, a small spaced-out label above it, whatever the business): the colors, fonts and move of this business's own character; keep that look for the few that are truly literary or luxurious.
- **The warm off-white of every site** (a cream surface, `#FAF7F2` or near it, whatever the direction): the surface family of the direction, from section 3.
- **Three equal cards with an icon each**: a numbered list, a split of text and image, or one large item and two small.
- **Everything centered**: a strong left edge, the center kept for the hero and the closing call.
- **Glass and glow** (frosted panels, neon shadows, blurred blobs): solid surfaces, depth from the theme's `--theme-depth`.
- **The same fade-up on every block**: movement on the few things that matter, by the table above.
- **Stock smiles** (people at a laptop, a handshake): the place, the work, the product, in one consistent light.
- **Words that fit any business** ("Welcome to our website", "Elevate your experience", "seamless"): this business's facts, in its own voice.

## 7. Look at it

Once a new page is written, look at its first screen with `look_at_preview`.

**Done when** the move shows on that screen, every text reads against its background, and nothing from section 6 is left.
