---
title: Why Spaka
description: Spaka is a free, open-source desktop app that builds websites with an AI agent, on your computer and with the AI you already use. Why we made it that way, and what it doesn't do yet.
date: 2026-12-02
author: Matt
---

Spaka is a desktop app that builds websites with an AI agent. You describe the website, or pick one of 38 templates, and the agent writes it while you watch the page take shape. Then you change it, by asking the agent or by hand in the page itself, and you publish it.

It's made for people at ease with a computer but not necessarily with code, and for anything from a one-page website to a small dynamic one, with forms, lists of records and code on its server. The first screen of this site sums it up in three sentences Matt wrote: "Your computer. Your favorite model. Free and open source."

## Your computer

Your website is a folder of plain files on your disk, in Documents/Spaka. You can open it in any editor, copy it or back it up, and it doesn't need Spaka to stay yours.

The agent works on your computer too. It runs commands to convert images or fetch a library, inside a sandbox: it can change your website's files, and it can't read the rest of your home folder. Every change, the agent's or yours, can be undone, and nothing goes online until you publish.

## Your favorite model

Spaka sells no AI. The agent runs on the one you already have: a Claude subscription or API key, a ChatGPT Plus or Pro plan, or an OpenAI, Gemini or Vertex AI key. If you pay for Claude or ChatGPT already, you don't pay for the AI a second time through a website builder's plan. That reason, more than any other, made Spaka a desktop app.

You can connect several accounts and switch models in the middle of a website: the next one picks up where the last left off.

## Free and open source

The app is free and MIT licensed, and you need no account to use it. Its code is [on GitHub](https://github.com/get-spaka/spaka).

## Publishing

One button puts your website at `<name>.spaka.app`, on Spaka's own hosting; the first time, you sign in to a Spaka account with a link sent by e-mail, without a password. GitHub Pages works with one button too, once your GitHub account is connected. You can also put the website on your own Cloudflare account or server, with the steps shown in the app, or save it to a folder for any web host.

## What it doesn't do yet

- Run on Linux. Spaka is for Macs with Apple silicon (macOS 13 or later), and for Windows x64 as a beta.
- Speak French. The interface is in English, and French comes next. Your websites are written in the language you write to the agent in.
- Serve a team. There are no collaboration features.
- Sell domain names. You buy one from a registrar and connect it to GitHub Pages, Cloudflare or your server; a website on spaka.app keeps its spaka.app address for now.
- Move a website to another template. A template is where a website starts; after that, the theme, the blocks and the agent change its look.

## Where things stand

The first public version is 0.2.0, free to [download](/download/). On Windows it's a beta: the app isn't signed there yet, so SmartScreen warns of an unknown publisher at the first launch, and the agent of one website can reach your other websites, where a Mac keeps it to its own.

Two more posts go further: [How we made 38 templates](/blog/38-templates/), and [An agent on your computer, with your AI](/blog/your-computer-your-ai/), on the AI you can use, what the agent can reach and what leaves your computer.
