# Spaka v2: build plan for templates published one by one to R2 (Q560)

## Status (2026-11-29): slices 0 to 3 done; templates.spaka.app serves the 37 templates

| Slice | Done | Commits |
|---|---|---|
| 0. Matt's prerequisites: the bucket, `templates.spaka.app`, the token | ✅ (the budget alert, Matt's, not checked here) | |
| 1. The catalogue in format 2 and publishing | ✅ | #25 (dfedf7e) |
| 2. A template's checks: version and CHANGELOG.md | ✅ | #27 (5341bd4); get-spaka/templates#2 (82cde97) |
| 3. The CI of get-spaka/templates and the first publish | ✅ | #28 (60cac5f); get-spaka/templates#3 (3897100) |
| 4. The app reads `templates.spaka.app` | ✅ | #29 (bc31e48); get-spaka/templates#5 (51f9141) |
| 5. The documentation and the real check | ✅ | (this PR); get-spaka/templates#6 (adb826f), #7 (819e0b4); #30 (`template:shoot --against`) |

## Context

You found that a GitHub release cannot carry more than 1000 files. Each template takes three (its .zip, its cover, its hover), so the catalogue would stop at about 333 templates. You also wanted a merge to publish only the template that changes, and not all the others again. The decision is Q560, in `docs/v2.0-decisions.md` (section "Templates"), with [ADR 0016](../adr/0016-templates-published-one-by-one-to-r2.md):
- everything goes to an R2 bucket at `https://templates.spaka.app`: `catalogue.json`, the covers, the hovers and the .zip files;
- each version has its folder, `templates/<id>/<version>/`, written once, never overwritten, never deleted by publishing; only `catalogue.json` changes. A version can be deleted on purpose, once out of the catalogue, by first removing the lock rule;
- each push to main of get-spaka/templates publishes the versions that main has and the catalogue does not, then the catalogue last. There are no more releases;
- a PR that changes a template's files without changing its version fails;
- each template has a `CHANGELOG.md`, one entry per version, required by the PR's check;
- a template whose folder leaves main leaves the catalogue, and its files stay on R2.

No Spaka app is published yet: none reads the old format, and the switch happens with no transition period.

The order is set by packaging. `pnpm package` and the `dist:*` take the snapshot of the online catalogue (`template:snapshot`). So the app can only move to `templates.spaka.app` (slice 4) once the address is served (slice 3). Until then, it keeps reading release v17, and the packaging CI stays green.

## Technical choices (no new product decision)

**The catalogue, format 2**
- `{ format: 2, templates: [...] }`: one entry per published version, with the manifest, `app` (the oldest app that opens it, Q368), `zip: { path, sha256, size }`, `cover` and `hover`.
- The paths are relative to the base address: `templates/aspect/1.1.2/template.zip`.
- `release` and `earlier` go away: for each id, the app takes the most recent version it can open, among all those in the catalogue.
- The catalogue is rebuilt at each publish from the one online:
  - the already published versions of the templates still in main;
  - plus the new ones;
  - without the templates whose folder has left main.

**Sending to R2**
- R2 speaks the S3 API. The publish script signs its requests with `aws4fetch` (a small MIT library, with no dependencies), bundled into the script as the app's checks already are. So it runs with Node 24 alone, nothing installed, like `release.mjs` today.
- A version file goes with `If-None-Match: *`: R2 refuses to overwrite an object that exists. So immutability holds on the server side too, not only in the script. A 412 on a file whose sha256 is already the expected one passes (a resumed publish); another sha256 stops everything.
- Headers:
  - version files: `Cache-Control: public, max-age=31536000, immutable`;
  - `catalogue.json`: `Cache-Control: public, max-age=300`;
  - MIME types set at upload.
- Order: the files of all new versions, then the catalogue. The catalogue never names a missing file.
- What is online is read through the public address (`GET https://templates.spaka.app/catalogue.json`). The token is only for writing.

**The CI's secrets** (created by Matt, never read or written by the agent)
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`: the secrets of the GitHub environment `publish` of get-spaka/templates, open to `main` alone; the bucket's name is the variable `R2_BUCKET`.
- The token writes only to this bucket ("Object Read & Write", limited to the bucket), and the lock on `templates/` prevents even it from overwriting a version.

**A template's CHANGELOG.md**
- Headings `## <version>`, the most recent at the top, each followed by at least one line.
- `template:check` requires an entry for the manifest's `version`.
- It stays out of the .zip: it is the template's history, not a file of the maker's website.

**Development**
- `SPAKA_TEMPLATES_URL` still points the app to another address: a folder published locally, served by the tests.
- `pnpm template:release` becomes `pnpm template:publish <folder>`: builds in a folder what would be published against the online catalogue, without sending anything. It keeps `--catalogue <path or address>` to start from another catalogue.
- `template:release-script` becomes `template:publish-script`, which rebuilds `scripts/publish.mjs` in the submodule.

## Slice 0. Matt's prerequisites

Matt does them himself: the agent touches no account and no token. The bucket is created (Matt, 2026-11-29). The settings below come from a search of Cloudflare's documentation, on the Free plan (2026-11-29). What they cost: almost nothing. The storage (about 0.5 GB today, roughly 13 MB more per version) stays under R2's free 10 GB for about 700 versions. Egress is free. What the cache serves never reaches R2. The only cost risk is requests that bypass the cache; the WAF rules close it.

**The bucket**
1. The R2 bucket, for example `spaka-templates`, in Spaka's Cloudflare account, in Standard storage (not Infrequent Access: no free tier, read fees, 30 days minimum).
2. The `r2.dev` address closed: the cache, the WAF and bot protection do not work there, and the bucket would stay reachable there despite the domain's rules.
3. A bucket lock on the prefix `templates/`, with no end. A published version can no longer be overwritten or deleted, even with a stolen token or by a bug: R2 answers 409. It prevents neither new versions nor `catalogue.json`, at the root. To remove a version one day, an administrator first removes the rule.
4. No CORS: the app downloads from its main process, not from a page.

**The domain `templates.spaka.app`** (the spaka.app zone on Cloudflare)
5. The bucket's custom domain, public access through it alone. TLS 1.2 at minimum, "Always Use HTTPS".
6. **Bot Fight Mode stays off.** It applies to the whole zone, can challenge requests that do not come from a browser (the app's), and on the Free plan no rule exempts them from it: the app could no longer download its templates.
7. A custom WAF rule, action "Block" (5 on the Free plan, no regex):
   ```
   (http.host eq "templates.spaka.app") and (
     not http.request.method in {"GET" "HEAD"}
     or http.request.uri.query ne ""
     or not (http.request.uri.path eq "/catalogue.json" or starts_with(http.request.uri.path, "/templates/"))
   )
   ```
   Neither the app nor the snapshot uses a query string: blocking them stops the requests that bypass the cache. Any other path is blocked before R2, since the WAF comes before the cache.
8. The rate limiting rule (one on the Free plan, counted per IP over 10 s): paths starting with `/templates/`, about 120 requests per 10 s, then blocking. It stays generous, since `template:snapshot` downloads the 74 images in a row at packaging; slice 4 measures its real rate.
9. A Cache Rule for `http.host eq "templates.spaka.app"`: "Eligible for cache", Edge TTL and Browser TTL "Use cache-control header if present". Without it, `catalogue.json` would not be cached (Cloudflare does not cache `.json` by default). With it, the script's headers decide: one year `immutable` for version files, 5 minutes for the catalogue. Nothing ever needs purging. Smart Tiered Cache is automatic for R2. Cache Reserve is not useful.

**The token and the CI**
10. An R2 API token "Object Read & Write", limited to this bucket.
11. Its three values (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) as secrets of a GitHub **environment** `publish` of get-spaka/templates, allowed for the `main` branch alone; the bucket's name as the variable `R2_BUCKET`. A workflow started by a PR can never read them.

**Spending**
12. A budget alert on the account, for example at $5 (Billable Usage, or Notifications). It covers R2 without being able to isolate it, and goes out the day after the threshold is reached. R2's dashboard shows the class A and B operations.

**Done (2026-11-29)**, through `cf` 1.0.0-rc.6, Matt signed in by `cf auth login --no-use-keyring` (the session kept in the temporary folder, never in the keychain, then deleted).
- Already in place: bucket `spaka-templates` in Standard (WEUR), `r2.dev` closed, no CORS, `templates.spaka.app` attached with its certificate, TLS 1.3 at minimum (stricter than 1.2), "Always Use HTTPS", Bot Fight Mode off.
- Set: the lock `template-versions-forever` on `templates/`; the WAF rule, the rate limiting and the Cache Rule, each the first of its phase on the zone `spaka.app`.
- Checked from outside, without a token:
  - `/catalogue.json` and a path under `/templates/` answer 404;
  - `/`, `/autre`, `/?x=1`, `/catalogue.json?x=1` and a POST answer 403;
  - `http://` redirects to `https://`;
  - `r2.dev` answers 401;
  - a Node `fetch`, like the app's, passes with no challenge.
- The rate rule can only look at the path (Free plan): it also applies to a path `/templates/…` of the other sites of `spaka.app`.
- Left to Matt: the CI's R2 token, the `publish` environment and its secrets, the budget alert (Billable Usage; `cf` covers only Workers and Durable Objects).

**Done when**:
- `https://templates.spaka.app/catalogue.json` answers 404 (the bucket is empty);
- `https://templates.spaka.app/?x=1` and `https://templates.spaka.app/autre` answer 403;
- the `r2.dev` address no longer answers;
- the `publish` environment and its secrets appear in the repository's settings.

## Slice 1. The catalogue in format 2 and publishing

In `apps/desktop/src/main/templates/`, `publish.ts` is added next to `release.ts`, which stays as long as the templates' CI makes releases (slice 3) and the app reads format 1 (slice 4). It holds:
  - the type of the catalogue in format 2;
  - `planPublish(root, online)`, which returns the versions to publish and the catalogue that will follow;
  - `buildVersion`, which builds a version's .zip (without `CHANGELOG.md` or the covers) and images, after the check of a finished template, online packages included (Q546);
  - `publish(plan, bucket)`.
- `bucket` is an interface (`put(path, bytes, headers)`): R2 through `aws4fetch` in CI, a folder locally and in the tests.
- `publish-main.ts` is the bundled script's entry; R2 is in `publish-r2.ts`, so that the app never loads `aws4fetch`. The commands `template:publish` and `template:publish-script` are added to the two old ones, which go at slice 3.
- The app's reader (`library.ts`, `parseCatalogue`) stays on format 1 until slice 4.

Unit tests, with a fake in-memory bucket that refuses to overwrite as R2 does:
- nothing to publish when the online catalogue already has every version;
- a single new version publishes its three files then the catalogue, in that order;
- a template removed from main leaves the catalogue, and its files are not deleted;
- a 412 on identical bytes passes, on different bytes stops before the catalogue;
- a template that fails its check stops everything, without sending anything.

**Done when** `pnpm template:publish <folder>` on the submodule, starting from an empty catalogue, writes the 37 templates in the planned layout, with a catalogue in format 2 that `planPublish` rereads without finding anything to publish.

**Done (2026-11-29).**
- `pnpm template:publish --to <folder> --empty` on the submodule, packages checked online: 37 versions, 112 files, 483 MB, in `templates/<id>/<version>/`. Run again with `--catalogue <folder>/catalogue.json`: "Nothing to publish".
- The 37 .zip files are identical, byte for byte, to v17's. So the first publish of slice 3 only has to take from v17 its 26 old versions, which come from v16.
- 13 unit tests (`publish.test.ts`), including the R2 bucket against a fake `fetch`: the signed request, `If-None-Match: *`, the 412, and an error that never shows the token.
- R2's real `If-None-Match: *` will be checked at slice 3, with the real bucket.

## Slice 2. A template's checks: version and CHANGELOG.md

- `checkTemplate` requires a `CHANGELOG.md` that has an entry for the manifest's version; `FORMAT.md` gives its format.
- A PR check, `template:changed <base>`: for each template with a file that changes against the base:
  - its version must have changed and must not already be in the online catalogue;
  - it passes the check of a finished template.
  
  A deleted folder passes: it will leave the catalogue.
- The 37 templates get their `CHANGELOG.md`, one entry for their current version ("As published in v17"), without rebuilding their history from git. It is a PR of get-spaka/templates, and one more version for none of them: `CHANGELOG.md` does not go into the .zip, so nothing changes in what is published. So the rule "files changed, version changed" ignores `CHANGELOG.md`.
- The `making-templates` skill (step 6) says to write the CHANGELOG entry with the new version.

**Done when** a trial PR that changes Aspect without changing its version fails saying why, and passes once the version and the entry are added.

**Done (2026-11-29).**
- `checkTemplate` requires, for a finished template, a `CHANGELOG.md` whose first entry is the version of its `template.json`, each entry `## x.y.z` followed by what it changes. For an imported template, it is neither required nor reported.
- `node scripts/publish.mjs . --changed-since <ref>` (or `pnpm template:changed`): for each template with a file that changes since the base, `CHANGELOG.md` aside, the version must have gone up, must not be published already, and the template must pass the check of a finished template, packages online. A catalogue not yet published (404) counts as empty. The folders that are not templates (`scripts/`, `.github/`) are ignored.
- In get-spaka/templates:
  - the 37 `CHANGELOG.md` ("As published in release v17, the first on packages");
  - `.github/workflows/check.yml`, with no secret;
  - `FORMAT.md` and `README.md`;
  - `scripts/publish.mjs`, left out of Biome like `release.mjs`.
- Tried on three trial commits of Aspect, with the bundled script:
  - files changed with no new version: refused;
  - version 1.2.1 with no entry: refused;
  - version and entry: "ready to publish".
- 144 tests of the templates, including the new ones; the `making-templates` skill (step 6) asks for the entry and `pnpm template:changed`.

## Slice 3. The CI of get-spaka/templates and the first publish

It needs slice 0.
- `.github/workflows/publish.yml`, on push to main:
  - lint, then `node scripts/publish.mjs . --bucket r2`;
  - `concurrency: { group: publish, cancel-in-progress: false }`, so that two merges close together publish one after the other.
  - the job runs in the `publish` environment, the only one that has the secrets.
- `.github/workflows/check.yml`, on pull request: the lint and `template:changed` against the base.
- `release.yml` is deleted. Releases v16 and v17 stay on GitHub.
- The first publish starts from v17's catalogue:
  - a migration script, run once in CI (`workflow_dispatch`), copies v17's files into the per-version layout, checking each sha256 against v17's catalogue;
  - it also takes the old versions that the catalogue lists under `earlier`;
  - it then writes the catalogue in format 2.

  The bytes stay v17's: no version is rebuilt. The next push finds nothing to publish.
- The repository's `README.md` and `scripts/README.md` give the new path; `FORMAT.md` keeps the version rule.

**Done when** `https://templates.spaka.app/catalogue.json` lists the 37 templates in format 2. Each file it names must answer with the announced sha256 and size (checked by a script, from this machine, without a token). And a trial merge (a typo fixed in a template, version and entry added) must publish that version alone.

**Done so far (2026-11-29).**
- `--from-release <a release's catalogue>` takes a release's files as they are, each .zip checked against its catalogue's size and sha256, without rebuilding anything.
  - Tried in a folder from v17: 63 versions (37 from v17, 26 old ones from v16), 726 MB.
  - Run again, and after a publish from main: nothing to send.
- To R2, the script reads the catalogue in the bucket itself, not through the 5-minute cache: two merges close together never start from the same catalogue. With no catalogue in the bucket, a publish from main refuses; only resuming from a release starts from nothing.
- `.github/workflows/publish.yml`:
  - on push to main, and by hand with `from_release`;
  - in the `publish` environment, one publish at a time;
  - as long as no catalogue is published, it skips publishing with a warning that says to run the resume.
- `release.yml` is deleted, and the README gives the new path.
- **The first publish (2026-11-29).**
  - The `publish` environment of get-spaka/templates: open to `main` alone, its three secrets, `R2_BUCKET=spaka-templates`, nothing at the repository level. Matt created it with the R2 token "Object Read & Write" limited to the bucket.
  - get-spaka/templates#2 and #3 were squash-merged by `gh stack merge` (82cde97, 3897100).
  - The "Publish" started by the push skipped publishing, for lack of a catalogue, as planned.
  - Run by hand with v17's catalogue (run 46248330284): "63 versions published, to R2; the catalogue lists 37 templates, 63 versions", then "Nothing to publish" from main.
  - Checked from this machine through `templates.spaka.app`: the catalogue in format 2 (37 templates, 63 versions, `max-age=300`, served by the cache); the 189 files it names answer 200, each .zip with the announced size and sha256 (`immutable`, one year), each image as `image/webp`. 189 spaced-out requests did not hit the rate limiting.
- The trial merge with a real correction is done at slice 5.

## Slice 4. The app reads `templates.spaka.app`

- `library.ts`:
  - `TEMPLATES_URL = "https://templates.spaka.app"`;
  - the catalogue is read at `<url>/catalogue.json`;
  - the files are read at `<url>/<path>`;
  - the cache stays `template-cache/templates/<id>/<version>/`;
  - `parseCatalogue` reads only format 2.
- `snapshotMain` takes, for the shipped snapshot, the catalogue and the images of only the versions that this version of the app will open. Its rate stays under slice 0's limiting (about 120 requests per 10 s): to be measured, and slowed down if needed.
- `e2e/templates-download.e2e.ts` serves a folder published by `template:publish` on a local server, instead of a release. Its cases stay today's:
  - no snapshot;
  - the images;
  - a download checked and kept;
  - offline;
  - an altered .zip refused.
- The other e2e that go through `SPAKA_TEMPLATES_URL` (`images-field`, `agent-questions`) follow.
- The submodule's pointer moves to slice 3's commit, in the same PR.

**Done when** `pnpm package` takes the snapshot from `templates.spaka.app`, and the packaged app, launched in the background (`SPAKA_BACKGROUND=1`) with an empty cache, shows the 37 templates, opens one in full and downloads it from `templates.spaka.app`.

- **Done (2026-11-29).**
  - `release-main.ts`, `release-entry.ts`, `pnpm template:release` and `template:release-script` are removed. `release.ts` keeps only the format 1 reader, to resume from a release (`--from-release`). A catalogue in format 1 left in the cache by an older app is not read: the app takes the one it ships.
  - The packaged app's tests (`library.test.ts`) run on a folder published by `planPublish`. The two e2e (`templates-download`, `agent-questions`) serve a folder published by `template:publish --to … --empty`. `images-field` does not go through the address. The altered .zip case is covered by the unit test, as before.
  - The submodule's pointer was already at slice 3's commit (39bb36a).
  - The `making-templates` skill (step 6) already describes the merge that publishes, with no tag: the command it cited no longer exists.
  - `template:snapshot`: 37 templates, 74 images, 75 requests in 2.9 s from `templates.spaka.app`. That is under the limit of 120 per 10 s, so no slowing down.
  - `pnpm package`, then the packaged app launched in the background, empty cache: 37 cards, Reel opened in full, its page pictures shown, the template stored in `template-cache/templates/reel/`.
  - get-spaka/templates#5 removes `scripts/release.mjs` and its mentions; the rebuilt `publish.mjs` is unchanged.

## Slice 5. The documentation and the real check

- `docs/v2.0-decisions.md`: Q560's "As built" paragraph.
- The row of `docs/plans/README.md`.
- The `making-templates` skill (step 6 and its "Done when"):
  - the merge to main publishes;
  - no more tag;
  - the submodule's pointer moves through a PR of the app.
- The memory is updated.
- A real check, end to end: a template changed for real in a PR of get-spaka/templates (an expected correction, chosen with Matt), merged, published alone. Then seen in the packaged app with the new version, the old one still downloadable by its path.

**Done when** the skill describes the new path and the real check has passed and is noted here.

- **Done (2026-11-29).**
  - The correction chosen with Matt: the 26 lint warnings of get-spaka/templates, in six templates (Batten, Coteau, Cursus, Decal, Heats, Saucer), each at 1.1.1. Each template photographed before and after: its 80 page pictures are the same, down to rendering specks. The comparison became `pnpm template:shoot <folder> --against <ref>` (#30).
  - Q561 along the way, at Matt's request: each line of a CHANGELOG.md carries a Conventional Commits type, required by the check; the 37 entries of v17 are rewritten (templates#6).
  - The merge of templates#6 published… halfway: R2 answered 500 to the third file (`batten/1.1.1/hover.webp`), the catalogue was not written. The rerun hit `409 ObjectLockedByBucketPolicy` on the very first file: the lock refuses a file already there before reading `If-None-Match`, and the script expected only the 412. `publish-r2.ts` now takes this 409 as "already there" (then compares the bytes) and retries R2's failures (5xx, no response) after 1, 3 and 9 s (templates#7).
  - The push of templates#7's merge published the six versions alone (run 46259802839): Batten's two files "already there", the catalogue at 37 templates, 69 versions.
  - The packaged app (slice 4's), empty cache, launched in the background once the new catalogue was served: Batten listed at 1.1.1, opened in full, downloaded into `template-cache/templates/batten/1.1.1/`. 1.1.0 stays downloadable by its path. The catalogue took about five minutes to arrive: Cloudflare's cache has two tiers, and one had filled up 26 s before the end of the publish.

## Outside this plan

- A templates page on spaka.app that would read the same catalogue.
- Templates proposed by makers (Q266), which will go through the same PR path.
- Deleting one day versions that no app reads anymore.
