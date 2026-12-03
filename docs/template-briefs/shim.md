# Shim: brief

One of the six app templates of wave 1 (Q624-Q644), in batch 1: appointments with one person (`app`). A visitor picks a service, sees the week's free times as ticks along each day, takes one, and gets a private link to move or cancel it. The day before, a reminder goes out. It is **still**: hover and focus only, no script. Its signature is the day drawn as a ruler, where a free time is a tick you take and the chosen one is marked by a line, like the plumb line a fitter drops through the knee.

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

## Direction and move

- **Direction:** precise, cool and unhurried. A fitter who measures twice and tells you plainly what she'll do.
- **Move:** the index. The home page opens on the services as numbered rows, each with its length, its price and its next free time in tabular figures, a short line above them and nothing else. Choosing one opens its week.

## Type

Both from one family on Google Fonts under the OFL, with Latin Extended (for makers in French, Polish or Vietnamese). Neither is in the inventory.

| Role | Font | Setting |
|---|---|---|
| The page's line, the services' names, section titles | Barlow Semi Condensed | 600, `text-4xl md:text-5xl` for the home's line, `tracking-tight`; services' names at `text-2xl` |
| The ruler's hour labels, the chosen time's label | Barlow Semi Condensed | 500, 0.75 rem, uppercase days ("TUE 8"), `font-variant-numeric: tabular-nums` |
| Text, the form, the confirmation | Barlow | 400 and 500, 1.0625 rem, `leading-relaxed`, `max-w-prose` |
| Durations, prices, times in text | Barlow | 500 with `tabular-nums`, so the index's columns line up |

Barlow is a grotesk drawn after California's highway and license-plate lettering: plain, a little technical, made for figures. Its semi-condensed width fits a day's hours along a ruler on a phone. The page stays small and exact: no display size beyond the home's one line.

## Palette

Steel blue on a cool white, one hue throughout, so that the only strong color is the line of the chosen time. **Light & dark**: it follows the visitor's device, and a switch in the footer lets the visitor choose, kept in their browser (Q568, Q682). Every pair below was measured (oklch to sRGB, then the WCAG formula).

**Light**

| Variable | Value | Use |
|---|---|---|
| `--theme-color-surface` | oklch(0.985 0.004 238) | the page |
| `--theme-color-surface-alt` | oklch(0.955 0.009 238) | the week's band, the form |
| `--theme-color-text` | oklch(0.26 0.035 240) | text, ticks, the ruler |
| `--theme-color-primary` | oklch(0.50 0.095 238) | steel blue: the chosen line, buttons, links, free ticks under the pointer |
| `--theme-color-primary-content` | oklch(0.985 0.004 238) | text on steel blue |
| `--theme-color-secondary` | oklch(0.92 0.025 238) | pale steel: the chosen day's ground, a taken span |
| `--theme-color-secondary-content` | oklch(0.26 0.035 240) | text on it |
| `--theme-color-accent` | oklch(0.40 0.08 238) | deep steel: pressed buttons, the private link's box |
| `--theme-color-accent-content` | oklch(0.985 0.004 238) | text on it |
| `--theme-color-neutral` | oklch(0.26 0.035 240) | the footer |
| `--theme-color-neutral-content` | oklch(0.95 0.008 238) | text on it |
| `--theme-color-border` | oklch(0.87 0.014 238) | hairlines, minor ticks |

Text on the page 14.8:1, on the alternate 13.6:1; steel blue on the page 5.7:1 and on the alternate 5.2:1; white on steel blue 5.7:1; steel blue on pale steel 4.7:1.

**Dark**

| Variable | Value |
|---|---|
| surface | oklch(0.2 0.02 240) |
| surface-alt | oklch(0.245 0.024 240) |
| text | oklch(0.94 0.01 238) |
| primary | oklch(0.74 0.09 238) |
| primary-content | oklch(0.2 0.02 240) |
| secondary | oklch(0.32 0.04 238) |
| secondary-content | oklch(0.94 0.01 238) |
| accent | oklch(0.82 0.07 238) |
| accent-content | oklch(0.2 0.02 240) |
| neutral | oklch(0.15 0.015 240) |
| neutral-content | oklch(0.92 0.01 238) |
| border | oklch(0.36 0.025 238) |

Text 15.2:1, steel blue on the page 8.0:1, dark text on steel blue 8.0:1, steel blue on its pale band 5.5:1.

h 238 had no primary in the inventory; Swash's Pacific (h 240) is a deep second color on an orange site, and Saucer's glass blue (h 235) a mark. **Shapes:** square and flat, as a measuring tool is: `--theme-radius: 0.25rem`, `--theme-radius-field: 0.25rem`, `--theme-depth: 0`, `--theme-size: 0.25rem`, borders of 1 px.

## Motion

**Still.** Hover and focus states only, 150 ms, `ease-out`, inside `@media (prefers-reduced-motion: no-preference)`. The template has no `scripts/` folder. Nothing moves on its own; nothing follows the clock on the page, so `template.json` sets a `shoot.clock` only for the seeds' week to read well (a Tuesday morning).

**The signature: the ruler** (`parts/day-ruler.liquid`, styles under `[data-ruler]` in `styles/site.css`).
- Each open day is a horizontal rule from opening to closing: a minor tick every quarter hour in the border color, a longer tick and its label every hour.
- A **free time** is a taller tick in text color, and it is a radio input (`name="start"`, its label the time), so the choice is HTML and CSS alone. Under the pointer or focus it thickens to 3 px in steel blue.
- A **taken span** is a pale steel band along the rule, with no name: the visitor sees that the time is gone, not who took it. The buffer after an appointment is part of the span.
- **The chosen time** (`:checked`) draws a 2 px steel-blue line through the rule, rising above it to its label ("10:00"), the plumb line. The form below shows (`[data-ruler]:has(:checked) ~ form`), its button saying "Book this time".
- A closed day is a dashed rule with its note in words. Lunch is a gap in the rule.
- **On a phone** the ruler stands up: each day a column of free times as rows 44 px tall, the line marking the chosen row across its width.
- With no CSS for `:has`, the form is simply always there under the rulers.

Under reduced motion nothing changes but the 150 ms. In edit mode the rulers show their ticks; no time is chosen and the form shows, closed below.

## Screens

The header is short: the wordmark, "Fort Collins · by appointment", and a Contact link to the footer. The footer says where (the address, a map link), who (Ines, one photo of her hands at a saddle) and how to reach her (phone, e-mail), with the policy line. The footer ends with the light/dark switch (Q682).

| Page | What it shows |
|---|---|
| Home `/` | One line ("Book a fitting with Ines."), "Times are Mountain Time.", then the services as the index: number, name, one line, length, price, "Next free: Tue 10:00", and "Choose a time". The policy in one sentence under the index |
| A service `/book/<service>` (a record page of `services`) | The service's summary and what to bring; the week (← this week, next →) as day rulers; the form under them; the answer in its place |
| The private link `/appointment?t=<token>` | "Your full fit, Tuesday December 8 at 10:00", the address and what to bring; **Move** (the same week rulers, posting to `move`), **Cancel** (asked again in its row); past the cutoff, the phone number instead |

- **The answer to a booking** (`fragments/booked.liquid`) replaces the form: the summary, "Keep this link: it's how you move or cancel." with the private link in a box, "Add to my calendar" (the `.ics`), and what to bring. With no e-mail key, it is the only copy, and it says so.
- **A time taken meanwhile:** "Someone took 10:00 a moment ago. These times are still free on Tuesday:" with that day's ruler again.
- **A week with no free time:** "Nothing free this week. The next free time is Tuesday, January 5 at 9:00." with a link to that week.
- **The private link, later:** canceled ("This fitting was canceled."), past ("This fitting was on December 8."), unknown ("This link doesn't match a booking. Check the e-mail you got, or call Ines.").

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
  1. On the day rulers (as built).
  2. A plain list of times under each day, for a maker with a few set times a day.

**The private link (`/appointment`)**: no choice. **When removed:** the private link goes from the answer and the e-mails, `move`, `cancel` and `links` go, and the policy says "To move or cancel, call the studio."

## Its own blocks

- `services-shim-index`: the services as the numbered index, with their next free time.
- `booking-shim-week`: a service's week of rulers with its form, for a maker who wants booking on another page.

## Images

From Wikimedia Commons and Openverse, under licenses a business may use: a road bike on a fit rig in a bright room; hands adjusting a saddle's rails with a hex key (Ines, without her face); cleats on a shoe's sole. No generated image.

## The guide says

`TEMPLATE.md` says before building that an app needs a server to be published (Spaka's hosting, Node or Cloudflare); that e-mails go once the maker connects Resend or Postmark on the e-mail plugin's page, and the app works before that; and, when adapting, that the agent replaces the seeds' and test records' examples with the maker's own services and kind of clients, then calls `reset_database`. Its `app` field asks for the app version with the plan's slices 1 to 8.
