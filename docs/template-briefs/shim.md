# Shim: brief

One of the six app templates of wave 1 (Q624-Q644), in batch 1: appointments with one person (`app`), written with Basecoat (ADR 0022). A visitor picks a service, a day and a time in one booking panel, gives their name in its second step, and gets a private link to move or cancel. The day before, a reminder goes out. It is **still**. Its signature is the ruler of the day, kept small above the times, where the chosen time is marked by a plumb line. Redone on direction A (Q711); its first version followed a website's rules (Q707).

## The name

The sheet's working name, **Saddle**, the seat of a bike and a seat taken one rider at a time, is sold by no one, but it has near names: Webflow lists "The Saddle Framework", a free cloneable class system for building Webflow sites (https://webflow.com/made-in-webflow/website/the-saddle-framework), TemplateMonster sells SaddleUp, a riding-school template, and WordPress has the theme Horse Saddle. ThemeForest (https://themeforest.net/search/saddle), Shopify's theme store (themes.shopify.com/themes/saddle is a 404) and Framer's marketplace have none.

**Shim** replaces it (Q681, Matt, 2026-12-03): the thin wedge a fitter puts under a cleat to set a foot true, as the studio sets a rider. It is free on the same checks (Framer, ThemeForest, Shopify, and site searches of Webflow, TemplateMonster, Squarespace and Wix), with no near name. Dowel and Peg were found free too; Dowel goes to the registrations app.

## Concept

**True Line Bike Fit**, the one-person studio of **Ines Marlow** (she/her) at 214 Pine Street, Unit B, Fort Collins, Colorado 80524, in a former tire shop by the rail line. Ines was a physical therapist before she fit bikes; she works one to one, by appointment only. A search found no studio of that name.

- **Full fit**, 2 hours, $300: an interview, flexibility checks, saddle height and setback, reach and drop, cleats, and a fit sheet to keep.
- **Fit check**, 45 minutes, $95: for riders fitted in the last two years, with a new saddle, a new bike or a new pain.
- **Cleat setup**, 30 minutes, $70: new shoes or pedals, set to how the rider's feet and knees track.
- **Bike-buying consult**, 1 hour, $120: bring the geometry of the bikes you're weighing.

**Her week:** Tuesday to Friday, 9:00 to 12:30 and 13:30 to 18:00; Saturday, 8:00 to 13:00. Closed Sunday and Monday. **The rules:** Mountain Time, times every quarter hour, 15 minutes kept free after each appointment, booked at least 18 hours ahead, open six weeks ahead. Moving or canceling is free until 12 hours before; after that, a phone call. **Time off:** December 24 to January 1, "Closed for the holidays", and February 15 to 19, "At a fitting course in Boulder".

The same tool suits anyone who sees people one at a time: a hairdresser working alone, an osteopath, a coach, a private tutor, a photographer's sittings, a tattoo artist's consultations. The adaptation changes the services, the week, the time off, the rules, the form's questions and the tone of the e-mails.

## What people expect of such a tool

Ten booking tools read in December 2026: Calendly, Cal.com, SavvyCal, Acuity Scheduling, Square Appointments, Fresha, Setmore, TidyCal, Google Calendar's appointment schedules and Microsoft Bookings. Their patterns, never their look or words:

| Pattern | Seen on | What Shim does with it |
|---|---|---|
| The service first, then a time, then a short form, then a review of it all | fresha.com (help center, how clients book), squareup.com/help/article/5353, setmore.com/guides/booking-page-setup | The services are the way in; the confirmation repeats service, day, time, place and price |
| Times in a stated time zone; for a meeting in person, the place's zone | calendly.com/help/time-zones-overview, help.tidycal.com (FAQ), savvycal.com | The studio's zone, named once above the week ("Times are Mountain Time") |
| A few limits set once: a buffer, a minimum notice, how far ahead | calendly.com/help/how-to-use-buffers, cal.com/features/buffers-and-limits, docs.savvycal.com/article/26, support.google.com/calendar/answer/10729749 | `booking-rules`, one record; the buffer belongs to each service |
| Moving or canceling yourself, by a link in every message, with a cutoff | help.acuityscheduling.com, calendly.com/help (cancel and reschedule links), squareup.com/help/us/en/article/5493, Microsoft Bookings FAQ | The private link in the confirmation and in the reminder, the cutoff said in words |
| A calendar file with the confirmation, and reminders | TidyCal FAQ, Microsoft Bookings FAQ, acuityscheduling.com/learn/email-notifications-for-clients, Google's appointment schedules | An `.ics` behind "Add to my calendar"; one reminder, sent before the cutoff |
| Name and e-mail, plus a question or two per service | cal.com/help/event-types/booking-questions, TidyCal FAQ, Google's appointment schedules | Name, e-mail, an optional phone, and "Anything Ines should know?" |

**What it leaves out:** deposits, saved cards and no-show fees, which need a payment service, refunds and disputes (a policy in words does the calm version); visitor accounts, which the private link replaces; choosing a staff member, since there is one person; text-message reminders, which cost money and depend on each country's rules.

**What none of them does, and Shim does:** a day with no free time says why ("Closed for the holidays. Back January 2.") and a week with none points to the next free time, instead of a grayed-out calendar. Every message carries the same private link and the same cutoff, and the reminder always arrives before the cutoff, so nobody is told to change a booking they can no longer change.

## Layout pattern and signature (Q711, direction A)

Redone on direction A of the proposals (https://claude.ai/artifact/SF8wNHYPqaN9Li9PThyLVQ), as a product rather than a website (Q707): the booking panel that Cal.com, Calendly and Fresha share.

- **Layout pattern:** one panel in three columns on the first screen, on the alternate ground: Ines and the services (each an item with its length and price), the month (free days tinted, days off struck), and the chosen day's times. Choosing a time opens the details (name, e-mail, phone, a note) in the same panel, as its second step. Nothing to scroll past before it.
- **Signature: the ruler of the day**, kept small at the head of the times' column: a bar from opening to closing, taken spans hatched, lunch a gap, and the chosen time marked by a plumb line in cobalt. It is `aria-hidden`; the times below it are the controls.
- **Direction:** precise and calm, a tool a fitter would use herself. No hero, no index of numbered services, no biography in the footer: Ines is an avatar and one line beside her name.

## Type (Q708)

**Geist**, both roles, from Google Fonts under the OFL. No other app of wave 1 takes it.

| Role | Setting |
|---|---|
| The panel's one title ("Book a fitting") | 600, 24 px (`text-2xl`), `tracking-tight` |
| Columns' heads, the services' names, the month | 600, 15 px |
| Text, the form, the confirmation | 400 and 500, 14 px (`text-sm`) |
| Meta: lengths, the zone, the policy line | 400, 12 to 13 px, `text-muted-foreground` |
| Times, prices, days of the month | `tabular-nums` |

## Palette (Q708)

Cobalt on cool neutrals tinted toward it (h 265), and the states' colors (info, success, warning, error) that Spaka makes from the background, which the theme does not set (Q225, Q714). **Light & dark**: it follows the visitor's device, and a menu in the app bar lets the visitor choose, kept in their browser (Q568, Q682). An app uses six of the theme's colors (Q714); the other six are written so that theme.css stays whole, each equal to the value named. Every pair was measured (oklch to sRGB, then the WCAG formula).

| Variable | Light | Dark | Use |
|---|---|---|---|
| `--theme-color-surface` | oklch(0.985 0.003 265) | oklch(0.17 0.012 268) | panels, the app bar, popovers |
| `--theme-color-surface-alt` | oklch(0.965 0.006 265) | oklch(0.205 0.014 268) | the ground behind the panel, quiet buttons, free days |
| `--theme-color-border` | oklch(0.915 0.008 265) | oklch(0.30 0.014 268) | hairlines, fields |
| `--theme-color-text` | oklch(0.22 0.02 268) | oklch(0.95 0.006 265) | text; the muted text is it mixed with the surface |
| `--theme-color-primary` | oklch(0.52 0.2 264) | oklch(0.68 0.16 264) | cobalt: the chosen service, day and time, the main button, the focus ring, the plumb line |
| `--theme-color-primary-content` | oklch(0.99 0 0) | oklch(0.16 0.02 268) | text on cobalt |
| secondary, its content | = surface-alt, = text | | not used by Basecoat |
| accent, its content | = primary, = primary-content | | not used |
| neutral, its content | = text, = surface | | not used |

Text on the panel 16.6:1, on the ground 15.7:1 (dark 16.5 and 15.5); cobalt on the panel 5.5:1, on the ground 5.2:1 (dark 6.5 and 6.1); its text on it 5.6:1 (dark 6.6).

h 264 is no other app's (Dowel h 32, Fingerpost h 148). **Shapes:** `--theme-radius: 0.5rem`, borders of 1 px, one soft shadow on the panel.

## Motion

**Still.** Basecoat's own transitions (hover, focus, a sheet opening), 150 ms, and nothing else; no `scripts/` folder. `template.json` sets a `shoot.clock` on a Tuesday morning, so the month shows free days ahead and the seeds' taken times.

Under reduced motion Basecoat's transitions go. In edit mode the panel shows the first service and the first free day chosen.

## Screens

The app bar: the mark and "True Line Bike Fit", "214 Pine Street, Fort Collins", a "Mountain Time" badge and the light/dark menu. Under the panel, one muted line: the policy and Ines's phone. No footer of its own beyond the address and the credits' link.

| Page | What it shows |
|---|---|
| Home `/` | The panel. Left: Ines (avatar, "Bike fitter · by appointment"), "Book a fitting", the services as items, the chosen one outlined in cobalt. Middle: the month (‹ ›), free days tinted, today dotted, days off struck, a legend line ("Dec 24 – Jan 1: closed for the holidays"). Right: "Wed, Dec 9" with a "7 free" badge, the ruler, then the free times as a grid of buttons; the chosen one shows "Next" beside it |
| The details (second step, `/book/<service>?start=…`) | The same panel: a summary column (service, day, time, place, price, "Change"), and the form as fields; "Book this time" |
| The private link `/appointment?t=<token>` | A card: "Your full fit, Tuesday December 8 at 10:00", the address, what to bring; **Move** (the panel's month and times again, posting to `move`) and **Cancel** (a dialog that asks again); past the cutoff, an alert with the phone number instead |

Service, day and time are links (`?service=&day=`), so the page works with no script; htmx swaps the month and the times' column (`hx-get`, `hx-target`, `hx-push-url`) for a quick step.

- **The answer to a booking** (`fragments/booked.liquid`) replaces the form in the panel: a success badge, the summary, "Keep this link: it's how you move or cancel." with the private link in a field and a Copy button, "Add to my calendar" (the `.ics`), what to bring. With no e-mail key, it is the only copy, and it says so.
- **A time taken meanwhile:** an alert over the times, "Someone took 10:00 a moment ago.", and the day's times again.
- **A day or a month with nothing free:** the times' column is an empty state, "Nothing free on Thursday." or "Nothing free in December. The next free time is Tuesday, January 5 at 9:00." with a button to it.
- **The private link, later:** canceled, past or unknown, each an empty state in the card ("This link doesn't match a booking. Check the e-mail you got, or call Ines.").
- **On a phone:** one column: Ines and the services as horizontal chips, a strip of days (‹ › for the month), the ruler and the times; a bar kept at the bottom ("Wed 9 · 10:30 · Full fit · $300", **Continue**), safe-area insets respected. The details open in a sheet from the bottom.

## Data

**Authored datasources**
- `studio`, one record: name, the person, address, map link, phone, e-mail (where the studio's notices go), photo.
- `services`: name, summary, minutes, buffer minutes, price, what to bring (Markdown), with a record page each at `/book/<id>`.
- `hours`: day (choice, Monday to Sunday), opens and closes as `09:00`; two records for a day with a lunch break.
- `time-off`: from, to, the note shown.
- `booking-rules`, one record: zone (`America/Denver`), step (15), minimum notice in hours (18), weeks open (6), change cutoff in hours (12), the policy in one sentence.
- `navigation`.

**Collected datasource** `appointments`, no review (no page lists them): name (required), e-mail (required), phone, note (Markdown), service (the service's id, given by the action). Maker's fields (`private: true`): `start` (text, `2026-12-08T10:00`, in the studio's zone) and `status` (choice: booked, canceled, came, no-show; default booked). The maker marks came or no-show in the Content tab after the day.

**SQL**, `server/migrations/`:
- `0001-holds.sql`: `holds (quarter TEXT PRIMARY KEY, appointment TEXT NOT NULL)`, one row per quarter hour an appointment and its buffer hold, indexed by appointment. A booking inserts all its quarters in one statement: the primary key refuses a second booking of any of them, so two people never get the same time.
- `0002-links.sql`: `links (token TEXT PRIMARY KEY, appointment TEXT NOT NULL UNIQUE, created TEXT NOT NULL)`, the private links; a token is 24 random bytes in base64url.
- `0003-reminded.sql`: `reminded (appointment TEXT PRIMARY KEY, at TEXT NOT NULL)`, so a reminder never goes twice.

**Seeds**, `server/seeds/0001-week.sql`: holds for seven appointments over the coming week, written from SQLite's date functions (`date('now', 'weekday 2')` for the next Tuesday), so the week shows taken times whichever day the preview's database is made. **Test records:** six appointments for the Content tab, two past (came, no-show), three booked, one canceled, dated in the shoot clock's week.

## Server modules

| Module | Kind | What it does |
|---|---|---|
| `free-times.ts` | load (`service`, `week`) | The week's days in the studio's zone: opening hours less time off, lunch and minimum notice; for each quarter, free if the service and its buffer fit before the next taken quarter or closing; the note of a closed day; the next free time when the week has none. Not cached |
| `book.ts` | action, `answer = "booked"`, the default limit (5 in 10 minutes) | Checks the time is still free by the rules, inserts its quarters, adds the record with `data.add` (giving `start` and `status`), draws the token, sends the two e-mails; on a conflict, answers the day's free times |
| `appointment.ts` | load (`token`) | The appointment, its service, whether it can still change |
| `move.ts` | action, `answer = "moved"` | Inserts the new quarters, then deletes the old ones, in one batch; `data.set` changes `start`; e-mails both |
| `cancel.ts` | action, `answer = "canceled"` | Deletes the quarters; `data.set` sets `status` to canceled; e-mails both |
| `calendar.ts` | route | `/_server/calendar/<token>.ics`: one appointment, in the studio's zone, with the address and the private link in its description (`ical-generator`, as Swash) |
| `remind.ts` | task, `schedule = "0 18 * * *"` | Each day at 18:00, the website's time (Q654): one e-mail for each booked appointment of the next day not yet reminded |

`server/lib/` holds the time arithmetic, the token and the e-mails' texts, shared by the modules. A move or cancel past the cutoff is refused by the action itself, not only hidden on the page. The cutoff (12 hours) always falls after the reminder (18:00 the day before) for every hour the studio opens.

## E-mails

Through `@get-spaka/email`, `send(mail, env)`, from the plugin's address; in the preview each is kept and shown in the Content tab's E-mails, never sent (Q642). Without a key the app works: the answer on the page carries the private link.

1. **Confirmation**, to the rider: "Your full fit, Tuesday December 8 at 10:00". The summary, the address, what to bring, the private link, "Add to my calendar", the policy.
2. **Notice**, to the studio's e-mail: who, which service, when, their note; "It's in the Content tab, under Appointments."
3. **Reminder**, the day before at 18:00: the time, the address, what to bring, and "You can still move or cancel until 22:00 tonight." with the link.
4. **Moved**, to both: the old time struck, the new one.
5. **Canceled**, to both: what was canceled, and a link to book again.

## Flows

Played by `template:flows` in the preview, the Node export and under `wrangler dev` with a local D1 (Q631), at a fixed clock:

1. Book a full fit: its quarters and buffer leave the week, a record appears (booked, its start), two e-mails are kept, the private link opens the appointment.
2. Two bookings of the same time at once, for real, in parallel: one is booked, the other is told the time was taken, and the holds are unchanged.
3. A booking that would run into another's buffer is refused.
4. Move to another free time: the old quarters are free again, the new ones taken, `start` changed, two e-mails kept.
5. Cancel: the quarters are free, `status` is canceled, two e-mails kept; the link then says the fitting was canceled.
6. A move past the cutoff is refused, with the phone number.
7. Run `remind`: one e-mail for each of tomorrow's booked appointments, none for a canceled one, none the second time.
8. The `.ics` reads as one event at the right time in Denver's zone, with the address.
9. A day of time off shows its note and no tick; a week with nothing free names the next free time.
10. A sixth booking from one visitor in ten minutes is refused by the limit.

## What varies

The choices the guide asks before adapting, the first as built.

**Home (`/`), with the choices for the whole site**
- Where does the appointment happen?
  1. At the studio (as built).
  2. At the client's place: an address field, and a travel time added to each service's buffer.
  3. Online: a video-call link, from `studio`, in the confirmation and the reminder, and no address.
- Is a booking confirmed at once?
  1. Yes (as built).
  2. It's a request: `status` gains requested, the time is held, the answer says "Ines will confirm by e-mail", and the maker confirms in the Content tab and writes back herself (no e-mail goes on a status change until plugins have hooks, Q639).
- Are prices shown?
  1. Yes (as built). 2. "From" prices. 3. No prices.

**A service (`/book/<service>`)**
- How does a visitor pick a time?
  1. A day in the month, then its free times as a grid (as built).
  2. The week's set times as a list, for a maker with a few set times a day: the month and the ruler go.

**The private link (`/appointment`)**: no choice. **When removed:** the private link goes from the answer and the e-mails, `move`, `cancel` and `links` go, and the policy says "To move or cancel, call the studio."

## Its own blocks

- `booking-shim-panel`: the booking panel (services, month, times), for a maker who wants booking on another page.
- `booking-shim-ruler`: the ruler of the day, alone.

They go to the gallery's app blocks too (Q712).

## Images

None: Ines is an avatar of her initials, the studio a line of text. A maker who wants a photo puts it in the avatar.

## The guide says

`TEMPLATE.md` says before building that an app needs a server to be published (Spaka's hosting, Node or Cloudflare); that e-mails go once the maker connects Resend or Postmark on the e-mail plugin's page, and the app works before that; and, when adapting, that the agent replaces the seeds' and test records' examples with the maker's own services and kind of clients, then calls `reset_database`. Its `app` field asks for the app version with the plan's slices 1 to 8.
