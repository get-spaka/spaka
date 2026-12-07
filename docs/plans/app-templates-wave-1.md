# Spaka v2: app templates, wave 1

Decided with Matt on 2026-12-03 (Q624-Q644, recorded in `docs/v2.0-decisions.md`: "App templates" and "Plugins", with additions to "Forms and collected data", "Templates (build step 5)" and "Packages and server modules"), and [ADR 0020](../adr/0020-plugins-are-npm-packages-that-describe-themselves.md) for plugins. The wave's sheet, approved: https://claude.ai/artifact/M2vScbWAomJx5tBTSqSrKw. The start screen's proposals: https://claude.ai/artifact/XNocBP4mDx5jzdP8JSWPqJ (B chosen). The vocabulary (app template, maker's field, private link, scheduled task, seed, plugin) is in `GLOSSARY.md`.

## Status (2026-12-04): slices 0 to 15 built, batch 1 redone in Basecoat; batch 2 in progress

| Slice | Done | Commits |
|---|---|---|
| 0. The plan, the decisions, ADR 0020, the glossary | ✅ | 5e75c5b (#71) |
| 1. The `product` category and start screen B | ✅ | e82515a (#72); templates a9602af (get-spaka/templates#9) |
| 2. The limit per action | ✅ | 02867bf (#75) |
| 3. Maker's fields and `data.set` | ✅ | c1b806f (#76) |
| 4. The preview's seeds | ✅ | 5f047ba (#77); 3a29ad8 (#86, the reset on Windows) |
| 5. Scheduled tasks | ✅ | cc089c3 (#78); get-spaka/hosting#5 (the dispatch Worker's cron) |
| 6. Plugins: the `spaka` field, the `@get-spaka` scope, get-spaka/plugins | ✅ | 4624a1e (#79); get-spaka/plugins ac78763, `@get-spaka/hello` 0.1.0 published with provenance |
| 7. The e-mail plugin and the hosting's DNS | ✅ built | f1fc834 (#80); get-spaka/plugins 9477112 (#1), `@get-spaka/email` 0.1.0 published with provenance; get-spaka/hosting 2289084 (#6, the site's DNS). Left: the hosting's Cloudflare configuration, the trial on a test spaka.app name, the real sends with Matt's keys |
| 8. App tests, `template:test` (instead of `template:flows`, Q666) | ✅ built | 138bf7a (#83); ae4ea5a (#89, `site.clock` Q690 and the `status` field Q691); templates 5ec3db0 (get-spaka/templates#10, the CI that runs the tests) |
| 9. making-templates learns apps | ✅ built | b3e7181 (#84); templates 1ba801a (get-spaka/templates#12, FORMAT.md: seeds, tasks, an app's guide) |
| 10. The trends and the six briefs | ✅ | 7e29740 (#82, Q680-Q682: the final names, light and dark) |
| 11. Batch 1: Shim, Dowel, Fingerpost | ✅ | templates a39e17e (Shim, #15), 467cf54 (Dowel, #13), 53e16a2 (Fingerpost, #14), published to R2; reviewed by Matt, corrected after his review |
| 12. Basecoat for apps, one kit per project (ADR 0022, Q710) | ✅ | 7981103 (#95) |
| 13. making-templates: how an app looks (Q707-Q709) | ✅ | 03aa88a (#94) |
| 14. Batch 1 redone: Shim, Dowel, Fingerpost (Q711) | ✅ | c15edec (#97); templates#16, templates#17 |
| 14.1 The three briefs on direction A, approved | ✅ | dfb9f29 |
| 14.2 Shim, Dowel, Fingerpost redone in Basecoat (2.0.0) | ✅ | templates 1adc1f9, f0a6420; 1184049, and the loads' cache following the clock |
| 14.3 Shots, looks, tests in the three places, the author's review | ✅ | approved (Matt, 2026-12-04); templates#16 |
| 15. The gallery's app blocks (Q712, Q717) | ✅ | a04eeb8 (#100) |
| 15.1 Visual proposals for the Blocks tab, version A; 81 blocks in 13 `app-…` families (Q717) | ✅ | approved (Matt, 2026-12-04) |
| 15.2 The gallery by kit: the tab, `find_blocks` and `use_block` offer an app its blocks; rules and shadcn/ui license | ✅ | #100 |
| 15.3 The 81 blocks, drawn under three palettes and at 390 px | ✅ | #100; approved (Matt, 2026-12-04) |
| 16. Batch 2: Bunting, Corkboard, Calends | 🚧 | |
| 16.1 Visual proposals: three directions per app, in Basecoat (Q709) | ✅ | chosen (Matt, 2026-12-04): Bunting A, Corkboard B, Calends C (Q719) |
| 16.2 The three briefs rewritten on the chosen direction, and their inventory rows | ✅ | approved (Matt, 2026-12-04) |
| 16.3 The three apps built, each on its own branch of get-spaka/templates | ✅ | templates f15db8f (Bunting, #18), cd73cc1 (Corkboard, #19), bdccab5 (Calends, #20); the checks script redone for app blocks, db88e6d (#21) |
| 16.4 Shots, looks, tests in the three places, adaptation by the real agent, the author's review | ✅ | shots, looks and tests in the three places passed; review approved (Matt, 2026-12-04); published at 1.0.0. Adapted by the real agent (Claude), each case passed (2026-12-07: Bunting 276 s, Corkboard 324 s, Calends 263 s, `e2e/agent-template.e2e.ts`); the engine's form alerts are Basecoat's in an app (Q777). A first Bunting run waited 27 minutes on a database reset: the server process's start is now bounded and the app keeps a log (Q778). PRs #164 and #165 |

Slices 1 to 5 do not depend on one another. Slice 6 comes before 7. Slice 8 assumes 3, 4, 5 and 7. The batches wait for slices 1 to 9 (Q643: plugins and e-mail first). Slice 14 assumes 12 and 13, 15 comes out of 14, and batch 2 (16) waits for 15.

## Where we start from

- 38 templates, all websites to read. The `app` category holds three product sites: Pocket, Covered and Heats.
- A site already knows how to keep what visitors send (collected datasources, `review: true`, test records in the preview, Content through the management token), run its own code (server modules: load, action, route), speak SQL to its database with migrations, keep secrets and use packages. It publishes to Node, to Cloudflare and soon to Spaka's hosting (plan publish-on-spaka). Swash shows all of it: bookings in SQL, a `.ics` calendar served by a route.
- What is missing for apps:
  - visitor accounts, left to a separate plan (Q624);
  - e-mail;
  - a record's state changed after it is sent;
  - a sending limit that suits a vote;
  - examples in the SQL tables;
  - tasks at a set time.

## What the wave does

**Six apps, two batches of three (Q625, Q628).** The names were working names; the briefs chose the final names (Q681), given here with the old one in parentheses.

| App | What it is | Example from the sheet | Batch | Movement | Starting hue |
|---|---|---|---|---|---|
| Shim (Saddle) | appointments with one person | True Line Bike Fit, a bike fitting studio | 1 | still | h 238, steel blue |
| Dowel (Tinker) | event registrations, with a waiting list | Fix-it Saturday, a library's repair workshop | 1 | still | h 182, machine-tool green |
| Fingerpost (Furrow) | directory with submissions | Hollis Farm Stands, farms selling direct | 1 | gentle | h 116, sprout green |
| Bunting | slot board | the Maple Street fair | 2 | gentle | h 64, pennant orange |
| Corkboard (Ballot) | idea box with votes | the Linden library | 2 | still | h 312, stamp violet |
| Calends (Quorum) | find a date | Second Thursday, a book club | 2 | gentle | h 325, raspberry |

The detail of each app (screens, data, modules, e-mails, tasks, signature, flows) is in the sheet; the briefs take it up.

**The tool alone, calm (Q626, Q627).** The home page is the tool, with a short header and footer (where, who, contact); no showcase pages. Movement still or gentle. Each app's own sign is carried by the tool, never by an animated hero. The hues come from the ranges the inventory leaves free (Q644).

**The common rules (Q644).**

- No account, a private link: a randomly drawn token, in SQL, never in a record.
- Record or SQL:
  - what the maker reads, sorts, exports or moderates is a record;
  - what must hold when two people click at the same time, the tokens, and what its author changes themselves are in SQL.
- A record's state is a maker's field, changed in Content and by the modules (Q634, Q635).
- The app opens full thanks to the seeds (Q636).
- Without an e-mail key, the app works.
- Publishing an app needs a server.

**The categories and the start screen (Q629, Q630).** The six take `app`; Pocket, Covered and Heats move to `product`. A single grid: the App chip follows Product, the apps mix with the websites by their name, each app card carries "App".

**The checks (Q631, Q632).** On top of `template:check`, `template:shoot` and `templates-again`, each app has its flows, played in the preview, in the Node export and under `wrangler dev` with a local D1. Each app is also adapted once by the real agent.

## Slices

Each slice that changes what the maker sees starts with visual proposals published as an artifact (AGENTS.md), and only the chosen version is built. The app launched for a check runs in the background (`SPAKA_BACKGROUND=1`); the tests make their files in `os.tmpdir()` and remove them.

### 1. The `product` category and start screen B

- `TEMPLATE_CATEGORIES` (`apps/desktop/src/shared/ipc.ts`) gains `product`, before `app`. `start.categories.product: "Product"` in `strings/en.ts`. `template:check` and the templates repository's `FORMAT.md` accept it.
- An app's card carries "App" next to its name, as in version B.
- In get-spaka/templates: Pocket, Covered and Heats as `"category": "product"`, a new version each with its CHANGELOG line. Their `app` field asks for the version of the app that knows `product`; an older app keeps their current versions. To check first: what an older app does with a category it does not know in the catalogue.
- The words "website or app" come from PR #69 (Q622, Q623); this slice builds on them.
- Check: an e2e of the start screen, the Product and App chips.

### 2. The limit per action

- An action module exports `limit`, for example `"30/10m"` (sends / window in minutes or hours). With no export, 5 per 10 minutes, as today (Q532).
- The same counter per visitor in the preview, the Node server, the Cloudflare Worker and Spaka's hosting. An unreadable value is an error the agent reads in the preview's console.
- The server-modules skill says so. Unit tests of the limit reader and the counter, an e2e that reaches the limit.

### 3. Maker's fields and `data.set`

- In `_datasource.yaml`, a field is declared as the maker's (the key's exact name is settled at the start of the slice). The form does not show it, the endpoint `/_data/<name>` refuses a visitor sending it, its starting value comes from the definition.
- `data.set(datasource, id, fields)` in the modules' context: it changes only maker's fields, and refuses the others with a clear message. It works on test records in the preview and on published records elsewhere.
- Content: the maker changes the maker's fields of a published record (a new call of the management API) or of a test record. Visual proposals first.
- The CSV carries the maker's fields. The server-modules skill and the agent's instructions describe them.
- Checks: tests of the runtime and of the management API, a Content e2e on a Node site published locally.

### 4. The preview's seeds

- The files `server/seeds/*.sql` are played in order, after the migrations, when the preview's database is created or reset. If the preview cannot yet reset its database, the slice adds a way for the agent and the maker.
- No builder takes them along. `template:check` checks that they pass on a fresh database.
- The server-modules skill and making-templates say so: the adaptation replaces the examples with those of the maker's trade.

### 5. Scheduled tasks

- A module exports its schedule and a function `task(ctx)`, with the same context as a load (`env`, `data`, `sql`). The schedule's format and its time zone (the site's) are settled at the start of the slice.
- In the preview, the tasks run at their time as long as the project is open. The agent can run one right away, and what it says goes to the preview's console.
- The Node server runs them itself. The Cloudflare export declares them as `triggers.crons` in `wrangler.jsonc`, with a `scheduled` handler. The static export refuses a site that has some.
- Spaka's hosting: check first whether Workers for Platforms runs a site Worker's crons. If not, the dispatch Worker, with its own cron, calls each site's due tasks (in get-spaka/hosting).
- Checks: e2e in the preview and in Node; `wrangler dev --test-scheduled` for Cloudflare.

### 6. Plugins: the `spaka` field, the `@get-spaka` scope, get-spaka/plugins

- The `spaka` field of a `package.json` says:
  - what the plugin gives the site;
  - the secrets it expects (name, what it is for, where to find it);
  - a note for the agent.

  Spaka reads it when it is added: the secrets go through `ask_secret`, and the note joins what the agent knows of the site.
- The package rules (Q500) admit a `@get-spaka` package published with provenance from get-spaka/plugins, whatever its age and downloads. To settle in the slice: whether it also escapes a version's 7 days, so that a fix arrives without waiting. Settled: yes (Q657).
- In the site's Packages, a plugin shows as one. Visual proposals first. Settled: a Plugins group before Packages (Q656); Spaka itself asks for its required secrets when it is added (Q658).
- The get-spaka/plugins repository: one folder per plugin, published to npmjs.com by GitHub Actions with provenance (trusted publishing). The first plugin there is a trial plugin, to break in the chain.
- For Matt: create the `@get-spaka` organization on npmjs.com and declare the repository there as trusted publisher. Done: each plugin's first publish is a 0.0.0 by `scripts/first-publish.sh`, which also declares the trusted publisher (Q659).

### 7. The e-mail plugin and the hosting's DNS

- `@get-spaka/email`: `send({ to, subject, text, html, replyTo })` from a module, through Resend or Postmark depending on the key given (`RESEND_API_KEY` or `POSTMARK_SERVER_TOKEN`), with the sending address as a secret or a setting.
- In the preview, nothing goes out (Q642): Spaka gives the module a way to keep the e-mail, and the app shows it. Where and how is decided on visual proposals.
- On Spaka's hosting (Q641):
  - get-spaka/hosting gains a call that sets DNS records under the site's name only: TXT, CNAME and MX for SPF, DKIM, return-path and DMARC.
  - The plugin asks the e-mail service for the domain, gets the records from it, has them set, then asks for verification.
  - The maker sees "e-mail ready" in the site's settings.
- The advanced mode shows the records to copy, for a domain of their own elsewhere. The setup screens go through visual proposals.
- Checks: tests of the plugin against fake services; a real send through Resend and through Postmark with Matt's keys in `.env`, as for the other real checks.

As built (Q660-Q665, [ADR 0021](../adr/0021-a-plugin-sets-itself-up-through-a-module-spaka-runs.md)):

- The kept e-mails: an E-mails entry in the Content tab, the e-mail opened in place of the page (version A). The preview's runtime sets `Symbol.for("spaka.outbox")`, which the plugin calls instead of sending; the app keeps the last 100 per site.
- Nothing specific to e-mail in the app: each plugin has its page in the site's settings (version C), with its settings, its secrets and where it stands, which its setup module (`setup`) reads, run by Spaka under Node's permission model.
- The secrets kept by Spaka (`"server": false`) go only to the setup; the settings are in `.spaka/plugins.json`, read as `env`.
- get-spaka/hosting gains `PUT`/`GET /sites/{name}/dns`, records per plugin under the site's name only.
- Checks: tests of the plugin against fake Resend and Postmark (get-spaka/plugins); `e2e/plugin-email.e2e.ts`, with a stand-in for the plugin, keeps an e-mail, shows the plugin's page, publishes to a fake hosting and sets the records there.

### 8. App tests, `template:test` (first named "the flows bench, `template:flows`")

- `pnpm template:flows <folder>` plays an app's flows in three places:
  - the preview, the app in the background;
  - the Node export, on a free port in a temporary folder;
  - the Cloudflare export under `wrangler dev`, with a local D1.
- The flows are written in the template's folder (a file next to `TEMPLATE.md`). They run the tasks on demand and read the kept e-mails, Node and Cloudflare included.
- The two simultaneous requests (the same time, the last place) are played for real, in parallel.
- The templates repository's CI runs it on the changed apps, like `template:check`.

As built (Q666-Q669):

- The flows are Vitest tests, in the template's `tests/` folder, never in a website or in its .zip, and changing them alone does not need a new version (Matt wanted something standard). They import `site` from `@spaka/test` (`apps/desktop/src/main/templates/test-site.ts`): `site.page("/")`, `site.as("anne").send("join", {…})` (each name is a visitor of its own, with its own limit), `site.task("remind")`, `site.mails()`, `site.place`, `site.keepsMail`.
- `pnpm template:test <folder> [--place preview,node,cloudflare]` (`apps/desktop/src/main/templates/app-tests.ts`) runs in Node alone, with no Electron or window: the preview's engine without its window (`preview/site-runtime.ts`, shared with the preview), the Node export on a free port, the Cloudflare export under `wrangler dev` with a local D1.
- Each place has a fresh database: the migrations, then the seeds, played in the exports too for the tests only (Q668). A file's tests pass in order.
- The e-mails can only be read in the preview, where nothing goes out; the exports have no service key, nothing goes out either (Q667). A test that reads them is written `test.runIf(site.keepsMail)`.
- The visitor: the preview and the Node server trust an `x-forwarded-for` coming from the machine itself, the Worker reads `cf-connecting-ip`, which `wrangler dev` lets through; that is what separates the visitors and their limits.
- The preview's server modules run with the Node that starts the command: a Node 26 only strips types (no `enum`), Node 24 and Electron transform them.
- The CI of get-spaka/templates (Q669): a `tests` job on Linux, for each changed template that has a `tests/`, with Spaka's code taken from the `main` of get-spaka/spaka. Since the repository is public, a pull request from anyone runs its code there: `pull_request` only, never `pull_request_target`, a read-only token, no secret, no credential kept on disk, no cache written, actions pinned to their commit. It plays nothing as long as that `main` does not have `template:test`.
- Checks: the check app Rollcall (`e2e/fixtures/templates/rollcall`, a three-place sign-up sheet, with `@get-spaka/email`) and its six tests, which pass in the three places; `e2e/template-test.e2e.ts` runs the command, checks that a failing test makes it fail naming the place, and that nothing is left behind.

### 9. making-templates learns apps

- What an app is: the tool alone, calm, its screens.
- The record or SQL rule, the private link, maker's fields, seeds, optional e-mails, tasks, the limit per action.
- The flows to write. The guide that says a server is needed to publish.

As built:

- A separate page, `.claude/skills/making-templates/APPS.md`, read when the template is an app; SKILL.md points to it at the steps it changes (the brief, the build, the guide, the checks, the CI). It itself points to the server-modules skill (limit, `data.set`, seeds, tasks), to the datasources skill (maker's fields, test records) and to FORMAT.md rather than repeating them.
- It says: what an app is (the tool alone, calm, its signature in the tool, published on a server, with no secret); where each thing goes (record, maker's field, tables of its own); the private link (`?t=<token>`, drawn by the action, kept in SQL, read by a `load`, checked again by the action); e-mails through `@get-spaka/email`; tasks done once; the limit per action; the app opened full (seeds and test records); the tests to write, one per thing a visitor or a task does and per way it can go wrong.
- FORMAT.md (get-spaka/templates) gains the seeds and the tasks in `server/`, and an app's guide that says first that it publishes on a server.

### 10. The trends and the six briefs

- As for the website waves: a study of the trends per subject, to understand what people expect of such a tool, without taking anything from it. Then six briefs written together and approved together.
- Each brief starts from the sheet: screens, data, modules, e-mails, tasks, signature, flows, starting hue. It sets the fonts, the palette and the movement level, and checks the name.
- The inventory gains the six, with their hues.

### 11 and 16. The two batches

- Each app is built by a session of its own, in its worktree and on its branch `template/<id>` of get-spaka/templates, three at a time. Each is reviewed here, then merged and published to R2 by the CI (Q560).
- For each:
  - `template:check`, `template:shoot` and its review sheet;
  - `template:test` in the three places;
  - an adaptation by the real agent (`e2e/agent-template.e2e.ts`);
  - its inventory row and its CHANGELOG.
- Their `app` field asks for the version of the app that has slices 1 to 8.

### 12 to 15. Apps that look like products

Once built, Shim, Dowel and Fingerpost looked like websites, with ugly colors and fonts. The causes and three directions per app are on the [proposals page](https://claude.ai/artifact/SF8wNHYPqaN9Li9PThyLVQ); the decisions are Q707 to Q712, taken by Matt on 2026-12-04.

**12. Basecoat for apps (ADR 0022, Q710, Q715).** In five steps, each committed when it works:

| Step | Done | Commits |
|---|---|---|
| 12.1 A `package.json` always there; its `spaka` field holds the kit and the plugins' settings (Q715) | ✅ | 168f3cd |
| 12.2 Basecoat compiled with Spaka's `dark` variant, served by the preview and compiled by the builders according to the kit | ✅ | c31238b |
| 12.3 The agent: its instructions according to the kit, `set_kit` for a project with no page, the gallery and `template:check` according to the kit | ✅ | 4bb8b6b |
| 12.4 The Theme tab for a project in Basecoat, after its visual proposals (Q716, version A) | ✅ | ad77fc6 |
| 12.5 The whole app's checks: a project in Basecoat in the preview and the export, light and dark, an htmx swap | ✅ | 26d1dc4 |

- A project has a kit, chosen at its creation: Basecoat for an app, whether it comes from a template or from a maker's request; daisyUI for a website. It is written in the `spaka` field of the site's `package.json`, `"spaka": { "kit": "basecoat" }`, absent for daisyUI; so every project has a `package.json`, written at its creation or when it is opened (Q715).
- The plugins' settings leave `.spaka/plugins.json` for this same field, `"spaka": { "plugins": { "@get-spaka/email": { … } } }`; an existing site's file is taken into it when the site is opened, then removed (Q715).
- The `spaka` field is Spaka's: the agent that writes `package.json` finds it as it was, like its dependencies (Q536). A project with no page can be made an app by the agent's `set_kit` tool, when the maker asks for one; after that the kit no longer changes.
- The bridge from Basecoat's variables (`--background`, `--primary`, `--muted`, `--border`, `--ring`, `--radius`…) to the theme's, next to `BRIDGE_CSS` (`packages/runtime/src/theme.ts`).
- Basecoat compiled from its sources with Spaka's `dark` variant (`DARK_VARIANT`), for the preview (served as `daisyui.css` in `VENDOR`) and by the builders (`siteStylesheet`), its components under the site's `@layer components`, like daisyUI (`layers.ts`).
- Its script, served and exported for a project in Basecoat.
- The agent, its skills (web-design, site-scripts) and `template:check` give the classes of the project's kit.
- The Theme tab's Shape settings translated for Basecoat, or those that do not translate hidden for an app.
- Check: a project in Basecoat rendered in the preview and in the Node export, light and dark, its script components (dropdown, tabs) holding up after an htmx swap.

**13. making-templates learns how an app looks (Q707-Q709).**
- `APPS.md` gains "How an app looks", which replaces the web-design skill's rules for an app, and `SKILL.md` points to it at steps 1, 2, 3 and 5 instead of speaking of a website.
- An app's brief studies products for their look, has no move, and is approved on mock-ups in an artifact (Q709).
- `docs/template-briefs/inventory.md` gives its new rules for apps: fonts and hues distinct between apps only (Q708).

**14. Batch 1 redone (Q711).**
- The three briefs rewritten on direction A, approved on the proposals page's mock-ups, and their inventory rows.
- Shim, Dowel and Fingerpost rewritten in Basecoat: pages, parts, styles, theme. The data, the modules, the seeds, the e-mails and the tests stay.
- For each, as for a batch: `template:check`, `template:shoot` and its sheet reviewed by Matt; `template:test` in the three places; an adaptation by the real agent; a new major version and its CHANGELOG; publishing.

**15. App blocks (Q712).**
- Drawn from the three redone apps: the shell, the controls, the lists and tables with states, the states, the list and the map.
- Written in Basecoat, from shadcn/ui and its blocks, the application part of HyperUI and our own, all under the MIT license; their licenses kept next to the gallery and in "Made with".
- An "app" category that `find_blocks` offers to a project in Basecoat.
- Their visual proposals first.
- Widened (Q717, Matt, 2026-12-04): 81 blocks in 13 `app-…` families (shell, controls, forms and settings, tables, lists, figures, calendar, columns and grids, messages, cards, access, states, map), inspired by shadcnblocks.com's application blocks without copying them; the tab groups them by family (version A). An `app-…` family is an app's: a project in Basecoat is offered only those, a website only the others, the project's blocks first in both cases. An app block holds its examples in its HTML, with no datasource; the agent replaces them with a loop over the app's `load`s. Delivered in one PR. `SPAKA_GALLERY_SHEET=app` draws them under three palettes.

## What stays outside this plan

- Visitor sign-in: its own plan, before a wave 2 of team apps (internal dashboard, inventory, private directory or client portal) (Q624).
- Plugin hooks, for example an e-mail when a submission is approved or an idea changes state (Q639).
- Plugins by other authors, and a payment plugin.
- Pre-orders with stock and lending things, considered and set aside (Q628).
- Deploying to Cloudflare from Spaka (slice 8 of the packages-and-server-modules plan, set aside).
