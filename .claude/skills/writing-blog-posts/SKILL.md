---
name: writing-blog-posts
description: How to write a post for Spaka's blog, in English and French: find the story and its facts in the repository, draft it in Spaka's voice, revise it, and hand it over for signing. Use when asked to write, draft, rewrite or translate a blog post, or to announce a release or a feature on the blog.
---

# Writing a blog post

The blog is at `spaka.app/blog`. Its readers are makers deciding whether Spaka is for them, and developers curious about how it is built. A post earns its place with something the reader couldn't learn from the home page: what changed and how to use it, a decision and what it cost, a measurement, a problem and how we got around it.

Read `VOICE.md` first and keep it open: the voice, who speaks (**we**), the revision pass and the French. This skill adds only what is the blog's own.

Work through the steps in order. Each ends on a condition; move on only once it holds.

## 1. Find the story and its facts

The repository is the source, never memory: a post's facts come from where they are recorded.

- `docs/v2.0-decisions.md`: the product's decisions, by number (Q###), with who decided and when.
- `docs/adr/`: the hard-to-reverse choices and the alternatives set aside.
- `docs/spikes/`: the trials run before choosing, with their measurements.
- `docs/plans/`: what was built, slice by slice, with the commits.
- `docs/releases/<version>.md`: what each version brings.
- The code, the tests, and `git log`, for how it really works today.
- `apps/site/src/i18n/en.ts` and `apps/desktop/src/shared/strings/en.ts`: the words the site and the app already use, for anything the post quotes or names.

Write down the post's **promise**: one sentence saying what the reader knows or can do after reading it. Then the facts that keep it, each with the place it comes from. A number goes with its conditions (the model, the machine, the median of how many runs). Something that didn't work, or that we're still unsure of, belongs in the list: a post with no friction in it reads like an advertisement.

- A fact the post needs that no record settles (was the request sent, was it tried on a real PC) is asked of the person who signs the post now, before drafting, not guessed or hedged into the text.
- Other tools come in only as the reader already knows them ("website builders that run in the browser"), never with a claim about a named product that no record supports.
- When the records and an older post disagree, the records win, and the older post goes on the list of things to fix.

**Done when** the promise is one sentence, every fact the post will state has its source next to it, and every open fact has its answer.

## 2. Shape it

- **Title**: what the post holds, in sentence case, three to eight words, a promise the post keeps ("How we made 38 templates", "An agent on your computer, with your AI"). A title recorded in a decision stays as recorded.
- **Description**: one or two sentences with the post's facts, shown in the list of posts and when the post is shared. It informs; it doesn't tease.
- **Opening**: the news or the situation in the first two sentences, as the post's first facts ("Spaka 0.2.0 is out, for macOS and as a beta on Windows. You describe a website, and the agent builds it on your computer with the AI you already use."). The reader knows within a paragraph what the post is about and whether it is for them.
- **Depth**: makers first. Each section opens on what changes for the person building a website; the files, libraries and measurements follow for those who want them, in a paragraph a maker can skip.
- **Sections**: a heading that says what the section holds. Concrete before abstract: the moment, the measurement or the example first, the lesson after, if one is still needed.
- **Ending**: on the last useful fact, the next step (the link to the guide, the download, what comes in the next version), or the question we still have.
- **Length**: what the promise needs, most often 600 to 1,200 words. Shorter wins when it says the same.

**Done when** the outline holds the title, the description, the opening's two sentences, the headings in order and the ending.

## 3. Draft and revise in English

Draft in the voice of `VOICE.md`, as **we**. Then run its revision pass over the whole draft, sentence by sentence, and read it aloud once. Check every number, name and date against the sources of step 1 a second time: rewriting moves facts around.

**Done when** no tell of the revision pass is left and every fact still matches its source.

## 4. Write it in French

The same post, written in French as `VOICE.md` says ("In French"), with the same slug. Run the revision pass again on the French text: it has its own tells.

**Done when** both versions say the same facts in the same order, and the French one passes its own revision.

When the work is a rewrite of part of a post, read the whole post again after it: the title, the description and the other sections must still agree with the new part, without saying the same thing twice.

## 5. Put it in place and check it

Each post is a Markdown file per language, with the same slug (English words, a few of them):

```
apps/site/src/content/blog/en/<slug>.md
apps/site/src/content/blog/fr/<slug>.md
```

```markdown
---
title: How we made 38 templates
description: Spaka ships with 38 templates, made in five waves. How each one was briefed, approved, built, checked and published on its own, and what the checks caught.
date: 2026-12-02
author: Matt
---
```

- `date`: the day it is published, `YYYY-MM-DD`. `author`: the person who signs it, `Matt` until someone else writes.
- The slug of a published post never changes, even when its title does: links to it are out in the world.
- No first heading in the body: the title is the page's heading. Sections start at `##`.
- Links to the help go to its address in the post's language (`/docs/publish/`, `/fr/docs/publish/`), links to the repository to `https://github.com/get-spaka/spaka`.
- A release post links to its notes on the changelog (`/changelog/`), which `docs/releases/<version>.md` feeds.

Build the site and run its checks, which follow every link of every page:

```bash
pnpm --filter @spaka/site build && pnpm --filter @spaka/site check
```

**Done when** the build and the checks pass.

## 6. Hand it over

A post goes out under someone's name, so it is published only once they have read it. Give the author the post's address on the dev server, its promise, and the list of what to check in particular: every fact whose source was thin, every claim about what comes next, every sentence that speaks for them.
