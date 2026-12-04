---
name: app-design
description: How an app looks and is written with Basecoat — read before an app's first page, a change of its style, or any of its components.
---

# An app's design

An app is a tool a visitor operates: they book, sign up, vote, take a place. It is scanned and used, not read from top to bottom, and should pass for a product people already use (Cal.com, Luma, Linear), never for a website (Q707). Its components are Basecoat's (ADR 0022), not daisyUI's: package.json's `spaka` field says `"kit": "basecoat"`, which Spaka writes with set_kit, never you.

The web-design skill's rules for contrast and for light and dark still hold. Its moves, heroes and website sections do not: an app has none of them.

Start an app's screens from the gallery's app blocks (Q717), found with `find_blocks` and put in with `use_block` as the gallery skill says. They come in these kinds: `app-shell` (app bars, sidebars, a bar at the bottom on a phone), `app-controls`, `app-forms` (steps, settings), `app-tables`, `app-lists`, `app-stats`, `app-calendar`, `app-boards`, `app-messages`, `app-panels` (a record's details, a summary, a confirmation), `app-access` (a link by e-mail, a code), `app-states` (empty, full, done, error) and `app-map`. They hold examples written in the markup, with no datasource: replace each example list with a loop over the app's `load` or its records, and its texts with the app's.

## 1. The shell

- **A short app bar**: the mark and name, one line of where or who, at most one action. No navigation of pages that do not exist.
- **The tool on the first screen**, in a panel or in columns (a booking panel, a list beside a map, a cover beside a registration panel), on a quiet ground (`bg-muted`). Nothing to scroll past before it.
- **No showcase**: no hero, no "How it works" in steps, no testimonials, no biography with a photo. What a visitor needs to know (where, when, the policy) is one line in the tool or a muted line under it.
- **The signature**: one detail of the tool that is this app's alone (a day drawn as a ruler, the list reordering as you type), small and inside the tool, never an animated banner. Movement stays still or gentle.

## 2. Type and color

- **One interface family** for both roles: Geist, Inter, Inter Tight, Instrument Sans, Figtree, Hanken Grotesk, Schibsted Grotesk or Plus Jakarta Sans. No display face, slab or serif.
- **A small scale**: text at 14 or 15 px (`text-sm`), labels and meta at 12 or 13 (`text-xs`), one title of 24 to 32 px per screen, weights 400 to 600, `tracking-tight` on the title only.
- **Tabular figures** (`tabular-nums`) wherever times, prices, counts or dates line up.
- **Neutrals** slightly tinted toward the accent's hue: surface, its alternate, border, text.
- **One clear accent**, the primary, chroma 0.14 or more, for the main action, the selection and the focus ring, in few places.
- **States** apart from the accent, as a badge or a dot: free or open in `success`, last places in `warning`, full or closed in `error` or muted.

Write the palette with save_palette, as for any website.

## 3. The names of colors

Every color comes from the theme through Basecoat's names, never daisyUI's (no `base-100`, no `btn-primary`) and never a hard-coded one:

| Name | What it is |
|---|---|
| `background`, `foreground` | the surface and its text |
| `card`, `popover` | a panel's ground (the surface) |
| `muted`, `muted-foreground` | the quiet ground, and the secondary text (`text-muted-foreground`) |
| `primary`, `primary-foreground` | the accent and the text on it |
| `secondary`, `accent` | neutral grounds: a quiet button, a hovered row |
| `border`, `input`, `ring` | borders, fields' borders, the focus ring |
| `destructive` | a dangerous action, a problem |
| `success`, `warning`, `error`, `info` | the states |

For example `bg-muted`, `text-muted-foreground`, `border-border`, `bg-primary text-primary-foreground`, `text-success`. Radii: `rounded-md`, `rounded-lg`, `rounded-xl`, which follow the theme's.

## 4. The components

Basecoat's components are plain HTML with a class and `data-` attributes; Spaka loads its stylesheet and its script. Restyle them through the theme, never imitate them in utilities.

**Button**: `<button class="btn">Book</button>` is the primary. `data-variant` is `secondary`, `outline`, `ghost`, `link` or `destructive`; `data-size` is `xs`, `sm`, `lg`, or `icon`, `icon-sm`, `icon-lg` for an icon alone (with `aria-label`). A link styled as a button is `<a class="btn" data-variant="outline" href="…">`.

**Segmented control**, for a choice of a few options, never a select:

```html
<div class="button-group" role="group" aria-label="Length">
  <button class="btn" data-variant="secondary" aria-pressed="true">30 min</button>
  <button class="btn" data-variant="outline" aria-pressed="false">1 h</button>
</div>
```

The chosen one is `secondary` with `aria-pressed="true"`, the others `outline`.

**Badge**, for a state: `<span class="badge" data-variant="secondary">7 free</span>`; with `outline`, `destructive`, or a state's color in utilities (`bg-success/15 text-success`).

**Card**, a panel:

```html
<article class="card">
  <header><h2>Your details</h2><p>You'll get a private link to move or cancel.</p></header>
  <section>…</section>
  <footer><button class="btn">Book this time</button></footer>
</article>
```

`data-size="sm"` makes it tighter.

**Item**, a row to choose among many, with its details:

```html
<a class="item border-primary bg-primary/5" data-variant="outline" href="?service=fit" aria-current="true">
  <section><h3>Full fit</h3><p>Saddle, reach, cleats</p></section>
  <aside class="text-right tabular-nums"><strong>$300</strong><p>2 h</p></aside>
</a>
```

`data-variant` is `outline` or `muted`; `data-size` is `sm` or `xs`; a `<figure>` first holds an image or an icon. The chosen one carries `aria-current="true"` and shows it with `border-primary bg-primary/5`.

**Field**, a label and its input:

```html
<div class="field">
  <label for="name">Name</label>
  <input id="name" name="name" type="text" required>
</div>
```

Inputs, `textarea` and `select` inside `.field` are styled by it; alone, give them `class="input"` (or `textarea`, `select`). A checkbox or switch goes inside its label: `<label><input type="checkbox" role="switch"> Remind me</label>`. A form of more than three fields opens in a sheet, a dialog or a second step, not under the tool.

**Tabs**:

```html
<div class="tabs" id="days">
  <nav role="tablist" aria-orientation="horizontal">
    <button type="button" role="tab" id="days-tab-1" aria-controls="days-panel-1" aria-selected="true" tabindex="0">Today</button>
    <button type="button" role="tab" id="days-tab-2" aria-controls="days-panel-2" aria-selected="false" tabindex="-1">Tomorrow</button>
  </nav>
  <div role="tabpanel" id="days-panel-1" aria-labelledby="days-tab-1" tabindex="-1">…</div>
  <div role="tabpanel" id="days-panel-2" aria-labelledby="days-tab-2" tabindex="-1" hidden>…</div>
</div>
```

`data-variant="line"` on the `nav` underlines the selected tab. When each tab is its own address or htmx swaps the panel, write links styled as a segmented control instead.

**Alert**, a problem next to what caused it: `<div class="alert" data-variant="destructive" role="alert"><h2>That time was just taken</h2><section>Pick another one below.</section></div>`.

**Progress**: `<div class="progress" role="progressbar" aria-valuenow="60" aria-valuemin="0" aria-valuemax="100"><span style="width: 60%"></span></div>`.

**Avatar**: `<span class="avatar">IM</span>` or with an `<img>`; `data-size` is `sm` or `lg`. Stacked ones: `<div class="flex -space-x-2">` with `ring-2 ring-background` on each.

**Empty**, what will appear and how to add the first:

```html
<div class="empty">
  <header><figure>…an icon…</figure><h2>No ideas yet</h2><p>Be the first to add one.</p></header>
  <section><button class="btn">Add an idea</button></section>
</div>
```

**Table**: `<table class="table">` with `thead`, `tbody`, and `tabular-nums` on the figures.

**Dialog**, opened by a button:

```html
<button class="btn" data-variant="outline" onclick="document.getElementById('policy').showModal()">Cancellation policy</button>
<dialog id="policy" class="dialog" aria-labelledby="policy-title">
  <div>
    <header><h2 id="policy-title">Cancellation policy</h2><p>Free up to 24 hours before.</p></header>
    <section>…</section>
    <footer><button class="btn" onclick="this.closest('dialog').close()">Got it</button></footer>
  </div>
</dialog>
```

`class="sheet"` instead of `dialog` slides it in from the side. Also: `.kbd`, `.skeleton`, `.tooltip` (`data-tooltip="…"` on any element), `.toast`.

Basecoat's script sets up what enters the page, from htmx too: write no script of your own for these.

## 5. The states

Draw each one in the tool's place, never as a page of its own: full of examples; empty; full, with the waiting list or the next free time; sent, with the private link to keep; a problem next to its cause; the private link unknown, cancelled or past.

## 6. On a phone

The same tool in one column: choices as horizontal chips or a strip of days, the list first and the map behind a button, and the action in a bar kept at the bottom (`sticky bottom-0`, with `pb-[env(safe-area-inset-bottom)]`) that says what will happen ("Book Wed 9 at 10:30").

## 7. The check

Look at each page with look_at_preview, light and dark, at desktop and phone width: does it pass for a product? A hero, a showcase section, a website's font or a washed-out color is a fault to fix.
