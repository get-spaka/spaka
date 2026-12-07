# Spaka v2: build plan for the public site spaka.app (Q593-Q605)

## Status (2026-12-02): slices 1 to 9 built, the go-live ready, not yet online

Matt asked for all the slices at once, with his review afterwards (2026-12-02): the visual proposals of slices 3 and 5 were not made, the recommended version was built. The go-live waits for slice 0.

| Slice | Done | Commits |
|---|---|---|
| 0. Matt's prerequisites: deployment, DNS, audience measurement, publisher | Done (2026-12-02): the publisher (Q612) and Web Analytics. The deployment secrets wait for the go-live, which Matt will do after his local review | |
| 1. The skeleton: `apps/site`, Astro, two languages, the Spotlight layout, the deployment | Done (2026-12-02); online once slice 0's secrets are set | #47 |
| 2. The home page: the Spotlight first screen and its sections | Done (2026-12-02), to iterate on with Matt | #48 (da1367d, c8fb7f6, 255648e) |
| 3. The download: the page, the buttons that recognize the system, GitHub Releases | Done (2026-12-02), without visual proposals | #49 (c720f8a) |
| 4. The captures of the real app, taken by a script | Done (2026-12-02) | #50 (2b8d23a) |
| 5. The template gallery | Done (2026-12-02), without visual proposals | #51 (a34f528) |
| 6. The help: Starlight, ten guides | Done (2026-12-02) | #52 (1fa1be3) |
| 7. The blog and the changelog | Done (2026-12-02); the posts wait for Matt's review and signature | #53 (33c0e28) |
| 8. French everywhere | Done (2026-12-02); new French terms wait for Matt's approval | #54 (9e6ae49) |
| 9. Privacy, legal notice, search listing, go-live | Done (2026-12-02); the go-live is ready and waits for Matt's review | #55 (edb4547) |
| Check | Done (2026-12-02): every page in Chromium, the links, the Download button | #56 (16306c6) |
| What was left of slices 2, 5 and 9: the AIs' logos, the budget and Lighthouse, the movement level, the go-live prepared | Done (2026-12-02) | #58 (76c5ade, 72cebdc, e19f2d4) |
| Matt's first review: the buttons' sheen that stayed visible at the end of its pass, the beam that follows the mouse (Q613), the page in the app's window revealed at the same time as its border | Done (2026-12-02) | #58 (40a08a5, 87f23ec, 8401ac9, d14f62e) |
| Matt's second review: the help and the blog in the site's look, dark by default with a button to switch to light (Q615) | Done (2026-12-02) | #58 (deb678b) |
| Matt's third review: the lit headings whole (the "g" of "Blog"), the help's header drawn like the site's, in the same place on every page (Q615) | Done (2026-12-02) | #58 (fdd921b) |
| Matt's fourth review: on a template's page, the phone preview to the right of the details, the computer preview below (Q616) | Done (2026-12-02) | #58 (4b08995) |
| Matt's fifth review: GitHub and the languages as gray icons, the globe opening the language menu (Q617); no more line under the home's "Coming soon" buttons (Q618) | Done (2026-12-03) | #58 (0aa4cbc) |
| Spaka's voice (`VOICE.md`) and two skills for writing, the blog (`writing-blog-posts`) and the help (`writing-help`), each tried on a real text (Q619-Q621) | Done (2026-12-03) | wk/writing-skills (b1393b6) |
| The blog and the help in Spaka's voice: the help gone over against the app, the notes of 0.2.0 and the download page brought to 38 templates and to the Windows sandbox (ADR 0019), the three launch posts rewritten with "we", short and on the maker's side; `VOICE.md` and the skills keep Spaka's insides and the organization of the work out of the text | Done (2026-12-03), posts to be signed by Matt; each post tells a story (Matt's review); the site, the help, the posts and the notes of 0.2.0 say "website or app" (Q622) | wk/site-voice (26d3622, 8c24c7c, 586b754, 4095d21, cdd9bbb, 87a127d, f06e51d, ffaa1a8, 2d52594, 8d4439f, be93452, f07ed5c, d5dc475, 3c5053e) |

## Context

Q373 wanted the public site last, after 0.2.0, and the downloads on the GitHub Releases page. But the app's "About" window already points to `https://spaka.app`, the request to the Public Suffix List waits for a public site, and 0.2.0 waits for Matt's signing secrets anyway. On 2026-12-02, Matt decided to make the site now (Q593): a modern software site that shows Spaka in motion, with light, and that gets people to download the app.

The art direction took three rounds, in the artifact "Spaka Site Directions" (https://claude.ai/artifact/F9kJNr4MMR51yWThsTuvJv):
- **round 1**: four editorial directions;
- **round 2**: eight concepts;
- **round 3**: three variants of a real software site.

The first two rounds were set aside: they did not look like a software site. Matt gave T3 Code (https://t3.codes) as an example, and asked to do better for the captures, with animations, light and effects. He chose **A · Spotlight** (Q605).

Decisions, in `docs/v2.0-decisions.md` (section "The public site"):
- **Q593**: before 0.2.0, online as soon as it is ready. The buttons lead to the GitHub repository as long as no version is published.
- **Q594**: the pages. Home, download, gallery, help, blog, changelog, privacy and legal notice.
- **Q595**: Astro, in `apps/site` of this repository, served at `spaka.app`. `www` leads there.
- **Q596**: English at `/`, French at `/fr/`, a « Voir en français » banner, never a forced redirect. The French uses « vous », and its words go to the glossary.
- **Q597**: the promise. "Your computer. Your favorite model. Free and open source."
- **Q598**: the interface rebuilt in code for the first screen, real captures and videos for the rest.
- **Q599**: Spaka's hosting shown as a feature, without prices, without collecting e-mails.
- **Q600**: the violet keeps its place, with the provisional S and a wordmark.
- **Q601**: ten task-based guides with Starlight, at `/docs`. The help and the blog follow the device's light or dark mode; since Q615, they are dark by default and light at the visitor's choice.
- **Q602**: the blog. Announcements and in-depth posts, three at launch, and a separate changelog.
- **Q603**: one page per template, and "Download Spaka to use it".
- **Q604**: Cloudflare Web Analytics.
- **Q605**: Spotlight.

## What does not change

- The app does not change, with one exception: the "About" window that already points to `https://spaka.app` (`apps/desktop/src/shared/open-source.ts`). The gallery does not open the app (no `spaka://` link, Q603).
- The files are still downloaded from GitHub Releases; the site does not host them. Publishing a version stays as in `docs/releasing.md`.
- The README keeps its link to the releases page; it will also point to the site.
- The hosting of makers' websites (get-spaka/hosting, `*.spaka.app`) is not touched. The public site is served by its own Worker. See slice 0 for the DNS: the dispatch Worker's `*.spaka.app/*` route also catches `www`.

## Working next to another session

Another session is working on other parts of Spaka. The site lives in its own folder, `apps/site`, and touches neither `apps/desktop` nor `packages/`, with two exceptions:
- **slice 4** adds a captures script in `e2e/`;
- **`pnpm-lock.yaml`** changes with Astro's dependencies. To avoid conflicts, slice 1 adds all the site's dependencies at once, on a branch up to date with `main`, and it is merged quickly.

The Linux CI checks the site (Biome, `astro check`, its tests). The app's e2e tests do not run for a change to `apps/site` (`e2e/changed.ts` ignores it, checked in slice 1).

## Slice 0. Matt's prerequisites

- A Cloudflare API token limited to deploying the site's Worker, on Spaka's account, as a repository secret (`CLOUDFLARE_SITE_TOKEN`), with the account's id as a secret beside it (`CLOUDFLARE_ACCOUNT_ID`, never written in the repository).
- The main domain `spaka.app` as the site Worker's custom domain, on the day of the go-live (slice 9). For `www.spaka.app`, a redirect rule (Single Redirect) to `spaka.app`: the dispatch Worker's generic `*.spaka.app/*` route wins over a custom domain, as we saw for `api.spaka.app`, but redirect rules come before Workers. A `www.spaka.app/*` route to the site's Worker would serve the same pages at two addresses, without redirecting: the Worker has only static files. To be checked when the day comes.
- A Cloudflare Web Analytics site for `spaka.app`: **created by Matt** (2026-12-02), with automatic setup. Cloudflare adds its script itself to the pages served at `spaka.app`; the site carries none (Q604).
- Who publishes the site, for the legal notice: **settled by Q612** (2026-12-02). A private individual, on a non-professional basis, identified to the host (LCEN art. 6); contact `hello@spaka.app`. This address still has to be forwarded to Matt's mailbox (Cloudflare's Email Routing).
- The day the site is online: the request to the Public Suffix List, set aside until then (see publish-on-spaka, slice 0).
- The go-live itself: the repository variable `SPAKA_SITE_DOMAIN=spaka.app`. The workflow then also deploys to the domain (`wrangler deploy --domain`), and `checks/online.check.ts` refuses as long as the legal notice has « à compléter » in it. A DNS record already set on `spaka.app` keeps Wrangler from attaching the Worker to it: remove it first.

## Slice 1. The skeleton

- `apps/site`, package `@spaka/site`: Astro (static output), TypeScript, Tailwind. On the home page, islands without a framework (Astro, Motion for the sequences, CSS `animation-timeline` for the scroll). Lenis only if the scrolling calls for it. Never GSAP.
- Astro's i18n: `en` at the root, `fr` under `/fr/`. The texts are in files per language, and a test checks that both languages have the same keys. The « Voir en français » banner is decided in the browser, from `navigator.languages`. The choice to close it is kept in `localStorage`, in a try/catch.
- Spotlight's values as CSS variables:
  - black `#050507`, text `#F4F3F8`, gray `#A6A4B3`;
  - action violet `#6E6CC0`, with its gradient `#8A87F0` to `#6E6CC0`;
  - light `#A9A6FF` and `#C7C5FF`, "Online" green `#4ADE80`;
  - Inter (variable) and Geist Mono, copied into the site, without a font service.
- The header (logo, Templates, Help, Blog, Changelog, language, GitHub, Download) and the footer.
- The deployment: a Worker with static files (`wrangler.jsonc` in `apps/site`), deployed by a workflow on every push to `main` that touches `apps/site`, every day (the template catalogue and the latest version), and on every published version (`release: published`). Pull requests have a preview address (`*.workers.dev`).
- Done when an empty page in Spotlight's colors is online at a preview address, in two languages.

**Done (2026-12-02).** As built:
- The site's dependencies are all there, those of the following slices included (Starlight, Motion, `@astrojs/sitemap`, `@astrojs/rss`), with Inter and Geist Mono through Fontsource: the fonts are copied into the site at build time. `@astrojs/check` does not accept TypeScript 7 yet: the site has its own TypeScript 6, for `astro check` only. The lockfile also changes for Vitest, resolved with Vite 8.4.1 instead of 8.3.7 (Astro asks for Vite 8.4).
- The words are in `src/i18n/en.ts` and `fr.ts`. The type of `fr` requires the same keys, and `i18n.test.ts` checks it too, along with a page's path in the other language and the language the browser prefers. The banner works both ways: it offers the page in French to a browser that prefers French, and in English the other way round.
- Spotlight's values are Tailwind colors (`night`, `snow`, `mist`, `dusk`, `violet`, `glow`…) in `src/styles/global.css`. The board's beam pointed upward, off the page: it now points down.
- The Worker (`wrangler.jsonc`) serves `dist/`: `/fr/inconnu` gets the French 404, moved by the build to `fr/404.html`, where the Worker looks for it. The compatibility date follows Wrangler's `workerd` (2026-11-15).
- `.github/workflows/site.yml` builds the site. It puts it online at its `workers.dev` address (push to `main`, every day, on every published version) and gives each pull request its preview address (`wrangler versions upload --preview-alias pr-<n>`). Without the secrets, it builds and says so in the run's summary.
- Biome reads only the header of `.astro` files: its rules on unused imports and variables are turned off there (`biome.json`).
- `e2e/changed.ts` already ignored `apps/site`; `changed.e2e.ts` checks it.

## Slice 2. The home page

First the complete page of board A, adjusted, at the preview address. Matt looks at it, and we iterate section by section.

- **The first screen.**
  - The fading grid, the violet beam and the AIs' tiles, with their official logos and respecting their brand guidelines.
  - The heading (Q597), the Download button that recognizes the system (slice 3), and "View the code".
  - Spaka's window rebuilt in HTML from the real app, in the dark appearance, with its border of light. The agent writes, a line of light sweeps the preview while the page appears, then the button changes to Publishing… then Online.
  - The Publish popover and a question from the agent, raised. On scroll, the window straightens up.
- **The sections**, in the order of Q605:
  - your computer: the folder of files, the macOS sandbox, nothing online before publishing;
  - your AI: the five ways to connect, with a halo that follows the pointer;
  - editing by hand: the glowing selection, the editing bar, the comments;
  - the templates: two scrolling strips;
  - publish: the dialog with the `<name>.spaka.app` address and the other hosts;
  - open source: a terminal and MIT;
  - the final call.
- **Reduce motion**: under `prefers-reduced-motion: reduce`, the page is complete and still. The window shows its final state.
- **The budget**: the first screen displayed in under 1.5 s on simulated 4G, no scrolling that stutters, Lighthouse above 90 everywhere. A Playwright test takes the page in light, in dark and at a phone's width.

## Slice 3. The download

- At build time, the site reads the latest published version of get-spaka/spaka through GitHub's API: version, date, files and sizes. If it finds none, the button says "Coming soon" and leads to the repository (Q593).
- The button recognizes the system (`navigator.userAgentData`, then the user agent):
  - **Mac with Apple silicon**: the `.dmg`;
  - **Intel Mac**: it says honestly that Spaka does not run there yet;
  - **Windows**: the beta installer;
  - **Linux**: "not yet".
- The `/download` page:
  - the version in large type, with its date and the link to its notes;
  - one card per system with its requirements: macOS 13 or later, Apple silicon; Windows x64 in beta;
  - the Windows notes: the SmartScreen warning, then Git for Windows;
  - what you need to have: a Claude, ChatGPT or Gemini account, or an API key;
  - the three steps: download, drag into Applications, connect your AI.
- Visual proposals of the page before building it (AGENTS.md).

## Slice 4. The captures of the real app

- An e2e script, modeled on `e2e/screens-sheet.e2e.ts`, launches the packaged app in the background (`SPAKA_BACKGROUND=1`, never a window or the focus) with the replayed agent. It takes, in the dark appearance:
  - the views the sections show: editing by hand, the comments, the theme, the Publish dialog, the block gallery, the Content tab;
  - short videos, recorded frame by frame and encoded in WebM and MP4;
  - for the help, the same views in light.
- The captures go into `apps/site/src/assets/app/`. They are retaken at each version, and a PR shows what changed.
- The script keeps its temporary files with `os.tmpdir()` (Q563) and stops the app at the end.

## Slice 5. The template gallery

- At build time, the catalogue from `https://templates.spaka.app/catalogue.json` (format 2): each template's latest version, its pictures (cover, pages), its category, its movement level, its fonts, its description.
- `/templates`: the grid, filtered by category like the app's start screen.
- `/templates/<id>`: the pages in large, what the template can do, then "Download Spaka to use it".
- Visual proposals before building.

## Slice 6. The help

- Starlight at `/docs`, matched to Spotlight: in dark, Spotlight's colors; in light, the same in light. It follows the device and has a button to switch (Q601). Replaced by Q615: dark by default, the site's header and a moon to switch to light.
- The ten guides, in English, written from the decisions and checked in the app:
  - installing Spaka;
  - connecting your AI;
  - starting from a template;
  - describing a website from scratch;
  - editing by hand and commenting;
  - content and forms;
  - the theme;
  - publishing;
  - Windows and security;
  - frequently asked questions.
- Slice 4's captures in light and in dark.

## Slice 7. The blog and the changelog

- `/blog`: an Astro content collection, with an RSS feed. The three launch posts (Q602) are drafted by the agent from the decisions, then reviewed and signed by Matt.
- `/changelog`: the `docs/releases/*.md` files, from newest to oldest.

## Slice 8. French everywhere

- All the pages and the guides in French, with the words of `GLOSSARY.md` ("In French"). The terms that are missing are added along the way, with Matt's approval.
- The heading: « Votre ordinateur. Votre IA préférée. Gratuit et open source. »

## Slice 9. Privacy, legal notice, search listing, go-live

- `/privacy` says what the site measures (Cloudflare Web Analytics, without cookies) and what the app measures (Aptabase, its statistics). `/legal` gives the legal notice, with the details from slice 0.
- The search listing:
  - the sitemap, `robots.txt`;
  - the `hreflang` tags between the two languages;
  - one sharing image per page, made at build time;
  - the `SoftwareApplication` structured data.
- The go-live at `spaka.app` and `www`, as soon as the site is ready (Q593). Matt then makes the request to the Public Suffix List.

## As built, slices 2 to 9

- **Slice 2.** The home page is in `src/components/Home.astro` and `src/components/home/`, its animations in `src/styles/home.css`, in CSS only: Motion was not used and leaves the dependencies. The window replays in 12 s the conversation of a real website (Halina's, from Spindle): the agent reads and writes, a line sweeps the preview, the button changes to Publishing… then Online. The border of light turns around it (`@property`), it straightens up on scroll (`animation-timeline: view()`) and folds up on a narrow screen (container queries). The AIs' tiles and the "your AI" section carry the services' marks (`src/assets/ai/`, taken from LobeHub's icons, MIT; Simple Icons does not have OpenAI's). ChatGPT and OpenAI share OpenAI's mark.
  - **The budget**, measured by `checks/budget.check.ts` on simulated slow 4G (150 ms, 1.6 Mbit/s), at 1440 and 390 px. Before: the home page displayed its heading at 1.8 s, the gallery downloaded 4.7 MB. After: the home page at 1.0 s for 295 KB, the gallery at 1.1 s for 347 KB, no landing page beyond 1.1 s. What changed:
    - the heading rises from 1% opacity, so that the browser counts it as displayed as soon as it starts rising;
    - the videos' images arrive when their section comes near;
    - the templates' covers are cut to their displayed sizes at build time, and the hover image is loaded only on hover;
    - a fallback font sized like Inter, with no shift when Inter arrives;
    - the secondary gray changes to `#807e8f` (`#6b6979` in light), for a contrast of 4.5.
    Lighthouse gives 96 to 100 in its four categories, on ten landing pages. Preloading Inter was tried and set aside: the font took the styles' bandwidth, and the first display came later.
- **Slice 3.** `src/lib/release.ts` reads the latest version at build time; in CI, an error from GitHub makes the build fail, so that the site online keeps its buttons. `SPAKA_SITE_RELEASE` names a file to read instead, for the checks. `src/lib/platform.ts` recognizes the system, with the architecture from Chromium's client hints.
- **Slice 4.** `e2e/site-captures.e2e.ts` (`SPAKA_SITE_CAPTURES=1`) takes eight views of the packaged app, in light and in dark, at 2880 × 1800, and two videos, the agent building and an edit by hand, in WebM and MP4.
- **Slice 5.** The catalogue at `templates.spaka.app` carries only the cover: the pages' pictures come from the templates' submodule, all the pages on a computer and the home page on a phone. The catalogue's descriptions are in English, marked as such on the French pages. The movement level (Q603) and the fonts come from the table in `docs/template-briefs/inventory.md`: the font names taken from the licence files came out wrong ("Leaguegothic").
- **Slice 6.** Starlight at `/docs`, its colors taken from Spotlight, its search by Pagefind. Ten guides and their index; slice 4's captures follow the page's theme (`AppPicture`).
- **Slice 7.** The posts in `src/content/blog/<language>/`, one RSS feed per language; a post not yet translated appears in the other language, with a note. The changelog reads `docs/releases/`.
- **Slice 8.** The guides and the posts in French. The app's labels stay in English, as the app shows them. The tool is « un outil de création de sites »: « créateur » is the word for maker.
- **Slice 9.**
  - `/privacy` and `/legal` in `src/content/legal/`. The legal notice names the host and a contact, the publisher being a private individual on a non-professional basis (Q612).
  - One sharing image per page, the help included, drawn at build time by satori with Inter then turned into JPEG by sharp (`src/pages/og/[card].jpg.ts`); a template's shows its home page.
  - `robots.txt`, `SoftwareApplication` on the home page and the download page. The sitemap comes from Starlight (`sitemap-index.xml`, with the `hreflang`).
  - Visits are counted by Web Analytics' automatic setup: no script or token in the site.
  - The go-live at `spaka.app` is ready: it waits for the `SPAKA_SITE_DOMAIN` variable (slice 0), and `checks/online.check.ts` holds it back as long as the legal notice is not complete. `www` remains a redirect rule to set in Cloudflare, then comes the request to the Public Suffix List.
- **Check.** `apps/site/checks/` (`pnpm --filter @spaka/site check`), run by the site's workflow after its build and before deploying:
  - every address of every page, anchors and sitemap included;
  - every page at 1280 and 390 px, and, for the reading pages, dark on a device in light then light once the light theme is chosen (Q615);
  - the Download button with and without a published version, on an Apple silicon Mac, an Intel Mac, Windows and Linux;
  - the budget on slow 4G and Lighthouse at 90 at least (`budget.check.ts`);
  - what the go-live at `spaka.app` requires (`online.check.ts`, only once `SPAKA_SITE_DOMAIN` is set).

## Check

- `pnpm --filter @spaka/site build` and `astro check` pass in the Linux CI.
- A Playwright test goes through every page in both languages, in light and in dark where it applies, at a phone's and a desktop's width, and checks that no link breaks.
- The Download button is tried with and without a published version (a fake GitHub in the test).
