# Corkboard: brief

One of the six app templates of wave 1 (Q624-Q644), in batch 2: an ideas board with votes (`app`), built with Basecoat (ADR 0022, Q715). People propose ideas, published once the maker has read them, and vote with one click, once per browser; the maker says where each stands (proposed, planned, under way, done, not now) and answers it. It is **still**: Basecoat's own transitions only. Its layout is the tracker list with the chosen idea beside it, and its signature the ladder of statuses under that idea (Q719, direction B).

## The name

The sheet's working name, **Ballot**, is sold: Webflow's political template "Ballot" (https://templates.webflow.com/html/ballot-website-template) and "The Ballot", a WordPress theme for candidates on TemplateMonster (https://www.templatemonster.com/wordpress-themes/64669.html). The word also reads as an election, which this tool is not.

**Corkboard** replaces it: the notice board in every library's hall, where people pin their notes and the library pins its answers. Framer's marketplace (its sitemap of 18,243 templates), Webflow's sitemap, ThemeForest and Shopify's theme store have none of that name, nor Squarespace's list; site searches of TemplateMonster and Wix found none. Also free on the same checks: **Pushpin** and **Pegboard** (a PSD mockup of that name exists, not a template). Rejected: Cairn, Hopper, Tally and Lectern (Framer), Notch and Docket (Webflow), Chit (ThemeForest's "Chit Club").

## Concept

**Linden Branch Library**, a neighborhood branch in Akron, Ohio, at 1240 Linden Avenue, asks its neighbors what to organize and buy next. **Wen Li** (they/them), the branch manager, reads every idea and answers. A search found no Linden branch in Akron.

The ideas at the shoot, for example: Sunday afternoon hours (41 votes, planned), a seed library (27, under way), Spanish and English story time (19), museum passes (33, done: "Six passes to the art museum, at the desk since March."), a 3D printer (12), more large-print mysteries (9), bookable quiet rooms (6), a later Thursday close (not now: "Not this year: we'd need a second person on Thursdays. We'll look again in September.").

The same tool suits a product's public roadmap, a neighborhood committee, a school council, a café's suggestions, a club. The adaptation changes the questions asked, the statuses' words and what the list says about voting.

## What people expect of such a tool

Thirteen tools read in December 2026 (public boards and help pages): Canny, Featurebase, Fider, Nolt, UserJot, Frill, Upvoty, Sleekplan, Productboard's portal, Feature Upvote, and the civic platforms Decidim, Consul and Go Vocal. Their patterns, never their look or words:

| Pattern | Seen on | What Corkboard does with it |
|---|---|---|
| A short ladder of public statuses | feedback.canny.io/feature-requests, feedback.userjot.com, docs.fider.io/api/posts, help.frill.co/article/332, productboard.com (blog) | Five statuses, as chips that filter the list, a badge on each row and the ladder under the chosen idea |
| Read before it goes public, the author told it was received | upvoty.com/features/moderation, frill.co/features/ideas, sleekplan.com/help/portal-widget/feedback-moderation, help.featurebase.app | `review: true`, and an e-mail to the author if they left one |
| "Already proposed?" while writing | nolt.io/help/posts, meta.decidim.org (its Compare step), support.govocal.com | Similar ideas listed under the title as it's typed, by plain word matching |
| The maker's answer comes with the status | support.govocal.com/en/articles/527641, help.canny.io/en/articles/1291127, docs.consuldemocracy.org | A reply under the status, in the detail and on the idea's page |
| Sorting by most votes and newest, some holding popularity back | feedback.canny.io, feedback.userjot.com, docs.decidim.org (random order while voting), help.featurebase.app/articles/7828579 (counts hidden until you vote) | Most votes and Newest; no "trending" |
| Merging duplicates, votes carried over | help.canny.io/en/articles/5776649, docs.fider.io | Left to the maker: they set the duplicate's status to not now with a reply naming the other |

**What it leaves out:** trending formulas, which nobody can check; AI grouping of duplicates; weighting votes by who asked; public comment threads, which need identities and moderation (the maker's reply is the conversation).

**What none of them does, and Corkboard does:**
- It says under the list how votes are counted: "One vote per idea from each browser. It's a show of hands, not an election." Only Feature Upvote says it, and only in its help pages.
- A person who proposed without an account gets a private link to their idea, where they see it go from "waiting to be read" to the board, its status and the reply.
- "Not now" carries its reason and when it'll be looked at again, in the reply.

**Changes from the sheet:** the sheet sent proposals through the collected form; to e-mail the maker (and the author), they go through an action, `propose`, that adds the record as the form would, since a collected form sends no e-mail until plugins have hooks (Q639). The private link for the author and the similar ideas while typing are additions, from the research.

## Layout pattern and signature (Q719, direction B)

Redone on direction B of the proposals (https://claude.ai/artifact/6QWc9cAdnoXenixzHrYT8s), as a product rather than a website (Q707): the tracker list with its detail beside it, the pattern that Linear, GitHub's issues and the boards of Canny and Featurebase share. Matt asked for one change: on a phone, **Propose an idea** is a full-width button kept at the foot of the screen, as on direction A's phone.

- **Layout pattern:** one list and one detail, side by side on the first screen.
  - The list sits on the panel. At its head is a bar of filter chips by status, each with its count, and a sort menu. Below come the ideas as rows: the vote button with its count, the title, and the status badge. A violet rule on its left edge marks the chosen row.
  - The detail is 400 px wide, on the alternate ground. It shows the chosen idea, its details, Wen's reply and where the idea stands.
  - It holds a hundred ideas without changing.
- **Signature: the ladder**, at the foot of the detail. It is four short rules: Proposed, Planned, Under way, Done.
  - The rules reached are violet, with their word in the text color. The others are a hairline, with a muted word.
  - An idea set to not now shows one muted rule, "Not now", in their place.
  - It is `aria-hidden`, since the status badge above says the same in words.
  - There is no stamp: the vote is a button.
- **Direction:** dense and calm. The library's neighbors use it like a list of tickets. Where it talks, it is plain-spoken: the counting rule sits under the list, and Wen's replies are given in full.

## Type (Q708)

**Inter Tight** takes both roles, from Google Fonts under the OFL. No other app of wave 1 uses it.

| Role | Setting |
|---|---|
| The idea's title in the detail | 600, 22 px, `tracking-tight` |
| The rows' titles, the app bar's name, the reply's author | 500 and 600, 14 px, `tracking-[-0.005em]` |
| Text, the details, the reply, the form | 400, 14 px (`text-sm`), `leading-relaxed` for the details and the reply |
| Meta: the chips, the badges, "Proposed by Ruth · Jan 12", the ladder's words, the counting rule | 400 and 500, 11 to 12 px, `text-muted-foreground` |
| Counts | 600, `tabular-nums` |

## Palette (Q708)

The palette is violet on cool greys tinted toward it (h 290). The states' colors (info, success, warning, error) are not set by the theme: Spaka makes them from the background (Q225, Q716).

**Light & dark**: the app follows the visitor's device. A menu in the app bar lets the visitor choose, and their browser keeps the choice (Q568, Q682).

An app uses six of the theme's colors (Q716). The other six are still written, so that theme.css stays whole; each is equal to the value named in the table.

Every pair was measured: oklch converted to sRGB, then the WCAG formula.

| Variable | Light | Dark | Use |
|---|---|---|---|
| `--theme-color-surface` | oklch(0.995 0.002 290) | oklch(0.17 0.01 285) | the list, the app bar, popovers, the reply's card |
| `--theme-color-surface-alt` | oklch(0.965 0.005 290) | oklch(0.205 0.012 285) | the detail's ground, the chosen row, quiet buttons |
| `--theme-color-border` | oklch(0.915 0.007 290) | oklch(0.29 0.012 285) | hairlines between rows, fields, the ladder's empty rules |
| `--theme-color-text` | oklch(0.2 0.015 285) | oklch(0.95 0.005 290) | text; the muted text is it mixed with the surface |
| `--theme-color-primary` | oklch(0.52 0.2 295) | oklch(0.7 0.16 295) | violet: **Propose an idea**, a counted vote, the chosen chip, the chosen row's rule, the Planned badge, the ladder, the focus ring |
| `--theme-color-primary-content` | oklch(0.99 0 0) | oklch(0.15 0.02 290) | text on violet |
| secondary, its content | = surface-alt, = text | | not used by Basecoat |
| accent, its content | = primary, = primary-content | | not used |
| neutral, its content | = text, = surface | | not used |

| Pair | Light | Dark |
|---|---|---|
| Text on the list | 17.9:1 | 16.5:1 |
| Text on the detail's ground | 16.4:1 | 15.5:1 |
| Violet on the list | 6.0:1 | 6.8:1 |
| Violet on the detail's ground | 5.5:1 | 6.4:1 |
| Text on violet | 5.9:1 | 7.0:1 |
| Violet on its own tint (a counted vote, the Planned badge, about `bg-primary/10`) | 5.2:1 | 4.9:1 |

**The five statuses** are badges. Only Planned is violet, so that the violet stays the vote's and the plan's.

| Status | Badge |
|---|---|
| Proposed | `secondary` |
| Planned | violet on its tint, `bg-primary/10 text-primary` |
| Under way | `bg-warning/15 text-warning` |
| Done | `bg-success/15 text-success` |
| Not now | `outline`, muted text |

No other app uses h 295: Bunting is h 56, Calends h 345, Dowel h 32, Fingerpost h 148 and Shim h 264.

**Shapes:**
- `--theme-radius: 0.375rem` (6 px), and 10 px on the panels.
- Borders of 1 px.
- No shadow, except on the popovers.

## Motion

**Still.** Basecoat's own transitions run for 150 ms: hover, focus, a menu or a sheet opening. Nothing else moves.

There is one script, `scripts/voter.js`. It moves nothing: it gives the browser its voter id.

**The vote button** (`parts/vote.liquid`) is Basecoat's small outline button, with a chevron up and the count.
- A click posts the vote. The answer swaps in the button's counted state:
  - the count, one higher;
  - a check in place of the chevron;
  - violet on its tint;
  - `aria-pressed="true"` and the label "Counted".
- A second click changes nothing.
- In the detail the same button is larger, with "41 neighbors want this" beside it.

**`scripts/voter.js`:**
- It draws a random id once (`crypto.randomUUID()`) and keeps it in the browser's storage.
- It adds the id to every vote form (`hx-vals`) and to the list's request.
- It is wrapped in `try`, so that a browser with no storage still votes, with a new id each visit.
- The list loads with every button uncounted. `voter.js` then asks for the list again with the browser's id, and the ideas this browser voted for show counted.
- Without the script (in edit mode, or with scripts off), the counts still show, but a vote is refused with "Your browser didn't send its vote. Turn on JavaScript to vote."

Under reduced motion, Basecoat's transitions go.

In edit mode no script runs: the counts show, none is counted, and the first idea is the chosen one.

## Screens

**The app bar** holds:
- the mark and "Linden Ideas";
- "1240 Linden Ave, Akron", muted;
- **Propose an idea**;
- the light/dark menu.

**Under the list**, one muted line: "One vote per idea from each browser. Ideas show once Wen has read them."

**No footer** of its own beyond the library's hours, contact and the credits' link.

| Page | What it shows |
|---|---|
| Home `/` | The list and the detail (described below) |
| An idea `/idea?id=<id>` | The detail alone, for a shared link or a phone: the same parts, with "‹ All ideas" |
| Propose `/propose` | The list stays on the left. In the detail's place is the form: title, details, a first name (optional) and an e-mail (optional, never shown). "Similar ideas" appear under the title as it is typed |
| The private link `/mine?t=<token>` | A card with the idea as sent, and where it is: "Waiting to be read", or its status badge, the ladder and the reply |

**On the home page:**
- **The chips:** **All 13**, **Proposed 6**, **Planned 2**, **Under way 2**, **Done 2**, **Not now 1**.
- **The sort menu:** **Most votes / Newest**.
- **The rows:** each is a link that opens its idea in the detail.
- **The detail**, from top to bottom:
  - the status badge and "Proposed by Ruth · Jan 12";
  - the title and the details;
  - the large vote button;
  - Wen's reply, as a card: avatar "WL", "Wen Li", "Branch manager · Feb 3";
  - the ladder.

Filter, sort and the chosen idea are links (`?status=&sort=&idea=`), so the page works with no script. For a quicker step, htmx swaps the list or the detail (`hx-get`, `hx-target`, `hx-push-url`).

**What each moment shows:**
- **Sent:** the form gives way to a success badge and "Thanks. Wen reads every idea before it goes on the board."
  - If an e-mail was given, the private link follows, in a field with a Copy button.
  - In every case: "Keep this link to see what happens to your idea."
- **Similar ideas:** a small panel under the title, "Is it one of these? Vote for it instead.", with up to three rows, each with its vote button.
- **An empty filter:** an empty state, "Nothing under way yet.", and a link back to All.
- **The private link, later or unknown:** an empty state in the card: "This link doesn't match an idea. Check the e-mail you got."

**On a phone**, the app is one column:
- the app bar, without its own **Propose an idea**;
- the chips, scrolling sideways;
- the rows, with the vote button on the left and the title over its badge. A tap opens `/idea`.
- **Propose an idea**, as a full-width violet button in a bar kept at the foot of the screen (`sticky`, safe-area insets respected). The bar shows on the list and on an idea.
- The form opens as its own page.

## Data

**Authored datasources**
- `library`, one record: name, address, hours, who reads the ideas, e-mail (where notices go), the counting rule's sentence.
- `statuses`: the five statuses' words and what each means ("Planned: we've decided to do it.").
- `navigation`.

**Collected datasource** `ideas`, `review: true`: title (required), details (Markdown), first name. Maker's fields (`private: true`): `status` (choice: proposed, planned, under-way, done, not-now; default proposed) and `reply` (Markdown). The e-mail isn't kept in the record: it goes into `links` with the token, so no page can ever show it.

**SQL**, `server/migrations/`:
- `0001-votes.sql`: `votes (idea TEXT, voter TEXT, at TEXT NOT NULL, PRIMARY KEY (idea, voter))`. A vote is `INSERT OR IGNORE`: the same browser can't count twice, and two votes at once both count.
- `0002-links.sql`: `links (token TEXT PRIMARY KEY, idea TEXT NOT NULL UNIQUE, email TEXT, created TEXT NOT NULL)`.

**Seeds**, `server/seeds/0001-votes.sql`: the votes of the test records' ideas, made by a recursive query (`WITH RECURSIVE n(i) …`) with voters `seed-1`, `seed-2`…, 41 for Sunday hours and so on. **Test records:** nine ideas, eight approved with their statuses and replies, one waiting to be read.

## Server modules

| Module | Kind | What it does |
|---|---|---|
| `ideas.ts` | load (`status`, `sort`, `voter`, `q`) | The approved ideas with their counts and each status's count, filtered, sorted; which ones this voter counted; with `q`, up to three similar ideas by shared words in the title |
| `idea.ts` | load (`id` or `token`) | One idea, its count, status and reply; by token, also whether it's still waiting |
| `vote.ts` | action, `answer = "voted"`, `limit = "30/10m"` | Refuses a vote with no voter id; inserts the vote; answers the vote button, counted, with the new count |
| `propose.ts` | action, `answer = "proposed"`, the default limit | Adds the idea with `data.add` (waiting for review), draws a token, keeps the e-mail in `links` if given, sends the e-mails |

No task.

## E-mails

Through `@get-spaka/email`; kept and shown in the preview, never sent there. Without a key, the answer on the page shows the private link.

1. **To the library**, for each idea: its title and details, "It's waiting in the Content tab, under Ideas: approve it to put it on the board."
2. **To the author**, if they left an e-mail: "Thanks for your idea. Wen reads every one." and the private link to follow it.

No e-mail when a status changes: that waits for plugins' hooks (Q639). The private link shows the change instead.

## Flows

Played by `template:flows` in the preview, the Node export and under `wrangler dev` with a local D1, at a fixed clock:

1. Propose an idea: a record waiting for review, not on the board, two e-mails kept, the private link says "Waiting to be read".
2. Approve it (its test record's status): it's in the list under Proposed, and the private link shows it there.
3. Vote: the count goes up by one, the button shows "Counted".
4. Vote again from the same browser: the count doesn't move.
5. Two browsers vote at once, for real, in parallel: the count goes up by two.
6. Change the status to planned and write a reply in the Content tab: the idea's badge says Planned, it is under the Planned chip, with its reply and the ladder at its second rule.
7. The 31st vote from one visitor in ten minutes is refused by the limit.
8. Type a title close to an existing idea: it's listed under "Similar ideas".

## What varies

**Home (`/`), the choices for the whole site**
- Who proposes ideas?
  1. Anyone, read before it shows (as built).
  2. Only the maker posts them; visitors vote: `/propose`, `propose.ts`, `links` and the e-mails go.
- How are the proposed ideas sorted at first?
  1. Most votes (as built). 2. Newest.
- Do visitors see the counts before voting?
  1. Yes (as built).
  2. After they vote, so the first votes don't steer the rest: the vote button shows its chevron alone, no count, until this browser has voted.

**An idea (`/idea`)**: no choice.

**The private link (`/mine`)**: no choice. **When removed:** the token and the e-mail to the author go; the e-mail field leaves the form.

## Its own blocks

- `app-lists-corkboard-ideas`: the list of ideas with their vote buttons and status badges, for a maker who wants voting on another page.
- `app-panels-corkboard-ladder`: the ladder of statuses, alone.

They go to the gallery's app blocks too (Q712).

## Images

None. The list and the ladder are the picture; Wen is an avatar of initials.

## The guide says

`TEMPLATE.md` says before building that an app needs a server to be published; that e-mails go once the maker connects Resend or Postmark, and the app works before; that a vote is counted per browser, enough for a library or a café and not for anything binding, and the list says so; and, when adapting, that the agent replaces the test records' ideas and the seeds' votes with the maker's own kind of ideas, then calls `reset_database`. Its `app` field asks for the app version with the plan's slices 1 to 8.
