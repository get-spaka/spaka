# Spaka v2: build plan for publishing on spaka.app (Q571-Q580)

## Status (2026-12-01): slices 1 to 6 and 8 done; nothing is deployed, waiting for slice 0

| Slice | Done | Commits |
|---|---|---|
| 0. Matt's prerequisites: the repository, Workers for Platforms, the zone, the e-mail | the repository, created by the agent with Matt's agreement (2026-11-30); Workers for Platforms bought by Matt, the `spaka-sites` namespace and the `spaka-hosting` D1 database created by the agent at his request; the zone, the Email Service on `mail.spaka.app` and the tokens done by Matt, the API and the dispatch Worker deployed by CI (2026-12-01). Left: the Public Suffix List, which Matt puts off until Spaka's public site is online | hosting b03d7d4, 16240f5, #1, #2, #4 |
| 1. The bundle: manifest, the website's needs, progress | ✅ | #36 |
| 2. Hosting services in the app, the folder first | ✅ | #37 |
| 3. get-spaka/hosting: names, deployments, the dispatch Worker | ✅, not deployed | get-spaka/hosting#1 |
| 4. Spaka accounts: the link by e-mail | ✅, not deployed | get-spaka/hosting#2, #40 |
| 5. The Spaka service in the app | ✅, without a screen (slice 6) | #41 |
| 6. Screens A and F: the dialog, putting online, the success | ✅ (Q582, version A) | #42 |
| 7. Screen C: the Publish button that tells the state | ✅ (Q591, lightened version A) | #45 |
| 8. The other ways to publish, readable by a beginner | ✅ (Q583, version A) | #43 |
| 9. GitHub Pages through its API | designed (Q584-Q589), steps 0 to 5 done (`spaka-publish` app, successful spike, base path, account, service, screens), step 6: real try successful on macOS, Windows to do; list of websites in the settings (Q590) done | |
| 10. The real check and the documentation | the `spaka-help` skill rewritten on the app as it is (2026-12-03); real try of Swash successful on macOS (2026-12-04, `e2e/spaka-hosting-real.e2e.ts`) after the fixes to `site.json` and to file types; left: Windows, and rolling back, not yet built | #70, hosting#11, hosting#12 |

## Context

The review of 2026-11-29 (the "Publier avec Spaka" artifact) showed that publishing a website takes seven to nine steps, half of them outside Spaka: a folder, Netlify Drop, an account with them, then the address to copy into the settings. The app doesn't know whether the website is online, and an update means doing everything again. Matt wants Spaka's hosting, at `<name>.spaka.page`, to become the recommended way, and the other ways to stay open to technical makers.

Decisions, in `docs/v2.0-decisions.md` (section "Publishing"):
- **Q571, the screens**: A, the first publish opens on the address, with a single button and the other hosts as a row of logos. C, afterwards the Publish button tells the website's state and opens a popover that publishes the changes. F, between the click and the result, the real steps, then a success screen with a QR code.
- **Q572**: a website is published at one place.
- **Q573**: Spaka doesn't sell domain names for now.
- **Q574**: hosting starts with subdomains only.
- **Q575**: a builder makes a bundle, a hosting service puts it online ([ADR 0018](../adr/0018-a-builder-makes-a-bundle-a-hosting-service-puts-it-online.md), which replaces Q534).
- **Q576, Q580**: the Spaka account signs in with a link sent by e-mail, through Cloudflare's e-mail service.
- **Q577**: the order. First the bundle, then spaka.app, then the screens.
- **Q578**: Workers for Platforms.
- **Q579**: the hosting's code lives in a private repository, get-spaka/hosting.

## What doesn't change

- The three builders keep what they make: the pages, the WebP copies, `worker.mjs` with D1 and its migrations, `server.mjs` with compose and Caddy.
- The `/_spaka/` management API and the management token (Q177, Q183, Q191). For a website on spaka.app, the app itself sends the token as the Worker's secret and knows the address: the Content tab works without a setting, and the runtime has nothing to learn.
- The current ways (Netlify Drop, Cloudflare and the server through a folder, with their guides) stay behind the logos of dialog A.
- Deploying to the maker's Cloudflare account (ADR 0015, the packages plan's former slice 8) is not in this plan. It will become one more service.
- Outside the plan: custom domains on spaka.app (Q574), selling domains (Q573). GitHub Pages through its API joined it on 2026-12-01 (Q584, slice 9); Netlify left the dialog (Q585), and the other third-party services stay out.

## Slice 0. Matt's prerequisites

Matt does them himself: the agent touches no account and no token.
1. The private repository `get-spaka/hosting`.
2. Workers for Platforms on Spaka's Cloudflare account (it requires the paid Workers plan), and a dispatch namespace, for example `spaka-sites`.
3. In the `spaka.page` zone (Q732, 2026-12-04; at first `spaka.app`): a wildcard record `*.spaka.page` to the dispatch Worker, and a rule that redirects `spaka.page` and `www.spaka.page` to `https://spaka.app`. Spaka's names (`api`, `mail`, `templates`, the site) stay on `spaka.app`, outside the route.
4. Cloudflare's Email Service (in public beta as of 2026-11-30, with the paid Workers plan): `mail.spaka.app` added as a sending domain (Compute & AI › Email Service › Onboard Domain), with the DNS records it sets under that name (the bounce MX, SPF, DKIM) and a DMARC policy on `_dmarc.mail.spaka.app`. A separate subdomain (Q592): its sending reputation doesn't mix with the websites' domain. The API sends from `hello@mail.spaka.app`. Check that a sign-in e-mail lands in a real inbox, not in spam.
5. The CI token of get-spaka/hosting, limited to Workers, D1 and the namespace, in a GitHub environment open to `main` only.
6. The request to add `spaka.app` to the Public Suffix List, to make early: the review takes weeks. It isolates cookies from one website to another, and one maker's website won't be able to set a cookie for all the others. **Revised on 2026-12-04**: websites move to `<name>.spaka.page` (Q732), and it is `spaka.page` that will go on the list, not `spaka.app`. Before any request, the list asks for 2,000 to 3,000 makers with a website under the domain, more than two years of registration, a role address that answers within 30 days, working `abuse@` and `security@`, a page to report abuse and a `security.txt` (Q734, done on spaka.app). The request therefore waits for the makers; until then, the dispatch Worker strips the `Domain` attribute from the websites' cookies (Q733).

## Slice 1. The bundle: manifest, the website's needs, progress

In `packages/builder` (ADR 0018). The Publish dialog doesn't change.
- **`analyse(project): SiteNeeds`**, a pure function, next to `collectedUse`. It gives the pages that show what visitors send, the forms, the server modules that have an `action` or a `route`, those that write files, the secrets and the packages.
- **`supports(needs)`**: each builder says what it can do, with its reasons. `check` goes away, and the warnings of `staticServerWarnings` and of Cloudflare about files become reasons known before the export.
- **`build` returns a `SiteBundle`**: `kind` (`static`, `worker`, `node`), `dir`, `manifest` (path → sha256, size, type), `secrets` (the names), `migrations`, `warnings`, `pages`. `Output` computes the sha256 as it writes. The build goes into `builds/<project id>/` in the app's data. The previous folder is replaced.
- **`BuildIO`**: `onProgress(step, done, total)` for `pages`, `images`, `modules` and `bundle`, and `signal`, checked between two pages and between two images.
- Headers and redirects stay as they are today, written by each builder. Writing them in a neutral way will wait for a service that needs it.
- Tests: `builders.test.ts` and `index.test.ts` check the manifest (the fingerprints, the files), `supports` on the fixtures (Swash refused as static, with the reason) and stopping through `signal`.

**What was built** (2026-11-30), and what moved:
- `packages/builder/src/builder.ts`: `SiteNeeds`, `Reason`, `Support`, `SiteBundle`, `ManifestEntry`, `BuildIO`, `BuildStep`, `BundleKind`. The builder keeps its `id` (`static`, `node`, `cloudflare`, the way to publish as the app names it: texts, statistics, guides) and gains `kind` (`static`, `node`, `worker`). `check` goes away, replaced by `supports(needs)`.
- `supports` returns `{ refused, limits }`. A refused reason prevents the build: a static website one of whose pages shows what visitors send. A limit is what the website does in the preview and won't do once published, said before the export, and the build goes on, as today: a server module that answers forms on a static website, a module that writes files on a Worker. So Swash isn't refused as static: its bookings are a limit. Making it a refusal would be a product decision.
- `analyse(project, host?)` in `shared.ts` returns the pages that show what visitors send, the forms, the modules that answer (according to the preview's server) and those that write files. Secrets and packages aren't in it: no builder depends on them, they will come with the service that needs them (slice 5). `reasonLine` puts each reason into words, with the earlier sentences.
- `SiteBundle`: `kind`, `dir`, `files`, `manifest` (sha256, size, type by extension, `contentType`), `pages`, `fragments`, `warnings`, `name`. The names of the secrets and the migrations wait for slice 5. `Output` keeps the manifest as it writes.
- `BuildIO`: the steps `pages`, `images`, `modules` and `files` (the project's files copied as they are; it was `bundle` in the plan), and `signal`, checked before each page, each image, each file and the bundle of the server modules.
- `BuildOptions.earlier` (`env`, `wranglerConfig`) replaces `earlierEnv`: the Cloudflare builder no longer reads `wrangler.jsonc` in its output folder, the app gives it to it. This is what will allow building somewhere other than in the maker's folder (slice 2). `BuildOptions.needs` avoids analyzing twice.
- The build still goes into the folder the maker chose: the app's working folder comes with the "folder" service, slice 2.
- `apps/desktop/src/main/export.ts` goes through `analyse` and `supports`, and reads `.env` and `wrangler.jsonc` before emptying the folder. What the maker sees doesn't change.
- Checked: `pnpm typecheck`, the unit tests (2321), and the e2e `export`, `servers`, `published` and `server-exports`. Two `export` tests that capture the preview timed out once, then passed on the second run.

## Slice 2. Hosting services in the app, the folder first

- `apps/desktop/src/main/publish/services/`: the `HostingService` interface of ADR 0018, one file per service.
- **`folder`** takes over what `exportProject` does today: `exportFolder`, the `.spaka-export` mark, what a new export keeps (`data`, `node_modules`, `.wrangler`, `wrangler.jsonc`) and the merged `.env` (Q556). It copies the bundle into the chosen folder.
- `export.ts` becomes `publish/publish.ts`: it builds, then hands the bundle to the service. The `export:*` IPC stay, so that the current dialog works as is.
- `export.json` (in the app's data, per website) becomes `publish.json`: the service, the folder or the website's id at the service, the address, the last deployment, the fingerprint of its manifest and the published history snapshot. The old file is read to take over its content.
- `stats.ts`: `PUBLISH_WAYS` gains `spaka`.
- Tests: the e2e `export`, `servers`, `published` and `server-exports` pass without change, and the files made stay identical.

**What was built** (2026-11-30), and what moved:
- `apps/desktop/src/main/publish/services/service.ts`: `HostingService` (`id`, `accepts`, `earlier`, `deploy`), `Place` (the service, the website's id there, the address), `Earlier`, `Deployment`, `DeployIO` and `manifestPrint`, the fingerprint of a whole manifest. `names`, `deployments`, `domains` and `management` will come with the Spaka service (slice 5): no service uses them yet.
- `publish/services/folder.ts`: the "folder" service, with `exportFolder`, the mark, what a new export keeps and the copy of the bundle file by file, with its progress and its stopping. The earlier `.env` and `wrangler.jsonc` are read by `earlier`, before anything is replaced.
- `export.ts` becomes `publish/publish.ts`: `publishProject` builds in `build/`, in the app's data for that website (`projects.dataFor`), empties that folder before the build and deletes it after, even on failure. A service that doesn't take the builder's kind is refused before the build.
- `publish/state.ts`: `publish.json` (the way, the folders, the last deployment with the fingerprint of its manifest) replaces `export.json`, read once then deleted. The published history snapshot waits for slice 7, which uses it.
- The `export:*` IPC and the dialog don't change. `PUBLISH_WAYS` will gain `spaka` with the Spaka service (slice 5).
- Checked: `pnpm typecheck`, the unit tests (2331, 13 of them new in `publish/`), and the e2e `export`, `servers`, `published` and `server-exports` (21): the exported page doesn't differ from the preview.

## Slice 3. get-spaka/hosting: names, deployments, the dispatch Worker

In the private repository (Q579), in TypeScript on Workers, tested with wrangler locally. The API is described in an OpenAPI file, which the app takes up for its types and its fake server.
- **The dispatch Worker** on `*.spaka.page` (at first `*.spaka.app`, Q732): it reads the host name, finds the website's Worker in the namespace and passes it the request. An unknown name gets a Spaka page "This website doesn't exist".
- **Names**: `GET /names/:name`, which says free, taken, reserved or invalid, with suggestions. Rules: from 3 to 63 characters, `a-z`, `0-9` and `-`, with no hyphen at the start or end. A list of reserved names: `www`, `api`, `app`, `templates`, `admin`, `mail`, `status`, `docs`, `help`, `login`, `sites`, Spaka's own and those of well-known brands.
- **Websites**: `PUT /sites/:name` reserves the name for the account. The website has its D1 database, created at the first deployment.
- **Deployments**, by fingerprint:
  1. `POST /sites/:id/deployments` receives the manifest and answers with the missing fingerprints;
  2. `PUT /uploads/:sha256` receives each missing file;
  3. `POST /deployments/:id/finalize` applies the D1 migrations, sets the secrets (the management token included) and replaces the website's Worker with the new one, with its assets.

  `GET /sites/:id/deployments` lists the deployments and `POST /sites/:id/rollback` goes back to the previous one (the API allows it; no screen needs it for now).
- The starting limits (size of a file, of the website, number of deployments per hour) are constants of the repository, until the offer.
- The CI of get-spaka/hosting deploys the API and the dispatch Worker on each push to `main`.

**What was built** (2026-11-30, get-spaka/hosting#1), and what moved:
- The private repository `get-spaka/hosting`, created with `gh` (Matt, 2026-11-30), cloned into `~/dev/spaka-hosting`. No runtime dependency: Biome, TypeScript, Vitest and wrangler at the monorepo's versions. `README.md` says what is left to do of slice 0.
- **The API** (`src/api.ts`, described in `openapi.yaml`), with its D1 database `spaka-hosting` (`migrations/0001_hosting.sql`: accounts, sessions, websites, applied migrations, deployments). Deploying follows what Cloudflare does. The assets upload session receives the manifest and itself returns the missing fingerprints (the sha256 truncated to 16 bytes, which Cloudflare asks for). So the app sends the files by group, `POST /deployments/:id/uploads/:group`, and not one by one (`PUT /uploads/:sha256`). Finalizing receives the modules (`worker.mjs`, `modules.mjs`, `site.json`, `server/*.mjs`), the migrations and `deploy` (the compatibility date and `runWorkerFirst`, which the app reads in `wrangler.jsonc`, and the secrets, `SPAKA_TOKEN` required among them). `.env`, the README and `package.json` never leave.
- A website's D1 database is created at its first deployment, and each migration applies only once (`site_migrations`). A refusal from Cloudflare marks the deployment as failed, and the online deployment stays.
- **Rolling back isn't built.** Cloudflare keeps the assets, but the API doesn't keep a deployment's modules: going back to the previous one requires storing them (in R2, for example). No screen needs it for now.
- **The dispatch Worker** (`src/dispatch.ts`): the first label of the host name is the website's name and its Worker's. An unknown, reserved or invalid name, or a deeper host name, gets Spaka's page. A website that crashes gets a 502 page, without the detail of its error.
- Cloudflare is reached through an interface (`src/platform.ts`): `src/cloudflare.ts` calls its API, and the tests use a fake.
- Sessions are read by the sha256 of their token. The tables are ready for slice 4.
- CI checks each PR (`pnpm check`). It deploys on `main` once the `DEPLOY` variable is set to `true` in the `production` environment, with the token.
- **To watch in slice 0** (until the move to `spaka.page`, Q732): the `*.spaka.app/*` route also catches Spaka's subdomains. `templates.spaka.app` (the R2 bucket) needs a route without a Worker, or the catalog would no longer be served (README, step 3).
- Checked: `pnpm check` (21 tests: the API on Node's SQLite with the same migrations, the fake Cloudflare, the requests sent to Cloudflare's API). `wrangler deploy --dry-run` builds both Workers. `wrangler dev` of the API, with its local D1, answers names and refuses a reservation without a session. Nothing is checked against Cloudflare itself: no account is ready.

## Slice 4. Spaka accounts: the link by e-mail

- `POST /auth/start {email}` sends the link, through Cloudflare's e-mail service (Q580), and returns a waiting code. The e-mail is in English, short, and gives the name of the device that asked to sign in.
- The link opens a spaka.app page that confirms the sign-in. The link can open on another device, the phone for example: so the app doesn't get a local redirect, like `wrangler login`. It polls `POST /auth/poll {code}` every two seconds, for at most 15 minutes, then gets its session.
- The session goes into the app's Vault (like the agents' accounts), never into a project. Settings › Accounts gains a "Spaka" row, with the e-mail address and "Sign out".
- On the hosting side: accounts and sessions in a D1 database of get-spaka/hosting, a limit on sends per address and per hour, and a link valid for 15 minutes and only once.

**What was built** (2026-11-30, get-spaka/hosting#2 and #40), and what moved:
- **The hosting** (`src/sign-in.ts`, `migrations/0002_sign_in.sql`). `POST /auth/start {email, device}` answers the same whether the address has an account or not. The account is born when its first link is confirmed.
- **The link opens a page of the API** (`api.spaka.app/auth/confirm/…`), not of spaka.app. That page has a "Sign in" button: opening the link confirms nothing. Without this button, mail services' antivirus, which open the links in e-mails, would sign the app in instead of the maker.
- The session lasts 90 days. The code, the link and the session are kept only by their sha256.
- The limits: 5 e-mails per address and per hour, and 20 sign-ins per IP address. A request older than a day is deleted.
- `POST /auth/sign-out` and `GET /account` (the account and its websites) complete the API.
- The e-mail goes through an interface (`src/mailer.ts`), plugged into the Email Service's `EMAIL` binding, and replaced by a fake in the tests.
- **The app's client** (`apps/desktop/src/main/publish/spaka-account.ts`). `SpakaAccount` sends the request with the computer's name, then polls `/auth/poll` at the interval the hosting gives. A passing internet outage doesn't stop the sign-in.
- Waiting stops after 15 minutes, on a cancel, or when a new request replaces it. Each refusal keeps its code (`bad-email`, `too-many-sign-ins`, `sign-in-over`, `unreachable`…), which the screen will put into words.
- The session is encrypted by the Vault, in `spaka-account.bin` in the app's data. A session refused by the hosting, or expired, signs the maker out.
- The API's address is `https://api.spaka.app`. It can be changed for a local `wrangler dev`, with a view to the `SPAKA_HOSTING_API` variable to be wired with the screen.
- **The screen, chosen among four proposals (Q581, version C)**: the Spaka account isn't a row of Settings › Accounts. It is the round button at the top of the Settings bar, like the Apple account in macOS's Settings. Signed out, the button says "Sign in, with your Spaka account". Waiting, it says "Check your e-mail". Signed in, it carries the address's initial, in violet.
- Its page (`renderer/settings/SpakaPage.tsx`, the Settings' `spaka` page) has three states:
  - signed out: the address and "Send link", with the hosting's error told under the field;
  - waiting: "Check your e-mail", the address, and "Cancel";
  - signed in: the address, the account's websites on spaka.app with "Open", and "Sign out".
- The agent's accounts stay in the Accounts category.
- The wiring: the `spaka:*` channels, and the `spaka:account` event on each change. `SPAKA_HOSTING_API` replaces the API's address, for a local `wrangler dev` or for the checks' fake hosting.
- Checked:
  - `pnpm check` of get-spaka/hosting (30 tests, 9 of them for sign-in);
  - the tests of `spaka-account.test.ts` (8);
  - `e2e/spaka-account.e2e.ts`, the app in the background against a local fake hosting: the refused address, the waiting, the confirmation, the websites, the search, signing out, cancelling;
  - `wrangler deploy --dry-run`, which sees the `EMAIL` binding;
  - the whole journey with `wrangler dev` and a local D1, where the e-mail is written to disk instead of being sent: `SpakaAccount` asks, the link is confirmed, the session arrives, then `/account` and signing out.
- Nothing is checked against the real Email Service: the domain isn't added yet.

## Slice 5. The Spaka service in the app

- `publish/services/spaka.ts`: `names`, `deploy` (slice 1's `worker` bundle, sent by fingerprint, with the upload's progress) and `management`.
- The API's address comes from `SPAKA_HOSTING_URL`, which points to `https://api.spaka.app` by default, like `SPAKA_TEMPLATES_URL` for the templates. The tests point it to a fake server in `e2e/`, written from the OpenAPI file.
- After a deployment, the app records the website's address (the `siteUrl` of Q183): the Content tab reads what was sent without a setting.
- A website published elsewhere before (Netlify, a folder) moves to Spaka without losing anything of its project. The old place is no longer followed (Q572).
- Tests: an e2e publishes Swash on the fake server, checks that only the changed files go the second time, and that the Content tab reads the bookings.

**What was built** (2026-11-30, #41), and what moved:
- `publish/services/spaka.ts`: the `spaka` service takes the Cloudflare builder's `worker` bundle.
  - `checkName` asks `GET /names/:name`: free, already the maker's, taken (with free names), reserved or invalid.
  - `deploy` reserves the name (`PUT /sites/:name`), sends the manifest, then each group of missing files, with the progress per file. It finally finalizes with `worker.mjs`, `modules.mjs`, `site.json`, the pieces of `server/` made by Rolldown and the migrations.
  - The README, `package.json`, `.env` and `wrangler.jsonc` never leave. The compatibility date and `run_worker_first` are read in `wrangler.jsonc`, and the secrets (`SPAKA_TOKEN` among them) in `.env`: this is what `wrangler deploy --secrets-file .env` would do.
  - `earlier` returns nothing: the hosting itself keeps the database and the secrets.
  - Refusals keep their code (`taken` with its suggestions, `signed-out`, `file-too-large`…). A stop sends nothing more.
- The API's address comes from `SPAKA_HOSTING_API`, not from `SPAKA_HOSTING_URL`: it is the name taken in slice 4.
- In `index.ts`, publishing is shared (`publishOpen`) between the folder (`export:run`) and Spaka (`spaka:publish`). `spaka:check-name` checks a name.
  - After putting online, the website's `siteUrl` becomes `https://<name>.spaka.page`: the Content tab reads what was sent without a setting. The folder chosen before stays noted in `publish.json`, and the deployment tells its service (`place.service`).
  - The statistics count `published` with `way: "spaka"`.
- A Worker's pages are in `site.json`, not in `public/`. "Only the changed files go" therefore holds for styles and images. The pages go again each time with the modules, which is little.
- Checked:
  - `spaka.test.ts` (4 tests);
  - `e2e/spaka-hosting.e2e.ts`, against `e2e/fake-hosting.ts` (a fake hosting following `openapi.yaml`, kept for slice 6). A bakery's website, with a server module, a migration and a secret, goes a first time, then a second with fewer files, and its address is noted;
  - against the real `wrangler dev` of get-spaka/hosting: the sign-in and the names. Deploying requires Cloudflare's API, so slice 0.
- **Not checked**: reading the bookings in the Content tab from an online website. It requires a real deployment, and moves to slice 10.

## Slice 6. Screens A and F: the dialog, putting online, the success

Following mockups A and F of the artifact, to be taken up in `ExportDialog.tsx`, which becomes `PublishDialog.tsx`.
- **A, the first time**: the address proposed from the website's name (the builders' `slug`), editable, checked while typing (`names`). Then "Publish to <name>.spaka.page". Without an account, the click starts with slice 4's sign-in. The dialog stays open meanwhile and says "Check your e-mail".
- The "or put it online elsewhere" row: Netlify, Cloudflare, a server, a folder, with their logos (Simple Icons, CC0, copied into `renderer/assets/hosts/`). A click opens that service's current way, with its steps. Those that can't take the website are marked, with the reason given by `supports`.
- **A, once online**: the address (copy, open), the changes not yet online with "Update the website", and what visitors sent. No row for the domain (Q574).
- **F**: the steps given by `onProgress` and the upload (pages, images, files sent out of the total, switch-over), with "Cancel". Then the success: the address, "Open the website", "Copy link", and a QR code (a small library, chosen in the slice).
- The texts in the `export` block of `en.ts`, in American English, with the glossary's words.
- Tests: the `export` e2e gains these screens on the fake server. The screens sheet (`e2e/screens-sheet.e2e.ts`) shows them light and dark.

**What was built** (2026-11-30, #42), and what moved:
- Three detailed proposals were made in the "Publish Dialog Screens" artifact. Matt chose version A, a single dialog whose content changes (Q582).
- `PublishDialog.tsx` replaces `ExportDialog.tsx`. It opens on screen A:
  - the "On Spaka" card, with the name proposed from the website's (the builders' `slug`, through `spaka:place`);
  - the name is checked 300 ms after typing: free, already the maker's, taken with two free names to click, reserved or invalid. Characters a name can't carry can't be typed;
  - the "Publish to <name>.spaka.page" button.
- Without an account, the card asks for the e-mail, then waits for the link ("Check your e-mail", "Cancel"). Putting online starts by itself as soon as the sign-in is done.
- The row of logos (Netlify, Cloudflare, GitHub Pages, A server, A folder) comes from Simple Icons (CC0), in `renderer/lib/host-logos.ts` and not `assets/hosts/`: they are paths, not files.
  - A click opens the old way to publish, now `PublishElsewhere.tsx`, with the logo's way chosen: Netlify and GitHub Pages for static, Cloudflare, and the server for Node. A "Spaka's hosting" link leads back to screen A.
  - An orange dot marks those that don't keep what was sent, with the pages concerned.
- Screen F shows the steps: pages, images, modules, upload (with its bar), switch-over. They come from the `spaka:progress` event, fed by the build's and the upload's `onProgress`.
  - "Cancel" calls `spaka:cancel-publish`, which interrupts the build or the upload. The dialog then goes back to screen A and says that the online website is the earlier one.
  - While putting online, Escape and a click outside don't close the dialog.
- The success shows the address, "Open the website", "Copy link", a QR code and "Done". The QR code is made by `uqr` 0.1.3 (MIT, no dependency), as SVG, black on white in both appearances (`QR_GROUND`).
- Once online (`publish.json` says `place.service: "spaka"`), the dialog shows:
  - the address, with "Copy link" and "Open the website";
  - "Update the website";
  - "What visitors sent", which opens the Content tab through `runCommand("tab-content")`, like ⌘4;
  - "Publish somewhere else".
  - The number of pending changes will come with slice 7.
- The checks never talk to the real hosting: `e2e/app.ts` points `SPAKA_HOSTING_API` to a closed port, and a check that needs it starts `e2e/fake-hosting.ts`. That one can slow down the upload (`slow`) so the steps can be seen.
- Checked:
  - `e2e/publish-dialog.e2e.ts`, 4 tests: the name proposed and checked, the sign-in in the card then putting online, the steps, the success with the QR code, the online state and Content, Cancel;
  - the e2e `export`, `servers`, `start`, `preview`, `spaka-hosting` and `spaka-account`, adapted to the click on "A folder";
  - the screens sheet adds the success and the online state.

## Slice 7. Screen C: the Publish button that tells the state

- The Publish button in the preview's bar shows "Online" and the number of changes not yet published. That number comes from the history: the published files that differ between the last deployment's snapshot (`publish.json`) and now, named by page. There is no build for it.
- A click opens a popover anchored to the button: the address, the changed pages and "Publish N changes". No list and no "Add a place" (Q572). The very first time, the click opens dialog A.
- The page's native view would cover the popover: it goes through the tooltips' overlay view (d495b4c) or through Q392's picture of the page. The choice is made in the slice, after a try.
- The bar's collapse when it is narrow (`PreviewPane.tsx`, where Publish loses its label) takes the state into account: a green dot alone.
- Publishing started from the popover goes through screen F, in the popover itself or in the dialog. This choice is made by proposing both visually to Matt (AGENTS.md).

### Done on 2026-12-01 (Q591, lightened version A)

Chosen among three proposals. Matt took A, asking to lighten it: no more address row, and Copy link and Open as icon buttons.
- **The changes.** `publish.json` keeps, with the last deployment, the files the bundle was made from (`deployment.files`: path → fingerprint, as the history keeps them, without the test records). `publish/changes.ts` compares those files to today's (`History.scan()`), without a build, and names each change:
  - a page by its address, new or removed when it is;
  - the record pages of a list by the list's name;
  - content by its datasource;
  - images together;
  - the rest (styles, parts, the theme) as "Every page".
  The number shown is the number of these rows. A website published before this slice doesn't have these files: the popover then says "Your changes since the last publishing go online." and offers "Update the website".
- **`publish:status`** gives the state where the website is online with a single button, spaka.app or GitHub Pages. Elsewhere (a folder, the guides), it gives null, and the button stays "Publish" and opens the dialog. The state is read again when the history changes, when the popover or the dialog opens or closes, and at the end of a publish.
- **The button** (`PublishState.tsx`) says "Online", "Online · N changes", "Publishing…" (filled as the steps go) or "Not published" with a red dot. Collapsed into an icon in a narrow bar, it keeps only a dot: green, orange if there are changes, red on failure. It then has the state as its accessible name.
- **The popover** is a Radix Popover anchored to the button.
  - Content: the website's name and when it was published, Copy link and Open as icons whose tooltips give the address, the changes (six rows at most, then "and N more") and "Publish N changes".
  - Footer: "What visitors sent" (for spaka.app only) and "More…", which opens the dialog.
  - Publishing unfolds in it: the real steps (`StepList` in `compact`), then "Everything is online.".
  - It can be closed meanwhile. On failure, it says why, adds that the online website is the earlier one, and offers "Try again".
- **Above the page.** Between the tooltips' overlay view and the picture of the page (Q392), the picture was kept, without trying the former: the popover is interactive, and the picture already serves under the dialog. So while the popover is open, the page is a picture.
- **Checked:**
  - `changes.test.ts`, 3 tests;
  - `e2e/publish-dialog.e2e.ts`, 6 tests. They cover a file changed by hand and counted in the popover, the button collapsed then expanded in "page only" view, publishing from the popover closed along the way, failure and "Try again" (`failNext` of the fake hosting);
  - `e2e/github-pages.e2e.ts`, light and dark;
  - the screens sheet, which adds the popover's state.
  The fake hosting no longer records a request that the app cancelled during its delay.

## Slice 8. The other ways to publish, readable by a beginner

Added on 2026-12-01 at Matt's request. Trying slice 6, he clicked a logo other than Spaka and landed on the old screen (`PublishElsewhere.tsx`). He finds it "really bad and not clear for beginners". What's wrong, seen on his screenshot:
- **The clicked logo is forgotten.** A click on Netlify opens "With a hosting service". The word Netlify appears nowhere, and Netlify and GitHub Pages give the same screen.
- **Two "Recommended" contradict each other**: Spaka in screen A's card, then "With a hosting service" here.
- **The introduction is abstract**: "Spaka prepares your website; a hosting service puts it online."
- **"Other ways to publish (advanced)" opens by itself** when Cloudflare or A server was clicked. Node.js, a terminal and Docker are then in the first lines.
- **The journey isn't announced.** Step 2 ends on "Choose a folder…" without saying what comes next: dragging the folder to Netlify, then copying the address.
- **"← Spaka's hosting" reads as a title**, not as a way back.

The direction, to be confirmed by the proposals:
- **One screen per logo.** Its title is the service, with its logo ("Publish on Netlify"), and the way to publish is the logo's: no more choice between ways on this screen.
- **All the steps are visible in advance**, numbered, in simple words. For Netlify: save the website in a folder, open Netlify Drop, drag the folder into it, copy the address. The current step is marked.
- **What the service doesn't do** is said in one line, with the pages concerned: for example, what visitors send isn't kept.
- **Cloudflare and A server first say what's needed** (an account, a terminal), with a visible way back to Spaka.
- **The screen that follows the export**, with its guides, is reviewed in the same pass.
- **Visual proposals first** (AGENTS.md): two to four versions in the app, light and dark, the recommended one first. Only the chosen version is built.
- **Tests**: the e2e `export`, `servers` and `start` follow the new screens, and the screens sheet shows them.

**What was built** (2026-12-01, #43):
- The proposals are in the "Publish Elsewhere Screens" artifact. Matt chose version A (Q583).
- For the address, Matt first asked whether the hosts allow automating the deployment and getting the URL back:
  - Netlify allows it (file fingerprints then upload of the missing ones, OAuth or "deploy and claim");
  - GitHub Pages too (sign-in by code, repository, Pages, all through the API);
  - Cloudflare only with a token pasted by the maker.
  
  Hence Q584 and slice 9. Meanwhile, no step asks for the address: it only appears if it is in the website's settings.
- `PublishElsewhere.tsx` is rewritten: one screen per service, with the logo, a title in the service's name and a line that says what it costs.
  - The numbered list starts with "Save your website in a folder", then the service's own steps. Netlify: Drop, drag, account. GitHub Pages: repository, upload of the files, Pages. Cloudflare and the server: the commands of the builder's guide, with Copy.
  - Before saving, the steps are grayed out. Afterwards, the current step is in violet, and a click on its button checks it along with the earlier ones.
- The proposed folder is `<projects folder>/Exports/<website name>` (`export:default-folder`). "Change…" chooses another one. A folder that isn't empty gets a subfolder, as before.
- The folder can be dragged from the dialog (`export:drag`, `webContents.startDrag` with the folder's icon). "Show the folder" stays next to it. For GitHub, only "Show the folder" is offered: a dragged folder would add its name to the addresses.
- `publish.json` keeps each service's folder (`hosts`). Reopened, the screen moves to the update steps, with "Move to Spaka's hosting" for the non-technical services and "See all the steps".
- The other cases:
  - a service that can't take the website says why and offers "Publish on Spaka";
  - a form on Netlify or GitHub Pages asks for its form service at the top;
  - the custom domain opens at the foot of the screen.
- "Publish somewhere else", from the online state, opens the row of logos.
- The choice between ways, the advanced ways and the old export texts are removed.
- **Netlify removed** (Q585, the same day): trying the screen, Matt noted that it asked to drag a folder that Spaka already knows. Netlify Drop only takes a folder dragged by hand, and its API would require a connected account or a token on our server. The logo, its steps, its links and the folder drag (`export:drag`) are removed.
- **Checked**:
  - the e2e `export` (GitHub Pages: the first time, the checked steps, the domain, then the update);
  - `servers` (the refusal on GitHub Pages, the server with its command, forms on GitHub Pages);
  - `start` and `publish-dialog`;
  - the screens sheet.

## Slice 9. GitHub Pages through its API

Decided on 2026-12-01 (Q584), Netlify left it with Q585. Designed the same day (Q586-Q588, "GitHub Pages Publishing" artifact, version A).

**What GitHub allows and imposes** (checked in its documentation on 2026-12-01):
- Sign-in by code ("device flow") works with no secret in the app, once enabled in the GitHub app's settings. The code lives 15 minutes, and GitHub is polled every 5 seconds at least.
- A classic OAuth app would have to ask for the `repo` scope for the Pages API endpoints, that is all the maker's repositories, private ones included. Hence the fine-grained GitHub App (Q587). It has access by default to the repositories it creates.
- On GitHub Free, Pages only serves public repositories. A project site is served under `https://<account>.github.io/<repository>/`. Hence the base path (Q586).
- A published branch goes through Jekyll, unless there is a `.nojekyll` file at its root. `POST /repos/{o}/{r}/pages` takes `source: {branch, path: "/"}` and returns `html_url`. `GET /repos/{o}/{r}/pages/builds/latest` says when the build is finished.
- The limits:
  - 5000 requests per hour;
  - above all 80 writes per minute and 500 per hour (a request that writes counts for 5 points);
  - 10 Pages builds per hour;
  - 1 GB per site, 100 GB of bandwidth per month.

  So only the changed files must be sent, and at a steady pace.

**0. Matt's prerequisites: registering the GitHub App.** Step by step, following GitHub's documentation ("Registering a GitHub App"):

1. Open the form in the name of the get-spaka organization, so that the app shows "by get-spaka": github.com → profile picture → Your organizations → get-spaka's Settings → Developer settings → GitHub Apps → **New GitHub App**.
2. **GitHub App name**: `Spaka` (34 characters at most, unique across GitHub; if it is taken, `Spaka Publish`). This is the name the maker reads when giving their agreement.
3. **Description**: "Publishes the websites you make with Spaka on GitHub Pages."
4. **Homepage URL**: `https://spaka.app`.
5. **Callback URL**: empty. Sign-in by code doesn't need it.
6. **Expire user authorization tokens**: leave checked. The token lasts 8 hours and renews for 6 months.
7. **Request user authorization (OAuth) during installation**: unchecked. **Enable Device Flow**: **checked**. **Setup URL** and **Redirect on update**: empty.
8. **Webhook**: uncheck **Active**. Spaka listens to no event.
9. **Repository permissions**:
   - **Administration**: Read and write. It is the permission that creating a repository (`POST /user/repos`) asks for;
   - **Contents**: Read and write (files, trees, commits, refs);
   - **Pages**: Read and write;
   - **Metadata**: Read-only (imposed by GitHub).

   Everything else at No access, Workflows included. No organization or account permission.
10. **Where can this GitHub App be installed?**: **Any account**. Then **Create GitHub App**.
11. On the created app's page, copy the **Client ID** (it starts with `Iv`) and give it to the agent. It isn't secret and goes into the app, like `HOSTING_API`. Generate **neither a client secret nor a private key**: sign-in by code doesn't ask for them, and no secret is in the app.
12. Don't install the app on an account yet. The spike (step 1) will tell whether the agreement given by sign-in by code is enough, or whether the maker must also install the app on their account. A GitHub App user token indeed only reaches what the app and the user can both reach.

**1. A spike first** (`docs/spikes/`). With a token obtained by sign-in by code, the aim is to:
- create a public repository (`POST /user/repos`, `auto_init`);
- write to it through the Git API (blobs, tree, commit, ref);
- enable Pages, then read the end of the build.

**Done on 2026-12-01** ([report](../spikes/github-pages.md)), with the `spaka-publish` app on Matt's account:
- Sign-in by code and renewing the token work with the Client ID alone.
- The repository is created, written through the Git API, Pages enabled, and the website is built in 27 to 33 s.
- **But the agreement given by the code isn't enough**: without installing the app on their account, GitHub refuses everything (403). The maker must also install the app. An installation on some repositories is enough, and the repositories the app creates join it by themselves.
- So the GitHub Pages screen's sign-in gains a step, the installation: two steps announced from the start, the code then "Allow Spaka on your account" (Q589, version A of the "GitHub App Install Step" artifact).

**2. The base path** (Q586):
- `BuildOptions.basePath` in `@spaka/builder`. The static export rewrites every internal address it writes: `href`, `src`, `srcset`, `url()` of the styles, the htmx attributes, the sitemap, `robots.txt` and the 404 page.
- The "Base path" setting joins the advanced section of the website's settings, kept in `project.json`. It serves all exports.
- GitHub Pages fills it with `/<repository>/` at the first publish into a repository. Afterwards, it keeps the maker's value.
- Tests: unit tests in the builder, and an export served under a subpath, compared to the preview (e2e `export`).

**Done on 2026-12-01**, as built:
- **The rewriting**: `packages/builder/src/base-path.ts` and `Output`, which rewrites each `.html` and `.css` written. It covers:
  - the attributes `href`, `src`, `srcset`, `action`, `formaction`, `poster`, `hx-get` and the other htmx requests;
  - the startup script's `data-modules` and the `content` of a meta that is an address;
  - the `url()` and `@import` of inline styles, `<style>` blocks and stylesheets;
  - the import map.
- **What stays as is**: the code of the website's scripts, and addresses that don't start from the root.
- **No sitemap, `robots.txt` or 404 page**: the static export doesn't write them today, so there is nothing to rewrite.
- **Exports with a server** (Node, Cloudflare) are served at the root of their address. With a base path, they say so in a warning, without rewriting anything.
- **The setting**: `basePath` in `project.json`, normalized (`/a/b/`, absent for `/`), through `projects:set-base-path`. It is in the "Advanced" section of the website's settings.
- **The tests**: `base-path.test.ts`, `builders.test.ts`, `projects.test.ts`, and the `export` e2e that serves the export under `/margot/` (0.00% difference with the preview, everything it loads under the base path).
- Filling it from GitHub Pages will come with step 4.

**3. The GitHub account in the app** (Q587):
- `main/publish/github-account.ts`, modeled on `spaka-account.ts`: sign-in by code (`login/device/code`, then waiting for the token), the token and its renewal kept by the Vault, the account's name (`GET /user`), the app's installation read through `GET /user/installations` (Q589), signing out. The refresh token changes at each renewal: the new one replaces the old one in the Vault.
- The IPC channels follow Spaka's.
- The Spaka account's page, in the settings, gains "Connected for publishing": GitHub, the account, where the app is installed with "Manage on GitHub", the repositories created by Spaka, and "Disconnect".

**Done on 2026-12-01**, as built:
- **`main/publish/github-account.ts`**:
  - sign-in by code, then the installation looked for every 3 s until it is found; it is checked by itself if the app is already installed;
  - the token renewed 5 min before it ends, the new refresh token kept;
  - a refused renewal forgets the account;
  - `request()` resends once a call refused with 401 with a renewed token;
  - disconnecting forgets the account on the computer. Without a secret, the app can't revoke the token at GitHub: it ends within 8 hours, and the installation is removed from "Manage on GitHub".
- **The channels**: `github:account` (and its event), `github:connect`, `github:cancel`, `github:disconnect`, `github:check` and `github:open` (`code` copies the code then opens the page, `install`, `manage`). `SPAKA_GITHUB` routes github.com and its API through a fake GitHub.
- **The Spaka account's page** gains "Connected for publishing", shown once GitHub is connected: the account, where the app is installed, "Manage on GitHub" or "Install on GitHub", and "Disconnect".
- **Left for step 4**: the list of repositories created by Spaka, which will come from the publishing state.
- **The tests**: `github-account.test.ts`, against a fake GitHub that answers as in spike 5. The page's e2e will come with step 6's fake GitHub.

**4. The GitHub Pages service** (ADR 0018):
- `main/publish/services/github.ts`, a `HostingService` whose place is `{service: "github", id: "<account>/<repository>", url}`.
- **`checkName`**: the repository doesn't exist (free), exists and comes from Spaka (one's own), or already exists (taken, with "-2").
- **`deploy`**:
  - the public repository is created if needed, with `.nojekyll`;
  - the Git fingerprints of the bundle's files are computed on the spot and compared to the online tree;
  - only the changed files become blobs, at the pace of GitHub's limits;
  - then the tree, the commit and the ref;
  - Pages is enabled the first time, and the upload waits for the end of the build.
- **Screen F's steps**: pages, images, upload (n of m files), then "GitHub builds the website".
- After a publish, the website's address (`siteUrl`) is kept, as for Spaka.

**Done on 2026-12-01**, as built:
- **`main/publish/services/github.ts`** (`githubService`, `githubPlace`, `pagesAddress`, `gitBlobSha`).
- **Spaka's repositories** carry the `spaka-website` topic, which tells apart those Spaka created. A maker's repository without that topic is never written: `checkName` calls it "taken" and offers `-2` and `-3`. The `<account>.github.io` repository is served at the root.
- **The upload** compares the Git fingerprints with the online tree:
  - the changed text files go in the tree's request;
  - the others are sent as blobs, 800 ms apart;
  - a full tree removes what has disappeared, keeping the `README.md` and a `CNAME`;
  - with no change, there is no commit.
- **A name taken out of reach** (a private repository outside the installation) answers 422 on creation, and the upload stops on "taken".
- **Pages** is enabled the first time. The "build" step (`DeployIO.onStep`) waits for GitHub to have built the published commit, 10 min at most.
- **The channels**: `github:check-name`, `github:publish` (and `github:progress`), `github:cancel-publish`, `github:place`. The base path becomes `/<repository>/` at the first publish into a repository (Q586). The `published` statistic counts `github`.
- **`e2e/fake-github.ts`** makes step 6's fake GitHub: sign-in by code, installation, repositories, Git API, Pages and its builds, and the website served under `/<repository>/`. The unit tests already use it (`services/github.test.ts`).
- **Left**: the list of Spaka's repositories in the settings (`GET /user/installations/{id}/repositories`, filtered by the topic), the words of the errors on the screen (step 5), and the base path filled at the first publish, checked by the e2e (step 6).

**5. The screens** (Q588 and Q589, versions A), in the dialog's GitHub Pages screen:
- not yet connected: a "Connect your GitHub account" card that announces the two steps, "1. Enter a code on GitHub" and "2. Allow Spaka on your account", with the sentence about the permissions;
- step 1: the code, "Copy and open GitHub", the waiting and "Cancel";
- step 2, once the code is accepted: the advice on GitHub's choice, "Open GitHub" to the installation page, the waiting; checked by itself if the app is already installed;
- connected: "Connected as … · Change", the name proposed from the website and checked, then "Publish to <account>.github.io/<name>";
- then, Spaka's screens: the steps, the success with the QR code, then the online state with "Update the website" and "The repository on GitHub";
- a website that keeps what visitors send stays refused, as in slice 8;
- slice 8's steps by hand go away for GitHub Pages.

**Done on 2026-12-01**, as built:
- **`renderer/components/PublishGitHub.tsx`** makes the dialog's whole GitHub Pages screen:
  - not connected: the card that announces the two steps and the sentence about the permissions;
  - step 1: the code, "Copy and open GitHub", the waiting and Cancel;
  - step 2: the advice, "Open GitHub", the waiting;
  - connected: "Connected as … · Change", the name proposed and checked, and the button;
  - then the steps ("GitHub builds the website", about a minute), the success with QR code, and the online state with "Update the website", "The repository on GitHub" and "Publish somewhere else".
- **`PublishElsewhere`** leaves GitHub's screen to it once the refusal is past. It adds to it the form services' box and the help for a domain of one's own.
- **What was removed**: GitHub's steps by hand (strings, `github-new` and `github-home`, "Show the folder", "Move to Spaka's hosting").
- **The dialog** opens on the GitHub Pages state when the website was last published there. It doesn't close while publishing.
- **`PublishParts.tsx`** carries what Spaka and GitHub share: the list of steps, the success, the copied link, "2 hours ago".
- **The e2e**:
  - `e2e/github-pages.e2e.ts` goes through the whole path against the fake GitHub, with light and dark captures (`github-*.png`). It checks the sign-in, the installation, the taken name, publishing, the base path filled and the website served under `/<repository>/`, the online state, an update that writes nothing, and the settings.
  - `export.e2e` checks the steps by hand on Cloudflare; the screens sheet shows the GitHub sign-in.

**6. The checks**:
- a fake GitHub (`e2e/fake-github.ts`: sign-in by code, installation, repositories, Git API, Pages and its builds) for the e2e: sign-in, taken name, first publish, update that only sends what changes, Cancel;
- the base path served;
- the screens sheet;
- a real try by Matt with the GitHub App, on macOS then on Windows.

**Real try on macOS, successful on 2026-12-01**: Matt connected his `mattallty` account through the dev app (code, then the installation already done, checked by itself) and published a website at `mattallty.github.io/<repository>/`. The message "Spaka's hosting does not answer" came from `api.spaka.app`, not yet deployed (slice 0): GitHub Pages is reached from the row of other hosts. **Left**: the same try on Windows.

**The list of websites on GitHub Pages (Q590, version A2), done on 2026-12-01**:
- `services/github.ts` gains `sites()`: the installation's repositories (`GET /user/installations/{id}/repositories`, 10 pages of 100 at most), kept if they carry the `spaka-website` topic, the last updated first; the account gives `installId()`.
- `github:sites` adds to it the name of this computer's website last published in each repository; null when GitHub doesn't answer.
- `SpakaPage.tsx`: the account's row keeps its sentence across the full width, Manage on GitHub and Disconnect move into a ··· menu; the websites follow indented, with the address, the name of the website or the repository, "updated …", the repository's icon and Open; the states loading, no website, and GitHub not answering with Try again.
- Checked by `services/github.test.ts` and `e2e/github-pages.e2e.ts` (captures `github-settings-*` and `github-settings-menu-*`).

## Slice 10. The real check and the documentation

- Swash published for real at `swash-surf.spaka.page`: the bookings kept in D1 and read by the Content tab, an update that only sends what changes, a rollback through the API. To do on macOS and on Windows.
**Real try on macOS, 2026-12-04.** `e2e/spaka-hosting-real.e2e.ts` redoes it by hand: `SPAKA_REAL_HOSTING_EMAIL=spaka-team@proton.me`, then the link received by e-mail is confirmed.
- The first publish failed at the last step, with "10162 module site.json has unsupported Content-Type application/json". Cloudflare's API doesn't take a JSON module, which the tests' fakes didn't know. Since get-spaka/hosting#11, the API sends `site.json` as a JavaScript module that exports it.
- Once online, the website's scripts didn't load: all its files were served without `Content-Type`. The API sent them to Cloudflare in base64, without a type, and Cloudflare serves a file with the type received at upload. Since get-spaka/hosting#12:
  - each file goes with the type from mime-db (the `mime` package, wrangler's);
  - the extension enters the file's fingerprint, so that the files already sent without a type go again with theirs (65 for Swash).
  
  The console of `/lessons` is now clean.
- After these fixes, the try passes in full:
  - Swash is online at `swash-surf.spaka.page`, with the cookie guard (Q738) at the top of its pages;
  - a lesson booked on the online website is read back by the Content tab from the website's D1 database;
  - an added page goes with the Worker's `site.json`, with no file uploaded again, and it is online.
- **Left:**
  - the try on Windows;
  - rolling back, which the API doesn't have yet;
  - the DNS records of an e-mail plugin, which Swash doesn't use. They are to be tried with a website that sends e-mails, which will also tell whether the API's token has the right to write in the `spaka.page` zone.

- The `spaka-help` skill, the README, `GLOSSARY.md` (Bundle, Builder, Hosting service are already rewritten) and this plan's row in `docs/plans/README.md`.

## To settle before opening to everyone

These are questions for Matt, outside the building:
- The offer: is it free with limits? With a "Made with Spaka" mention? What quotas?
- The terms of use and the procedure against phishing and abuse (reporting, suspending a website).
- A status page for the hosting.
