# Bunting: brief

One of the six app templates of wave 1 (Q624-Q644), in batch 2: a sign-up sheet (`app`), written with Basecoat (ADR 0022). One page holds the event on the left and the sheet on the right: what it needs, shifts and things to bring, each row with a meter of how many are in, their initials and first names. **Take it** opens two fields in the row, and the row fills without leaving the page. A private link lets a person step out, and the row opens again. It is **still**. Its signature is a small tally of pennants beside the event, one for each row, which takes its color when the row is full. Redrawn as an app on direction A before it was built (Q719); its first brief followed a website's rules (Q707).

## The name

`bunting` is a working name: the strings of little flags hung across a street for a party. It is free:

- Framer's marketplace has no template of that name (only Bunkhouse, Burnt and Bunney came up near it).
- ThemeForest's search returns one unrelated Photoshop item (https://themeforest.net/search/bunting).
- Shopify (themes.shopify.com/themes/bunting), Webflow (templates.webflow.com/html/bunting-website-template) and WordPress.org (wordpress.org/themes/bunting) answer 404.
- Site searches of TemplateMonster, Creative Market, Wix and Squarespace found none. The nearest use is a "bunting" style of GOV.UK's pages, not a template.

## Concept

**The Maple Street Block Party**, on Saturday, May 22, 2027, from 2 to 6 pm, on Maple Street between 4th and 6th, in Bloomington, Indiana, the street closed by the city's permit. **Theo Banks** (he/him), at number 412, organizes it with a sheet. A search found no block party of that name there.

What it needs, in three groups:
- **Shifts:** the lemonade stand, two people an hour from 2 to 6 (four rows); the kids' corner with chalk and games, two people from 2 to 4.
- **Bring something:** a dessert (6), a salad or a side (6), bags of ice (4), a folding table (3).
- **Set up and clean up:** setting up tables and the canopy at 1 pm (4), cleaning up at 6 pm (4).

The same tool suits a festival's volunteers, a school fair, a potluck, carpools to a game, an association's office hours, a meal train. The adaptation changes the rows and their groups, how many each needs, the date, and what the page shows of people (first names by default).

## What people expect of such a tool

Eleven sign-up tools read in December 2026 (public sheets and help pages): SignUpGenius, SignUp.com, Perfect Potluck, VolunteerSignup.org, Doodle's sign-up sheets, Evite's SignUp Sheets, Bloomerang Volunteer, Track it Forward, MealTrain, Take Them A Meal, and Google Forms with the FormSpots add-on. Their patterns, never their look or words:

| Pattern | Seen on | What Bunting does with it |
|---|---|---|
| No account: a shared link is the way in | signup.com/help/how-participants-access-signup, perfectpotluck.com/help.php, volunteersignup.org/help, help.doodle.com (sign-up sheets) | The page itself; a first name and an e-mail |
| Each row says "N of M" and closes when full | signupgenius.com/blog/hide-number-wanted-feature.cfm, help.trackitforward.com/doc/checking-event-shift-availability, the FormSpots add-on | "2/3" beside a meter, and a full row says so and colors its pennant in the tally |
| Rows grouped by kind of help, one column, made for phones | evite.com/signup-sheets, perfectpotluck.com/help.php, volunteersignup.org/help, signupgenius.com/webapp | Three groups in one panel, one column on a phone |
| Names shown short, contact details to the organizer only | volunteersignup.org ("John S."), signupgenius.com/blog/feature-tips-hide-names, siteguide.betterimpact.com | First names only; e-mails never on the page |
| Changing or canceling yourself, by a link | signup.com/help/how-to-change-or-cancel-your-spot, perfectpotluck.com/help.php, signupgenius.com/blog/features-you-didnt-know-about | One private link per person, for all their rows |
| A reminder a day or two before; the organizer exports a list | blog.signup.com/help/when-are-emails-sent-from-signup, signupgenius.com/blog/feature-text-messaging, volunteersignup.org, evite.com | One reminder the day before; the CSV from the Content tab |

**What it leaves out:** ads and upsells, which make a neighbor's page look like a vendor's; accounts and social sign-in (nobody makes an account to bring a pie); swaps, approvals, hour credits and waiting lists, since four rows only need "step out" and the row opens again; extra fields, payments and wish lists (a first name and an e-mail are enough).

**What none of them does, and Bunting does:** the page is the street's own, not a vendor's. Each group says what it still needs ("3 still needed"), and the tally says how much of the street is covered ("22 of 37 spots taken"). Stepping out is never silent: the organizer is told, and the row shows "1 spot open again" until someone takes it.

## Layout pattern and signature (Q719, direction A)

Redrawn on direction A of the proposals (https://claude.ai/artifact/6QWc9cAdnoXenixzHrYT8s), as a product rather than a website (Q707): the event page that Luma and Partiful share, with the sheet in place of the guest list.

- **Layout pattern:** two columns on the first screen, on the alternate ground. Left, the event: a date tile ("MAY 22 / SAT"), the name, the date and hours, the place, the tally, and Theo's note in a muted quote. Right, one panel: a segmented control (**All**, **Still open**, **Mine**), the privacy line, then the three groups, each headed with what it still needs, and their rows: label and time, the initials stacked and the first names ("Lena, Omar & 2 more"), a meter, the count ("1/2"), and **Take it** or a "Full" badge. **Take it** opens the row in place, tinted, with its two fields and **Sign me up**. Nothing to scroll past before it.
- **Signature: the tally of pennants**, kept small in the event's column: "22 of 37 spots taken" over eleven little pennants in a row, one per row of the sheet in its order, outlined while the row is open and flag orange once it is full, with the line "One flag per row · it fills when the row is full". The drawing is `aria-hidden`; its words are the count above it and a line for screen readers ("8 of 11 rows full").
- **Direction:** a neighbor's sheet made by a tool, clear and warm. No garland across the top, no hand-lettered headings: the festivity is the orange of the pennants and of the button, nothing else.

## Type (Q708)

**Figtree**, both roles, from Google Fonts under the OFL, with Latin Extended. No other app of wave 1 takes it (Geist, Instrument Sans, Schibsted Grotesk, Inter Tight, Plus Jakarta Sans); Pocket, a website, uses it for text, which an app may share (Q708). Its rounded geometry keeps the neighborly warmth the old pair had, at an app's scale.

| Role | Setting |
|---|---|
| The event's one title ("Maple Street Block Party") | 700, 28 px (`text-[1.75rem]`), `tracking-tight`, `leading-tight` |
| The groups' heads ("SHIFTS") | 600, 12 px, uppercase, `tracking-wide`, `text-muted-foreground`; their "3 still needed" 500, 12 px |
| The rows' labels, the tally's count | 600, 15 px |
| Text, the fields, the answers | 400 and 500, 14 px (`text-sm`) |
| Meta: times, first names, the privacy line, the date tile's day | 400, 12 to 13 px, `text-muted-foreground` |
| Counts ("1/2", "22 of 37"), times, the date tile's number | `tabular-nums` |

## Palette (Q708)

Flag orange on warm neutrals tinted toward it (h 55 to 70), and the states' colors (info, success, warning, error) that Spaka makes from the background, which the theme does not set (Q225, Q716): a full row's meter and its "Full" badge are success. **Light & dark**: it follows the visitor's device, and a menu in the app bar lets the visitor choose, kept in their browser (Q568, Q682); dark is a summer evening on the street. An app uses six of the theme's colors (Q716); the other six are written so that theme.css stays whole, each equal to the value named. Every pair was measured (oklch to sRGB, then the WCAG formula).

| Variable | Light | Dark | Use |
|---|---|---|---|
| `--theme-color-surface` | oklch(0.997 0.002 70) | oklch(0.205 0.012 55) | the sheet's panel, the app bar, popovers |
| `--theme-color-surface-alt` | oklch(0.975 0.006 70) | oklch(0.165 0.01 55) | the ground behind the panel, the meters' track, quiet buttons, the tally's box |
| `--theme-color-border` | oklch(0.915 0.008 70) | oklch(0.30 0.014 55) | hairlines between rows, fields, an open pennant's outline |
| `--theme-color-text` | oklch(0.22 0.02 55) | oklch(0.95 0.008 70) | text; the muted text is it mixed with the surface |
| `--theme-color-primary` | oklch(0.66 0.18 56) | oklch(0.76 0.16 62) | flag orange: full pennants, a partial meter, **Sign me up**, the chosen segment, the focus ring, the date tile's month, the open row's tint (mixed with the surface) |
| `--theme-color-primary-content` | oklch(0.2 0.04 50) | oklch(0.18 0.03 50) | dark text on orange |
| secondary, its content | = surface-alt, = text | | not used by Basecoat |
| accent, its content | = primary, = primary-content | | not used |
| neutral, its content | = text, = surface | | not used |

Text on the panel 17.2:1, on the ground 16.2:1 (dark 15.5 and 16.7); orange on the panel 3.3:1, on the ground 3.1:1 (dark 8.0 and 8.6), enough for the meters, pennants and the focus ring (3:1), never for text in light: orange carries dark text (5.6:1, dark 8.5), and the orange words of the mockup ("2 spots left") are written in the text color with an orange dot. **Take it** is an outline button in the text color.

h 56 to 62 is no other app's (Dowel h 32, Fingerpost h 148, Shim h 264, Corkboard about h 295, Calends about h 345). **Shapes:** `--theme-radius: 0.5rem`, borders of 1 px, one soft shadow on the panel; the date tile and the tally's box at the large radius.

## Motion

**Still.** Basecoat's own transitions (hover, focus, the segmented control, the row opening), 150 ms, and nothing else; no `scripts/` folder. When a take fills a row, the action's answer swaps the tally too (`hx-swap-oob`): that pennant is orange in the new markup, with no animation. `template.json` sets a `shoot.clock` a week before the party, so the sheet shows its seeds: eight rows of eleven full.

Under reduced motion Basecoat's transitions go. In edit mode the sheet shows the seeds' state, one row open with its fields.

## Screens

The app bar: the mark and "Maple Street Block Party", "Theo Banks · 412 Maple St", a **My spots** button (a popover: "Your spots are behind the link in the e-mail you got when you signed up.") and the light/dark menu. Under the panel, one muted line: "Your e-mail is only for the reminder and your link to step out. It's never shown here." No footer of its own beyond that and the credits' link.

| Page | What it shows |
|---|---|
| Home `/` | Left: the date tile, the title, "Saturday, May 22 · 2 – 6 pm", "Maple St, between 4th & 6th · Bloomington", the tally, Theo's note. Right: the panel, with **All / Still open / Mine**, "First names only · emails stay with Theo", the three groups (Shifts, Bring something, Set up & clean up), each with "N still needed" and its rows; a full row has a success meter and a "Full" badge in place of **Take it** |
| Your spots `/mine?t=<token>` | The same two columns: the event on the left; on the right, "Hi Sam. You're down for:" the rows taken with this e-mail, each with its time and **Step out** (asked again in the row) |

The segments are links (`?show=open`, `?show=mine`), so the page works with no script; htmx swaps the panel (`hx-get`, `hx-target`, `hx-push-url`). **Mine** needs the link: without it, it says where to find it.

- **Taking a row:** **Take it** opens the row in place (`hx-get` of its fragment), tinted: "2 spots left · you're taking one", a "First name" field, "Email · only Theo sees it", and, for a thing to bring, an optional note ("Lemon bars, nut-free"); **Sign me up**, and **Cancel** to close it. Sent, the row answers in place (`fragments/taken.liquid`): a success badge, "You're in, Sam.", the meter and the count up, the initials one more. The first time an e-mail is used, the answer also shows the private link in a field with a Copy button: "Keep this link to step out of any of your spots." With no e-mail key, it is the only copy, and it says so.
- **A row just filled by someone else:** an alert in the row, "Someone took the last spot a moment ago.", and the row as it is now, full.
- **Stepping out:** the row on `/mine` says "You stepped out." and on the sheet it shows "1 spot open again" (a warning badge) until someone takes it.
- **Edge states:** **Still open** with every row full is an empty state ("Every spot is taken. Thank you, Maple Street."); **Mine** with no spots, "You're not down for anything yet."; a private link that matches nothing, an empty state in the panel ("This link doesn't match anyone's spots. Check the e-mail you got, or write to Theo.").
- **On a phone:** one column: a bar with "Block Party" and "May 22"; the title, the date and place in one line, the tally's box, then the segmented control and the groups. An open row stacks its fields, with a full-width **Sign me up**; the answer stays in the row. Theo's note goes under the sheet.

**The gallery's app blocks it starts from** (Q717): `app-shell-app-bar`, `app-controls-segmented`, `app-lists-meter-rows`, `app-lists-stacked-people`, `app-forms-one-line`, `app-states-done`, `app-states-full`, `app-states-empty` and `app-states-dead-link`.

## Data

**Authored datasources**
- `party`, one record: name, date, starts, ends, place, the organizer, e-mail (where notices go).
- `needs`: group (choice: shifts, bring, set up and clean up), label, time (text, "3 to 4 pm"), starts (for the order and the reminder), how many (number), note.
- `navigation`.

**Collected datasource** `signups`, no review: first name (required), e-mail (required), need (the row's id, given by the action), note. Maker's field (`private: true`): `status` (choice: in, stepped-out; default in). The page shows first names from the records whose status is in.

**SQL**, `server/migrations/`:
- `0001-takes.sql`: `takes (need TEXT PRIMARY KEY, taken INTEGER NOT NULL DEFAULT 0, cap INTEGER NOT NULL)`, the cap from the row's record. A spot is taken by `UPDATE takes SET taken = taken + 1 WHERE need = ? AND taken < cap`: none changed means full, so two people can't both get the last spot.
- `0002-links.sql`: `links (token TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, created TEXT NOT NULL)`: one link per e-mail, for all of that person's rows.
- `0003-reminded.sql`: `reminded (email TEXT PRIMARY KEY, at TEXT NOT NULL)`.

**Seeds** and **test records** agree, since the page shows both: the seeds set `taken` for each row, and twenty-two test records give the first names in them (Ana, Sam, Priya, Dwayne, Kim, Luis, Lena, Omar…), so that 22 of 37 spots are taken and eight rows of eleven are full at the shoot. The shoot's clock is a week before the party.

## Server modules

| Module | Kind | What it does |
|---|---|---|
| `sheet.ts` | load | The groups and rows, each with its count, cap and the first names in it, from `takes` and the records; each group's "still needed"; the tally's state |
| `take.ts` | action, `answer = "taken"`, `limit = "20/10m"` (one person takes several rows) | Takes a spot, adds the record with `data.add`, makes the link if the e-mail is new, sends the e-mails; answers the row and the tally (`hx-swap-oob`) |
| `mine.ts` | load (`token`) | The person's first name and rows |
| `step-out.ts` | action, `answer = "stepped-out"` | Frees the spot, `data.set` sets the record's status to stepped-out, tells the organizer |
| `remind.ts` | task, `schedule = "0 18 * * *"` | On the day before the party at 18:00: one e-mail per person, listing all their rows with times, not twice |

## E-mails

Through `@get-spaka/email`; kept and shown in the preview, never sent there. Without a key, the answer in the row shows the private link.

1. **You're in**, for each row taken: "You're on the lemonade stand, 3 to 4 pm, Saturday May 22." with the place and the private link.
2. **Reminder**, the day before at 18:00: all of the person's rows with their times, the place, and the link to step out.
3. **To the organizer**, for each take and each step-out: who, which row, the count now.

## Flows

Played by `template:flows` in the preview, the Node export and under `wrangler dev` with a local D1, at a fixed clock:

1. Take a row: the count goes up, the first name shows, a record is in, the link appears in the answer, two e-mails are kept.
2. Take the last spot of a row: it says Full, its pennant in the tally turns orange, its group's "still needed" drops by one.
3. Two people take the last spot at once, for real, in parallel: one is in, the other told it was just taken, `taken` equal to `cap`.
4. The same e-mail takes a second row: no new link, `/mine` lists both.
5. Step out: the row opens again with "1 spot open again", the record says stepped-out, the organizer's e-mail is kept.
6. Run `remind` the day before: one e-mail per person with all their rows, none the second time.
7. The 21st take from one visitor in ten minutes is refused by the limit.

## What varies

**Home (`/`), the choices for the whole site**
- What does the page show of people?
  1. First names (as built).
  2. Counts only: the initials and names go from the rows, the meters stay, the e-mails stay private as ever.
- Is it one day or several?
  1. One day (as built).
  2. Several dates: rows grouped by date, a reminder the day before each.
- Can people step out themselves?
  1. Yes, by their link (as built).
  2. They write to the organizer: `/mine`, `step-out` and `links` go, **My spots** and the **Mine** segment too, and the line under the panel says how.

**Your spots (`/mine`)**: no other choice. **When removed:** as "They write to the organizer" above.

## Its own blocks

- `app-lists-bunting-sheet`: the sheet's panel, the segmented control and the groups of rows with their meters, initials and **Take it**.
- `app-stats-bunting-tally`: the tally of pennants with its count, reading the same rows.

They go to the gallery's app blocks too (Q712).

## Images

None. The tally is the page's picture, and people are their initials.

## The guide says

`TEMPLATE.md` says before building that an app needs a server to be published; that e-mails go once the maker connects Resend or Postmark, and the app works before; and, when adapting, that the agent replaces the rows, the seeds and the test records together (their counts must agree), then calls `reset_database`. Its `app` field asks for the app version with the plan's slices 1 to 8.
