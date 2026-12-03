---
title: An agent on your computer, with your AI
description: Spaka's agent works on your computer, with the AI account you already have. Which accounts it takes, how fast the page appears with each, what the agent can reach, and what leaves your computer.
date: 2026-12-02
author: Matt
---

Spaka's agent, the program that writes your website, works on your computer, inside the app. The model it talks to runs at your AI provider, under your own account. Everything else happens on your machine: the files, the commands, the preview.

## Your AI, your account

Spaka sells no AI. The agent takes:

- Claude, with your subscription or an API key. You sign in through Anthropic's own page, and Claude runs on Anthropic's own agent, so Spaka never sees your subscription's sign-in.
- ChatGPT, with a Plus or Pro plan, through Sign in with ChatGPT.
- An OpenAI API key, a Gemini API key, or Vertex AI, with a key or your gcloud sign-in. Google doesn't let apps use a Google AI subscription, so for Gemini it takes a key.

A subscription's use counts against its plan's limits. An API key is paid per use: a launch page with Sonnet 5.5 cost about nine cents in our trials.

Keys are kept encrypted by your system's keychain. The agent starts clean: none of your own Claude's connectors, skills or memory come with it, and its conversations don't show up in your Claude.

You can connect several accounts and switch models in the middle of a website. The next one picks up where the last left off.

## How fast the page appears

Spaka shows the page while the agent writes it, so you see the sections arrive one by one. How fast depends mostly on the model. We timed the same launch page on a Mac in November, taking the median of three to five runs:

- With Claude Sonnet 5.5, the page started changing at about six seconds and was complete at twenty-four.
- With GPT-6.1 Sol, it started at six to twelve seconds and was complete in about a minute through an API key, a minute and a half on a ChatGPT Plus plan.
- With a Gemini key, the page arrives in bigger steps, since Google sends a long file only once it's written. On Vertex AI it arrives as it's written, as with the others.

Spaka's default for Claude is now Opus 5.5, which writes more slowly than Sonnet 5.5; you can pick Sonnet instead. And if you'd rather check before anything is written, choose **Plan**, and the agent asks its questions and hands in a plan first ([Describe a website from scratch](/docs/describe-a-website/)).

## What the agent can reach

The agent runs commands, to convert an image or fetch a library, and it never asks you to approve one. Most people can't judge a shell command, so a prompt would protect nothing; the sandbox does.

On a Mac, the agent's commands run in the system's sandbox. They write only in the website's folder and a temporary folder, read nothing else in your home folder, and nothing on your other disks. The network stays open, so the agent can fetch a library or read a page. An agent misled by a hostile page could send your website's files somewhere, but nothing else from your home folder.

On Windows, a beta for now, Spaka brings a sandbox of its own. It holds the agent to the same rules with two differences: the agent of one website can reach your other websites, and it can read your other disks. It still writes only in your websites' folder and reads nothing else in your user folder.

A connector that starts a program on your computer runs outside the sandbox, so one that comes with a website you received stays off until you approve it.

## What leaves your computer

Until you publish, your website stays in Documents/Spaka. Secrets, such as a payment service's key, are encrypted by your system's keychain and never written into the website's files; the agent knows their names, not their values.

What does leave:

- what the agent sends your provider to do its work, and its web searches, through that provider;
- for a generated image, the request and a few of the website's images, sent to the account that makes images;
- image searches, in Openverse and Wikimedia Commons, and the pages the agent reads;
- what goes to the connectors you add;
- the templates you download, the libraries the agent installs, and Spaka's updates.

Spaka also sends anonymous usage statistics, to a service hosted in the European Union, with no identifier: about a dozen kinds of events, such as a website created, with the app's version and your system's. Never a message, a file name or your website's content. Turn them off in **Settings**, on the **Privacy** page, with **Share anonymous usage statistics**.
