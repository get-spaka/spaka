# Spaka v2: build plan, better Lighthouse scores for every website (Q740-Q754)

## Status (2026-12-05): done

| Slice | Done | Commits |
|---|---|---|
| 0. The measurement: Lighthouse on each template, served as once published | first survey done (41 templates, Node export); `pnpm lighthouse:templates [dossier…] [--json] [--against] [--out]` redoes the measurement with the app's code | 2f8bf306 |
| 1. Fonts: fallbacks with the same metrics, and preloading | done: fontaine 1.0.3, fallbacks in `site.css`, names in the theme and the rules, latin files of the heading and body text preloaded | #124 |
| 2. The cache of `load` shared on Cloudflare | done: Cache API, keys made with the site's token | #121 |
| 3. Fewer requests that block rendering | done: the theme and the guard in the page | #119, hosting#13 |
| 4. Weight: minified CSS, long cache, htmx where it serves | done: htmx only with `hx-`, packages `immutable`, `site.css` minified by lightningcss | #119, #122, hosting#13 |
| 5. The site's scripts bundled with what they import, at export | done: `scripts` mode of the build host; Swash goes from 59 KB compressed (all of Motion) to 26 KB; an unresolved import keeps the old export | #125 |
| 6. The default icon | done: Spaka's `favicon.svg` and its link | #119 |
| 7. Image `sizes`, the top image (Q748), WebP at 75 (Q749) | skill and 65 blocks of the gallery done; the templates remain (slice 8) | #123 |
| 8. The templates' own defects | done: 42 templates in a patch version (top image, `sizes`, contrast, labels, shifts, Pail's blocks); dimmed texts: Pocket, Ember and Transfer in version A, Bolster and Decal kept | templates#22 |
| 9. The check: before and after, on all templates and on Swash online | platform then templates measured on the 42 (tables below); the measurement found three platform defects, fixed: bundle and `import.meta.resolve` (#125), minification with daisyUI (#122), heading italic preloaded (Q754, #124); Swash republished and measured online: 100 everywhere | #130, #133 |

### What the platform gained (slices 1 to 7, 2026-12-05)

The 41 templates of the first survey, same versions, Node export, `pnpm lighthouse:templates --against`; averages:

| | Performance | Accessibility | Best practices | SEO | CLS | LCP |
|---|---|---|---|---|---|---|
| Mobile, before | 84.5 | 98.3 | 96 | 99.8 | 0.050 | 5.0 s |
| Mobile, after | 88.8 | 98.4 | 100 | 99.8 | 0.012 | 3.9 s |
| Desktop, before | 94.7 | 97.9 | 96 | 99.8 | 0.039 | 1.2 s |
| Desktop, after | 97.8 | 98.1 | 100 | 99.8 | 0.003 | 0.9 s |

Templates above 0.1 CLS: 9 → 2 on mobile (Linen, Pocket), 6 → 0 on desktop. No console error, bundled scripts included. The local Node export does not compress: mobile LCP stays longer there than online.

### What the templates gained (slice 8, 2026-12-05)

The 42 templates, before (those of `main` on the new platform) and after their fixes; averages:

| | Performance | Accessibility | CLS | LCP |
|---|---|---|---|---|
| Mobile, before | 88.8 | 98.8 | 0.012 | 3.9 s |
| Mobile, after | 89.7 | 99.8 | 0.011 | 3.6 s |
| Desktop, before | 97.8 | 98.6 | 0.003 | 0.9 s |
| Desktop, after | 99.3 | 99.8 | 0.007 | 0.7 s |

Measured before the italic was preloaded (Q754), which takes Linen from 0.18 to 0 CLS on mobile. Best practices and SEO at 100 everywhere. Bolster and Decal stay at 96 in accessibility, their dimmed texts kept by choice.

### Swash online (slice 9, 2026-12-05)

Swash republished on `swash-surf.spaka.page` with the app built from `main` (847184b) and the template downloaded from `templates.spaka.app`, Swash 1.0.1. Lighthouse 13.6.0, three passes on each side, the median:

| | Performance | Accessibility | Best practices | SEO | LCP | CLS |
|---|---|---|---|---|---|---|
| Mobile, before | 98 | 96 | 96 | 100 | | |
| Mobile, after | 100 | 100 | 100 | 100 | 1.7 s | 0.014 |
| Desktop, before | 94 | 96 | 96 | 100 | | |
| Desktop, after | 100 | 100 | 100 | 100 | 0.4 s | 0.013 |

The first mobile pass gives 99 in performance. Published first with Swash 1.0.0 (the repository's submodule, which the app reads in development), the platform alone already gave 100 in performance and in best practices; accessibility stayed at 96 there, the small labels that 1.0.1 fixes. The only advice left: 22 KB of unused JavaScript in `scripts/ladder.js`.

## Context

On 2026-12-04, Swash is the first website published for real on `spaka.page`. Lighthouse gives it:

| | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| Mobile | 98 | 96 | 96 | 100 |
| Desktop | 94 | 96 | 96 | 100 |

Almost everything that costs points comes from the platform, and so from every website. Matt wants each improvement to count for every website and not only for one template (Q740).

What costs points on Swash:

- **The shift due to fonts** (CLS 0.154 on desktop, the biggest cost). Sofia Sans's three fonts arrive after the text and shift it.
- **The slow response.** The home page responds in 600 to 700 ms, against 200 ms for `/school`. Its weather goes through a `load` with `cache = "30m"`, but that cache lives in the memory of a single isolate of the Worker (`server.ts`, a `Map`): often empty, it lets the page call Open-Meteo again.
- **Three requests before the first render**: `theme.css` (722 bytes), the cookie guard (647 bytes) and `site.css`, about 100 to 150 ms on mobile.
- **The weight**:
  - `site.css` is not minified (4 KB too many);
  - htmx (15 KB) loads on every page, even without `hx-`;
  - Motion weighs 63 KB, of which 54 KB go unused, because packages are served whole;
  - versioned files (`/assets/packages/motion@14.9.0.js`) are revalidated at each visit.
- **`/favicon.ico` as a 404**: an error in the console of every website without an icon.
- **Images too large**: `sizes="100vw"` by default (`media.ts`), so that the top image, shown at half width, downloads at 960 px (35 to 60 KB too many).
- **Insufficient contrast** at the top of the home page, specific to the template.

## The decisions (Matt, 2026-12-04)

- **Q740.** We improve the platform for every website, and we measure on every template, before and after. Defects specific to a template are fixed in the templates' repository.
- **Q741.** A website's fonts have fallbacks with the same metrics. At export, each `@font-face` of the site gets an adjusted local font (`size-adjust`, `ascent-override`, `descent-override`, `line-gap-override`), placed right after it in each `font-family`, as fontaine or next/font do. The fonts at the top of the page are preloaded.
- **Q742.** On Cloudflare, the result of a `load` that has a `cache` is kept in the Cache API, shared by all the requests of one datacenter, on top of the isolate's memory. On Node, memory is enough, since there is only one process.
- **Q743.** `theme.css` is written into the page, and the cookie guard (Q738) is injected into the page by the dispatch Worker instead of being served at `/_spaka/cookie-guard.js`. We go back on Q738's separate file, which aimed at a `'self'` CSP that no Spaka website has.
- **Q744.** At export, `site.css` is minified. Files versioned by their name (`/assets/packages/<name>@<version>…`) are served `immutable` for a year, by a Workers assets `_headers` and by the Node host. htmx only loads on the pages that use it.
- **Q745.** At export only, Rolldown bundles each of the site's scripts with what it really imports. The preview keeps the import map and the whole packages, which make each change instant.
- **Q746.** A website without an icon gets Spaka's icon. Later, we will offer the maker to give their own.
- **Q747.** The web-design skill makes the agent write a real `sizes` for any image that does not take the full width, and the templates are fixed likewise. `sizes="100vw"` stays the default for an image without `sizes`.
- **Q748** (2026-12-05). The top image, the page's largest paint, is marked by whoever writes the page: the web-design skill has `fetchpriority="high"` set and never `loading="lazy"`, and the templates are fixed likewise. No rule in the builder, which does not see the rendered page.
- **Q749** (2026-12-05). The builder's WebP copies go from quality 80 to 75.
- **Q754** (2026-12-05). A page whose first heading (`h1`) contains a word in italics (`<em>`, `<i>`) also preloads the latin italic of the headings' font: arriving late, it reflowed Linen's heading (CLS 0.18 on a phone). Measured fallbacks for the italic were tried and made things worse (Codicil from 0.016 to 0.168).

## Slice 0. The measurement

- A script, `pnpm lighthouse:templates`, runs Lighthouse (a fixed version) on the home page of each template, served as once published, on mobile and desktop. It writes a table of the scores, CLS and LCP included, and the audits that fail.
- The first survey gives each template's starting line and the list of the templates' own defects (slice 8).

## Slice 1. Fonts

- `packages/builder`: after compiling `site.css`, read the `@font-face` rules, measure each font file and write the fallback `@font-face` rules. The fontaine package does this transformation; it remains to check that it holds up on variable fonts and without network.
- Preload, in the export's head, the normal latin file of each family used by the theme's variables for headings and body text.
- Tests on Swash: CLS measured before and after.

## Slice 2. The cache of `load` on Cloudflare

- `packages/runtime`: on the Worker host, `caches.default` with a key made of the site, the module and the arguments, and a duration taken from `cache`. The isolate's memory stays first.
- Tests: a fake Cache API, and an e2e that checks that a second isolate reads the cache.

## Slice 3. Fewer blocking requests

- `exportHead` writes the theme in a `<style>` instead of a link to `/theme.css`.
- get-spaka/hosting: the dispatch Worker injects the guard in a `<script>` instead of `<script src>`. `/_spaka/cookie-guard.js` stays served for a while for pages already in cache.

## Slice 4. The weight

- `site.css` minified at export (Tailwind's option).
- A `_headers` in `public/` for Cloudflare and the same rule in the Node host: `/assets/packages/*` as `public, max-age=31536000, immutable`.
- htmx only on a page that has an `hx-` attribute or a form tied to a server module or to a datasource.

## Slice 5. Scripts bundled at export

- `packages/builder`: Rolldown, already there for the server modules, bundles `scripts/*.js` with their imports and splits them into shared chunks. No more import map in the export.
- The e2e check that the exported site moves like the preview (Swash, Ember and a template that uses Lenis or OGL).

## Slice 6. The default icon

- At export, a website without an icon gets Spaka's icon (`favicon.ico` and a `<link rel="icon">`), taken from the app's resources.
- To do later, outside this plan: offer the maker to give their icon.

## Slice 7. Image `sizes`

- The web-design skill: an image in a column or in a card gets a `sizes` that states its real width.
- The templates fixed in get-spaka/templates, from the survey.

## Slice 8. The templates' own defects

The survey of 2026-12-04 (41 templates): the top image without `fetchpriority` on 25, small low-contrast texts on 16, an `aria-label` that replaces the visible text on 8 (mostly the header's home link), star ratings without `role="img"` (Earshot, Pocket), a `tablist` without `tab` (Covered), images without dimensions (Folio, Heats, Plinth, Spindle), Batten's heading order, Bolster's "Start" link, a field without a label at Earshot. Overhead, Reel and Shim have nothing of their own.


- From slice 0's survey (contrast, labels, heading order…), in get-spaka/templates, one patch version per template.

## Slice 9. The check

- The survey redone on all templates, compared with slice 0's.
- Swash republished, and Lighthouse on `swash-surf.spaka.page`.
