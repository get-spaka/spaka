# Spaka v2: wave 5 of templates

Decided with Matt on 2026-11-23 (Q450-Q474, recorded in `docs/v2.0-decisions.md`, "Templates (build step 5)"). The vocabulary (wave, batch, brief, move, signature effect, movement level) is in `GLOSSARY.md`.

## Status (2026-11-25): complete, the nine templates published (batches 1 and 2 in v14, batch 3 in v15)

| Slice | Done | Commits |
|---|---|---|
| 0. The inventory of the 28 and the skill's rule | ✅ | (with the briefs) |
| 1. The trends, subject by subject | ✅ | (working notes, carried into each brief) |
| 2. The nine briefs, approved together | ✅ | e39696c |
| 3. Batch 1: Batten (theater), Covered (SaaS), Dogear (bookshop) | ✅ | templates ec350d9 (Dogear), d8e01b5 (Covered), 11a72bf (Batten); inventory and pointer acafa24 |
| 4. Batch 2: Heats (open source model), Strum (music school), Spindle (restaurant) | ✅ | templates 4456f36 (Heats), 93a3e5a (Strum), 0f95d76 (Spindle), 4632ec3 (Dogear's credits link); inventory and pointer de94d31; Strum's corrections: templates a7ab107, pointer c17a8a8 |
| 5. Batch 3: Ruled (course), Bolster (yoga), Overhead (coworking) | ✅ | templates 02fc4ef (Ruled), f003c5a (Overhead), d3f18b2 (Bolster); inventory and pointer c7e1d5f |
| 6. Releases v14 and v15, and pointer | ✅ | templates a7ab107, tag v14 (2026-11-25): 34 templates, batches 1 and 2, without waiting for batch 3 (Matt); then templates d3f18b2, tag v15 (2026-11-25): 37 templates, with batch 3 |

## Where we start from

The initial plan (Q230) aimed at 30 to 50 templates, in waves, "mostly original, animated designs". No subject is left waiting: the four waves made all the chosen subjects, including the four that wave 3 had kept for wave 4 (florist, winery, résumé, food truck). The v13 release has 28 templates: 16 business, 5 portfolio, 3 event, 2 blog, 1 launch, 1 app.

## What wave 5 does

**Nine templates, 37 in all (Q450, Q462).** Four outside the business category, to fill the thinnest ones (Q451, Q455, Q459), and five businesses that none of the 28 serves (Q456, Q460):

| Subject | Category | What sets it apart from the 28 |
|---|---|---|
| A SaaS product for non-technical teams (Q463) | app | a product already launched: features, integrations, per-seat pricing, trial, demo, customers. Pocket is a consumer mobile app, Beacon a waiting page |
| An open source project | app | a developer tool: installation, documentation, sponsors, contributors |
| A theater's season | event | a company or a small stage: the shows, the dates, the subscription. Marquee is a festival, Plinth an exhibition |
| A cohort course | launch | an online course opening its enrollment: curriculum, dates, instructor, sign-up |
| A music school (Q461) | business | instruments and levels, teachers, student recitals, instrument rental |
| An independent bookshop | business | staff picks, author events, order for pickup |
| A yoga or pilates studio | business | classes and schedule, teachers, class packs and memberships, retreats |
| A neighborhood restaurant | business | the menu, the daily specials, booking, takeout. Ember is an evening wine bar, Saucer a daytime café |
| A coworking space | business | desks and offices, plans, a tour to book, the community |

Set aside: a recipe blog, a travel blog, an author, an amateur sports club, a car repair shop, a vet or groomer, a language school (too close to the course), a dental practice (too close to Mend).

**No more "standard" or "original" (Q454).** These words only lived on in the briefs of waves 1 to 3, since Q396 removed `original` from the manifests, and wave 4 already no longer used them. Each brief sets its **movement level** according to the business's character, among the four of the web-design skill: still, gentle, expressive, orchestrated. Templates also have a fifth level, above orchestrated (Q467): **immersive**, where the whole page is a story that unfolds as it scrolls (sideways scrolling, transitions between pages, a WebGL scene over the whole page), the way Reel, Seam, Chalk and Pocket already move. The web-design skill's limit, "one orchestrated moment per page", does not apply to it. Each page stays readable on a phone and complete under reduced motion and in edit mode. The agent's websites keep the four levels. The wave has at least three levels, at least two templates expressive or beyond, and at least one immersive, to keep Q230's intent.

**What no template of the wave shares with another**: the subject, the fonts, the signature effect (rules of the previous waves) and now the hero's **move**, picked among the eleven of the web-design skill (Q453). The fonts and the moves are also compared with the 28: a font already shipped is not reused, and a move already taken is reused only if its composition stays different.

**Generated images (Q452).** Each brief says where a generated illustration, texture or mood scene serves its style better than a free photo, and asks for them there. That is `pnpm template:image generate`, paid for by the key in `.env`. Never the team, a real person, a logo or text. The template then requires app 0.2.0.

**How we build (Q457, Q458, Q464).** The nine briefs are written in this session and approved together. Then each template is built by a session of its own, in its worktree and on its `template/<id>` branch of get-spaka/templates, three at a time, in mixed batches. Each is reviewed here, then merged in turn into the templates' main. A single release, v14, at the end. The submodule pointer goes through a spaka-editor PR.

**The checks (Q465).** Those of waves 2 to 4: `template:check`, `template:shoot` and its review sheet, `e2e/templates-again.e2e.ts`. No adaptation by the real agent.

## Slices

### 0. The inventory of the 28 and the skill's rule

- `docs/template-briefs/inventory.md`, one line per template:
  - the name and the category;
  - the movement level, read in the brief and the code;
  - the hero's move;
  - the signature effect;
  - the fonts, from the `@font-face` rules;
  - the primary color and the hue that "belongs" to it (violet is Transfer's, grape purple Coteau's, indigo Cursus's…).
- The levels and moves of the 28 are assigned after the fact: I read them again in the briefs and the pages, and mark them as such.
- The making-templates skill:
  - the brief already gives its move, and since this plan was written its movement level and its signature effect;
  - it gains: before writing a brief, read the inventory; after a template is merged, add its line to it.
- **Done when** the inventory has its 28 lines, and the skill and the plans index are up to date.

### 1. The trends, subject by subject

- Step 1 of the skill, for the nine subjects: at least eight recent websites per subject (Awwwards, Siteinspire, Land-book, Godly, Lapa Ninja, One Page Love), and three to six trends each seen on at least two websites, with their addresses.
- Nine subagents in parallel, one per subject; their lists come back here. They are sources of inspiration, never a website's layout.
- **Done when** each subject has its list of trends.

### 2. The nine briefs, approved together

- One brief per template in `docs/template-briefs/<id>.md`, in the format of step 2 of the skill, plus:
  - the movement level and the move;
  - the signature effect;
  - the free and generated images;
  - the name, checked against commercial products and templates (Framer, Webflow, ThemeForest, BigCommerce… as for Transfer and Chalk).
- The fictional businesses are written in English, in American spelling, in different places.
- Checked on the nine together:
  - no shared subject, font, signature effect or move;
  - at least three movement levels, at least two templates expressive or beyond, and at least one immersive;
  - no font shipped by the 28;
  - no hue already taken;
  - the SaaS and the open source don't look alike.
- I present them to you together. Your corrections are written into them, and the approval is recorded in the decisions, as for wave 4.
- The briefs and the inventory go through a spaka-editor PR (box unticked), merged before the sessions: they start from main and find their brief there.
- **Done when** the nine briefs are approved and merged.

### 3 to 5. The three batches

| Batch | Templates |
|---|---|
| 1 | Batten (theater), Covered (SaaS), Dogear (bookshop) |
| 2 | Heats (open source model), Strum (music school), Spindle (restaurant) |
| 3 | Ruled (course), Bolster (yoga), Overhead (coworking) |

For each batch:
- Three sessions, started from here, one per template, each in its worktree starting from main, with a short brief:
  - the path of its approved brief;
  - steps 3 to 5 of the making-templates skill;
  - its `template/<id>` branch in the submodule, pushed to get-spaka/templates;
  - done when `template:check` finds nothing, `template:shoot` has made its pictures and its review sheet without flagging anything, and `templates-again` passes on this template.
- I review each template here: the review sheet, the pages in motion and under reduced motion, the `TEMPLATE.md` guide and the design notes, the credits and the generated images.
- What I find goes back to its session. Once the template is right, it is merged into the templates' main, in turn, and its line goes into the inventory.
- The next batch starts when all three are merged, which leaves room to correct the skill between two batches.
- **Done when** the batch's three templates are on the templates' main.

### 6. Release v14 and pointer

- `pnpm template:release` locally first, with v13's catalog, then the v14 tag and the templates repository's CI: 37 templates, Latest.
- The submodule pointer moves to this commit through a spaka-editor PR (box unticked), with the status table and the decisions up to date.
- **Done when** v14 is published and the pointer PR merged.

## What stays outside this plan

- Wave 6, from 0 to 13 more templates to reach 50. The subjects set aside above are its first candidates.
- Making templates in the app by makers (Q266), designed later.
