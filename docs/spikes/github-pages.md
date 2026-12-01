# Spike 5: GitHub Pages through the Spaka Publish GitHub App

Ran on 2026-12-01: step 1 of slice 9 of the [publish-on-spaka plan](../plans/publish-on-spaka.md). The question: can a GitHub App user token, obtained by the device flow with no secret in the app, create a public repository, write a website into it, turn Pages on and say when the website is online (Q587)?

The app: `spaka-publish` (Client ID `Iv23li1hPXUxVGfByEho`), registered by Matt under get-spaka with these repository permissions:
- Administration, write;
- Contents, write;
- Pages, write;
- Metadata, read.

It has the device flow on and expiring tokens. It has no client secret and no private key. The spike ran on Matt's account, `mattallty`, from a throwaway Node script whose code is gone.

## What we learned

- **The device flow works with the Client ID alone.** The code comes back with a 900 s expiry and a 5 s interval. Once Matt entered it on github.com/login/device, the token came back:
  - it lasts 8 hours (`expires_in` 28800);
  - its refresh token lasts 6 months (15724800 s);
  - its scope is empty, as with any GitHub App.
- **The refresh works without a secret too.** `grant_type=refresh_token` with the Client ID gives a new token for 8 hours and a new refresh token. The old one is then spent, so Spaka must keep the new one each time.
- **The device flow's consent alone reaches nothing.** With the app installed nowhere (`GET /user/installations`: 0), `POST /user/repos` answers 403, "Resource not accessible by integration", although the app holds Administration write. A GitHub App user token only acts where the app is installed. **The maker has to install the app on their account**, on github.com/apps/spaka-publish/installations/new, in addition to entering the code.
- **An installation on selected repositories is enough, and the app's own repositories join it.** Matt installed the app on one placeholder repository only. Then:
  - `POST /user/repos` created `mattallty/spaka-pages-spike` (201);
  - the installation's repositories became that placeholder plus `spaka-pages-spike`;
  - the token reaches nothing else of the maker's.

  GitHub asks for at least one repository when installing on selected repositories. A maker who has none has to choose "All repositories", which on an empty account covers only what Spaka will create.
- **Writing through the Git API works as planned**: the blobs (`index.html`, `style.css`, `.nojekyll`), a tree on the initial commit's tree, a commit, then `PATCH` of `refs/heads/main`. The ref's update would also ask for Workflows write if a file under `.github/workflows` changed, which Spaka never writes.
- **Turning Pages on.** `POST /repos/{o}/{r}/pages` with `{source: {branch: "main", path: "/"}}` answers 201 with the address `https://mattallty.github.io/spaka-pages-spike/` and `build_type: legacy`. GitHub accepts it with Pages write *and* Administration write.
- **The build is quick, and its status is readable.** `GET /pages/builds/latest` went from `building` to `built`, with the published commit's SHA, in 33 s the first time and 27 s for an update. The page answered 200 with the new content right after. The website's style sheet was referenced under the base path `/spaka-pages-spike/`, as Q586 plans.
- **Request costs**: a first publication of three files took 17 requests, and an update 12. They are far below the limits: 5000 per hour, and 80 writes per minute.

## What it changes in the plan

- The GitHub Pages screen's connection (Q588, version A) gains a step. After the code, if the maker has no installation of the app (`GET /user/installations`), Spaka opens the app's installation page and waits for it, by reading the installations again.
- That step's wording and look are for Matt to decide, from visual proposals, before the screens are built (step 5).
- The rest of steps 3 and 4 hold as written:
  - the token and its refresh token go in the Vault, the refresh token replaced at each renewal;
  - `checkName`, the blobs, tree, commit and ref, Pages turned on once, then the build read until it is `built` on the published commit.

## Left on Matt's account

The spike left two repositories, which only Matt can decide to delete:
- `mattallty/spaka-pages-spike`, public, with the published page;
- `mattallty/spaka-install-test`, private, the placeholder of the installation.

It also left the Spaka Publish installation on that account.
