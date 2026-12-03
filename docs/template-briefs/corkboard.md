# Corkboard: brief

One of the six app templates of wave 1 (Q624-Q644), in batch 2: an ideas board with votes (`app`). People propose ideas, published once the maker has read them, and vote with one click, once per browser; the maker says where each stands (proposed, planned, under way, done, not now) and answers it. It is **still**: hover and focus only, and one short transition. Its signature is the vote printed like the stamp of a library's date stamp, the count going up by one.

## The name

The sheet's working name, **Ballot**, is sold: Webflow's political template "Ballot" (https://templates.webflow.com/html/ballot-website-template) and "The Ballot", a WordPress theme for candidates on TemplateMonster (https://www.templatemonster.com/wordpress-themes/64669.html). The word also reads as an election, which this tool is not.

**Corkboard** replaces it: the notice board in every library's hall, where people pin their notes and the library pins its answers. Framer's marketplace (its sitemap of 18,243 templates), Webflow's sitemap, ThemeForest and Shopify's theme store have none of that name, nor Squarespace's list; site searches of TemplateMonster and Wix found none. Also free on the same checks: **Pushpin** and **Pegboard** (a PSD mockup of that name exists, not a template). Rejected: Cairn, Hopper, Tally and Lectern (Framer), Notch and Docket (Webflow), Chit (ThemeForest's "Chit Club").

## Concept

**Linden Branch Library**, a neighborhood branch in Akron, Ohio, at 1240 Linden Avenue, asks its neighbors what to organize and buy next. **Wen Li** (they/them), the branch manager, reads every idea and answers. A search found no Linden branch in Akron.

The ideas at the shoot, for example: Sunday afternoon hours (41 votes, planned), a seed library (27, under way), Spanish and English story time (19), museum passes (33, done: "Six passes to the art museum, at the desk since March."), a 3D printer (12), more large-print mysteries (9), bookable quiet rooms (6), a later Thursday close (not now: "Not this year: we'd need a second person on Thursdays. We'll look again in September.").

The same tool suits a product's public roadmap, a neighborhood committee, a school council, a café's suggestions, a club. The adaptation changes the questions asked, the statuses' words and what the board says about voting.

## What people expect of such a tool

Thirteen tools read in December 2026 (public boards and help pages): Canny, Featurebase, Fider, Nolt, UserJot, Frill, Upvoty, Sleekplan, Productboard's portal, Feature Upvote, and the civic platforms Decidim, Consul and Go Vocal. Their patterns, never their look or words:

| Pattern | Seen on | What Corkboard does with it |
|---|---|---|
| A short ladder of public statuses, shown as columns | feedback.canny.io/feature-requests, feedback.userjot.com, docs.fider.io/api/posts, help.frill.co/article/332, productboard.com (blog) | Five statuses, the planned, under-way and done ones as columns |
| Read before it goes public, the author told it was received | upvoty.com/features/moderation, frill.co/features/ideas, sleekplan.com/help/portal-widget/feedback-moderation, help.featurebase.app | `review: true`, and an e-mail to the author if they left one |
| "Already proposed?" while writing | nolt.io/help/posts, meta.decidim.org (its Compare step), support.govocal.com | Similar ideas listed under the title as it's typed, by plain word matching |
| The maker's answer comes with the status | support.govocal.com/en/articles/527641, help.canny.io/en/articles/1291127, docs.consuldemocracy.org | A reply under the status, on the card and the idea's page |
| Sorting by most votes and newest, some holding popularity back | feedback.canny.io, feedback.userjot.com, docs.decidim.org (random order while voting), help.featurebase.app/articles/7828579 (counts hidden until you vote) | Most votes and Newest; no "trending" |
| Merging duplicates, votes carried over | help.canny.io/en/articles/5776649, docs.fider.io | Left to the maker: they set the duplicate's status to not now with a reply naming the other |

**What it leaves out:** trending formulas, which nobody can check; AI grouping of duplicates; weighting votes by who asked; public comment threads, which need identities and moderation (the maker's reply is the conversation).

**What none of them does, and Corkboard does:**
- It says on the board how votes are counted: "One vote per idea from each browser. It's a show of hands, not an election." Only Feature Upvote says it, and only in its help pages.
- A person who proposed without an account gets a private link to their idea, where they see it go from "waiting to be read" to the board, its status and the reply.
- "Not now" carries its reason and when it'll be looked at again, in the reply.

**Changes from the sheet:** the sheet sent proposals through the collected form; to e-mail the maker (and the author), they go through an action, `propose`, that adds the record as the form would, since a collected form sends no e-mail until plugins have hooks (Q639). The private link for the author and the similar ideas while typing are additions, from the research.

## Direction and move

- **Direction:** civic, plain-spoken and kind. A library's notice board, read by the people who pin to it.
- **Move:** the board itself. The home page opens on a line ("What should Linden do next?"), **Propose an idea**, and the ideas: the proposed ones in a column sorted by votes, beside the planned, under way and done ones as a roadmap.

## Type

On Google Fonts under the OFL, with Latin Extended. Neither is in the inventory.

| Role | Font | Setting |
|---|---|---|
| The board's line, column titles, ideas' titles | Cabin | 700 at width 100; the line at `text-4xl md:text-5xl`; titles at `text-lg` |
| The stamp's count, statuses | Cabin | 700 at width 75 (`font-stretch: 75%`), uppercase, `tracking-[0.06em]`, `tabular-nums`; the count at 1.5 rem |
| Ideas' details, the replies, the form | Piazzolla | 400 and its italic, 1.0625 rem, optical size on (`font-optical-sizing: auto`), `leading-relaxed`; replies in italic |

Cabin is a humanist sans in the line of the civic signs of the twentieth century, with a width axis that gives the stamp its narrow, inked capitals. Piazzolla is a compact, sturdy text serif for the ideas people wrote and the library's answers.

## Palette

Stamp-pad violet, the ink of a library's rubber stamps, on a white with a violet tint, with a pale mint for what's done, like a date-due slip. **Light & dark**: it follows the visitor's device, and a switch in the footer lets the visitor choose, kept in their browser (Q568, Q682). Every pair below was measured (oklch to sRGB, then the WCAG formula).

**Light**

| Variable | Value | Use |
|---|---|---|
| `--theme-color-surface` | oklch(0.985 0.006 312) | the page |
| `--theme-color-surface-alt` | oklch(0.955 0.012 312) | the cards, the form |
| `--theme-color-text` | oklch(0.25 0.03 300) | text |
| `--theme-color-primary` | oklch(0.47 0.17 312) | stamp violet: the stamp, **Propose an idea**, links, the planned status |
| `--theme-color-primary-content` | oklch(0.985 0.006 312) | text on it |
| `--theme-color-secondary` | oklch(0.92 0.035 312) | pale violet: the under-way column, the similar ideas' box |
| `--theme-color-secondary-content` | oklch(0.25 0.03 300) | text on it |
| `--theme-color-accent` | oklch(0.88 0.06 168) | slip mint: the done column, the done status; a ground under text |
| `--theme-color-accent-content` | oklch(0.25 0.03 300) | text on it |
| `--theme-color-neutral` | oklch(0.25 0.03 300) | the footer |
| `--theme-color-neutral-content` | oklch(0.95 0.01 312) | text on it |
| `--theme-color-border` | oklch(0.87 0.015 312) | the cards' edges, the stamp's empty frame |

Text on the page 15.4:1; violet on the page 7.1:1 and on the cards 6.5:1; white on violet 7.1:1; violet on pale violet 5.8:1; text on mint 11.5:1.

**Dark**

| Variable | Value |
|---|---|
| surface | oklch(0.2 0.025 305) |
| surface-alt | oklch(0.245 0.03 305) |
| text | oklch(0.94 0.012 312) |
| primary | oklch(0.72 0.14 312) |
| primary-content | oklch(0.2 0.025 305) |
| secondary | oklch(0.33 0.06 312) |
| secondary-content | oklch(0.94 0.012 312) |
| accent | oklch(0.8 0.08 168) |
| accent-content | oklch(0.2 0.025 305) |
| neutral | oklch(0.15 0.02 305) |
| neutral-content | oklch(0.92 0.01 312) |
| border | oklch(0.36 0.03 305) |

Text 15.2:1, violet on the page 6.9:1, dark text on violet 6.9:1, dark text on mint 10.1:1.

h 312 had no primary: Kindly's lilac liner (h 310) and Pocket's glow (h 305) are pale seconds, Chalk's violet (h 293) and Transfer's (h 282) bluer. The mint (h 168) is a ground, as Chalk's and Cursus's panels are. **Shapes:** index cards: `--theme-radius: 0.125rem`, `--theme-radius-field: 0.25rem`, `--theme-depth: 0`, `--theme-size: 0.25rem`, borders of 1 px.

## Motion

**Still.** Hover and focus states, and one transition of 180 ms, inside `@media (prefers-reduced-motion: no-preference)`. One script, `scripts/voter.js`, which moves nothing: it gives the browser its voter id.

**The signature: the stamp** (`parts/stamp.liquid`; styles under `[data-stamp]`).
- Each idea has its count in a small frame of two rules, like the date stamp at a library's desk, the count in Cabin at width 75, with **Vote** beside it.
- A click posts the vote. The answer swaps the stamp: the count, one higher, printed in violet with the slight grain and tilt (−4°) of an inked impression (an SVG noise mask in `styles/site.css`). It lands from 108 % to its size and from transparent, in 180 ms; that is the only movement.
- An idea this browser has voted for keeps its impression and "Counted" in place of **Vote**. A second click changes nothing.
- The board loads without the impressions; `voter.js` then asks for the board again with the browser's id, and the ideas it voted for show their impression.

**`scripts/voter.js`** draws a random id once (`crypto.randomUUID()`), keeps it in the browser's storage, adds it to every vote form (`hx-vals`) and to the board's request, wrapped in `try` so that a browser with no storage still votes (a new id each visit). Without the script (edit mode, or scripts off), a vote is refused with "Your browser didn't send its vote. Turn on JavaScript to vote." and the counts still show.

Under reduced motion the impression appears at once. In edit mode no script runs: the counts show, no impression.

## Screens

The header: the wordmark "Linden Branch Library", "Ideas board", and **Propose an idea**. The footer: the library's address and hours, who reads the ideas (Wen), contact, and how votes are counted. The footer ends with the light/dark switch (Q682).

| Page | What it shows |
|---|---|
| Home `/` | The line, the counting rule in one sentence, **Most votes / Newest**; **Proposed** as a column of cards (title, the first line of its details, its stamp); **Planned**, **Under way** and **Done** as the roadmap's columns, each card with its reply's first line; **Not now** folded at the foot |
| An idea `/idea?id=<id>` | Its title, details, who proposed it (a first name, or nobody), its stamp, its status and the library's reply in full |
| Propose `/propose` | Title, details, a first name (optional), an e-mail (optional, never shown); under the title, "Similar ideas" as it is typed |
| The private link `/mine?t=<token>` | The idea as sent, and where it is: "Waiting to be read", or on the board with its status and the reply |

- **Sent:** "Thanks. Wen reads every idea before it goes on the board." with the private link if an e-mail was given, and in any case: "Keep this link to see what happens to your idea."
- **Similar ideas:** "Is it one of these? Vote for it instead." with up to three ideas, each with its stamp.
- On a phone the columns stack: Proposed first, then the roadmap's three.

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
| `ideas.ts` | load (`sort`, `voter`, `q`) | The approved ideas with their counts, grouped by status, sorted; which ones this voter counted; with `q`, up to three similar ideas by shared words in the title |
| `idea.ts` | load (`id` or `token`) | One idea, its count, status and reply; by token, also whether it's still waiting |
| `vote.ts` | action, `answer = "voted"`, `limit = "30/10m"` | Refuses a vote with no voter id; inserts the vote; answers the stamp with the new count |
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
2. Approve it (its test record's status): it's on the board under Proposed, and the private link shows it there.
3. Vote: the count goes up by one, the stamp shows "Counted".
4. Vote again from the same browser: the count doesn't move.
5. Two browsers vote at once, for real, in parallel: the count goes up by two.
6. Change the status to planned and write a reply in the Content tab: the idea moves to the Planned column with its reply.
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
  2. After they vote, so the first votes don't steer the rest: the stamp shows **Vote** alone until this browser has voted.

**An idea (`/idea`)**: no choice.

**The private link (`/mine`)**: no choice. **When removed:** the token and the e-mail to the author go; the e-mail field leaves the form.

## Its own blocks

- `board-corkboard-roadmap`: the planned, under way and done columns, read-only, for a site's own page.
- `cta-corkboard-propose`: a line and **Propose an idea**, for any page.

## Images

None. The board and the stamps are the picture.

## The guide says

`TEMPLATE.md` says before building that an app needs a server to be published; that e-mails go once the maker connects Resend or Postmark, and the app works before; that a vote is counted per browser, enough for a library or a café and not for anything binding, and the board says so; and, when adapting, that the agent replaces the test records' ideas and the seeds' votes with the maker's own kind of ideas, then calls `reset_database`. Its `app` field asks for the app version with the plan's slices 1 to 8.
