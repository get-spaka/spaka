# Probe: OpenRouter and Mistral in Spaka's own harness

Ran on 2026-12-08 with Matt's keys, read from `.env` (Q438), as slice 0 of the plan [OpenRouter and Mistral](../plans/openrouter-and-mistral.md) (issue #151, Q761-Q765). The probe's code is kept on the branch `spike/openrouter-mistral` (`apps/desktop/src/main/agent/pi/probe-openrouter-mistral.ts`).

## What we learned

- **All nine models of Q761 and Q762 built the page.** Each one asked its question with the card, wrote valid calls (no argument refused by a schema in the 63 calls to Write and Edit) and looked at the page; all but Mistral Medium 3.5, which stopped on a sentence announcing images it did not make, ended with a message to the maker. None leaves the list.
- **The family follows the model, as Q765 says, and most models send a call whole.** GPT-6.2 Sol, GPT-6.1 Terra and Qwen3.8 Max stream a call's arguments as they are written: they get OpenAI's instructions and tools. Gemini 4 Neon and Gemini 4 Hydrogen through OpenRouter, Kimi K3.1 Pro, and the three Mistral models through Mistral's own API send each call whole: they get Gemini's, which write a long file in parts (Q273). Kimi does send many deltas, but all at once at the end of the call (36.7 thousand characters in 0.8 s after the model's silence), so the preview would wait as with a call sent whole.
- **The times vary from 34 s to 262 s for the same page.** Devstral 2 (34 s), Mistral Medium 3.5 (38 s) and GPT-6.1 Terra (62 s) are the fastest; Qwen3.8 Max the slowest (262 s, two cards of questions and three looks). The cost of the page goes from $0.02 (Devstral 2) to $0.25 (Gemini 4 Neon).
- **Each provider's search works**, as Q763 asks, in a request of its own. OpenRouter's web plugin answers in 2 to 9 s for $0.01 to $0.02, its sources in `url_citation` annotations of the stream; for GPT it uses OpenAI's own search. Mistral's `web_search` is a tool of its Conversations API (`/v1/conversations`), not of the chat completions pi-ai uses: a request of Spaka's own. Medium 3.5 cites its sources in its answer (`tool_reference`); Large 4, which searched six times, cites none there, and its sources are read from the search results (`tool.execution`). **Devstral 2 cannot search there**: Mistral answers "Model devstral-2512 is currently not in use" on the Conversations API. Its website's searches can be made by another model of the same key, Mistral Medium 3.5.
- **Both image models of Q764 work through OpenRouter, by two routes.** Nano Banana 2.1 through OpenRouter's chat completions, as pi-ai does it, in the shape asked for (16:9 at 2K: 2752×1536). GPT Image 2 is refused there ("cannot be used with the chat/completions endpoint") and works through OpenRouter's `/api/v1/images/generations`, which pi-ai 1.6.0 does not call: 2048×1152.
- **Mistral Small 4 names ordinary first sentences, not all of them.** It named three of four sentences in 1.2 to 2.3 s; a sentence that asks the agent for questions first got a question back, so the website keeps the name drawn from the sentence (Q408's fallback). Medium 3.5 named all four. GPT-6.1 Terra named every one, in 0.9 to 3.2 s.
- **A model with only `off` and `high` turns the naming's `minimal` into `high`** (`clampThinkingLevel`): Mistral Small 4 and Medium 3.5 have no lower level. Naming should ask for none there.

## The turn

One request to each model, in an empty folder, with Spaka's file tools (Write, Edit, Read, Glob, Grep), the question card and a look at the page that answers with a picture of a page and no problem found. The instructions are those for OpenAI's family, without skills, search or shell; the effort medium, or the nearest pi-ai gives a model without it: high for Kimi K3.1 Pro and Mistral Medium 3.5, none for Devstral 2. The card was answered with its first choice.

> Fais la page d'accueil de Pétale, une fleuriste à Nantes (12 rue Kervégan, ouvert du mardi au samedi, 9 h 30 – 19 h). Avant de commencer, pose-moi une question avec ta carte de questions sur l'ambiance que je veux. Puis construis la page, et regarde-la une fois dans l'aperçu avant de finir.

| Model | Account | Arguments | Time | First write | Cost | Calls | The page |
|---|---|---|---|---|---|---|---|
| GPT-6.2 Sol | OpenRouter | streamed (8.6 k characters over 34 s) | 78 s | 9 s | $0.11 | 3 Write, 1 card, 1 look | 3 files, 16.5 kB |
| GPT-6.1 Terra | OpenRouter | streamed (13.1 k over 44 s) | 62 s | 11 s | $0.04 | 2 Write, 1 card, 1 look | 2 files, 13.3 kB |
| Gemini 4 Neon | OpenRouter | whole | 117 s | 98 s | $0.25 | 4 Write, 1 card, 1 look | 4 files, 25.5 kB |
| Gemini 4 Hydrogen | OpenRouter | whole | 87 s | 21 s | $0.15 | 14 Write, 2 cards, 1 look | 15 files, with two datasources |
| Kimi K3.1 Pro | OpenRouter | all at once at the end (36.7 k in 0.8 s) | 126 s | 28 s | $0.16 | 3 Write, 1 card, 1 look | 3 files, 40 kB |
| Qwen3.8 Max | OpenRouter | streamed (17.6 k over 90 s) | 262 s | 45 s | $0.21 | 12 Write, 1 Edit, 2 cards, 3 looks | 13 files, a script and a datasource |
| Mistral Large 4 | Mistral | whole | 118 s | 93 s | $0.04 | 9 Write, 2 cards, 2 looks | 10 files, a datasource |
| Mistral Medium 3.5 | Mistral | whole | 38 s | 6 s | $0.06 | 13 Write, 1 card, 1 look | 14 files, two datasources |
| Devstral 2 | Mistral | whole | 34 s | 4 s | $0.02 | 2 Write, 1 card, 2 looks | 2 files, 16.7 kB |

The only call refused in all the turns was a Read of the web-design skill, which the probe does not provide. Mistral Medium 3.5's turn ended on "Now the images for Pétale." without making any, the page complete otherwise. pi-ai left the look's picture out for Devstral 2, which reads no image; Devstral answered from the look's text.

Qwen3.8 Max is `qwen/qwen3.8-max-0902` in OpenRouter's catalog: there is no `qwen3.8-max` without a date.

## The efforts

As pi-ai gives them (`getSupportedThinkingLevels`), with those Spaka names (low, medium, high, xhigh, max):

| Model | pi-ai | Spaka |
|---|---|---|
| GPT-6.2 Sol | low … max | low, medium, high, xhigh, max |
| GPT-6.1 Terra | off, low … max | low, medium, high, xhigh, max |
| Gemini 4 Neon, Gemini 4 Hydrogen | low … xhigh | low, medium, high, xhigh |
| Kimi K3.1 Pro | off, low, high, max | low, high, max |
| Qwen3.8 Max | minimal, low … xhigh | low, medium, high, xhigh |
| Mistral Large 4 | low, medium, high | low, medium, high |
| Mistral Medium 3.5, Mistral Small 4 | off, high | high |
| Devstral 2 | off | none |

## The search

The same question to each: "Horaires d'ouverture et adresse du Jardin des Plantes de Nantes".

| Model | Route | Time | Sources | Cost |
|---|---|---|---|---|
| GPT-6.2 Sol | OpenRouter, `plugins: [{ id: "web" }]` | 4.5–5.2 s | 1 | $0.02–0.03 |
| Gemini 4 Neon | OpenRouter, the same | 8.7 s | 5 | $0.02 |
| Kimi K3.1 Pro | OpenRouter, the same | 2.4–4.7 s | 5 | $0.01 |
| Mistral Medium 3.5 | Mistral, `/v1/conversations` with `tools: [{ type: "web_search" }]` | 4.2–4.4 s | 7 | not given back |
| Mistral Large 4 | the same | 19.3 s (six searches) | none in the answer; listed in each search's results | not given back |
| Devstral 2 | the same | refused: "not in use" | | |

OpenRouter gives a request's whole cost back in its usage, the search included (`server_tool_use_details.web_search_requests`). Mistral gives back the search's tokens (`connector_tokens`, 6.7 to 29 thousand) but no price.

## The images

| Model | Route | Shape asked | Image | Time | Cost |
|---|---|---|---|---|---|
| Nano Banana 2.1 | chat completions, `modalities` and `image_config: { aspect_ratio: "16:9", image_size: "2K" }` | 16:9 | JPEG 2752×1536 | 13.6 s | $0.016 |
| GPT Image 2 | `/api/v1/images/generations`, `size: "2048x1152"` | 16:9 | PNG 2048×1152 | 10.5 s | $0.005 |

Both images were good: a bouquet of pink peonies on a wooden counter, as asked.

## What happened along the way

- The first run sent six OpenRouter turns at once: two of them were refused, "This request would exceed your available credits given your current in-flight requests" (402, `in_flight_budget_exhausted`). OpenRouter holds back, for each request in flight, the most it could cost; one at a time they went through. A maker with little credit on OpenRouter may meet it, and the error reads as a refused key: slice 1 should tell it apart.
- Mistral's account first refused every chat request, "You need a subscription to access this API" (402) and Large 4 "not available in your subscription tier" (403), until Matt set its billing up. The Conversations API with Medium 3.5 already answered before. A maker's free Mistral key will meet the same refusals.
- Once, with the three Mistral turns run together, the probe's process ran out of memory while reading a stream, after 286 s. Run one at a time, the three turns went through; the cause was not found.
