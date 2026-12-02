---
title: Windows and security
description: Understand what Spaka's agent can reach on your computer, how the Windows beta differs from the Mac, and what Spaka keeps or sends.
sidebar:
  order: 9
---

Spaka's agent works on your computer: it writes files and runs commands to build your website. This guide says what keeps it in check on a Mac and on Windows, and what Spaka keeps or sends.

## On a Mac: the agent works in a sandbox

On macOS, the agent's commands run inside the system's sandbox:

- it writes only in the website's folder and the system's temporary folder;
- it reads only those folders and the system files its commands need, so your home folder and your passwords in the keychain are out of its reach;
- it can reach the internet, to read the web and download what a website needs.

Because the sandbox holds, the agent does not ask you for permission to run a command.

## On Windows: a beta without a sandbox

Spaka for Windows is a beta for x64 PCs. It differs from the Mac version in three ways.

**The installer is not signed yet.** The first time it runs, Windows SmartScreen warns of an unknown publisher. Choose **More info**, then **Run anyway**. Spaka installs for your Windows account only, without administrator rights.

**Spaka needs Git for Windows.** The agent runs its commands in Git Bash, which comes with Git for Windows. At the first launch, Spaka shows **Spaka needs Git for Windows**:

1. Click **Download Git for Windows**, and run its installer. Its default choices are fine.
2. Come back to Spaka and click **Check again**.

The agent does not start until Git for Windows is found.

**The agent's commands are not confined by a sandbox.** What guards them depends on the model:

- **With Claude**, its auto mode judges each risky command, and what it blocks is refused.
- **With the other models** (ChatGPT, OpenAI, Gemini, Vertex AI), a plain file command on the website's own files, such as copying, moving or deleting one, runs at once. Any other command is shown to you on a **Command** card first, saying what the agent wants to run.

On that card:

- **Run it** runs the command in the website's folder, without a sandbox: it can reach your other files. Choose it only when you understand what the command does.
- **Don't run it** refuses it. The agent goes on without it.

## Your accounts and keys

- Spaka never sees your passwords: you sign in to Claude, ChatGPT or GitHub on their own pages, in your browser, and to your Spaka account with a link sent by e-mail.
- API keys are kept encrypted on this computer, by the system.
- The agent keeps its own sign-in and conversations, apart from any Claude you use elsewhere, and starts with none of your own Claude settings, skills or connectors.

## Your websites and their secrets

- Each website is a folder of plain files on your computer. Nothing is put online until you [publish](/docs/publish/).
- The website's history is kept by Spaka, outside its folder, where the agent can neither read nor change it.
- Some websites need a key to another service, such as a payment or e-mail service. The agent then asks for it on a card: give it there, or later in the website's settings, under **Secrets**. A secret is kept encrypted on this computer, never in the website's folder, and the agent only learns that it was given. When you publish on Cloudflare or a server, Spaka writes the secrets into the exported folder's `.env` file, so that the website has them once online.

## Packages the agent adds

A website can use code published by others, called packages, from npm's registry. Spaka checks each package before it installs it:

- a package with a known flaw, or one that compiles native code when installed, is refused;
- a doubtful one, for example very new, rarely downloaded, named like a well-known package, or with no source repository, is shown to you on a **Package** card, with **Install it** or **Don't install it**;
- packages are installed without running their install scripts.

A website's packages are listed in its settings, under **Packages**, each with **Remove it**.

## Connectors

A connector gives the agent tools from another service or program (Settings › **Connectors**). A connector that starts a program on your computer runs with your access, outside the agent's sandbox: add only a program you trust. When a website you open brings such a connector in its folder, it stays off until you click **Turn it on**, after reading its command.

## What Spaka sends

- The agent's messages go to the AI provider of the account you connected.
- Spaka sends anonymous usage statistics to Aptabase, a statistics service hosted in the European Union, with no identifier: the app's version, the system, and events such as "a website created" or "a block added". Never a message, a website's content, a file name or an address. Turn them off in Settings › **Privacy**, with **Share anonymous usage statistics**.
