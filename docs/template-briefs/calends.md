# Calends: brief

One of the six app templates of wave 1 (Q624-Q644), in batch 2: a date poll (`app`), written with Basecoat (ADR 0022). The proposed dates are shown on the month itself, each shaded by how many can come; a visitor marks yes, if need be or no for each date, and the date that suits the most people is said in words. A private link lets each person change their answer. Once the organizer picks the date, the page announces it with "Add to my calendar", and those who left an e-mail are told, then their e-mails are forgotten. It is **gentle**. Its signature is the month shaded by how many can come, the leading day ringed. Drawn on direction C of the proposals (Q719); its first brief was a website's grid of columns.

## The name

The sheet's working name, **Quorum**, is sold in at least five places: a Framer template for agencies (https://www.framer.com/marketplace/templates/quorum/, with Quorum Conf, Quorum Advisory and Quorum Network beside it), Webflow's "Quorum Website Page Template" (https://webflow.com/templates/html/quorum-website-template), "Quorum – Corporate WordPress Elementor Theme" on TemplateMonster, an Elementor pack on Templately and a WordPress theme on RockThemes.

**Calends** replaces it (Q681, Matt, 2026-12-03): the first day of the Roman month, when the days ahead were called out, and the root of "calendar". Framer has no template of that name, ThemeForest returns no result, and site searches of Webflow, Shopify, TemplateMonster, Squarespace and Wix found none. The brief first proposed **Straw**, for a straw poll, free on the same checks; **Corkboard**, also free, goes to the ideas board. Rejected: Muster, Docket and Tally (Framer), Datebook (ThemeForest), Moot (it reads as "irrelevant" in American English).

## Concept

**Second Thursday**, a book club in Tucson, Arizona, of a dozen readers who meet once a month at **Café Ocotillo** on 4th Avenue, most often on a second Thursday, though not always. **June Okafor** (she/her) hosts it. For January, the club reads *Middlemarch*, and June asks which evening suits: Thursday the 14th, Tuesday the 19th, Thursday the 21st, Saturday the 23rd in the afternoon, or Thursday the 28th, all at 7 pm but the Saturday at 4. Answers close on January 7. A search found no club of that name in Tucson.

The same tool suits a reunion dinner, an association's meeting, a rehearsal, an annual general meeting, an outing with friends. The adaptation changes the question, the dates, the place and the three marks' words.

## What people expect of such a tool

Ten date polls read in December 2026: Doodle, Rallly, Framadate (Pollaris since 2025), Crab Fit, When2meet, LettuceMeet, Calendly's meeting polls, Outlook's scheduling poll, Dudle and Nuudel. Their patterns, never their look or words:

| Pattern | Seen on | What Calends does with it |
|---|---|---|
| Three answers, yes, if need be and no, all shown at once | help.doodle.com (if need be), support.rallly.co/workflow/create, rallly.co/blog/mobile-voting-redesign, support.microsoft.com (scheduling poll voting) | Three marks side by side for each date, in the answer's rows; on a phone, one row per date under the month with its three, no hidden cycling |
| The best date shown by its count, ties left vague | support.rallly.co/workflow/schedule, help.doodle.com (final option), crab.fit/how-to, support.microsoft.com (organizer dashboard) | The leading day ringed on the month, its count said in words, and a tie shown as a tie (both ringed) |
| Changing your answer with no account | support.rallly.co/guide/participant-guide, help.doodle.com (change my votes), docs.framasoft.org (Pollaris) | A private link, shown on the page right after answering and e-mailed if an e-mail was left |
| Others' answers can be hidden | help.doodle.com (hidden poll), feedback.rallly.co (changelog), calendly.com/help/meeting-polls-overview | A choice the guide asks; shown by default for a club |
| Picking the date closes the poll and announces it | support.rallly.co/workflow/schedule, help.doodle.com, Calendly's meeting polls | The chosen date as a banner with "Add to my calendar", answers closed, one e-mail |
| Polls don't last | crab.fit, dud-poll.inf.tu-dresden.de, digitalcourage.de/faq-nuudel, framadate.org | The poll stays as the club's record of the date; the e-mails don't |

**What it leaves out:** painted availability grids by the hour (When2meet, Crab Fit), too much for five evenings and fiddly on a phone (Calends shades whole days, which no one paints); syncing people's calendars, which needs an account and shows their agendas; an e-mail for every answer, and reminders (one message: the date); converting time zones, since a club meets in one place (the time is stated once); comment threads, which need moderation (each answer has an optional short note instead, "Can do the 14th if I leave work early").

**What none of them does, and Calends does:**
- It explains the lead in words, with the rule that counts it: "Thursday the 14th suits the most: 8 can come, 2 of them if need be. 1 can't." A tie reads as one ("Level: Thursday the 14th and Thursday the 21st, 8 each.") instead of a silent pick.
- The chosen evening becomes the club's announcement on its own site, and stays there.
- The private link is on the screen right after answering: no e-mail is needed to keep it.
- Once the date is announced, the e-mails left for it are deleted.

## Layout pattern and signature (Q719, direction C)

Drawn on direction C · Calendrier of the proposals (https://claude.ai/artifact/6QWc9cAdnoXenixzHrYT8s), as a product rather than a website (Q707): a month view with a panel beside it, as calendar apps and booking tools lay them out, here holding a poll.

- **Layout pattern:** under the app bar, two columns on the first screen. Left, the month of January 2027 in a card: the proposed days shaded, the others plain and quiet, the lead in words above it and a legend ("more can come") below. Right, the panel of the selected date (the leading one at first): who can come, by mark, and the visitor's answer. Nothing to scroll past before it.
- **Signature: the month shaded by how many can come.** Each proposed day takes the raspberry mixed into the card in three steps by the share of answers that can come (yes or if need be): under a third, up to two thirds, more. Its count is written in the cell ("8/9"), so the shade never speaks alone. The leading day (or the level ones) wears a ring of 2 px in raspberry, offset by 2 px. The shades and the ring are `aria-hidden` beside the words: each day is a button named "Thursday, January 14: 8 of 9 can come, leading".
- **Direction:** calm and friendly, a club's tool rather than its newsletter. No hero, no italic question: the question is the page's one title, the book a line under it.

**How answers work.** The answer is one form, the same on every screen: a first name, a mark for each of the five dates, an optional note and e-mail, **Save**.
- **On a computer** the form sits at the foot of the panel, under "Your answer": the five dates as rows, each with its three marks as a segmented control (Basecoat's `button-group` of radios: **Yes**, **If need be**, **No**), all five visible at once, none chosen at first. Choosing a day in the month changes the panel's top (who can come that day) and outlines that date's row in the form; it never hides another row. A day's mark can also be set from the panel's top, which sets the same radio.
- **On a phone** the month comes first, with its shades and counts, then the lead in words, then one row per date: its day and time, its counts ("7 yes · 1 if need be · 1 no"), and its three marks side by side, each a tap target of 44 px with its word. Tapping a day in the month scrolls to its row. The name, note and e-mail follow, and **Save** stays in a bar kept at the bottom (`sticky`, safe-area insets respected). No mark cycles on tap, and no mark hides behind a menu.
- **The lead in words** sits above the month in both, in a Basecoat `alert` with no icon: "Thursday the 14th suits the most: 8 of 9 can come, 2 of them if need be. 1 can't." A tie reads "Level: Thursday the 14th and Thursday the 21st, 8 each." The rule that counts it is one muted line under the legend.

## Type (Q708)

**Plus Jakarta Sans**, both roles, from Google Fonts under the OFL, with Latin Extended. No other template takes it (Q719).

| Role | Setting |
|---|---|
| The page's one title (the question: "Which evening for *Middlemarch*?") | 600, 24 px (`text-2xl`), `tracking-tight` |
| The month's name, the panel's date, the cards' heads | 600, 15 px |
| The lead in words | 500, 15 px |
| Text, names, the form, the marks' words | 400 and 500, 14 px (`text-sm`) |
| Meta: weekdays, the rule, the place, the deadline, counts in cells | 400 and 500, 12 to 13 px, `text-muted-foreground` |
| Day numbers, counts, times | `tabular-nums` |

Plus Jakarta Sans is a geometric sans with open, rounded shapes: friendly in names and marks, firm enough for a dense month.

## Palette (Q708)

Raspberry on neutrals tinted toward it (h 345), and the states' colors (info, success, warning, error) that Spaka makes from the background, which the theme does not set (Q225, Q716). **Light & dark**: it follows the visitor's device, and a menu in the app bar lets the visitor choose, kept in their browser (Q568, Q682). An app uses six of the theme's colors (Q716); the other six are written so that theme.css stays whole, each equal to the value named. Every pair was measured (oklch to sRGB, then the WCAG formula).

| Variable | Light | Dark | Use |
|---|---|---|---|
| `--theme-color-surface` | oklch(0.985 0.004 345) | oklch(0.17 0.012 345) | cards, the app bar, the panel, popovers |
| `--theme-color-surface-alt` | oklch(0.965 0.008 345) | oklch(0.205 0.014 345) | the ground behind the cards, quiet buttons, the days not proposed |
| `--theme-color-border` | oklch(0.915 0.01 345) | oklch(0.30 0.016 345) | hairlines, fields, the month's rules |
| `--theme-color-text` | oklch(0.22 0.02 345) | oklch(0.95 0.006 345) | text; the muted text is it mixed with the surface (60 %) |
| `--theme-color-primary` | oklch(0.55 0.2 348) | oklch(0.72 0.16 348) | raspberry: the shades, the lead's ring, the chosen marks, the main button, the focus ring |
| `--theme-color-primary-content` | oklch(0.99 0 0) | oklch(0.16 0.02 345) | text on raspberry |
| secondary, its content | = surface-alt, = text | | not used by Basecoat |
| accent, its content | = primary, = primary-content | | not used |
| neutral, its content | = text, = surface | | not used |

Text on the card 16.7:1, on the ground 15.7:1 (dark 16.5 and 15.5); muted text on the card 5.2:1 (dark 5.6); raspberry on the card 5.2:1, on the ground 4.9:1 (dark 7.2 and 6.7); its text on it 5.3:1 (dark 7.3).

**The shades** are the primary mixed into the surface with `color-mix(in oklch, …)`, at 10, 20 and 32 %: light oklch(0.942 0.024 348), oklch(0.898 0.043 348), oklch(0.846 0.067 348); dark oklch(0.225 0.027 347), oklch(0.28 0.042 347), oklch(0.346 0.059 348). The day number and its count are in the text color on every shade: 14.5, 12.6 and 10.6:1 (dark 14.9, 12.8, 10.2). The lead's ring on the deepest shade is 3.3:1 (dark 4.4), over the 3:1 a graphic needs, and the words say the lead too.

**The marks** take the states' colors Spaka makes, with their words always beside: yes a check in success (light oklch(0.48 0.13 150) on oklch(0.95 0.04 150), 5.4:1; dark oklch(0.78 0.14 150) on oklch(0.3 0.06 150), 7.0:1), if need be a half circle in warning (light oklch(0.5 0.11 70) on oklch(0.95 0.05 85), 5.3:1; dark oklch(0.82 0.13 80) on oklch(0.32 0.06 80), 7.2:1), no a dash in error (light oklch(0.52 0.19 27) on oklch(0.95 0.03 27), 5.2:1; dark oklch(0.74 0.15 27) on oklch(0.32 0.07 27), 5.3:1). A chosen mark in the form is the button filled in raspberry, its icon and word in primary-content.

h 348 is no other app's (Shim h 264, Dowel h 32, Fingerpost h 148). Among the websites it sits by Bolster's aubergine (h 345, dark) and Marquee's hot pink (h 352); this one is a mid raspberry, bright on a near-white app ground, carried by the shades more than any surface. **Shapes:** `--theme-radius: 0.375rem`, borders of 1 px, no shadow but the panel's on a phone's sheet.

## Motion

**Gentle.** Basecoat's own transitions (hover, focus, a sheet opening), 150 ms, and htmx's swaps; one small script.

- **The lead's ring:** when an answer or a change moves the lead, htmx swaps the month and the panel; the new ring fades in over 200 ms (`@starting-style`, `ease-out`) and the shades that changed cross-fade their color over 200 ms. Nothing moves or lifts.
- **Choosing a day:** the panel's top swaps (`hx-get`, `hx-target`, `hx-push-url`), the date's row in the form outlined at once; on a phone the page scrolls to its row (`scroll-behavior: smooth`).
- **Choosing a mark:** the segmented control's fill, Basecoat's 150 ms.
- **`scripts/answer.js`** only keeps a half-written answer in the browser's storage if the page reloads, in a `try`; the form works without it.

The days are links (`?date=2027-01-21`), so the page works with no script. Under reduced motion the ring and the shades appear at once and the scroll jumps. In edit mode no script runs: the month shows the seeds' answers, the 14th ringed and selected. `template.json` sets a `shoot.clock` on December 28, 2026, so the poll is open.

## Screens

The app bar: a mark of the club's initials in raspberry ("2T") and "Second Thursday", "January meeting · *Middlemarch*", a badge "Closes Jan 7", **Share** (copies the poll's address) and the light/dark menu. Under the cards, one muted line: Café Ocotillo's address, June as host, and "Your e-mail is used once, to tell you the date, then deleted." No footer of its own beyond that line and the credits' link.

| Page | What it shows | Starts from the gallery's |
|---|---|---|
| Home `/` | The current poll (the first open one, else the last chosen). Left: the question, "7 pm at Café Ocotillo, Saturday at 4", the lead in words, the month with its shades, counts and ring, the legend and the rule. Right: the selected date ("Thursday, January 14 · 7 pm · Café Ocotillo", a "Leading" badge), the lists "Yes · 6", "If need be · 2", "No · 1" as initials with names on hover and in words for screen readers, the notes; then "Your answer". Past polls are a short list under the month | `app-shell-app-bar`, `app-calendar-month`, `app-boards-date-poll` (its marks and counts), `app-shell-list-detail` |
| A poll `/polls/<id>` (a record page of `polls`) | The same for any poll | the same |
| Your answer `/answer?t=<token>` | The same page, the form filled with your marks, note and e-mail; **Save changes**. After the deadline or once chosen, read-only, with a line saying why | `app-panels-record`, `app-states-closed` |

- **The answer to an answer** (`fragments/answered.liquid`) replaces the form in the panel: a success badge, "Thanks, Ana. Keep this link to change your answer." with the private link in a field and a Copy button. With no e-mail key, it is the only copy, and it says so. The month and the lead swap with it. (`app-states-done`.)
- **Chosen:** an `alert` over the month in raspberry: "We're meeting Thursday, January 14 at 7 pm, at Café Ocotillo." with **Add to my calendar**; the chosen day filled in raspberry with its number in primary-content, the other shades gone, the form closed. (`app-states-closed`.)
- **No answers yet:** the month shows the proposed days outlined, no shade, and the panel an empty state, "No one has answered yet. Be the first." (`app-states-empty`.)
- **The private link, later:** unknown or after the poll's removal, an empty state in the card ("This link doesn't match an answer. Check the e-mail you got, or ask June."). (`app-states-dead-link`.)
- **On a phone:** one column, as said above: the month (its cells smaller, counts under the numbers), the lead in words, the five date rows with their marks, the name, note and e-mail, and **Save** in the bottom bar (`app-shell-bottom-action-bar`). Who said what for a date opens in a sheet from the bottom when its counts are tapped (`app-shell-side-sheet`).

## Data

**Authored datasources**
- `club`, one record: name, the city, the usual place, the host, e-mail.
- `polls`: title, question, place, options (a list of texts, `2027-01-14 19:00`), deadline (date), chosen (one of the options, or empty), note; a record page each at `/polls/<id>`. The maker sets `chosen` in the Content tab, or asks the agent; a new poll is a new record, added by asking the agent.
- `navigation`.

**No collected datasource.** The answers are read on the page and each person changes their own: they live in SQL (Q644).

**SQL**, `server/migrations/`:
- `0001-answers.sql`: `answers (id INTEGER PRIMARY KEY, poll TEXT NOT NULL, name TEXT NOT NULL, note TEXT, email TEXT, token TEXT NOT NULL UNIQUE, created TEXT NOT NULL, changed TEXT)`.
- `0002-marks.sql`: `marks (answer INTEGER NOT NULL, option TEXT NOT NULL, value TEXT NOT NULL CHECK (value IN ('yes', 'maybe', 'no')), PRIMARY KEY (answer, option))`.
- `0003-announced.sql`: `announced (poll TEXT PRIMARY KEY, option TEXT NOT NULL, at TEXT NOT NULL)`.

**The rule** that picks the lead, said under the month's legend: a date's score is how many can come (yes and if need be); between equal scores, more yes wins; still equal, the dates are level.

**Seeds**, `server/seeds/0001-january.sql`: nine readers' answers to the January poll (Ana, Bev, Carlos, Dee, Eitan, Fern, Greg, Hana, Ike) with their marks and two notes, so that Thursday the 14th leads by one. No e-mail in the seeds.

## Server modules

| Module | Kind | What it does |
|---|---|---|
| `poll.ts` | load (`id`, `date`) | The poll's dates with their counts (yes, if need be, no) and their shade step, the selected date's answers by mark and name, the lead or the level dates, the lead in words, whether it's open |
| `answer.ts` | action, `answer = "answered"`, `limit = "10/10m"` (a household answers on one device) | Refuses after the deadline or once chosen; adds the row and its marks in one batch; draws the token; e-mails the link if an e-mail was left; answers the month, the panel and the link |
| `mine.ts` | load (`token`) | The person's row |
| `change.ts` | action, `answer = "changed"` | Replaces the row's marks and note in one batch, refused after the deadline |
| `calendar.ts` | route | `/_server/calendar/<poll>.ics`: the chosen date at the club's time, the place in it |
| `announce.ts` | task, `schedule = "0 * * * *"` | Each hour: for a poll whose `chosen` is set and not yet announced, one e-mail to each answer with an e-mail, then the poll noted in `announced` and those e-mails set to null |

## E-mails

Through `@get-spaka/email`; kept and shown in the preview, never sent there. Without a key, the page shows the private link right after answering, and the chosen date is on the page.

1. **Your link**, after answering, if an e-mail was left: "Thanks, Ana. Here's your link to change your answer before January 7."
2. **The date**, once chosen: "We're meeting Thursday, January 14 at 7 pm at Café Ocotillo." with **Add to my calendar** and the book.

## Flows

Played by `template:flows` in the preview, the Node export and under `wrangler dev` with a local D1, at a fixed clock:

1. Answer the January poll: the counts and shades change, the private link shows, one e-mail is kept.
2. Change one's answer by the link: the marks change, the ring moves if the lead does.
3. Two answers at once, for real, in parallel: both rows are there, the counts include both.
4. Two dates level: the month rings both and the lead says "Level".
5. An answer after the deadline is refused, with the date it closed.
6. Set `chosen` in the poll's record, run `announce`: one e-mail for each answer with an e-mail, none the second time, those e-mails then null; the chosen alert shows; the form is closed.
7. The `.ics` reads as one event at 7 pm in Tucson's time, at the café.

## What varies

**Home (`/`), the choices for the whole site**
- Do people see others' answers before answering?
  1. Yes, the counts, shades and names (as built).
  2. After they answer: the month shows the counts and shades only, and the names once this browser has answered (its token kept in the browser).
- How many marks?
  1. Yes, if need be and no (as built).
  2. Yes and no: the half mark goes, each date's control has two segments, and the rule counts yes alone.
- One poll at a time, or several?
  1. The current poll on the home page, the past ones listed under it (as built).
  2. Polls side by side, each a card with its lead, for a group with several meetings to place; a poll's month opens from its card.

**A poll (`/polls/<id>`)**: no choice.

**Your answer (`/answer`)**: no choice. **When removed:** answers can't be changed; the link leaves the answer and the e-mail.

## Its own blocks

- `app-calendar-calends-heat-month`: the month with the proposed days shaded by how many can come, their counts and the lead's ring, for a maker who wants the poll on another page.
- `app-panels-calends-date`: the selected date's panel, who can come by mark and the answer's rows with their three marks.
- `app-states-calends-chosen`: the chosen date's alert with **Add to my calendar**.

They go to the gallery's app blocks too (Q712).

## Images

None: the readers are avatars of their initials, the club a mark of its own. The month is the picture.

## The guide says

`TEMPLATE.md` says before building that an app needs a server to be published; that e-mails go once the maker connects Resend or Postmark, and the app works before; and, when adapting, that the agent replaces the polls and the seeds' answers with the maker's own question and kind of names, then calls `reset_database`. Its `app` field asks for the app version with the plan's slices 1 to 8.
