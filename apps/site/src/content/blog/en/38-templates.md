---
title: How we made 38 templates
description: Spaka ships with 38 templates, made in five waves. How each one was briefed, approved, built, checked, photographed and published on its own, and what the checks caught.
date: 2026-12-02
author: Matt
---

A template in Spaka is a complete website with its own design. You tell the agent about your business; it rewrites the texts, replaces the images and keeps the pages you want, while the design stays. So the design is the product: it has to look like a studio made it this year, and stay editable by someone who doesn't code.

There are 38 today: 22 for businesses, 5 portfolios, 4 events, 3 apps, 2 blogs and 2 launch pages.

## Waves, and a brief before anything else

The goal I set at the start was 30 to 50 templates, made in waves, and above all inventive and animated.

A wave is a set of templates briefed and approved together, then built. There were five: eight templates in each of the first three, four in the fourth, nine in the fifth. The 38th, Swash, came on its own, with the work on server code.

Within a wave, no two templates share a subject, a font or a signature effect, and since the fifth wave, no two share a move. The signature effect is the movement that belongs to one template alone: Chalk's route drawn hold to hold down a climbing gym's pages, or Kindly's envelope opening on a wedding invitation. The move is the one strong composition you remember from the first screen: giant type, a full-bleed photo, a split screen, an index. Fonts aren't shared across waves either: the 38 templates use 96 open fonts, none of them in two templates.

Every template starts as a brief, one page that I approve before anything is built: the fictional business the texts are written for, the trends it draws on, its move, type and palette, its movement level, its pages and their sections, and what really varies between businesses, such as how guests book a table: online, by phone, or walk-ins only.

To write it, the agent first studies at least eight current sites in that category, and keeps only the trends seen on at least two. They are inspiration, never a source: a template that someone could set beside its source and recognize would be a copy.

Each finished template gets a row in an inventory, which every new brief reads first. Before the fifth wave, that inventory showed me what I hadn't seen one template at a time: fifteen first screens framed the same way, headline on the left, picture on the right. It also found five moves no template had used, and not one still template. The fifth wave was planned against that list.

## The movement level

The first waves were split into "standard" and "original" templates. The label told a maker nothing useful, so it went. Each brief now sets a movement level by the business's character: still, gentle, expressive or orchestrated, the four levels the agent also uses for websites it builds without a template. Templates have a fifth of their own, immersive, where the whole page is a story told as you scroll: a sideways scroll, transitions between pages, a WebGL scene.

A law firm's site barely moves; a theater's season can fly each production in from above the stage. Across the 38: 1 still, 15 gentle, 8 expressive, 8 orchestrated, 6 immersive. Whatever the level, every page reads on a phone and is complete with reduced motion, and in edit mode, where no script runs.

Movement uses CSS and open-source libraries. GSAP is left out: its license excludes tools that compete with Webflow, which a website builder does.

## Building

The templates were built with a coding agent, in Spaka's repository, following a skill written for that job: study the trends, write the brief, build, add the images, check, photograph. Each template had an agent of its own, in its own git worktree and branch, usually three at a time. I reviewed each one, and merged them one by one.

A template is an ordinary Spaka website plus a manifest. Its sections often start from the gallery's blocks, restyled to the brief. Its colors, fonts and corner radius come from the theme, so the Theme tab still restyles the whole site.

Each template also carries two documents for the agent. The template guide says how to adapt it, page by page, with the choices to ask you when your message leaves them open. The design notes stay with your website afterwards: the type, the colors, and how to turn each effect on for a new section.

The images are real. Of the 834 image files in the templates, 557 come from Wikimedia Commons and 186 from Openverse, under CC0, public domain, CC BY or CC BY-SA, each with its credits beside it. Transfer's tattoo flash was drawn for it. In the fifth wave, a brief could ask for a generated image where it served the style better than a photo: there are 48, in eight templates, and none shows a team, a real person, a logo or text. One restaurant's dishes were generated on a flat magenta ground, then cut out by a script, so they could stand in front of its name.

## Checks and photographs

Each template passes a format check, which includes every image's license (nothing non-commercial, nothing that forbids changes) and its packages, checked online against npm's registry, OSV and deps.dev.

Then it's photographed. The shoot command runs the app in the background, with no window and without taking the focus, and photographs every page, moving, for Spaka's start screen. It also renders each page again, twice, at desktop and phone width, as the preview does after an edit, and fails if anything visible ends up hidden. That check comes from a real bug: early on, after an edit, reveal animations left their text invisible in six of the first eight templates.

When the agent looks at a page it built, Spaka measures what's wrong on the screen: overflow, text cut off, elements still hidden, images that didn't load, dead links. I ran those measures over every page of the first eight templates, at three screen sizes, top to bottom: 858 looks. They found three real faults: Folio's index rows and Marquee's stages were wider than a tablet, and Beacon's tilted window wider than a phone.

The first templates were also adapted by the real agent: Reel for a ceramics studio in Lisbon, Corner for a cheese shop in Toulouse, in French, two to three minutes each. A later trial changed how adaptation works: adapting Ember in a single turn, Claude took 550 seconds before you saw anything. Now a template is adapted one page type at a time, home first, and you look at each before the next.

## Published one by one

Templates first shipped as GitHub releases, every template in every release. A release holds at most 1,000 files and each template takes three, so the catalogue would have stopped at about 333 templates, and every release sent every template again, changed or not.

Now each template is published on its own, to `templates.spaka.app`. Each version gets a folder written once: a lock on the storage refuses to overwrite or delete it, even to the publishing job. When a template is merged, the job sends the versions the online catalogue lacks, then the catalogue last, so it never names a missing file. A pull request that changes a template without raising its version fails: a published version never changes.

Each template keeps a `CHANGELOG.md`, one entry per version, each line typed like a conventional commit (`feat`, `fix`, `style`…). The app ships the catalogue and the pictures, and downloads a template only when you view it large or choose it, checked against the catalogue's checksum.

## Swash, the 38th

Swash is a beginners' surf school, and the first template with code on its server. Its opening reads today's sea from Open-Meteo's swell and wind forecast. Every lesson time shows the places left, a booking takes them in one SQL statement that can't overbook, and the timetable is also a calendar file. Open-Meteo's free API is for non-commercial use, so the guide tells you that a published business site needs its subscription.

## What's next

More templates will come the same way: briefed together, then built, checked and published one by one. In time, I'd like makers to propose templates of their own, made in the app and sent by pull request. That step isn't designed yet.
