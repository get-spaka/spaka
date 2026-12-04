# Dowel: brief

One of the six app templates of wave 1 (Q624-Q644), in batch 1: registrations for an event, with a waiting list (`app`), written with Basecoat (ADR 0022). A visitor sees the next session's cover beside its registration panel, picks a kind of place in a segmented control, registers in a short form and gets a code and a private link. When a kind is full, the same form puts them on the waiting list and tells them their place in it; when someone cancels, the first person waiting moves up by themself and is told. It is **still**. Its signature is the registered people's initials stacked beside the places left. Redone on direction A (Q711), without the first version's chairs; it followed a website's rules (Q707).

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

## Layout pattern and signature (Q711, direction A)

Redone on direction A of the proposals (https://claude.ai/artifact/SF8wNHYPqaN9Li9PThyLVQ), as a product rather than a website (Q707): the event page that Luma and Partiful share, without the grid of chairs (Matt, 2026-12-04).

- **Layout pattern:** two columns on the first screen. On the left, the cover: a square in tomato with the session's date set large, the series' name, and under it who runs it and what not to bring. On the right, the registration panel: the session's title, its date, hours and place as facts with small icons, a **segmented control** for the two kinds of place ("I'm bringing something" / "I can fix things"), what is left of the chosen kind, and the form. Under them, the next sessions as rows.
- **Signature: the people stacked.** Beside the count, the registered people's initials as overlapping avatars with "Ana, Tom and 21 others", then the places left in words ("1 place left"; "Full · 2 waiting"). Only first names and initials show, never a surname or an e-mail: the library's patrons stay private (as built, no public guest list).
- **Direction:** warm and practical, a neighbor's invitation. No "How it works" in steps, no biography; Rosa is an avatar and one line.

## Type (Q708)

**Instrument Sans**, both roles, from Google Fonts under the OFL. No other app of wave 1 takes it.

| Role | Setting |
|---|---|
| The cover's date | 700, 40 px, `leading-none`, `tracking-tight` (the screen's one large figure) |
| The session's title in the panel | 600, 24 px, `tracking-tight` |
| Facts, rows' titles | 600, 14 to 15 px |
| Text, the form, the confirmation | 400 and 500, 14 px |
| Meta, counts, the code | 12 to 13 px; counts and the code `tabular-nums`, the code 600 with `tracking-wider` |

## Palette (Q708)

Tomato on warm neutrals tinted toward it (h 50), and the states' colors (info, success, warning, error) that Spaka makes from the background, which the theme does not set (Q225, Q716): open in success, last places in warning, full in error. **Light & dark**: it follows the visitor's device, and a menu in the app bar lets the visitor choose, kept in their browser (Q568, Q682). An app uses six of the theme's colors (Q716); the other six are written so that theme.css stays whole, each equal to the value named. Every pair was measured (oklch to sRGB, then the WCAG formula).

| Variable | Light | Dark | Use |
|---|---|---|---|
| `--theme-color-surface` | oklch(0.985 0.004 50) | oklch(0.17 0.01 40) | panels, the app bar |
| `--theme-color-surface-alt` | oklch(0.965 0.008 50) | oklch(0.21 0.012 40) | the ground, the segmented control's track, rows hovered |
| `--theme-color-border` | oklch(0.91 0.01 50) | oklch(0.31 0.014 40) | hairlines, fields |
| `--theme-color-text` | oklch(0.22 0.015 40) | oklch(0.95 0.008 50) | text; the muted text is it mixed with the surface |
| `--theme-color-primary` | oklch(0.56 0.2 32) | oklch(0.70 0.17 34) | tomato: the cover, the main button, the chosen kind, the focus ring |
| `--theme-color-primary-content` | oklch(0.99 0.005 50) | oklch(0.17 0.02 40) | text on tomato, the cover's date |
| secondary, its content | = surface-alt, = text | | not used by Basecoat |
| accent, its content | = primary, = primary-content | | not used |
| neutral, its content | = text, = surface | | not used |

Text on the panel 16.6:1, on the ground 15.7:1 (dark 16.5 and 15.3); tomato on the panel 4.9:1, on the ground 4.6:1 (dark 6.7 and 6.2); its text on it 5.0:1 (dark 6.7). The proposals' tomato (lightness 0.61) is darkened to 0.56 so that white reads on it.

h 32 is no other app's (Shim h 264, Fingerpost h 148). **Shapes:** `--theme-radius: 0.625rem`, borders of 1 px, one soft shadow on the panel.

## Motion

**Still.** Basecoat's own transitions (the segmented control, a dialog), 150 ms; no `scripts/` folder. `template.json` sets a `shoot.clock` a few days before the first session, so the cover shows it as next with its seeds' places, one place left among the bringers.

Under reduced motion Basecoat's transitions go. In edit mode the panel shows the first kind chosen.

## Screens

The app bar: the mark and "Fix-it Saturday · Elm Street Library", and the light/dark menu. Under the page, one muted line: the address, the bus line and the library's phone.

| Page | What it shows |
|---|---|
| Home `/` | The next session: the cover and the registration panel side by side, then "Next sessions" as rows (the date as a small calendar tile, the theme, the hours, a meter with "9 of 24", **Register** or **Waiting list**) |
| A session `/sessions/<id>` (a record page of `sessions`) | The same cover and panel for that session; the program under the cover (what the fixers can do, what not to bring) |
| The private link `/registration?t=<token>` | A card: the registration, its code in a field, the session's facts; **Cancel** (a dialog that asks again) or, waiting, **Leave the waiting list** with the rank ("You're 2nd") |

The kind is a link (`?kind=`), so the page works with no script; the segmented control swaps the panel's count and question with htmx.

- **A full kind:** the count turns to a "Full · 2 waiting" badge, an alert says "This kind is full. Join the waiting list: you'll move up by yourself if a place opens.", and the button says **Join the waiting list**.
- **The answer to a registration** (`fragments/registered.liquid`) replaces the form: a success badge, the code large in its field ("Show this code at the door, or just say your name."), the private link with a Copy button, "Add to my calendar", and your initials joining the stack ("You, Ana and 22 others"). On the waiting list: "You're 2nd on the waiting list for I can fix things. If a place opens before 18:00 the day before, it's yours and we'll e-mail you."
- **A canceled registration**, later: an empty state, "You canceled this place. Thanks for freeing it."
- **After 18:00 the day before**, a freed place shows on the panel as a badge, "1 place free: come by."
- **On a phone:** one column: the cover as a short band with the date, the facts, the segmented control, the stack, the form; a bar kept at the bottom ("Sat, Dec 12 · 1 place left", **Register**), safe-area insets respected.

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

1. Register: the count drops and the stack grows, a record appears (registered, a code), two e-mails are kept, the private link opens it.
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
  1. Several, each with its question (as built). 2. One: no segmented control, one count and one stack.

**The private link (`/registration`)**: no choice. **When removed:** canceling goes through the organizer by e-mail, the waiting list moves only by hand, `cancel` and `links` go.

## Its own blocks

- `events-dowel-panel`: a session's cover and registration panel, with the segmented control and the stack.
- `events-dowel-sessions`: the next sessions as rows with their meters.

They go to the gallery's app blocks too (Q712).

## Images

None: the cover is the accent and the date, Rosa an avatar of her initials. A maker who wants a photo puts it on the cover, under a tint of the accent so the date still reads.

## The guide says

`TEMPLATE.md` says before building that an app needs a server to be published; that e-mails go once the maker connects Resend or Postmark, and the app works before; and, when adapting, that the agent replaces the seeds' counts and the test records with the maker's own sessions and kinds of people, then calls `reset_database`. Its `app` field asks for the app version with the plan's slices 1 to 8.
