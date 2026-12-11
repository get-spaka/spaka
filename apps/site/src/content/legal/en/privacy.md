---
title: Privacy
description: What spaka.app, the Spaka app and Spaka's hosting learn about you, and what they never send.
updated: 2026-12-08
---

Spaka is an app that runs on your computer. This page says what this website, the app and Spaka's hosting learn about you. The short version: your websites stay on your computer until you publish them, your conversations go only to the AI you connected, and the statistics are anonymous and can be switched off.

## This website

- **Visits are counted by Cloudflare Web Analytics.** It sets no cookie and gives you no identifier: it counts the pages viewed, the site you came from, your country, your browser and system, and how fast the pages load. That is why there is no consent banner.
- **The site sets no cookie.** It remembers, in your browser alone, that you closed the banner offering the other language. That never leaves your browser.
- **There is no form** and no newsletter: the site collects no e-mail address.
- **Downloads come from GitHub.** The Download buttons lead to the files of Spaka's releases on GitHub, which counts them; GitHub's own privacy statement applies there.
- Like any host, **Cloudflare** handles each request's technical data, your IP address among them, to send you the page and to protect the site from attacks.

## The app

### Your websites

Each website is a folder of files on your computer. The app sends none of it anywhere until you publish it, and then only to the place you chose.

### Your AI

What you write to the agent, the files it reads to answer you, and its web searches go to the AI provider you connected: Anthropic for Claude, OpenAI for ChatGPT and its models, Google for Gemini, Vertex AI and Google AI, Mistral AI for its models. Through OpenRouter, they go to OpenRouter, which passes them on to a provider that runs the model you chose. They go under your own account with that provider, and its terms and privacy policy apply. Spaka has no server between you and your AI.

Your keys and your sign-ins stay on your computer, encrypted by your system: the Keychain on macOS, your Windows account on Windows.

Google AI works through Antigravity, Google's own program, which runs on your computer and talks to Google under your account. Its sign-in is kept by Antigravity in a file of its own in Spaka's data on your computer, not in your system's keychain, and Spaka's other agents can't read it. Signing out of Google AI in Spaka removes it.

### Anonymous statistics

To learn which parts of Spaka are used, the app sends anonymous statistics to [Aptabase](https://aptabase.com), an open-source statistics service hosted in the European Union. They are on until you switch them off in **Settings › Privacy**.

Each one carries the app's version and the system's name and version, and is one of these:

- Spaka launched, once a day;
- a website or app created, and which of Spaka's templates it started from;
- a message sent, and the kind of account of its agent (Claude, ChatGPT, Gemini…);
- an edit in the page, a block added, the theme changed, content changed;
- a website or app published, and how;
- the tour finished or skipped;
- an update installed;
- an error, and its kind.

Never a message, the content of a website or app, a file name or an address. They carry no identifier: the events of one use of the app are grouped under a number drawn at random, kept in memory only and forgotten when you quit.

### Templates and updates

The app downloads the templates from `templates.spaka.app`, its own updates from GitHub, and, the first time you sign in with Google AI, Google's Antigravity from Google's page on GitHub. These requests carry nothing about you beyond what any download does.

## Spaka's hosting

When you publish a website at your own address on spaka.page, Spaka's hosting keeps:

- **your e-mail address**, to sign you in with a link sent from `hello@mail.spaka.app`;
- **your websites' files**, to serve them;
- **what your visitors send through your websites' forms**, kept for you in your website's own database, which only you read, from the app.

Spaka's hosting runs on Cloudflare.

## Your rights

You can ask what Spaka keeps about you, have it corrected, or have your account and its websites deleted, by writing to [hello@spaka.app](mailto:hello@spaka.app). Who publishes Spaka is in the [legal notice](/legal/). You can also complain to your country's data protection authority (in France, the CNIL).
