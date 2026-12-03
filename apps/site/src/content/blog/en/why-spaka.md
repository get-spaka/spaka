---
title: Why Spaka
description: Spaka is a free, open-source desktop app that builds websites with an AI agent on your own computer, with the AI you already use. Here is why I made it that way, and what it is not.
date: 2026-12-02
author: Matt
---

Spaka is a desktop app that builds websites with an AI agent. You describe the website, or pick one of 38 templates, and the agent writes it while you watch the page take shape. Then you change it, by talking to the agent or by hand in the page itself, and you publish it.

The first screen of this site says it in three short sentences: your computer, your favorite model, free and open source. I didn't choose them for how they sound. Each one is a decision I made early, and each one closed some doors. This post is about why.

## Why a desktop app

Website builders with AI in them usually run in a browser and keep your website on their servers. I went the other way, for three reasons.

The first is the AI you already pay for. If you have a Claude or ChatGPT subscription, a builder that runs the model on its own servers makes you pay for that work a second time, through its own plan. A desktop app can run the agent under the subscription or the API key you already have. Of the three reasons, that one weighed the most, and it is written that way in the decision record.

The second is the agent's tools. A good coding agent needs a shell: to convert images, to run a script over fifty files, to fetch a library. On a server, that means a sandbox for every person who uses the service. On your Mac, the operating system already has one. Spaka's agent runs its commands inside the macOS sandbox: it writes only in the website's folder and the system's temporary folder, and it can't read the rest of your home folder.

The third is ownership. A website in Spaka is a folder of plain files, created in Documents/Spaka: Liquid templates for the pages, records in Markdown and YAML, a theme file, Tailwind and daisyUI classes, htmx 4 for what updates in place. There is no database that the app owns and no JSON tree of components. Coding agents are good at editing files, and you can open that folder in any editor, copy it, or keep it under version control. It's yours, in a form that doesn't depend on Spaka.

## Your computer

Your computer does more than store the files. The preview is a real browser view, Electron's Chromium, the same on every system, fed by a small server that listens on your machine only. When the agent writes a file, Spaka doesn't wait for it to reach the disk: it reads the content while the model streams it, closes whatever is still open, renders it and updates the preview, at most every 60 ms. In the first measurements, with Sonnet 5.5, the page changed for the first time after a median of 1.9 seconds, and the home page was complete after a median of 21.4 seconds, never standing still for more than about two seconds. Watching a page appear section by section is the moment Spaka is built around.

Every agent turn and every edit you make by hand takes a snapshot, so you can go back to any of them. When a website needs a secret, such as a payment service's key, the app keeps it, encrypted by your system's keychain, and never writes it into the website's files. The agent knows the secret's name, never its value.

Apart from what the agent sends to your AI provider to do its work, nothing of your website leaves your computer until you publish it.

## Your favorite model

Spaka works with Claude, through a Claude subscription or an API key, and with ChatGPT (Plus or Pro, through Sign in with ChatGPT), an OpenAI API key, a Gemini API key, or Vertex AI. Claude runs through Anthropic's Claude Agent SDK and the official binary, unmodified. The others run in a harness of Spaka's own, built on Pi's open-source libraries. You can connect several accounts and switch models in the middle of a website: its state is in its files, so the next model picks up from them.

I didn't want to pick a winner for you. Models change every few months, and the right one for your budget may not be the right one for mine. Before choosing how to drive each provider, I measured how the candidates build a page in Spaka; the numbers are in the third post.

Spaka sells no AI. What the agent does counts against your plan or your key, and the conversation goes to the provider you chose, under your own account.

## Free and open source

The app is free and MIT licensed. You need no account to use it.

The work is open too. Next to the code, the repository keeps the reasons behind it. Product decisions are numbered in a running list (the numbers are past six hundred), the hard-to-reverse ones have an architecture decision record each, and the trials I ran before choosing (the agent harnesses, the desktop shell, the live preview) are kept as reports, with their measurements. If you want to know why something works the way it does, the answer is usually written down.

There are several ways to publish. The simplest is one button that puts your website at `<name>.spaka.app`, on Spaka's own hosting, with a Spaka account you sign in to by a link sent by e-mail, without a password. The others are GitHub Pages, your own Cloudflare account, a server of yours, or a folder on your computer that you put online yourself. An export to a folder stays possible for every website, as a static site, a Node app or a Cloudflare Worker. Spaka's hosting is the one part whose code isn't public: it lives in a private repository, because that's where the rules against abuse and the quotas are.

## What Spaka is

- A desktop app for macOS on Apple silicon (macOS 13 or later), with a beta for Windows on x64.
- Made for people I'd call semi-technical: at ease with a computer, not necessarily with code.
- Good for a static website and for a small dynamic one: forms whose answers stay in the website, collections of records with a page for each, code that runs on the website's server.
- A conversation with an agent that can ask you questions, hand in a plan before writing anything when you ask for one, and look at the pages it builds on a desktop, tablet or phone screen.
- An editor in the page itself: texts, links, images, sections, comments you pin on elements for the agent, a theme with contrast warnings.
- 38 templates, adapted to your business page by page, and a gallery of nearly two hundred ready-made sections.

## What it isn't

- It isn't a website builder in the cloud. The website you work on lives in a folder on your disk, not in my database; publishing puts it online where you choose.
- It isn't a team tool. There are no collaboration features, and the app has no plugin system. The agent is extended instead, with skills and connectors, for all your websites or for one.
- It isn't on Linux yet. On Windows it's a beta, and there the agent's commands aren't confined by a sandbox; the release notes say so plainly.
- Its interface isn't translated yet. It is in English, and French comes next. The websites themselves are written in the language you write to the agent in.
- It doesn't sell domain names. If you want your own, you buy it from a registrar.
- It doesn't switch a website from one template to another. A template is where a website starts; after that, the theme, the blocks and the agent change its look.

## Where this leaves things

The first public version is 0.2.0. The parts I'm surest of are the ones I measured: the live preview, the sandbox on macOS, the way each provider is driven. The parts I'm least sure of are on Windows, which is a beta for good reason.

The two other launch posts go deeper: "How we made 38 templates" on the templates, and "An agent on your computer, with your AI" on the agent, how it is confined, and what stays on your computer until you publish.
