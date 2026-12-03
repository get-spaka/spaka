# Calends: brief

One of the six app templates of wave 1 (Q624-Q644), in batch 2: a date poll (`app`). The proposed dates stand in columns, everyone adds a row marking yes, if need be or no under each, and the date that suits the most people stands out, said in words. A private link lets each person change their row. Once the organizer picks the date, the page announces it with "Add to my calendar", and those who left an e-mail are told, then their e-mails are forgotten. It is **gentle**: its signature is the leading date lifting in the grid, its column taking the color.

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
| Three answers, yes, if need be and no, all shown at once | help.doodle.com (if need be), support.rallly.co/workflow/create, rallly.co/blog/mobile-voting-redesign, support.microsoft.com (scheduling poll voting) | Three marks side by side for each date; on a phone, one row per date with its three, no hidden cycling |
| The best date shown by its count, ties left vague | support.rallly.co/workflow/schedule, help.doodle.com (final option), crab.fit/how-to, support.microsoft.com (organizer dashboard) | The leading date lifted, its count said in words, and a tie shown as a tie |
| Changing your answer with no account | support.rallly.co/guide/participant-guide, help.doodle.com (change my votes), docs.framasoft.org (Pollaris) | A private link, shown on the page right after answering and e-mailed if an e-mail was left |
| Others' answers can be hidden | help.doodle.com (hidden poll), feedback.rallly.co (changelog), calendly.com/help/meeting-polls-overview | A choice the guide asks; shown by default for a club |
| Picking the date closes the poll and announces it | support.rallly.co/workflow/schedule, help.doodle.com, Calendly's meeting polls | The chosen date as a banner with "Add to my calendar", answers closed, one e-mail |
| Polls don't last | crab.fit, dud-poll.inf.tu-dresden.de, digitalcourage.de/faq-nuudel, framadate.org | The poll stays as the club's record of the date; the e-mails don't |

**What it leaves out:** painted availability grids and heatmaps (When2meet, Crab Fit), too much for five evenings and fiddly on a phone; syncing people's calendars, which needs an account and shows their agendas; an e-mail for every answer, and reminders (one message: the date); converting time zones, since a club meets in one place (the time is stated once); comment threads, which need moderation (each row has an optional short note instead).

**What none of them does, and Calends does:**
- It explains the lead in words, with the rule that counts it: "Thursday the 14th suits the most: 8 can come, 2 of them if need be. 1 can't." A tie reads as one ("Level: Thursday the 14th and Thursday the 21st, 8 each.") instead of a silent pick.
- The chosen evening becomes the club's announcement on its own site, and stays there.
- The private link is on the screen right after answering: no e-mail is needed to keep it.
- Once the date is announced, the e-mails left for it are deleted.

## Direction and move

- **Direction:** warm, literate and easygoing. A club that argues about books, not about dates.
- **Move:** the grid. The home page opens on the question in large italic, the place, the deadline, then the dates as columns over the readers' rows, the leading column lifted, and **Add your answer** as the grid's last row.

## Type

On Google Fonts under the OFL, with Latin Extended. Neither is in the inventory.

| Role | Font | Setting |
|---|---|---|
| The question, the chosen date's banner | Crimson Pro | 400 italic, `text-4xl md:text-6xl`, `leading-tight`, `text-balance` |
| The dates' day numbers | Crimson Pro | 600, 2.5 rem, lining figures, over the weekday and time in Epilogue |
| The grid, names, marks' words, the form, the counts | Epilogue | 400, 500 and 700, 1 rem; counts and times in `tabular-nums` |
| The lead in words | Epilogue | 500, 1.125 rem |

Crimson Pro is a book face in the old-style tradition, made for long reading, so the question reads as a club's letter. Epilogue is a grotesk with some character, clear in a dense grid of names and marks.

## Palette

Raspberry on a white with a pink tint, a plum ink for text. **Light & dark**: it follows the visitor's device, and a switch in the footer lets the visitor choose, kept in their browser (Q568, Q682). Every pair below was measured (oklch to sRGB, then the WCAG formula).

**Light**

| Variable | Value | Use |
|---|---|---|
| `--theme-color-surface` | oklch(0.985 0.006 325) | the page |
| `--theme-color-surface-alt` | oklch(0.96 0.014 325) | the grid's header row, the answer's row |
| `--theme-color-text` | oklch(0.26 0.035 325) | plum ink: text, names |
| `--theme-color-primary` | oklch(0.55 0.19 325) | raspberry: yes marks, the leading column's head, buttons, links |
| `--theme-color-primary-content` | oklch(0.985 0.006 325) | text on it |
| `--theme-color-secondary` | oklch(0.93 0.04 325) | pale raspberry: the leading column's ground |
| `--theme-color-secondary-content` | oklch(0.26 0.035 325) | text on it |
| `--theme-color-accent` | oklch(0.42 0.15 325) | deep raspberry: the chosen date's banner |
| `--theme-color-accent-content` | oklch(0.985 0.006 325) | text on it |
| `--theme-color-neutral` | oklch(0.26 0.035 325) | the footer |
| `--theme-color-neutral-content` | oklch(0.95 0.01 325) | text on it |
| `--theme-color-border` | oklch(0.88 0.018 325) | the grid's rules, no marks' outlines |

Text on the page 15:1; raspberry on the page 5.1:1; white on raspberry 5.1:1; the banner's white on deep raspberry 8.8:1; raspberry marks on the lead's ground 4.3:1 (marks are shapes with their words beside, above the 3:1 a graphic needs).

**Dark**

| Variable | Value |
|---|---|
| surface | oklch(0.2 0.025 325) |
| surface-alt | oklch(0.245 0.03 325) |
| text | oklch(0.94 0.012 325) |
| primary | oklch(0.72 0.16 325) |
| primary-content | oklch(0.2 0.025 325) |
| secondary | oklch(0.34 0.07 325) |
| secondary-content | oklch(0.94 0.012 325) |
| accent | oklch(0.8 0.1 325) |
| accent-content | oklch(0.2 0.025 325) |
| neutral | oklch(0.15 0.02 325) |
| neutral-content | oklch(0.92 0.01 325) |
| border | oklch(0.37 0.03 325) |

Text 15.2:1, raspberry on the page 6.8:1, dark text on raspberry 6.8:1, raspberry on the lead's ground 4.6:1.

h 325 had no primary. It sits between Batten's magenta (h 320, flat and saturated on stage black) and Coteau's grape-must purple (h 330, deep, on light paper); this one is a mid raspberry at a lower chroma on a pale ground, and the grid's marks carry it more than any surface. **Shapes:** soft: `--theme-radius: 0.5rem`, `--theme-radius-field: 0.5rem`, `--theme-depth: 0`, `--theme-size: 0.25rem`, borders of 1 px.

## Motion

**Gentle.** CSS with htmx's swaps; no library, and one small script.

**The signature: the lead lifts** (on `[data-lead]`, in `styles/site.css`).
- The leading column (or the level ones) rises 6 px above the others, its ground pale raspberry, its head in raspberry with the count, and a faint shadow below it in the ink.
- When an answer or a change moves the lead, the grid is swapped with the View Transitions API (htmx's `transition:true`), each column named (`view-transition-name: date-<n>`): the old lead settles and the new one lifts, over 300 ms (`ease-out`).
- When the organizer has chosen, the chosen column is solid raspberry, the others pale, and nothing lifts any more.

**The marks:** yes is a filled circle in raspberry, if need be a half-filled one, no a short dash in the border color; each has its word for screen readers, and the grid's legend says them. Choosing a mark in the form fills it in 150 ms.

**`scripts/answer.js`** only keeps a half-written row in the browser's storage if the page reloads, in a `try`; the form works without it.

**Under reduced motion** the lead is raised and colored, with no transition. **In edit mode** no script runs: the grid shows the seeds' answers, the lead raised.

## Screens

The header: the wordmark "Second Thursday", "a book club in Tucson", and the next meeting once chosen. The footer: where (Café Ocotillo, the address), who hosts (June), contact, and "Your e-mail is used once, to tell you the date, then deleted." The footer ends with the light/dark switch (Q682).

| Page | What it shows |
|---|---|
| Home `/` | The current poll (the first open one, else the last chosen): the question, the place, the deadline, the grid, the lead in words, **Add your answer** |
| A poll `/polls/<id>` (a record page of `polls`) | The same for any poll; past polls are listed at the foot of the home |
| Your answer `/answer?t=<token>` | Your row, editable: the three marks per date, your note; **Save**. After the deadline, read-only |

- **Answering:** a first name, a mark for each date, an optional note ("Can do the 14th if I leave work early"), an optional e-mail ("to be told the date"). Sent, the grid shows the new row and the answer says: "Thanks, Ana. Keep this link to change your answer." with the private link.
- **On a phone** the grid turns: one row per date, its day and time, its counts, and a tap opens who said what; answering shows each date as a row with its three marks side by side.
- **Chosen:** a banner above the grid in deep raspberry: "We're meeting Thursday, January 14 at 7 pm, at Café Ocotillo." with **Add to my calendar**; the form closes.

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

**The rule** that picks the lead, said under the grid: a date's score is how many can come (yes and if need be); between equal scores, more yes wins; still equal, the dates are level.

**Seeds**, `server/seeds/0001-january.sql`: nine readers' answers to the January poll (Ana, Bev, Carlos, Dee, Eitan, Fern, Greg, Hana, Ike) with their marks and two notes, so that Thursday the 14th leads by one. No e-mail in the seeds.

## Server modules

| Module | Kind | What it does |
|---|---|---|
| `poll.ts` | load (`id`) | The poll's dates with their counts (yes, if need be, no), the rows by name, the lead or the level dates, the lead in words, whether it's open |
| `answer.ts` | action, `answer = "answered"`, `limit = "10/10m"` (a household answers on one device) | Refuses after the deadline or once chosen; adds the row and its marks in one batch; draws the token; e-mails the link if an e-mail was left; answers the grid and the link |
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

1. Answer the January poll: a row appears, the counts change, the private link shows, one e-mail is kept.
2. Change one's answer by the link: the row's marks change, the lead moves if it should.
3. Two answers at once, for real, in parallel: both rows are there, the counts include both.
4. Two dates level: the grid lifts both and says "Level".
5. An answer after the deadline is refused, with the date it closed.
6. Set `chosen` in the poll's record, run `announce`: one e-mail for each answer with an e-mail, none the second time, those e-mails then null; the banner shows; the form is closed.
7. The `.ics` reads as one event at 7 pm in Tucson's time, at the café.

## What varies

**Home (`/`), the choices for the whole site**
- Do people see others' answers before answering?
  1. Yes, the whole grid (as built).
  2. After they answer: the grid shows the counts only, and the names once this browser has answered (its token kept in the browser).
- How many marks?
  1. Yes, if need be and no (as built).
  2. Yes and no: the half mark goes, and the rule counts yes alone.
- One poll at a time, or several?
  1. The current poll on the home page, the past ones listed under it (as built).
  2. Polls side by side, each a card with its lead, for a group with several meetings to place.

**A poll (`/polls/<id>`)**: no choice.

**Your answer (`/answer`)**: no choice. **When removed:** answers can't be changed; the link leaves the answer and the e-mail.

## Its own blocks

- `poll-calends-grid`: a poll's grid with its lead and its form, for any page.
- `banner-calends-chosen`: the chosen date's banner with **Add to my calendar**.

## Images

None. The grid is the picture.

## The guide says

`TEMPLATE.md` says before building that an app needs a server to be published; that e-mails go once the maker connects Resend or Postmark, and the app works before; and, when adapting, that the agent replaces the polls and the seeds' answers with the maker's own question and kind of names, then calls `reset_database`. Its `app` field asks for the app version with the plan's slices 1 to 8.
