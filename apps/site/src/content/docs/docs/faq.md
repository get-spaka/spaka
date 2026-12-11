---
title: Frequently asked questions
description: Find short answers to common questions about Spaka's cost, AI accounts, files and limits.
sidebar:
  order: 11
---

## Is Spaka free?

Yes. Spaka is free and open source, under the MIT license, and you need no Spaka account to build websites or apps. The agent runs on your own AI account, so your plan's limits or your provider's billing apply. A Spaka account is needed only to publish on Spaka's hosting at `<name>.spaka.page`.

## Which AI can I use?

Claude, with a Claude plan, a Claude Console account or an API key; ChatGPT, with a Plus or Pro plan; Google AI, with a Google AI Pro or Ultra plan; an API key from OpenAI or Google AI Studio (Gemini); Vertex AI, with a key or your gcloud sign-in; or an API key from OpenRouter or Mistral AI. You can connect several and choose a model per website or app. See [Connect your AI](/docs/connect-your-ai/).

## Where are my websites and apps kept?

On your computer, in **Documents › Spaka**: each website or app is one folder of plain files. **Open a folder…**, at the top of the sidebar, opens one kept anywhere else. Nothing is online until you [publish](/docs/publish/).

## Can a developer work on my website or app too?

Yes, through a git repository. Connect one in the **Git sync** group of your website's settings: each change you make becomes a commit, and what a developer pushes comes back into Spaka. See [Keep your website or app in a git repository](/docs/git-sync/).

## Does it run on Linux, or on an Intel Mac?

Not yet. Spaka runs on Macs with Apple silicon (macOS 13 or later), and on Windows x64 as a beta. See [Install Spaka](/docs/install/).

## Can I use Spaka offline?

Not to build. The agent works through your AI account, and templates are downloaded when you view or choose one.

## In which language will my website or app be written?

In the language of your message, unless you ask for another. Spaka's own interface is in English.

## Can I undo a change?

Yes. Every agent turn and every change you make by hand is saved as a version. Undo the last change from the preview bar, or go back to any earlier version in the history. See [Edit by hand and comment](/docs/edit-by-hand/#undo-and-history).

## Can I switch to another template later?

No: a website or app keeps the template it started from. Change its look with the [theme](/docs/theme/), add sections from the **Blocks** tab, or ask the agent.

## Can I change the AI model in the middle of a website or app?

Yes, with the model selector in the message box. Moving between Claude and another provider gives the new agent a summary of the conversation; the website or app itself is in its files.

## Can I use my own domain name?

On GitHub Pages, Cloudflare or a server of your own, yes: the Publish dialog explains how. Spaka's hosting gives a `<name>.spaka.page` address; connecting a domain name of your own to it is not available yet. Spaka does not sell domain names for now.

## Can visitors send me messages through my website or app?

Yes. Ask the agent for a form. What visitors send is kept by the published website or app and listed in the **Content** tab, on Spaka's hosting, Cloudflare or a server. On GitHub Pages or a plain folder of files, a form service e-mails it to you instead. See [Content and forms](/docs/content-and-forms/).

## Does Spaka use my own Claude setup?

No. Spaka's agent keeps its own sign-in, settings and conversations, apart from any Claude you use elsewhere. You can give it skills and connectors in Spaka's settings, for all your websites and apps, or for one.

## Is it safe to let the agent run commands?

On a Mac, the agent works in the system's sandbox: it writes only in the temporary folder and the folder of the website or app, and cannot read the rest of your home folder. On Windows, the agent's shell is PowerShell, in a sandbox of Spaka's own: it writes only in a temporary folder and the folder of your websites and apps, and cannot read the rest of your user folder, but the agent of one website or app can reach the others. See [Windows and security](/docs/windows-and-security/).

## Where do I get help in the app?

Ask the agent: it also answers questions about Spaka. On a Mac, the **Help** menu has **Tour of Spaka**, **Ask the Agent** and **Keyboard Shortcuts**. Every button shows a tooltip that says what it does.
