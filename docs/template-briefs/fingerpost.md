# Fingerpost: brief

One of the six app templates of wave 1 (Q624-Q644), in batch 1: a directory people search and add to (`app`). The list filters as the visitor types and taps, the address keeps the search so it can be shared, each entry has its page, and anyone can propose an entry or a correction, shown once the maker approves it. Each entry says in words whether it's open now, from its days, hours and season. A map opens behind a toggle. It is **gentle**: its signature is the list reordering softly at each letter, the entries that leave fading out and those that stay sliding to their new place.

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

## Direction and move

- **Direction:** fresh, open-air and neighborly. A painted board by the road, the kind that says EGGS and points down a lane.
- **Move:** the search as the headline. The home page opens on a short line and the search field set large, the chips under it, the count, then the stands. Typing is the first thing to do.

## Type

On Google Fonts under the OFL, with Latin Extended. Neither is in the inventory.

| Role | Font | Setting |
|---|---|---|
| The search field, the page's line, stands' names | National Park | 700 and 800; the search field at `text-3xl md:text-5xl`; names at `text-xl`, `tracking-tight` |
| Chips, the count, the status word | National Park | 600, 0.9375 rem; the status in 700 |
| Text, entries' descriptions, the form | Vollkorn | 400 and 600, 1.125 rem, `leading-relaxed`, `max-w-prose` |
| Days, hours, prices | Vollkorn | 600 with lining figures (`lnum`) |

National Park was drawn after the routed wooden signs of the US National Park Service: open, sturdy, readable from a car. It is the board by the road. Vollkorn, "wholemeal" in German, is a warm serif made for reading, for a stand's few sentences about itself.

## Palette

Sprout green as a ground, a soil brown for text and bands, on a pale green-white. **Light & dark**: it follows the visitor's device, and a switch in the footer lets the visitor choose, kept in their browser (Q568, Q682). Every pair below was measured (oklch to sRGB, then the WCAG formula).

**Light**

| Variable | Value | Use |
|---|---|---|
| `--theme-color-surface` | oklch(0.985 0.01 116) | the page |
| `--theme-color-surface-alt` | oklch(0.955 0.02 116) | entries' cards, the form |
| `--theme-color-text` | oklch(0.27 0.035 70) | soil: text |
| `--theme-color-primary` | oklch(0.74 0.16 116) | sprout green: chips chosen, the main buttons, "Open now", map pins; always under soil text, never text itself |
| `--theme-color-primary-content` | oklch(0.27 0.035 70) | soil on sprout |
| `--theme-color-secondary` | oklch(0.34 0.035 75) | soil: the footer band, the map toggle chosen |
| `--theme-color-secondary-content` | oklch(0.96 0.012 116) | text on it |
| `--theme-color-accent` | oklch(0.46 0.10 120) | leaf: links in text, the status word when open |
| `--theme-color-accent-content` | oklch(0.985 0.01 116) | text on it |
| `--theme-color-neutral` | oklch(0.27 0.035 70) | the header's rule, the closed status |
| `--theme-color-neutral-content` | oklch(0.95 0.01 116) | text on it |
| `--theme-color-border` | oklch(0.88 0.02 116) | hairlines |

Soil on the page 14.5:1; soil on sprout 6.8:1; leaf on the page 6.7:1; text on the soil band 10.5:1. Sprout on the page is 2.2:1: it is a ground under soil text, never a text color.

**Dark**

| Variable | Value |
|---|---|
| surface | oklch(0.2 0.02 100) |
| surface-alt | oklch(0.245 0.025 100) |
| text | oklch(0.94 0.015 110) |
| primary | oklch(0.8 0.17 116) |
| primary-content | oklch(0.2 0.02 100) |
| secondary | oklch(0.32 0.03 75) |
| secondary-content | oklch(0.94 0.015 110) |
| accent | oklch(0.82 0.13 116) |
| accent-content | oklch(0.2 0.02 100) |
| neutral | oklch(0.15 0.015 100) |
| neutral-content | oklch(0.92 0.01 110) |
| border | oklch(0.35 0.025 100) |

Text 15.2:1, sprout on the page 10:1, dark text on sprout 10:1.

h 116 had no primary: Ruled's highlighter (h 110) is a ground behind ink, Reel's chartreuse (h 123) is on black. **Shapes:** soft and outdoorsy: `--theme-radius: 0.75rem`, chips and buttons as pills (`--theme-radius-field: 9999px`), `--theme-depth: 0`, `--theme-size: 0.25rem`, borders of 1 px.

## Motion

**Gentle.** One script, `scripts/reorder.js`, and CSS; no library for the list.

**The signature: the list reordering** (on `[data-reorder]`).
- The results are swapped by htmx as the visitor types (200 ms after the last key) or taps a chip, with the View Transitions API (htmx's `transition:true`).
- Each entry's card carries `view-transition-name: stand-<id>`: a card that stays slides to its new place (300 ms, `ease-out`), one that leaves fades out (150 ms), one that comes fades in. The count changes with them.
- Browsers without view transitions swap at once; the result is the same.
- `reorder.js` only pushes the address (`history.replaceState`) and keeps the field's focus and caret through the swap.

**Around it:** the chips fill with sprout on choice (150 ms); the map's panel slides open (250 ms). Nothing else moves.

**Under reduced motion** the swap is instant (`::view-transition-group(*) { animation: none }`). **In edit mode** no script runs: the home shows the whole list, the search field empty, every entry complete.

## Screens

The header: the wordmark "Hollis Farm Stands", "Farm stands, honor boxes and CSAs around Hollis, New Hampshire", and **Add a stand**. The footer: who keeps it (Meg, a volunteer), how listings are checked, contact. The footer ends with the light/dark switch (Q682).

| Page | What it shows |
|---|---|
| Home `/` | The search field large; chips: What (vegetables, fruit, eggs, meat, dairy, maple, honey, flowers), How (farm stand, honor box, CSA, pick your own, market), When (open now, open this weekend), SNAP/EBT; the count, Clear all, **List / Map**; the stands as cards: name, town, status word, what and how in short, a photo |
| A stand `/stands/<id>` (a record page of `stands`) | Its photos, what it sells, how, the days and hours as a small week, the season, how to pay, the address with a map link, contact, "Last checked in May", **Suggest a correction** |
| A proposed stand `/stand?id=<id>` | The same part, for a proposal the maker approved, read through the `entry` load (collected records have no record pages); no photo until the maker adds one in an entry |
| Add a stand `/add` | The form: name, town, what, how, days, opens, closes, season, address, how to pay, a few words, the proposer's name and e-mail (never shown); then "Thanks. Meg checks every listing before it shows, usually within a week." |

- **Suggest a correction** opens `/add?corrects=<id>` with the entry's values filled in, and a field "What changed?". A correction never shows in the list: the maker reads it in the Content tab and changes the entry (or asks the agent to).
- **The empty result:** "No stand sells honey on Mondays. 3 sell honey on other days." with a link that drops the day.
- **The map:** the stands that have coordinates as pins in sprout, a pin's card on tap; under it, "Map data © OpenStreetMap contributors, OpenFreeMap". A proposal shows on the map once the maker gives it coordinates.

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
- Its weight is why the map **loads only when the visitor opens it** (`scripts/map.js` imports MapLibre then), so the list stays light. The `positron` style is tinted at load to the palette (land, water, roads), and pins are HTML markers.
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
  1. Behind a toggle, loaded on demand (as built).
  2. No map: `scripts/map.js` and the package go, the coordinates stay unused.
- Who adds entries?
  1. Anyone proposes, the maker approves (as built).
  2. Only the maker: `/add`, `propose`, the proposals and the e-mails go; "Suggest a correction" becomes a mailto link.
- What does an entry say about when it's open?
  1. Days, hours and season, with today's status (as built).
  2. A line of text: for listings that aren't places with hours (associations, therapists), the When chips and the status go.

**A stand (`/stands/<id>`)**
- Photos?
  1. One to three per stand (as built). 2. None: the cards and the page set the name larger.

**Add a stand (`/add`)**: no choice. **When removed:** as "Only the maker" above.

## Its own blocks

- `directory-fingerpost-search`: the search field, chips, count and results, for a site that wants its directory on another page.
- `directory-fingerpost-card`: a stand's card with its status word.

## Images

Eight photos from Wikimedia Commons and Openverse, under licenses a business may use: a roadside farm stand with crates; an honor box of eggs with a cash tin; apples on the tree with ladders; a sugarhouse steaming; a flower stand of buckets; a CSA's boxes; honey jars in a window; greens at a market. No people's faces; no generated image.

## The guide says

`TEMPLATE.md` says before building that an app needs a server to be published; that e-mails go once the maker connects Resend or Postmark, and the app works before; that the map's tiles come from OpenFreeMap with no key and no guarantee; and, when adapting, that the agent replaces the stands and the test records with the maker's own listings and their fields. Its `app` field asks for the app version with the plan's slices 1 to 8, and `maplibre-gl` sits in `package.json` at its exact version.
