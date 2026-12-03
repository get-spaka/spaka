---
title: An agent on your computer, with your AI
description: Most AI agents ask you to approve their commands, and most people can't judge them. Why Spaka's agent never asks, what it can reach on a Mac and on Windows, and what leaves your computer.
date: 2026-12-02
author: Matt
---

An agent that builds a website or an app runs commands on your computer: it converts an image, fetches a library, runs a script over fifty files. Most coding agents stop before each one and show you the command, with a button to allow it. If you can't read a shell command, and most people can't, you click Allow every time, and the question protects nothing.

## What we tried first

We first let Claude judge its own commands: a classifier looks at each risky one and lets the safe ones through. It added about a second to every command, and it wasn't a wall: in our test, it let a downloaded script run four times out of six.

So Spaka's agent never asks. What protects you is where its commands can run.

## On a Mac

Every command runs in the system's sandbox. It writes only in the folder of your website or app and a temporary folder, reads nothing else in your home folder, and nothing on your other disks. When we had the real agent try for the home folder and the keychain, both were out of reach.

The network stays open, so the agent can fetch a library or read a page. That's the risk we chose: an agent misled by a hostile page could send the files of your website or app somewhere, but nothing else from your home folder.

## On Windows

Windows has no sandbox an app can use without administrator rights, and Spaka installs without them. So we built one, with rights Spaka narrows itself. The agent's commands write only in the folder of your websites and apps, and read nothing else in your user folder. It holds less than the Mac's: the agent of one website or app can reach your others, and it can read your other disks. Windows is a beta for now.

## The one thing Spaka asks

A connector that starts a program on your computer runs outside the sandbox. So one that comes with a website or app someone sent you stays off until you approve it.

## Your AI, and what leaves your computer

The model itself runs at your AI provider, under your own account: Claude with a subscription or an API key, ChatGPT with a Plus or Pro plan, or an OpenAI, Gemini or Vertex AI key. How fast the page appears depends on that model: in our November timings on a Mac, Claude Sonnet 5.5 had a launch page complete in about twenty-four seconds, and GPT-6.1 Sol, through an API key, in about a minute.

Your keys stay encrypted by your system's keychain, and so do the secrets of your website or app, such as a payment service's key: the agent knows their names, never their values. Before you publish, what leaves your computer is what the agent sends your provider, the requests for generated images, its image searches and the pages it reads, what goes to the connectors you add, the templates you download, the libraries the agent installs, and Spaka's updates.

Spaka also sends anonymous usage statistics, with no identifier and never the content of your website or app. Turn them off in **Settings**, on the **Privacy** page, with **Share anonymous usage statistics**.
