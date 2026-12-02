---
title: An agent on your computer, with your AI
description: Spaka's agent runs on your machine, with Claude through the Claude Agent SDK and the other providers through a harness of Spaka's own. What I measured to choose them, how the agent is confined, and what stays on your computer.
date: 2026-12-02
author: Matt
---

Spaka's agent, the program that writes your website, runs on your computer, inside the app. The model it talks to runs at your provider, under your account. Everything else happens here: the files, the shell commands, the preview, the checks. Here is how it works, what I measured, and where the limits are.

## Two ways to drive a model

Claude runs through Anthropic's Claude Agent SDK and Anthropic's official binary, unmodified; the app even keeps Anthropic's own signature on it. You sign in through Anthropic's own flow with your Claude subscription, or give an API key. Spaka never shows a Claude sign-in of its own, and never reads, stores or relays your Claude credentials.

Every other provider runs in a harness of Spaka's own, built on Pi's MIT-licensed libraries. It takes a ChatGPT Plus or Pro plan through Sign in with ChatGPT, OpenAI's program for apps, an OpenAI API key, a Gemini API key from Google AI Studio, or Vertex AI. Those keys and tokens are encrypted by your system's keychain. Google offers apps no way to use a Google AI subscription, so for Gemini it's your key.

The agent starts with nothing from your own setup: no connectors, skills, memory or settings from your own Claude, and its conversations never show up there. That was a measurement before it was a rule: in the first trial, an agent that inherited a claude.ai account's connectors took 1.8 seconds to start instead of 0.4, and carried 215,000 tokens of tool definitions.

## What I measured to choose

The live preview decided everything. Spaka shows the page while the agent writes it, so it needs each file's content as the model generates it, not once it's done.

In mid-November I tried five ready-made harnesses on the same request, a product's launch page. Claude through the Agent SDK (Sonnet 5.5) started showing the page at 5.9 seconds and finished it at 23.6. The others:

- Codex passed on nothing of what its code mode writes: the page arrived all at once, 50 to 60 seconds after the request.
- opencode published a tool's input only once the call was complete.
- Gemini CLI and Antigravity, over the Agent Client Protocol (ACP), sent each file whole.
- Pi streamed a tool call's arguments as OpenAI sent them. With GPT-6.1 Sol, the page started at 6.3 seconds and never stood still for more than 2.6.

Pi kept the preview, but speed depends on the model: Sol finished its page at 53 to 56 seconds through OpenRouter, 92 on a ChatGPT Plus plan. Sol wrote about 80 tokens a second, Claude about 200, Gemini 4 Hydrogen about 300.

Two routes were ruled out for other reasons. Pi has its own Claude sign-in, but it presents itself to Anthropic as Anthropic's own client, which Anthropic's terms forbid, so Claude stays on the official binary. Antigravity's terms forbid an app to drive it on a Google sign-in, and it has no license that would let Spaka ship it.

Gemini took another round. The Gemini API sends a tool call whole, so Hydrogen's page arrived at once, after 27 seconds with nothing moving. Having the model write files in its reply's text, which every provider streams, matched Claude's pace; I turned it down anyway, to keep files going through tools, as with Claude. Instead, on an AI Studio key, Gemini writes a long file in several calls, each arriving as soon as it's complete: at low effort, the page starts at 6.7 seconds and is complete at 21.9. Vertex AI does stream a call's arguments, as OpenAI does.

In late November I went back to ACP: my first report had said the protocol can't carry a file while it's written, and that was wrong. It can, if the agent's adapter sends the input again as it grows. Measured again, the best routes stayed the same: the Agent SDK for Claude (through Claude's ACP adapter as published, none of 33 files grew in the preview), and the Pi harness for OpenAI, and for Gemini on Vertex AI.

## One agent, two harnesses

Two harnesses could mean two agents of uneven quality, so Claude's side is the reference and the Pi harness follows it. Its tools take the official binary's parameters, long conversations are compacted near the model's limit, and a passing error, such as a rate limit, is retried up to three times, visibly. Web search goes through each provider's own search, so your queries stay with your provider.

You can switch models within a website. Moving between Claude and another provider, the new agent gets a summary of the conversation; between two models of the Pi harness, the conversation simply continues.

## Plan mode and questions

By default, the agent builds from your first message. Beside the model and effort there's a Build / Plan selector. In plan mode the agent changes nothing: it reads, asks its questions, then hands in a short plan, with the pages and their sections, the colors and fonts, and what it will invent. You change it by answering in your own words, or approve it with Build, and it builds in the same turn.

Questions come as cards: up to four questions, each with two to four described answers, the recommended one first, and always room for your own words. Skip lets the agent take its recommendation. It asks on its own only when the choice is yours and costly to guess or undo, such as deleting a page, and in one card per turn at most. While a question waits, you can edit the page by hand, and the agent is told what you changed.

## The sandbox on macOS

On macOS, the agent never asks you to approve a command. Most people can't judge a shell command, so a prompt protects nothing; the confinement does.

Every shell command the agent runs is inside the operating system's sandbox. It writes only in the website's folder and the system's temporary folder, and reads only those and the system files its commands need. A probe with the real agent confirmed it: the home folder was neither readable nor writable, and the login keychain was refused.

I first ran Claude in its auto mode on top of the sandbox, where a classifier judges each risky command. It added about a second per command and wasn't a boundary: in a trial, it let a downloaded script run in four tries out of six. On macOS, the sandbox alone now decides. The Pi harness runs its commands under a sandbox profile of Spaka's own, which limits reading too: in the harness trials, a profile that limited only writing let one agent list folders outside the project, one of which held API keys.

The network stays open, so the agent can fetch a library or read a page. An agent misled by a hostile page could send your website's files somewhere, but nothing else.

A connector that launches a program on your computer runs outside the sandbox, so one found in a website you received stays off until you approve its command.

## The limits on Windows

Windows is a beta mostly for this reason: there's no sandbox for the agent's commands. The shell is Git Bash, from Git for Windows, which Spaka asks for at first launch. With Claude, auto mode judges each risky command. With the other providers, plain file commands on the website's own files run at once, and any other command is shown to you on a card, to allow or refuse. That gate is not confinement, and the release notes don't call it that.

## What stays on your computer

Until you publish, your website is a folder of plain files in Documents/Spaka, previewed by a server that listens on 127.0.0.1 only. Its history is kept in Spaka's own data. Secrets, such as a payment service's key, are encrypted by your system's keychain and never written into the website's files; the agent knows their names, not their values.

What leaves: what the agent sends your provider to do its work, which is the point; its web searches, through that provider; image searches in open collections; the templates you download. Spaka also sends anonymous usage statistics, about fifteen kinds of events, never a text, a file name, an address or your website's content, and you can turn them off in the settings.
