# Making an app template

An app template (category `app`, Q629) is a tool a maker adapts to what they run: appointments, registrations with a waiting list, a sign-up sheet, an ideas board, a date poll. SKILL.md's steps all hold; this page adds what an app's brief, build and checks need. The rest has one home each:

- how a server module is written, its `limit`, `data.set`, seeds and tasks: the server-modules skill, `apps/desktop/skills/server-modules/SKILL.md`;
- a maker's field and a collected datasource's test records: the datasources skill, `apps/desktop/skills/datasources/SKILL.md`;
- the files, `tests/` among them: `apps/desktop/templates/FORMAT.md`;
- the wave's decisions: `docs/v2.0-decisions.md`, "App templates" (Q624-Q669).

## What an app is

- **The tool alone** (Q626): the home page is the tool, from the first screen, between a short header and a short footer (where, who, contact). No showcase pages around it, no hero to scroll past: a visitor comes to book, sign up or vote, and does it on the page they land on.
- **Calm** (Q627): movement level still or gentle. Its signature lives in the tool itself (how a place is taken, a vote counted, a slot filled), never in an animated hero. Its hue is one no template owns in `docs/template-briefs/inventory.md`.
- **Published on a server**: Spaka's hosting, Node or Cloudflare. A static export refuses it, as it refuses actions and tasks. The guide's first part, what it is and whom it suits, says so: the agent reads it before building and tells the maker (Q644).
- **Working with no secret**: no e-mail key, no service key. What an e-mail would carry, the answer shows on the page; e-mails go once the maker sets up the e-mail plugin (Q644).
- `"app": "0.2.0"` in `template.json`.

## Where each thing lives (Q644)

| What | Where |
|---|---|
| What a visitor sends that the maker reads, sorts, exports or moderates: a booking, a registration, an idea | a record of a collected datasource, added by the action with `data.add` |
| Where that record stands: confirmed, cancelled, moved up from the waiting list | a maker's field of it (`private: true`, with a `default:`), changed by the maker in the Content tab and by a module with `data.set` (Q634, Q635); what the visitor wrote stays as they wrote it |
| What must hold when two people click at once: places, times, votes | the site's own tables, changed in one statement that cannot pass the limit (`UPDATE slots SET taken = taken + 1 WHERE id = ? AND taken < places`), the send answered with a problem when it changed nothing |
| The private links' tokens | the site's own tables, never a record: pages read records |
| What its author changes themself: an answer to a poll | the site's own tables |

## The private link

With no visitor accounts (Q624), a visitor sees, changes or cancels what they sent through a private link, `/booking?t=<token>`:

- the action draws the token at random (`crypto.randomUUID()`) and keeps it in SQL beside the id of what it opens;
- the answer shows the link once sent, to keep, and the e-mail carries it when e-mail is set up;
- the page reads it with a load, `{% load booking token: params.t %}`, and to a token it does not know shows a calm line that the link opens nothing, revealing nothing else;
- an action the page posts to (cancel, change) takes the token as a field and checks it again.

## E-mails

Through the e-mail plugin, `@get-spaka/email` (Q641): listed in `package.json` at its exact version, installed with `pnpm template:install`, then `import { send } from "@get-spaka/email"` and `await send({ to, subject, text }, env)`. It answers `{ sent: false, … }` with no key instead of throwing, so the action carries on whatever it answers. In the preview nothing leaves: Spaka keeps each e-mail and shows it in the Content tab. Write them short, in the business's voice: what was done, the private link, what comes next.

## Tasks and limits

- **A task** does what a person would do at a set time: the reminder the day before, the waiting list closing, the chosen date announced. It changes records with `data.set`, sends with `send`, and marks what it did (`reminded = 1`), so that running it twice does it once.
- **The limit per action** (Q633): five sends in ten minutes suits a form filled in once. An action clicked several times in one visit (a vote, a slot taken and given back) says its own, `export const limit = "30/10m"`.

## Opening full

An app opens in working order (Q636), and its pictures show it so: bookings already taken, a waiting list, votes cast. Its examples are seeds (`server/seeds/*.sql`) for its own tables and test records (`.spaka/test-records/<name>/`) for its collected datasources, never rows in a migration, which would be published. The guide's when-adapting part tells the agent to replace both with examples from the maker's trade, then call reset_database.

## Its tests

Each app has its tests in `tests/` (FORMAT.md, Q666-Q668): Vitest files that reach the site as a visitor does, through `site` from `@spaka/test`. `pnpm template:test apps/desktop/templates/<id>` plays them in Spaka's preview engine, in the Node export and in the Cloudflare export, and the app is finished once they pass in all three (Q631). Write one for each thing a visitor or a task does, and each way it can go wrong:

- **the way through**: the page opens full from its seeds; a send is answered, and the page then shows it;
- **the race**: more visitors at once than there are places, or two for the same time (`Promise.all`): exactly as many get one as there were, the others a problem;
- **the private link**: it opens what was sent, changes or cancels it; an unknown token opens nothing;
- **the state**: a cancellation frees its place, the waiting list's first person moves up, as the pages show it;
- **each problem**: a field missing, the sheet full, the time taken;
- **the limit**: a visitor who sends too often gets 429, and the next visitor does not;
- **each task**, run with `site.task(name)`, twice: the second run does nothing more;
- **the time**: what depends on the hour (a reminder the day before, a list that stops moving, a session over) at the instant set by `site.clock("2026-12-11T18:20:00-05:00")`, for the tests after it too; the template's own dates then hold whatever day the tests run (Q690);
- **the e-mails**, in the preview alone (`test.runIf(site.keepsMail)`): who gets which, with the private link.

The tests run one after the other on one database made by the migrations and the seeds: each starts where the one before left off, and counts on the seeds' numbers. `e2e/fixtures/templates/rollcall/tests/sheet.test.ts` is a small example, of a test file's shape and of a race.
