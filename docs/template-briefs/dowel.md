# Dowel: brief

One of the six app templates of wave 1 (Q624-Q644), in batch 1: registrations for an event, with a waiting list (`app`). A visitor picks a session, sees what's left of each kind of place, registers in a short form and gets a code and a private link. When a session is full, the same form puts them on the waiting list and tells them their place in it; when someone cancels, the first person waiting moves up by themself and is told. It is **still**: no script. Its signature is the places drawn as a row of chairs, one filling at each registration, the last free one marked.

## The name

The sheet's working name, **Tinker**, is sold: Shopify's free theme "Tinker" (https://themes.shopify.com/themes/tinker), "Tinker – Car Repair and eCommerce Template" on ThemeForest (https://themeforest.net/item/tinker-car-repair-and-ecommerce-template/18209257) and "Tinker – Best Car Repairing Website Template" on TemplateMonster.

**Dowel** replaces it: the wooden peg that fits its hole, one place for one person, and what holds a chair together. Framer's marketplace has no template of that name, ThemeForest returns no result, Shopify's theme page is a 404, and site searches of Webflow, TemplateMonster and Wix found none (near names exist, Dwel and Dewel on Webflow, Doyel on TemplateMonster, none the same word). Also free on the same checks: **Thimble** (Mozilla's retired code editor of that name was not a template) and **Bobbin**. Rejected: Stub and Tally, Framer templates.

## Concept

**Fix-it Saturday**, the repair café of the **Elm Street Library**, 318 Elm Street, Kalamazoo, Michigan 49007, in its community room. On the second Saturday of each month, from 10:00 to 13:00, neighbors bring a broken lamp, a toaster, a torn jacket or a wobbly chair, and volunteer fixers mend it with them at the table. It's free. **Rosa Delgado** (she/her), the library's adult programs librarian, runs it. A search found no Elm Street Library in Kalamazoo and no Fix-it Saturday there.

- **Two kinds of place a session:** 24 "I'm bringing something" ("What are you bringing, and what's wrong with it?") and 8 "I can fix things" ("What can you fix? Lamps, sewing, small appliances, bikes…").
- **The sessions:** December 12 (small appliances and holiday lights), January 9, February 13 and March 13, 2027. What not to bring: microwaves, anything with gas, phone screens.
- **Codes:** each registration gets a short code, `FIX-4F7Q` (four letters and figures from an alphabet with no 0, O, 1 or I), said at the door.

The same tool suits a workshop, a free talk, a trial class, a club's outing, an open house, a tasting. The adaptation changes the sessions, the kinds of place and their numbers, the questions, what to bring and the confirmation's words.

## What people expect of such a tool

Nine event-registration tools read in December 2026 (help pages and public event pages): Luma, Meetup, Partiful, Eventbrite, Humanitix, Tito, Ticket Tailor, pretix and Zeffy. Their patterns, never their look or words:

| Pattern | Seen on | What Dowel does with it |
|---|---|---|
| A waiting list that moves up by itself, the person told | help.partiful.com/hc/en-us/articles/26503173407899, help.meetup.com/hc/en-us/articles/41229648295181 (offers with a deadline on eventbrite.com/features/waitlist and docs.pretix.eu/guides/email; by hand on help.luma.com/p/waitlist and help.tito.io) | It moves up by itself: a free event needs no deadline to claim |
| Places left by kind; a full kind turns the button into the waiting list | help.tito.io/en/articles/2032782, help.humanitix.com/en/articles/9181942, help.tickettailor.com/en/articles/2748053 | Each kind its own count and its own waiting list |
| No account: name and e-mail, a question or two, then a code and a calendar entry | help.luma.com/p/event-registration-process, zeffy.com (ticketing) | A short code, an `.ics`, one question per kind |
| A private link in the e-mail to manage your place | help.tito.io/en/articles/3586025, help.tickettailor.com/en/articles/8975333, help.humanitix.com/en/articles/8924075 | The private link: see it, cancel |
| A reminder before, with the link | help.luma.com/p/update-to-reminders-on-luma, help.humanitix.com/en/articles/8906262 | One, the day before |
| Check-in by name at the door, with an arrived count | help.luma.com/p/check-in-guests-for-in-person-events, help.humanitix.com/en/articles/8896580 | The maker marks came in the Content tab, by name or code |

**What it leaves out:** hold timers, racing offers and "only 2 left!" badges, which make a free library morning stressful; public guest lists, since patrons' privacy comes first; transferring a place, which skips the waiting list (canceling frees it for the next person, which is fairer); scanner apps, since 32 people fit on a name list.

**What none of them does, and Dowel does:** the reminder asks "Can't come after all? Free your place: the next person on the waiting list gets it." with the link that does it. And a place freed close to the start is not lost: the waiting list moves up until 18:00 the day before, when the reminders go; after that, a freed place stays open on the page for whoever walks in.

## Direction and move

- **Direction:** sturdy, practical and neighborly. A workbench in the library's back room, labels on everything.
- **Move:** local details. The home page opens on the next session as facts: its date in large slab figures, the hours, the room and the address, and its rows of chairs beside them, with "Register" under each kind.

## Type

On Google Fonts under the OFL, with Latin Extended. Neither is in the inventory.

| Role | Font | Setting |
|---|---|---|
| The session's date, page titles, the code | Zilla Slab | 600 and 700; the next session's date at `text-5xl md:text-6xl`, `leading-none`; the code in 700 at 2 rem, `tracking-[0.08em]` |
| Section titles, session titles | Zilla Slab | 600, `text-2xl` |
| Text, the form, the confirmation | Asap | 400 and 500 at width 100, 1.0625 rem, `leading-relaxed` |
| Labels, counts beside the chairs ("19 of 24 taken") | Asap | 600 at width 87.5 (`font-stretch: 87.5%`), 0.875 rem, `tabular-nums` |

Zilla Slab is a slab with a workshop's plainness and a little warmth, sturdy at the size of a date on a poster in the library's hall. Asap is a UI sans with slightly softened corners and a width axis, so labels narrow without a third family.

## Palette

Machine-tool green, the gray-green of old lathes and drill presses, on a pale tint of itself, with one tag red for the last free chair. **Light & dark**: it follows the visitor's device, and a switch in the footer lets the visitor choose, kept in their browser (Q568, Q682). Every pair below was measured (oklch to sRGB, then the WCAG formula).

**Light**

| Variable | Value | Use |
|---|---|---|
| `--theme-color-surface` | oklch(0.975 0.008 182) | the page |
| `--theme-color-surface-alt` | oklch(0.945 0.014 182) | the session cards, the form |
| `--theme-color-text` | oklch(0.25 0.025 182) | text, the chairs' outlines |
| `--theme-color-primary` | oklch(0.50 0.075 182) | machine green: chairs taken, buttons, links |
| `--theme-color-primary-content` | oklch(0.985 0.005 182) | text on it |
| `--theme-color-secondary` | oklch(0.87 0.035 182) | pale green: the code's tag, the waiting list's band |
| `--theme-color-secondary-content` | oklch(0.25 0.025 182) | text on it |
| `--theme-color-accent` | oklch(0.57 0.16 30) | tag red: the last free chair, "Last place" |
| `--theme-color-accent-content` | oklch(0.985 0.005 182) | text on it |
| `--theme-color-neutral` | oklch(0.27 0.03 182) | the footer |
| `--theme-color-neutral-content` | oklch(0.95 0.01 182) | text on it |
| `--theme-color-border` | oklch(0.86 0.018 182) | hairlines |

Text on the page 14.8:1; machine green on the page 5.4:1 and on the cards 4.9:1; white on it 5.5:1; tag red on the page 4.5:1 and white on it 4.6:1 (the red is a mark, its words in 600).

**Dark**

| Variable | Value |
|---|---|
| surface | oklch(0.2 0.02 182) |
| surface-alt | oklch(0.245 0.025 182) |
| text | oklch(0.94 0.01 182) |
| primary | oklch(0.74 0.08 182) |
| primary-content | oklch(0.2 0.02 182) |
| secondary | oklch(0.33 0.04 182) |
| secondary-content | oklch(0.94 0.01 182) |
| accent | oklch(0.72 0.14 32) |
| accent-content | oklch(0.2 0.02 182) |
| neutral | oklch(0.15 0.015 182) |
| neutral-content | oklch(0.92 0.01 182) |
| border | oklch(0.36 0.025 182) |

Text 15.2:1, green on the page 8.1:1, dark text on green 8.1:1, red on the page 6.9:1.

h 182 had no primary; it is low in chroma (0.075), far from Covered's bright jade (h 172) and Spindle's turquoise (h 190). The red is a mark only, as Kindly's wax and Taper's pole are. **Shapes:** `--theme-radius: 0.375rem`, `--theme-radius-field: 0.375rem`, `--theme-depth: 0`, `--theme-size: 0.25rem`, borders of 1 px; the code sits in a tag with a punched hole, drawn in CSS.

## Motion

**Still.** Hover and focus states only, 150 ms, `ease-out`, inside `@media (prefers-reduced-motion: no-preference)`. No `scripts/` folder. `template.json` sets a `shoot.clock` a few days before the first session, so the home shows it as next with its seeds' places.

**The signature: the chairs** (`parts/chairs.liquid`, drawn by a Liquid loop from a kind's total and taken; styles under `[data-chairs]`).
- A kind's places are a row of small folding chairs in inline SVG, 20 px wide, in rows of eight like a room's rows.
- A **taken** chair is filled machine green; a **free** one is its outline in text color.
- The **last free chair** is filled tag red, with "Last place" beside the row.
- **Full:** every chair filled, and behind the row, small stools for the people waiting ("2 waiting").
- After registering, the answer draws the row again with **your chair** marked by a ring and "Yours".
- Each row has its count in words for screen readers ("19 of 24 places taken"); the chairs are `aria-hidden`.

Under reduced motion only the 150 ms go. In edit mode the chairs show the seeds' counts.

## Screens

The header: the wordmark "Fix-it Saturday", "at the Elm Street Library", a link to the sessions. The footer: where (the room, the address, the bus line), who (Rosa, the library), contact, and what not to bring. The footer ends with the light/dark switch (Q682).

| Page | What it shows |
|---|---|
| Home `/` | The next session as facts with its chairs and Register for each kind; then the sessions after it as rows (date, theme, one line of chairs a kind, "Register" or "Waiting list") |
| A session `/sessions/<id>` (a record page of `sessions`) | The date, hours, room, the program (what the fixers can do, what not to bring), the chairs, and the form: name, e-mail, kind of place, the kind's question. When the chosen kind is full, the form says "This kind is full. Join the waiting list: you'll move up by yourself if a place opens." and its button says **Join the waiting list** |
| The private link `/registration?t=<token>` | The registration, its code, the session; **Cancel** (asked again in its row) or, waiting, **Leave the waiting list** with the rank ("You're 2nd") |

- **The answer to a registration** (`fragments/registered.liquid`): the code on its tag, "Show this code at the door, or just say your name.", the private link, "Add to my calendar", and the chairs with yours marked. On the waiting list: "You're 2nd on the waiting list for I can fix things. If a place opens before 18:00 the day before, it's yours and we'll e-mail you."
- **A canceled registration**, later: "You canceled this place. Thanks for freeing it."
- **After 18:00 the day before**, a freed place shows on the session as "1 place free: come by."

## Data

**Authored datasources**
- `event`, one record: name, host, room, address, bus line, the organizer's name, e-mail (where notices go), phone, code prefix (`FIX`).
- `sessions`: title, date, starts, ends, theme, program (Markdown), kinds (a list of the kinds this session has), closed (boolean), with a record page each.
- `kinds`: label ("I'm bringing something"), places a session, the question asked, a short note.
- `navigation`.

**Collected datasource** `registrations`, no review: name (required), e-mail (required), kind (choice), session (the session's id, given by the action), answer (Markdown, the kind's question). Maker's fields (`private: true`): `status` (choice: registered, waiting, canceled, came; default registered) and `code` (text). At the door the maker sets came in the Content tab.

**SQL**, `server/migrations/`:
- `0001-places.sql`: `places (session TEXT, kind TEXT, total INTEGER NOT NULL, taken INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (session, kind))`. The total comes from `kinds` the first time a session's kind is asked for, and follows the record if the maker changes it. A place is taken by `UPDATE places SET taken = taken + 1 WHERE session = ? AND kind = ? AND taken < total`: one change means registered, none means the waiting list, so two people can't both get the last place.
- `0002-waitlist.sql`: `waitlist (registration TEXT PRIMARY KEY, session TEXT, kind TEXT, joined TEXT)`, the rank being the order of `joined`.
- `0003-links.sql`: `links (token TEXT PRIMARY KEY, registration TEXT NOT NULL UNIQUE, created TEXT NOT NULL)`.
- `0004-reminded.sql`: `reminded (registration TEXT PRIMARY KEY, at TEXT NOT NULL)`.

When a registered person cancels before 18:00 the day before, their place passes straight to the first person waiting of the same kind (`DELETE … RETURNING` on the waiting list in the same batch): the count never drops in between, so a new registration can't jump the line.

**Seeds**, `server/seeds/0001-places.sql`: December 12 with 23 of 24 bringing (so the shoot shows the last place in red) and 8 of 8 fixing, two people waiting to fix; January 9 with 9 and 3. **Test records:** seven registrations (registered, waiting, canceled, one came at a past session), their codes and answers ("A 1970s desk lamp that flickers", "I can sew and fix zippers").

## Server modules

| Module | Kind | What it does |
|---|---|---|
| `places.ts` | load (`session`, or none for all upcoming) | Each kind's total, taken, left and waiting; whether the session is past, closed or past its waiting list's hour |
| `register.ts` | action, `answer = "registered"`, the default limit | Takes a place or joins the waiting list, adds the record with `data.add` (giving `status` and `code`), draws the token, sends the e-mails |
| `registration.ts` | load (`token`) | The registration, its session, its rank when waiting |
| `cancel.ts` | action, `answer = "canceled"` | Frees the place or leaves the list; moves the first person waiting up (`data.set` sets their status to registered) and e-mails them; `data.set` sets this one to canceled |
| `calendar.ts` | route | `/_server/calendar/<token>.ics`: the session, at the library's time, with the room and the private link |
| `remind.ts` | task, `schedule = "0 18 * * *"` | Each day at 18:00: for the sessions of the next day, one e-mail to each registered person not yet reminded |

The calendar file is an addition to the sheet, from what every tool read gives.

## E-mails

Through `@get-spaka/email`; kept and shown in the preview, never sent there (Q642). Without a key the answer on the page shows the code and the link.

1. **Registered:** the code, the session, the room, what to bring, the private link, "Add to my calendar".
2. **On the waiting list:** the rank, "You'll move up by yourself if a place opens before 18:00 on Friday.", the link to leave the list.
3. **Moved up:** "A place opened up for Fix-it Saturday, December 12. It's yours." with the code and the link to cancel if they can't come after all.
4. **Reminder**, the day before at 18:00: the time, the room, what to bring, and "Can't come after all? Free your place: the next person on the waiting list gets it." with the link.
5. **Notice to the organizer**, for each registration and each cancellation: who, which kind, what they bring, the counts.

## Flows

Played by `template:flows` in the preview, the Node export and under `wrangler dev` with a local D1, at a fixed clock:

1. Register: a chair fills, a record appears (registered, a code), two e-mails are kept, the private link opens it.
2. A kind full: the next registration joins the waiting list with its rank, the record says waiting.
3. Two registrations for the last place at once, for real, in parallel: one registered, one waiting, `taken` equal to `total`.
4. Cancel a registered place with people waiting: the first one moves up (record registered, the "It's yours" e-mail kept), the count unchanged, the second now first.
5. Cancel after 18:00 the day before: nobody moves up, the session shows a free place.
6. Leave the waiting list: the ranks behind move up by one.
7. Run `remind`: one e-mail for each registered person of tomorrow, none for waiting or canceled ones, none the second time.
8. Mark came in the Content tab (a test record's `status`): the session's list shows it.
9. The `.ics` reads as one event at the session's time, with the room.

## What varies

**Home (`/`), with the choices for the whole site**
- What happens when a kind is full?
  1. A waiting list that moves up by itself (as built).
  2. A waiting list the organizer moves by hand, in the Content tab (no e-mail on a status change until plugins have hooks, Q639).
  3. No waiting list: "Full", and the next session.
- Does each registration get a code?
  1. Yes, a short code said at the door (as built). 2. No, a name is enough.
- Is it free?
  1. Free (as built). 2. Paid at the door: a price per kind on the sessions and in the e-mails; paying online is a change of its own, not built.

**A session (`/sessions/<id>`)**
- How many kinds of place?
  1. Several, each with its question (as built). 2. One: no choice in the form, one row of chairs.

**The private link (`/registration`)**: no choice. **When removed:** canceling goes through the organizer by e-mail, the waiting list moves only by hand, `cancel` and `links` go.

## Its own blocks

- `events-dowel-next`: the next session as facts with its chairs.
- `events-dowel-sessions`: the upcoming sessions as rows, a line of chairs a kind.

## Images

One photo, in the footer: a repair café's table with a lamp opened up and tools around it, without faces, from Wikimedia Commons or Openverse. The chairs are the template's own drawing. No generated image.

## The guide says

`TEMPLATE.md` says before building that an app needs a server to be published; that e-mails go once the maker connects Resend or Postmark, and the app works before; and, when adapting, that the agent replaces the seeds' counts and the test records with the maker's own sessions and kinds of people, then calls `reset_database`. Its `app` field asks for the app version with the plan's slices 1 to 8.
