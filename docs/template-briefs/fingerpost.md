# Fingerpost: brief

One of the six app templates of wave 1 (Q624-Q644), in batch 1: a directory people search and add to (`app`). The list filters as the visitor types and taps, the address keeps the search so it can be shared, each entry has its page, and anyone can propose an entry or a correction, shown once the maker approves it. Each entry says in words whether it's open now, from its days, hours and season. A map stands beside the list (behind a button on a phone). It is **gentle**: its signature is the list reordering softly at each letter, the entries that leave fading out and those that stay sliding to their new place. Redone on direction A (Q711), written with Basecoat (ADR 0022): the list and the map side by side under a filter bar; its first version followed a website's rules (Q707).

## The name

The sheet's working name, **Furrow**, is sold: a free Framer template "Furrow" for a family farm (https://www.framer.com/marketplace/templates/furrow/) and "Furrow - Agriculture Investment HTML Template" on ThemeForest (https://themeforest.net/item/furrow-agriculture-investment-html-template/65164615).

**Fingerpost** replaces it: the signpost at a crossroads whose arms point to the places around, which is what a directory is. Framer has no template of that name, ThemeForest returns no result, Shopify's theme search finds none, and site searches of Webflow, Squarespace, Wix and TemplateMonster found none. Also free on the same checks: **Gazetteer** (a book of places with a short entry each; only "Gazette" templates exist) and **Milepost**. Rejected: Waymark, sold on Webflow; Pigeonhole, which also means to stereotype.

## Concept

**Hollis Farm Stands**, the farm stands, honor boxes, CSA farms and pick-your-own fields around Hollis, New Hampshire, and its neighbors Brookline, Amherst and Milford. It is kept by **Meg Thibodeau** (she/her), a volunteer who checks each listing once a season. A search found no directory of that name; the stands below are invented, and none bears the name of a real farm there.

Eight entries, for example: Pine Hollow Orchard (apples and cider, pick your own in September and October), Witch Brook Eggs (an honor box, every day, dawn to dusk), Two Ponds Farm (vegetables and a summer CSA), Ridge Road Maple (syrup, March and April at the sugarhouse, all year by the door), Sargent Hill Flowers, Birch Lane Honey, Long Meadow Greens and Muddy Brook Beef. Each says what it sells, how (farm stand, honor box, CSA, pick your own, a market), which days and hours, its season, how to pay (cash, card, SNAP/EBT), its address, and a photo or two.

The same tool suits a directory of craftspeople, associations, therapists, accessible places, a network's members. The adaptation changes what is listed, the filters, the fields of an entry and whether there is a map.

## What people expect of a directory

Nine directories read in December 2026: LocalHarvest, Psychology Today's therapist finder, NOFA-VT's farm directory, Open Food Network UK, HappyCow, Visit NC Farms, Directify, Finsweet's list filter for Webflow and Farm Fresh RI's closed guide. Their patterns, never their look or words:

| Pattern | Seen on | What Fingerpost does with it |
|---|---|---|
| The address holds the search | psychologytoday.com/us/therapists/ma/amherst, localharvest.org, visitncfarms.com/farms/our-farms-and-businesses, happycow.net | `/?q=eggs&how=honor-box&open=today`, pushed as the visitor filters; a shared address opens the same results |
| A few chips, a count, a clear-all, an empty state with a way out | psychologytoday.com, happycow.net, openfoodnetwork.org.uk/shops, finsweet.com/attributes/list-filter | Chips for what, how and when; "12 stands"; Clear all; an empty result that says what's near |
| A status word, beyond the hours | psychologytoday.com ("Accepting new clients"), openfoodnetwork.org.uk, happycow.net ("Open Now"), nofavt.org ("Season Open") | "Open now until 6", "Opens Saturday at 9", "Closed for the season, back in May" |
| Farm directories filter by how you buy | nofavt.org/find-organic-local-food/searchable-farms-producers-directory, localharvest.org, visitncfarms.com | How: farm stand, honor box, CSA, pick your own, market; and SNAP/EBT |
| The list first, the map second | psychologytoday.com, nofavt.org, openfoodnetwork.org.uk, directify.app/changelog | A Map toggle, the map loaded only then |
| A loop to propose and correct listings | nofavt.org ("Share Your Farm Info"), happycow.net ("Add listing"), visitncfarms.com ("Update this listing"), localharvest.org ("Listing last updated on…") | Propose a stand; "Suggest a correction" on every entry, through the same form, prefilled |

**What it leaves out:** reviews and stars, which need accounts and bring a small town's quarrels in; "verified", featured or paid listings, since the maker approves every one and a badge would make the others look doubtful; asking for the visitor's location or a radius, when everything is a few miles away (towns do it); numbered pages and spinners, since a few hundred entries filter in the page.

**What none of them does, and Fingerpost does:** today's status worked out from days, hours and a season kept as fields, not a line of hours that goes stale, with an "Open this weekend" chip; "Last checked in May" on each entry, from the maker's own check; and corrections sent through the proposal form, prefilled, which the maker reads and applies.

**A change from the sheet:** the sheet gave proposals a maker's field `verified`. Following the research, the brief replaces it with `checked`, the date the maker last checked the listing, shown as "Last checked", for proposals and entries alike.

## Layout pattern and signature (Q711, direction A)

Redone on direction A of the proposals (https://claude.ai/artifact/SF8wNHYPqaN9Li9PThyLVQ), as a product rather than a website (Q707): the list and the map side by side that Airbnb and Google Maps share.

- **Layout pattern:** under the app bar, a filter bar: the search field, then chips (Open now, This weekend, Takes SNAP/EBT, then what is sold, More ▾). Under it, the list on the left (the count, "Nearest first ▾", the stands as rows) and the map on the right, filling the rest of the screen, its pins the stands of the list. A row hovered or chosen marks its pin, and a pin chosen marks its row and opens a small card on the map.
- **Signature: the list reordering** as the visitor types or taps a chip, rows that stay sliding to their place, those that leave fading (View Transitions, `scripts/reorder.js`), kept from the first version.
- **The states at a glance:** each row's status as a badge with a dot: "Open until 6 pm" (success), "Opens Saturday 8 am" (warning), "Closed for the season" (muted).
- **Direction:** fresh and neighborly, a tool to find eggs on a Sunday. No headline search over a hero; the search is the filter bar's first field.

## Type (Q708)

**Schibsted Grotesk**, both roles, from Google Fonts under the OFL. No other app of wave 1 takes it.

| Role | Setting |
|---|---|
| A stand's name on its page (the screen's title) | 600, 24 to 28 px, `tracking-tight` |
| Rows' names, the count, the card's name | 600, 14 to 15 px |
| Text, chips, the form | 400 and 500, 14 px |
| Meta: town, what and how, distance, hours | 12 to 13 px, muted; distances and hours `tabular-nums` |

## Palette (Q708)

Leaf green on neutrals tinted toward it (h 120), and the states' colors (info, success, warning, error) that Spaka makes from the background, which the theme does not set (Q225, Q714). Open now is the success color, apart from the leaf of the accent. **Light & dark**: it follows the visitor's device, and a menu in the app bar lets the visitor choose, kept in their browser (Q568, Q682). An app uses six of the theme's colors (Q714); the other six are written so that theme.css stays whole, each equal to the value named. Every pair was measured (oklch to sRGB, then the WCAG formula).

| Variable | Light | Dark | Use |
|---|---|---|---|
| `--theme-color-surface` | oklch(0.985 0.004 120) | oklch(0.17 0.01 140) | the list, the app bar, the map's card |
| `--theme-color-surface-alt` | oklch(0.965 0.007 120) | oklch(0.205 0.012 140) | the filter bar's ground, chips, a hovered row |
| `--theme-color-border` | oklch(0.91 0.008 120) | oklch(0.30 0.014 140) | hairlines between rows, fields |
| `--theme-color-text` | oklch(0.22 0.02 140) | oklch(0.95 0.006 120) | text; the muted text is it mixed with the surface |
| `--theme-color-primary` | oklch(0.52 0.14 148) | oklch(0.72 0.15 148) | leaf green: a chosen chip, the chosen row's edge and pin, "Add a stand", the focus ring |
| `--theme-color-primary-content` | oklch(0.99 0.005 140) | oklch(0.16 0.02 145) | text on green |
| secondary, its content | = surface-alt, = text | | not used by Basecoat |
| accent, its content | = primary, = primary-content | | not used |
| neutral, its content | = text, = surface | | not used |

Text on the list 16.5:1, on the ground 15.6:1 (dark 16.5 and 15.5); green on the list 5.0:1, on the ground 4.7:1 (dark 8.2 and 7.6); its text on it 5.0:1 (dark 8.3). The proposals' green (lightness 0.55) is darkened to 0.52 so that white reads on it. The map's style is tinted at load to the surface, the ground and the border.

h 148 is no other app's (Shim h 264, Dowel h 32). **Shapes:** `--theme-radius: 0.5625rem`, borders of 1 px.

## Motion

**Gentle.** One script for the list, `scripts/reorder.js`, and the map's, `scripts/map.js`; Basecoat's transitions (chips, the sheet).

**The signature: the list reordering** (on `[data-reorder]`): the results are swapped by htmx as the visitor types (200 ms after the last key) or taps a chip, with the View Transitions API (htmx's `transition:true`). Each row carries `view-transition-name: stand-<id>`: a row that stays slides to its new place (300 ms, `ease-out`), one that leaves fades out (150 ms), one that comes fades in; the pins follow the list. Browsers without view transitions swap at once. `reorder.js` only keeps the address (`history.replaceState`) and the field's focus and caret through the swap.

**Under reduced motion** the swap is instant (`::view-transition-group(*) { animation: none }`). **In edit mode** no script runs: the list shows every stand, the map's place shows its static fallback (the stands' towns as a list of links).

## Screens

The app bar: the mark and "Hollis Farm Stands", "Kept by Meg Thibodeau", **Add a stand**, and the light/dark menu.

| Page | What it shows |
|---|---|
| Home `/` | The filter bar, then the list and the map side by side. Each row: a square photo, the name, the town · what · how, the status badge, the distance from Hollis and a price line where there is one. Under the list, "Know a stand that's missing? Add it. Meg checks each one before it shows." |
| A stand `/stands/<id>` (a record page of `stands`) | A sheet-like page: its photos as a strip, the name, the status badge, what it sells as badges, how, the week as a small table with today in bold, the season, how to pay, the address with Directions, contact, "Last checked in May", **Suggest a correction** |
| A proposed stand `/stand?id=<id>` | The same, for a proposal the maker approved, read through the `entry` load; no photo until the maker adds one |
| Add a stand `/add` | A card with the form in two steps: the stand (name, town, what, how, address), then when and how to pay (days, opens, closes, season, payments, a few words, the proposer's name and e-mail, never shown); then "Thanks. Meg checks every listing before it shows, usually within a week." |

- **Suggest a correction** opens `/add?corrects=<id>` filled in, with "What changed?". A correction never shows in the list.
- **The empty result:** an empty state in the list, "No stand sells honey on Mondays. 3 sell honey on other days." with a button that drops the day.
- **On a phone:** the list first, the filter chips as a scrolling row; a **Map** button kept at the bottom opens the map full screen, with **List** to come back; a stand's page in one column.
- **The map:** pins as small badges, green when open, muted otherwise; the chosen one in text color with its card. "Map data © OpenStreetMap contributors, OpenFreeMap" in its corner.

## Data

**Authored datasources**
- `stands`: name, town (choice), what (list), how (list), days (list), opens, closes, season from and to (months), year-round (boolean), pay (list), address, map link, latitude, longitude, phone, website, photos (images), checked (date), about (Markdown); a record page each at `/stands/<id>`.
- `directory`, one record: name, the area, who keeps it, e-mail (where notices go), the zone for "open now".
- `navigation`.

**Collected datasource** `proposals`, `review: true`: name (required), town, what, how, days, opens, closes, season from and to, pay, address, phone, website, about, the proposer's name and e-mail, corrects (the id of the stand it corrects, given by the form when there is one), what changed. Maker's fields (`private: true`): `checked` (date), `latitude` and `longitude` (numbers, for the map).

**SQL:** none. Nothing here is taken by two people at once.

**Test records:** three proposals: one waiting for review, one approved (a farm stand added by a neighbor, so the list shows one), one correction.

## Server modules

| Module | Kind | What it does |
|---|---|---|
| `search.ts` | load (`q`, `what`, `how`, `when`, `snap`), `cache = "1m"` | Mixes the authored stands with the approved proposals that correct nothing; matches words in the name, town, what and about; ands the groups of chips and ors within a group; works out each one's status at this minute, in the directory's zone; the count; for an empty result, what is near (the same without the last chip) |
| `entry.ts` | load (`id`) | One stand or approved proposal, with its status |
| `propose.ts` | action, `answer = "proposed"`, the default limit | Adds the proposal with `data.add`, as the form would, then sends the two e-mails. The form posts here, not to `/_data/proposals`, so that an e-mail can go: a collected form sends none until plugins have hooks (Q639) |

No task. The status rules: open days and hours within the season give "Open now until 6" or "Opens Saturday at 9"; out of season, "Closed for the season, back in May"; an honor box open dawn to dusk says "Honor box: open every day".

## The map

A choice the adaptation keeps or removes (the sheet asked the brief to check it):
- **MapLibre GL JS** (`maplibre-gl`, BSD-3-Clause, 6.20.0 today: 303 kB gzipped and a worker of about 560 kB) with **OpenFreeMap**'s vector tiles: no key, no account, no limit on views, commercial use allowed, attribution "OpenFreeMap © OpenMapTiles Data from OpenStreetMap" (openfreemap.org/tos). It comes as is, with no guarantee, run on donations.
- Its weight is why the map **loads after the list** (`scripts/map.js` imports MapLibre once the page is idle on a wide screen, or when the Map button is tapped on a phone), so the list shows and works first; until then its place shows the stands' towns. The `positron` style is tinted at load to the palette (land, water, roads), and pins are HTML markers.
- Set aside: Leaflet (43 kB) needs raster tiles, and OpenStreetMap's own tiles forbid heavy use and promise nothing to a business; Protomaps' hosted tiles are free only for non-commercial use. A file of tiles cut to the area (PMTiles) could replace OpenFreeMap later if it ever stops.

## E-mails

Through `@get-spaka/email`; kept and shown in the preview, never sent there. No private link here: a proposal is the maker's to check, and the proposer is told by e-mail when they leave one.

1. **To the maker**, for each proposal or correction: what was sent, "It's waiting in the Content tab, under Proposals."
2. **To the proposer**, if they gave an e-mail: "Thanks for adding Two Ponds Farm. Meg checks every listing before it shows."

## Flows

Played by `template:flows` in the preview, the Node export and under `wrangler dev` with a local D1, at a fixed clock:

1. Type "eggs": the results narrow to the stands that sell eggs, the count says so, the address holds `q=eggs`.
2. Tap Honor box then Open now at a Tuesday 10:00: only those open then remain; at Tuesday 20:00 the status words read "Opens Wednesday at 7".
3. Open a shared address with three filters: the same results, the same chips on.
4. An empty result offers what's near.
5. In January, a stand with a May to October season reads "Closed for the season, back in May".
6. Propose a stand: a record waiting for review, not in the list, two e-mails kept.
7. Approve it (its test record's status): it joins the list and opens at `/stand?id=`.
8. Send a correction of an entry: a record that never shows in the list.
9. Open the map: MapLibre loads then, one pin per stand with coordinates.

## What varies

**Home (`/`), with the choices for the whole site**
- Is there a map?
  1. Beside the list, loaded once the page is shown; on a phone behind a button (as built).
  2. No map: `scripts/map.js` and the package go, the coordinates stay unused.
- Who adds entries?
  1. Anyone proposes, the maker approves (as built).
  2. Only the maker: `/add`, `propose`, the proposals and the e-mails go; "Suggest a correction" becomes a mailto link.
- What does an entry say about when it's open?
  1. Days, hours and season, with today's status (as built).
  2. A line of text: for listings that aren't places with hours (associations, therapists), the When chips and the status go.

**A stand (`/stands/<id>`)**
- Photos?
  1. One to three per stand (as built). 2. None: the rows lose their square, the page sets the name larger.

**Add a stand (`/add`)**: no choice. **When removed:** as "Only the maker" above.

## Its own blocks

- `directory-fingerpost-split`: the filter bar, the list and the map side by side.
- `directory-fingerpost-row`: a stand's row with its status badge.

They go to the gallery's app blocks too (Q712).

## Images

Eight photos from Wikimedia Commons and Openverse, under licenses a business may use: a roadside farm stand with crates; an honor box of eggs with a cash tin; apples on the tree with ladders; a sugarhouse steaming; a flower stand of buckets; a CSA's boxes; honey jars in a window; greens at a market. No people's faces; no generated image.

## The guide says

`TEMPLATE.md` says before building that an app needs a server to be published; that e-mails go once the maker connects Resend or Postmark, and the app works before; that the map's tiles come from OpenFreeMap with no key and no guarantee; and, when adapting, that the agent replaces the stands and the test records with the maker's own listings and their fields. Its `app` field asks for the app version with the plan's slices 1 to 8, and `maplibre-gl` sits in `package.json` at its exact version.
