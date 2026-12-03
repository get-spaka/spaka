# Bunting: brief

One of the six app templates of wave 1 (Q624-Q644), in batch 2: a sign-up sheet (`app`). One page lists what an event needs, shifts and things to bring, each saying how many are needed and showing the first names already in. "I'll take it" opens two fields in the row, and the row fills without leaving the page. A private link lets a person step out, and the row opens again. It is **gentle**: its signature is a garland of pennants across the top, one for each row, which takes its color when the row is full.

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
| Each row says "N of M" and closes when full | signupgenius.com/blog/hide-number-wanted-feature.cfm, help.trackitforward.com/doc/checking-event-shift-availability, the FormSpots add-on | "2 of 3", and a full row says so and shows its pennant colored |
| Rows grouped by kind of help, one column, made for phones | evite.com/signup-sheets, perfectpotluck.com/help.php, volunteersignup.org/help, signupgenius.com/webapp | Three groups in one column, the same on a phone |
| Names shown short, contact details to the organizer only | volunteersignup.org ("John S."), signupgenius.com/blog/feature-tips-hide-names, siteguide.betterimpact.com | First names only; e-mails never on the page |
| Changing or canceling yourself, by a link | signup.com/help/how-to-change-or-cancel-your-spot, perfectpotluck.com/help.php, signupgenius.com/blog/features-you-didnt-know-about | One private link per person, for all their rows |
| A reminder a day or two before; the organizer exports a list | blog.signup.com/help/when-are-emails-sent-from-signup, signupgenius.com/blog/feature-text-messaging, volunteersignup.org, evite.com | One reminder the day before; the CSV from the Content tab |

**What it leaves out:** ads and upsells, which make a neighbor's page look like a vendor's; accounts and social sign-in (nobody makes an account to bring a pie); swaps, approvals, hour credits and waiting lists, since four rows only need "step out" and the row opens again; extra fields, payments and wish lists (a first name and an e-mail are enough).

**What none of them does, and Bunting does:** the page is the street's own, not a vendor's. A line at the top says what's still needed ("Still needed: 2 desserts, 1 for clean-up, the lemonade stand at 5"). Stepping out is never silent: the organizer is told, and the row shows "1 spot open again" until someone takes it.

## Direction and move

- **Direction:** bright, homemade and neighborly. A sheet taped to a door, with a pen on a string.
- **Move:** the friendly checklist. Under the garland, the event's name and date, then the "still needed" line, then the rows as a checklist: each with its count, the first names in it and **I'll take it**.

## Type

On Google Fonts under the OFL, with Latin Extended. Neither is in the inventory.

| Role | Font | Setting |
|---|---|---|
| The event's name, the groups' titles | Grandstander | 800 for the name at `text-5xl md:text-6xl`, `leading-[0.95]`; 700 for the groups at `text-2xl` |
| The counts ("2 of 3"), the pennants' numbers | Grandstander | 700, 1.25 rem, `tabular-nums` |
| Rows, the "still needed" line, the fields | Nunito | 400, 600 and 800, 1.0625 rem; the row's label in 700 |

Grandstander is chunky and playful, with the bounce of a hand-lettered sign, and holds up at small sizes for the counts. Nunito is a rounded sans, clear at phone size, friendly without being childish.

## Palette

Flag orange and cornflower blue, the two colors of the garland, on a white with a little warmth, with a night navy for text. **Light & dark**: it follows the visitor's device, and a switch in the footer lets the visitor choose, kept in their browser (Q568, Q682); dark is a summer evening on the street. Every pair below was measured (oklch to sRGB, then the WCAG formula).

**Light**

| Variable | Value | Use |
|---|---|---|
| `--theme-color-surface` | oklch(0.985 0.01 64) | the page |
| `--theme-color-surface-alt` | oklch(0.955 0.025 64) | the groups' bands, an open row's fields |
| `--theme-color-text` | oklch(0.25 0.03 250) | night navy: text, the garland's string |
| `--theme-color-primary` | oklch(0.72 0.16 64) | flag orange: full pennants, **I'll take it**, a full row's count; always under navy text |
| `--theme-color-primary-content` | oklch(0.25 0.03 250) | navy on orange |
| `--theme-color-secondary` | oklch(0.53 0.13 252) | cornflower: every other full pennant, "1 spot open again" |
| `--theme-color-secondary-content` | oklch(0.99 0.004 252) | white on it |
| `--theme-color-accent` | oklch(0.46 0.13 255) | deep cornflower: links in text |
| `--theme-color-accent-content` | oklch(0.99 0.004 252) | white on it |
| `--theme-color-neutral` | oklch(0.25 0.03 250) | the footer |
| `--theme-color-neutral-content` | oklch(0.97 0.008 64) | text on it |
| `--theme-color-border` | oklch(0.88 0.025 64) | the rows' rules, open pennants' outlines |

Navy on the page 15.3:1; navy on orange 6.2:1; white on cornflower 5.1:1; links on the page 6.9:1. Orange on the page is 2.5:1: it is a ground under navy text, never a text color.

**Dark**

| Variable | Value |
|---|---|
| surface | oklch(0.2 0.025 255) |
| surface-alt | oklch(0.25 0.03 255) |
| text | oklch(0.95 0.01 64) |
| primary | oklch(0.76 0.16 64) |
| primary-content | oklch(0.2 0.025 255) |
| secondary | oklch(0.72 0.11 252) |
| secondary-content | oklch(0.2 0.025 255) |
| accent | oklch(0.8 0.09 252) |
| accent-content | oklch(0.2 0.025 255) |
| neutral | oklch(0.15 0.02 255) |
| neutral-content | oklch(0.92 0.01 64) |
| border | oklch(0.36 0.03 255) |

Text 15.6:1, orange on the page 8.1:1, navy on orange 8.1:1, navy on cornflower 7.3:1.

h 64 had no primary: Strum's tangerine (h 58) is a flat band of a music school, Saucer's marmalade (h 70) a café's yolk; Bunting's orange is a flag's, beside its blue. Cornflower (h 252) sits in a range no template holds as primary. **Shapes:** friendly: `--theme-radius: 0.75rem`, pill buttons and fields (`--theme-radius-field: 9999px`), `--theme-depth: 0`, `--theme-size: 0.25rem`, borders of 1 px.

## Motion

**Gentle.** CSS only, with htmx's swaps; no `scripts/` folder and no library.

**The signature: the garland** (`parts/garland.liquid`, an inline SVG; styles under `[data-garland]`).
- A string sags across the top of the page in two loops, and on it hangs one pennant per row, in the rows' order: eleven at Maple Street.
- An **open** row's pennant is outlined in the border color; a **full** one is filled, orange and cornflower in turn.
- When a take fills a row, the action's answer swaps the garland too (`hx-swap-oob`), with that pennant marked `data-filled-now`: it colors and swings on the string, two swings of 6° settling over 700 ms (`ease-out`), then hangs still.
- When someone steps out, that pennant goes back to its outline at once, no swing.
- The garland has its words for screen readers ("8 of 11 rows filled"); the drawing is `aria-hidden`.

**Around it:** the row that was just taken or opened again takes the alternate ground and fades back over 600 ms (htmx's `htmx-added` class). Nothing else moves.

**Under reduced motion** the pennant colors with no swing, and the row has no fade. **In edit mode** the garland shows the seeds' state, still.

## Screens

The header is the garland and the event: its name, the date, the hours, the place. The footer: who organizes (Theo, at number 412), contact, and "Your e-mail is only for the reminder and your link to step out. It's never shown here." The footer ends with the light/dark switch (Q682).

| Page | What it shows |
|---|---|
| Home `/` | The garland, the event, the "still needed" line; the three groups, each row with its label, time, count, the first names in it ("Ana, Sam") and **I'll take it**; a full row says "Full, thank you" |
| Your rows `/mine?t=<token>` | "Hi Sam. You're down for:" the rows taken with this e-mail, each with **Step out** (asked again in its row) |

- **Taking a row:** **I'll take it** opens two fields inside the row (first name, e-mail) and, for a thing to bring, an optional note ("Lemon bars, nut-free"). Sent, the row answers in place: "You're in, Sam." and the count goes up. The first time an e-mail is used, the answer also shows the private link: "Keep this link to step out of any of your rows."
- **A row just filled by someone else:** "Someone took the last spot a moment ago." with the row as it is now.
- **Stepping out:** the row on `/mine` says "You stepped out." and on the sheet it shows "1 spot open again".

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

**Seeds** and **test records** agree, since the page shows both: the seeds set `taken` for each row, and fourteen test records give the first names in them (Ana, Sam, Priya, Dwayne, Kim, Luis…), so that eight rows of eleven are full at the shoot. The shoot's clock is a week before the party.

## Server modules

| Module | Kind | What it does |
|---|---|---|
| `sheet.ts` | load | The groups and rows, each with its count, cap and the first names in it, from `takes` and the records; the "still needed" line; the garland's state |
| `take.ts` | action, `answer = "taken"`, `limit = "20/10m"` (one person takes several rows) | Takes a spot, adds the record with `data.add`, makes the link if the e-mail is new, sends the e-mails; answers the row and the garland (`hx-swap-oob`) |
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
2. Take the last spot of a row: it says Full, its pennant fills, the "still needed" line drops it.
3. Two people take the last spot at once, for real, in parallel: one is in, the other told it was just taken, `taken` equal to `cap`.
4. The same e-mail takes a second row: no new link, `/mine` lists both.
5. Step out: the row opens again with "1 spot open again", the record says stepped-out, the organizer's e-mail is kept.
6. Run `remind` the day before: one e-mail per person with all their rows, none the second time.
7. The 21st take from one visitor in ten minutes is refused by the limit.

## What varies

**Home (`/`), the choices for the whole site**
- What does the page show of people?
  1. First names (as built).
  2. Counts only: the names go from the rows, the e-mails stay private as ever.
- Is it one day or several?
  1. One day (as built).
  2. Several dates: rows grouped by date, a reminder the day before each.
- Can people step out themselves?
  1. Yes, by their link (as built).
  2. They write to the organizer: `/mine`, `step-out` and `links` go, the footer says how.

**Your rows (`/mine`)**: no other choice. **When removed:** as "They write to the organizer" above.

## Its own blocks

- `signup-bunting-sheet`: the groups of rows with their counts and **I'll take it**.
- `banner-bunting-garland`: the garland, reading the same rows.

## Images

None. The garland is the page's picture.

## The guide says

`TEMPLATE.md` says before building that an app needs a server to be published; that e-mails go once the maker connects Resend or Postmark, and the app works before; and, when adapting, that the agent replaces the rows, the seeds and the test records together (their counts must agree), then calls `reset_database`. Its `app` field asks for the app version with the plan's slices 1 to 8.
