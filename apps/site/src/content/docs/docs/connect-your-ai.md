---
title: Connect your AI
description: Connect your Claude, ChatGPT, OpenAI, Gemini, Vertex AI, OpenRouter or Mistral AI account so that Spaka's agent can build your websites and apps.
sidebar:
  order: 2
---

Spaka's agent runs on your own AI account, the one you already pay for or the key you create. Spaka itself charges nothing for it: your plan's limits apply, or your provider bills the API key.

## The accounts you can connect

- **Claude**: your Claude plan, your Claude Console account, or a Claude API key.
- **ChatGPT**: your ChatGPT Plus or Pro plan.
- **OpenAI**: an API key from the OpenAI platform.
- **Gemini**: an API key from Google AI Studio.
- **Vertex AI**: a key of Vertex AI's express mode, or the Google Cloud sign-in made on your computer with gcloud.
- **OpenRouter**: an API key from OpenRouter, for GPT, Gemini, Kimi and Qwen models on one account. Claude models aren't offered through it: connect a Claude account for those.
- **Mistral AI**: an API key from Mistral AI's console, for Mistral Large 4, Mistral Medium 3.5 and Devstral 2.

You can connect several, and each website or app keeps its own model.

## Connect an account at first launch

The first time you open Spaka, the **Welcome to Spaka** screen lists the accounts under **Connect your AI**, in two lists: **With your plan** for Claude and ChatGPT, **With an API key** for the others. Click the button on the row of the one you have:

- **Claude**: **Sign in…**, then **Sign in with your Claude plan**, **Sign in with the Claude Console**, or **Use an API key**.
- **ChatGPT**: **Sign in…**.
- **OpenAI**, **Gemini**, **OpenRouter** and **Mistral AI**: **Use a key…**, then paste the key. **Get a key** opens the page where you make one.
- **Vertex AI**: **Connect…**, then paste an express mode key, or enter your Google Cloud project's ID (see [the settings](#connect-or-change-accounts-in-the-settings) for gcloud).

A sign-in opens the provider's own page in your browser. Sign in there, then come back to Spaka, which shows **Cancel** meanwhile; for Claude, also **Open the sign-in page**, in case you closed it. A key is saved with **Save**, kept encrypted on this computer.

The welcome screen stays until an account is connected, since the agent can't build anything without one. After that, it doesn't come back.

Spaka never sees your password. If you already use Claude elsewhere on this computer, you still sign in once inside Spaka: the agent keeps its own sign-in and conversations, and starts with none of your own Claude settings, skills or connectors.

## Connect or change accounts in the settings

Open the settings (the **Settings** button at the foot of the sidebar, or ⌘, on a Mac and Ctrl+, on Windows) and choose **Accounts**:

- **Claude**: **Sign in…** for your Claude plan, or **Claude API key** with **Use a key…**.
- **ChatGPT**: **Sign in…**, then **Sign out** to disconnect it.
- **API keys**: **OpenAI API key**, **Gemini API key**, **OpenRouter API key** and **Mistral AI API key**, each with **Use a key…** and **Get a key**, which opens the page where you make one. Once a key is kept, its row has **Remove**, which forgets it.
- **Google Vertex AI**, in one of two ways:
  - **Express mode key**: **Use a key…**, then paste a key of Vertex AI's express mode, which Google gives to Gmail accounts.
  - **Google Cloud with gcloud**, for an organization that refuses keys: in a terminal, run `gcloud auth application-default login`. Then click **Use a project…**, enter your Google Cloud project's ID, and save.

## Choose the model and the effort

Below the field where you type, the message box has three selectors: the model, the effort, and **Build** or **Plan**, which the start screen leaves out when you start from a template (see [Describe a website or app from scratch](/docs/describe-a-website/#plan-first-then-build)).

- The model selector lists the models of the accounts you connected, grouped by account. Its last item, **Connect another account…**, opens the Accounts page.
- The effort is how much the agent thinks before it acts: **Low**, **Medium**, **High**, and for some models **Extra high** and **Max**. More effort is more careful, and slower. A model that has no effort levels, such as Devstral 2, has no effort selector.

Each website or app keeps its own model and effort, and you can change them at any moment of the conversation. The ones a new website or app starts with are set in **Settings › Accounts › For new websites and apps**.

If you move a website or app from a Claude model to another provider's, or back, the new agent starts with a summary of the conversation, and reads its files. Between two models of the other providers, the conversation simply goes on.

## Names and images

Also under **For new websites and apps**:

- **Model for names**: a small model names each new website or app from your description. **Automatic** takes the small model of its account.
- **Model for images**: the agent can generate images when a Gemini, Vertex AI, OpenAI or OpenRouter account is connected, whatever model builds your website or app. Your provider charges you for each image. A ChatGPT plan, a Claude account or a Mistral AI key does not generate images: without one of the other four, the agent uses openly licensed photos only. On OpenRouter, GPT Image 2 can't make an image from other images, so the agent asks Nano Banana 2.1 on the same key for that one.

## When an account stops working

Spaka tries your OpenAI, Gemini, OpenRouter and Mistral AI keys when it starts, and learns about the other accounts when a message fails. What you see depends on whether another account still works.

- **No account works**: the start screen becomes the list of accounts, the broken one first with what went wrong. Click **Sign in again** when a sign-in has ended, or **Replace the key…** when a key was refused (**Remove** forgets it). Your websites stay in the sidebar.
- **Another account works**, or the trouble is the connection: a bar above the message box says what's wrong, with its fix: **Sign in again**, **Replace the key…**, or **Try again** when Spaka can't reach the provider. You can also pick another model below. Sending waits until it's fixed.

For Vertex AI through gcloud, run `gcloud auth application-default login` in a terminal, then click **Check again**.

Next: [start from a template](/docs/start-from-a-template/) or [describe a website or app from scratch](/docs/describe-a-website/).
