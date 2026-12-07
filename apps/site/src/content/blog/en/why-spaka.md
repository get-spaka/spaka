---
title: Why Spaka
description: Making a website or an app with AI still means going from one tool to the next, from the builder to the host. Spaka takes you from your first sentence to your website or app online, on your computer and with the AI you already use.
date: 2026-12-02
author: Matt
---

Making a website or an app with AI still means going from one tool to the next. A builder in the browser keeps your work on its servers and charges for AI on top of the subscription you may already pay. A coding agent writes the files and leaves you the rest: running them, hosting them, giving them an address. For someone at ease with a computer but not with code, each of those handoffs is where things stop.

Spaka is a desktop app that takes you the whole way, from your first sentence to your website or app online. The first screen of this site sums it up in three sentences Matt wrote: "Your computer. Your favorite model. Free and open source."

## From a sentence to a page

You describe the website or app, or pick one of 38 templates, and the agent writes it while you watch the page take shape, section by section. It can be a one-page website or a small web app, with forms, lists of records and code on its server, such as a surf school's bookings. Then you change it by asking the agent, or by hand in the page itself: the texts, the images, the sections, the theme. Every change, the agent's or yours, can be undone.

The agent runs on the AI you already have: a Claude subscription or API key, a ChatGPT Plus or Pro plan, or an OpenAI, Gemini or Vertex AI key. Spaka sells no AI, so you don't pay for it twice. That reason, more than any other, made Spaka a desktop app.

## The last step was the hardest

Publishing is where we had the most left to fix. In our first versions, it meant saving your work to a folder, then dragging that folder onto a host's page. It worked, and it was exactly the kind of handoff we meant to remove.

So Spaka now hosts websites and apps itself. One button puts yours at `<name>.spaka.page`; the first time, you sign in to a Spaka account with a link sent by e-mail, without a password. GitHub Pages works with one button too, once your GitHub account is connected. Your own Cloudflare account, a server, or a folder for any host are still there, with the steps shown in the app.

## It stays yours

Until you publish, everything happens on your computer. Your website or app is a folder of plain files in Documents/Spaka, which you can open in any editor, copy or back up, and which doesn't need Spaka to stay yours. The agent's commands run in a sandbox: they can change its files, and they can't read the rest of your home folder.

The app is free and MIT licensed, and you need no account to build with it. Its code is [on GitHub](https://github.com/get-spaka/spaka).

## What it doesn't do yet

- Run on Linux. Spaka is for Macs with Apple silicon (macOS 13 or later), and for Windows x64 as a beta.
- Sell domain names. You buy one from a registrar and connect it to GitHub Pages, Cloudflare or your server; a website or app on spaka.page keeps its spaka.page address for now.

## Where things stand

The first public version is 0.2.1, free to [download](/download/). On Windows it's a beta: the app isn't signed there yet, so SmartScreen warns of an unknown publisher at the first launch, and the agent of one website or app can reach your others, where a Mac keeps it to its own.

Two more posts go further: [How we made 38 templates](/blog/38-templates/), on websites that all look alike, and [An agent on your computer, with your AI](/blog/your-computer-your-ai/), on an agent that runs commands without asking you.
