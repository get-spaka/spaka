---
status: accepted (2026-11-29, Q560)
---

# Templates are published one by one to R2, at templates.spaka.app

Until now a tag `v*` of get-spaka/templates built a release of every template and attached it to a GitHub release: catalogue.json, each template's cover and hover, and one .zip per template (Q250, Q265). The app read `releases/latest/download/catalogue.json`. A GitHub release holds at most 1000 files, and each template takes three, so the catalogue would stop at about 333 templates. Each release also published every template again, the unchanged ones with the rest. And the app had GitHub's address written in it, as the Upstart apps still have upstart-gg's.

Since Q560 the templates are served from a Cloudflare R2 bucket at an address of Spaka's own, `https://templates.spaka.app`. Everything moves there: the catalogue, the pictures and the .zip files.

- A template's version has its own folder: `templates/<id>/<version>/` holds `template.zip`, `cover.webp` and `hover.webp`. It is written once and never overwritten; publishing never deletes it. `catalogue.json`, at the root, is the only file that changes.
- Each push to main of get-spaka/templates publishes. The CI compares each template's id and version in main with the published catalogue. Each one missing is checked, then its files are uploaded, and catalogue.json is written last. Merging one template publishes that template alone. A publish that fails is retried by the next push, since the comparison always starts from what is online.
- A pull request that changes a template's files without changing its version fails. A published version is never replaced: the app keeps it in its cache under `<id>/<version>` and would never see the change.
- Each template keeps its history in a `CHANGELOG.md` in its folder, one entry per version, required by the pull request's check. There are no GitHub releases any more.
- A template whose folder leaves main leaves the catalogue at the next publish, so new apps no longer show it. Its files stay on R2 until they are deleted on purpose (below).

## Considered options

- **GitHub releases, as before.** Nothing to set up, but the 1000-file ceiling stays, each release publishes every template again, and the app depends on GitHub's address.
- **One GitHub release per template version** (`aspect@1.1.2`). No ceiling and no new service, but hundreds of releases in the list, and the app still depends on GitHub.
- **GitHub Pages.** It gives an address of Spaka's own, but a site is capped at about 1 GB, which one release almost reaches (v17: 482 MiB). GitHub's terms also leave it unclear whether a commercial product may use it.
- **Only the catalogue (or the catalogue and the pictures) on R2, the .zip files on GitHub.** A smaller move, but a file per template stays on GitHub, so the ceiling rises without going away.
- **A tag per template, or a publish started by hand from Actions.** Each puts the moment of publishing apart from the merge, at the cost of one more step each time (Matt chose the push to main).
- **Files laid out by release** (`v17/<id>.zip`). It is simpler to read, but every release copies every file again.

## Consequences

- The app reads `https://templates.spaka.app/catalogue.json` at its start, and the files from the same address. It still ships the catalogue and the pictures, taken when it is packaged, and keeps the last catalogue it read. `SPAKA_TEMPLATES_URL` still points development at another address.
- The catalogue lists every published version of each template, with the oldest app it needs (Q368). The app takes the newest one it can open. The `release` and `earlier` fields go, and with them Q380's carrying forward of earlier versions from one release to the next. No Spaka app has been published yet, so none reads the old format.
- Publishing deletes no old version, so the bucket grows: about 10 to 15 MB per template version today. R2 charges for storage, not for downloads.
- The CI of get-spaka/templates holds an R2 token that can write to the bucket, in a `publish` environment open to `main` alone, so that no pull request's workflow reads it. Matt creates the bucket, its domain and the token, and enters the token there.
- A bucket lock on `templates/`, with no end, makes R2 itself refuse to overwrite or delete a published version, even with that token. Deleting a version on purpose (a template withdrawn for good, an image whose licence turns out wrong) is still possible: once the version has left the catalogue, an account administrator removes or narrows the lock's rule, then deletes its files. An app that still holds an older catalogue naming them says the template could not be downloaded.
- Cloudflare's Bot Fight Mode stays off on spaka.app: on the Free plan nothing exempts the app's requests from it. WAF rules allow only GET and HEAD, no query string, and only `/catalogue.json` and `/templates/`, so that no request gets around the cache. The settings are in the plan's slice 0.
- Publishes run one at a time, so that two merges close together never write the catalogue over each other.
- The first publish uploads every version the v17 catalogue lists. Releases v16 and v17 stay on GitHub, and no new release is made after them.
- The submodule `apps/desktop/templates` still points development and the tests at a commit of the templates. Moving it stays a pull request of the app's, separate from publishing.
