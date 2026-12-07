# Spaka v2: fitting an image in its frame

## Status (2026-12-07): Done, checked on test images and on the templates' own

| Part | Done |
|---|---|
| The framing formula, shared between the preview and the writing (`apps/desktop/src/shared/frame.ts`) | ✅ |
| The writing as Tailwind classes of the `<img>`, by display format (`main/editing/edits.ts`, action `image-frame`) | ✅ |
| The panel in the preview, the drag, the live preview (`preload/editor/editor.ts`) | ✅ |
| Unit and end-to-end tests (`e2e/media.e2e.ts`) | ✅ |
| A try on the templates' images (rounded corners, hover effects) | ✅ 2026-12-07: Corner, Aspect, Taper, Bolster; an arch fixed (below); `e2e/image-frame-templates.e2e.ts` |

## The need

On a selected image, the bar offered only "Replace…". When the image does not have its frame's proportions, nothing let the maker choose what shows of it without going through the agent.

## What is done (Q547)

The "Adjust the image" button opens a panel below the image:

- a zoom slider, from 100 to 300%;
- nine buttons in a square: where the image is held in its frame;
- the frame's proportions, from widest to tallest: Auto (the shape the page gives), 16:9, 3:2, 4:3, 1:1, 3:4, 2:3, 9:16;
- Reset, Cancel, Save;
- at the top, "For": Desktop, Tablet, Phone, all ticked at first.

While the panel is open, the image can also be dragged within its frame. Each gesture shows on the image itself; Save writes once (one version), Cancel or Escape put the image back as it was.

## The choices

- **Only images written in the template for a single place.** An image of a list or a record shares its `<img>` with all the others: no button, that is the agent's job.
- **Everywhere, unless excepted.** The setting applies to all three formats; the format the preview shows is always ticked, and unticking the others sets the image separately on that format. For another format, show it in the preview and reopen the panel. Three independent settings: too much to keep in mind. A single one for all: it overwrote what the templates plan by screen width (about one image in five).
- **Written as Tailwind classes of the `<img>`**, marked important (`object-cover!`, `aspect-[4/3]!`, `[transform:scale(1.4)]!`…) to win over the template's without reading or removing them. Phone < 768 px (`max-md:`), tablet up to 1023 px (`md:max-lg:`), desktop from 1024 px (`lg:`). Each format has its whole setting under its variant; identical neighbors share it (`max-lg:`, `md:`), and all three identical have none.
- **The live preview** goes through the image's `style`, as `important`, while the setting is made; on Save the rendering replaces it with the classes, which the preview's Tailwind compiles.
- **The zoom is enough on its own**: `transform: scale(z)` from the held point, and `clip-path: inset(…)` which trims the image back to its frame. Parts cut: left = x·(1 − 1/z), right = (1 − x)·(1 − 1/z), likewise in height. The image's rounded corners are carried into the `clip-path`'s `round`, divided by z.
- **Dragging**: Δx = dx / (frame width − z × displayed image width); an axis with no margin does not move.
- **This is not the inspector** the decisions set aside: one more panel of the bar, for a single thing.

The image's description (`alt`) is not in the panel: it stays the file's, in the media library.

"Show it whole" was tried then removed: empty bands around a photo, and one more choice to understand. The panel leaves the way of filling to the template (a logo shown whole stays so) and sets "fill" only if proportions would distort the image.

The format is the page's width, not the device chosen in the bar: a published website knows only the width it has. The panel says so in a line when the device is rotated.

| Preview view | Width | Format set |
|---|---|---|
| Phone, upright | 393 px | Phone |
| Phone, rotated | 852 px | Tablet |
| Tablet, upright | 820 px | Tablet |
| Tablet, rotated | 1180 px | Desktop |

A zoomed image overflows its frame for the layout, even when trimmed to the eye: measured in tablet view, a full-width image takes the page from 820 to 1027 px at 160%, 1568 px at 300%. Nothing set on the image prevents it. The base stylesheet (`ZOOMED_IMAGE`, `packages/runtime/src/theme.ts`) therefore has the element containing the image cut what overflows; `body` is excluded. The displayed format is read from the classes' width queries (`matchMedia`), not from `innerWidth`, which grows with the overflow on mobile: that is what closed the panel around 150%.

## Known limits

- The element containing a zoomed image also cuts what overflowed from it otherwise (a neighbor's shadow or decoration).
- A zoomed image placed directly in `body` is not cut.

- The proportions have no effect where the template sets the width and the height.
- The corners carried under a zoom are those of the format displayed at the time of the setting.
- A theme that moves Tailwind's breakpoints moves the formats with them.
- A hover effect that enlarges the image overflows the trimming if the parent does not already cut.
- CSS background images are not concerned.
- An image without a size of its own (some SVGs) cannot be dragged.

## Checking

`pnpm check`, then `pnpm exec vitest run --config e2e/vitest.config.ts media visual-editing images-field`; capture of the panel in `e2e/.runs/image-frame.png`.

## The try on the templates' images (2026-12-07)

Each image zoomed to 135%, held by its top right corner, then saved, on four templates:

- **Aspect, Taper, Bolster** (corners of 4 to 12 px; Bolster's image also absolute on a desktop): the frame keeps its size, the corners stay round, Bolster's desktop placing holds.
- **Corner's arch** (`rounded-t-full rounded-b-box`) became a taller curve once zoomed. The image's own corners were scaled with it, on top of the cut's. Now the cut carries the corners alone (`rounded-none!` on a zoomed image with corners), and a `rounded-full`'s endless corners are written `9999px` rather than `12427555.56px`. The panel also reads the corners once, as the template gives them: read again at Save, they were the squared ones, and the cut was written without them. The arch's outline is now the same before and after, line by line.
- **Hover effects**: every image of the templates with one is a list's or a record's (`{{ post.cover }}` and the like), which the panel does not offer (that is the agent's). Nothing to try by hand.
