# OpenRouter and Mistral, two more keys for Spaka's harness

Issue [#151](https://github.com/get-spaka/spaka/issues/151). Decisions Q761-Q765 (`docs/v2.0-decisions.md`, section "Other models, in Spaka's own harness").

## Status (2026-12-08): all slices done

| Slice | Done | Commits |
|---|---|---|
| 0. The probe: each listed model tried with real keys | 2026-12-08 | d8cb1356 |
| 1. The two accounts and their models, on the app's side | 2026-12-08 | 43c2fe47 |
| 2. The instructions follow the model | 2026-12-08 | 2db81a31 |
| 3. A model with no effort and no images (Devstral 2) | 2026-12-08 | 33377333 |
| 4. Each provider's web search | 2026-12-08 | 846e4a71 |
| 5. `generate_image` on OpenRouter | 2026-12-08 | b2a054a0 |
| 6. The visual proposals | 2026-12-08 | the canvas https://claude.ai/artifact/CVwQmG7tKjhQW3tnD36ZKs; Q782-Q784 |
| 7. The screens | 2026-12-08 | b7c0ea4a, 0cc234a6, 37b9f35b |
| 8. The help, the site, privacy | 2026-12-08 | the home grid: https://claude.ai/artifact/SccMhiNWVGJgArsuqiJ5NL, Q786; e6bf9e49, 33f55e02 |
| 9. The real checks and the release | 2026-12-08 | 3078bba8 and this record |

## What Matt chose (2026-12-06)

- **Q761, OpenRouter**: a short list, written by hand in `models.json`: GPT-6.2 Sol by default, GPT-6.1 Terra, Gemini 4 Neon, Gemini 4 Hydrogen, Kimi K3.1 Pro and Qwen3.8 Max. No Claude, which stays on the Agent SDK. A model that fails Spaka's tasks in the probe leaves the list.
- **Q762, Mistral**: Mistral Large 4 by default, Mistral Medium 3.5 and Devstral 2; Mistral Small 4 names the websites.
- **Q763, search**: each provider's own, as in Q276: OpenRouter's web plugin and the `web_search` tool of Mistral's Conversations API. No search if one of them doesn't hold up.
- **Q764, images**: `generate_image` on OpenRouter, Nano Banana 2.1 by default, and GPT Image 2.
- **Q765, the family**: the instructions and the tools follow the model, not the account (written by Matt in the issue).

Proposed by the agent, without a question: GPT-6.1 Terra names the websites made on OpenRouter (the small model of the list, as on an OpenAI key); in a new website's fallback order (Q413-Q414), OpenRouter then Mistral come after Vertex AI.

## What is already there

- `@earendil-works/pi-ai` 1.6.0 has both providers: `providers/openrouter` (417 chat models, 74 image models, the `openai-completions` API, `anthropic-messages` for Claude) and `providers/mistral` (34 models, the `mistral-conversations` API). OpenRouter's six models and Mistral's three are there, with their prices: no `like` to declare.
- OpenRouter restricts the catalog to what the key can use (`personalizeOpenRouterCatalog`, `GET /models/user`); Spaka's list stays the one in `models.json`.
- Spike 3 ran Pi on OpenRouter: GPT-6.1 Sol complete in 56 s (92 s on ChatGPT Plus); Gemini 4 Hydrogen sends its tool calls there in one block (`docs/spikes/harnesses.md`, section OpenRouter).
- The code that assumes four accounts: `PI_ACCOUNTS`, `familyOf()` and `CATALOGS` (`apps/desktop/src/main/agent/pi/models.ts`), `PiAccounts` and `KeyAccount` (`pi/accounts.ts`), `AGENT_ACCOUNTS`, `KeyAccount` and `AgentStatus.accounts` (`shared/ipc.ts`), the check in `agent:set-key` (`main/index.ts`), `NAMING_DEFAULTS` (`agent/naming.ts`), `IMAGE_ACCOUNTS` and `IMAGE_MODELS` (`shared/image-models.ts`), `images/generate.ts`, `canSearch()`, `withSearch()` and `sourcesIn()` (`pi/web-search.ts`), the Accounts page and `accountLine()` (`renderer/settings/SettingsPanel.tsx`), the first sign-in panel (`renderer/components/SignInPanel.tsx`).

## The slices

### 0. The probe

A script outside the app, with Matt's keys in `.env` (`OPENROUTER_API_KEY`, `MISTRAL_API_KEY`, as in Q438), which measures for each of the nine models:
- a tool call's arguments: streamed as they are written or sent in one block (which decides its family, Q765);
- a real turn with Spaka's tools (Write, Edit, the question, the look at the page): valid calls, files written, time until the complete page;
- the efforts pi-ai gives it;
- search: OpenRouter's web plugin and Mistral's `web_search`, each in a request of its own as today, with its sources;
- an image through OpenRouter's image API, in the format asked for.

The report goes into `docs/spikes/openrouter-mistral.md`. A model that fails is reported to Matt before slice 1.

**What it found (2026-12-08)**, for the slices below: none of the nine fails. GPT-6.2 Sol, GPT-6.1 Terra and Qwen3.8 Max (`qwen/qwen3.8-max-0902`) stream a call's arguments; the two Gemini, Kimi K3.1 Pro and the three Mistral models send each call whole, so they take Gemini's family (slice 2). Devstral 2 cannot search on Mistral's Conversations API (slice 4: Mistral Medium 3.5 searches for it, on the same key). Mistral Large 4 cites its sources only in its searches' results. GPT Image 2 goes through OpenRouter's `/api/v1/images/generations`, not pi-ai (slice 5). OpenRouter refuses a request beyond the credit held for those in flight (402, `in_flight_budget_exhausted`), which must not read as a refused key (slice 1). Mistral Small 4 and Medium 3.5 have only `off` and `high`: the naming asks for no effort there (slice 1).

### 1. The two accounts and their models

- `openrouter` and `mistral` in `AGENT_ACCOUNTS`, `PI_ACCOUNTS`, `KeyAccount`, `AgentStatus.accounts`, `CATALOGS` and `models.json`, with their `default`.
- `openrouterProvider()` and `mistralProvider()` declared in `PiAccounts`; their keys in `keys.bin` (the Vault), never read from the environment; `connected()` and `apiKey()`.
- An OpenRouter model id has two slashes (`openrouter/openai/gpt-6.2-sol`): `accountOf()` and `parseModelId()` cut at the first, to be checked by a test.
- `NAMING_DEFAULTS`: `openrouter/openai/gpt-6.1-terra` and `mistral/mistral-small-2603`.
- Tests: `models.test.ts`, the accounts, `naming.test.ts`, `usableModel()` in the fallback order.

### 2. The instructions follow the model

- `familyOf(account, model)`: the family according to what the probe measured for each model (Gemini through OpenRouter: `gemini`, its writes in parts).
- `session.ts` reads the family at the start and when the model changes (today when the account changes): going from GPT to Gemini on the same OpenRouter key changes the instructions and the tools.
- Tests: `session.test.ts`, `tools.test.ts`.

### 3. A model with no effort and no images

Devstral 2 is the first model offered without reasoning or reading images.
- The effort menu: today an empty list falls back to every effort (`model.tsx`, `Conversation.tsx`); it must show none.
- The look at the page (Q314): send no image to a model that reads none; the tool gives it what it can without the image, or is not offered. The choice is made on what the probe showed.
- The images the maker attaches in the conversation, same rule.

As built: pi-ai already replaces a picture with a line for a model that reads none, in a tool's result ("tool image omitted") as in the maker's message; Devstral 2 looked twice in the probe and answered from the look's text. So the look stays offered. `ModelChoice.images` is false for such a model, for the screens of slice 7; the effort menu is left out for a model with no effort until slice 6 chooses its look.

### 4. Web search

- `canSearch()` recognizes OpenRouter and Mistral; `withSearch()` adds the web plugin to OpenRouter's request and the `web_search` tool to Mistral's; `sourcesIn()` reads their citations.
- Tests on recorded streams, like Google's and OpenAI's.

As built: Mistral's search is a request of Spaka's own to `/v1/conversations`, which pi-ai does not call; Devstral 2, refused there, searches with Mistral Medium 3.5 on the same key. Checked with the real keys (`SPAKA_REAL_PI=1`, `web-search.test.ts`) on 2026-12-08: OpenRouter with GPT-6.2 Sol 6.5 s and 2 sources for $0.05; Mistral Medium 3.5 4.6 s, 2 sources; Mistral Large 4 30 s, 23 sources from its searches' results, its tokens $0.003 (Mistral gives no price for the search itself).

### 5. `generate_image` on OpenRouter

- `openrouter` in `IMAGE_ACCOUNTS`, `IMAGE_MODELS` with Nano Banana 2.1 by default and GPT Image 2; `images/generate.ts` goes through OpenRouter's image API.
- Tests: `imageModelFor()`, and generation on a recorded answer.

As built: Nano Banana 2.1 through OpenRouter's chat completions with `image_config`, GPT Image 2 through its `/api/v1/images/generations`; OpenRouter gives GPT Image 2 no edit, so an image made from others is Nano Banana 2.1's there (Q781). Checked with the real key on 2026-12-08 (`generate.real.test.ts`): each model generates, then retouches.

### 6. The visual proposals

A page published as an artifact, in the app's look, light and dark, two to four versions side by side, the recommended one first:
- the Accounts page with six accounts (where the two keys go, and where to find each key);
- the first sign-in panel;
- the model menu, with an OpenRouter group of six models and a model with no effort.

Matt picks one per screen; his choices take the next numbers.

### 7. The screens

The chosen version, built; the texts in `shared/strings/en.ts`, in the voice of `VOICE.md`; the settings e2e saves and removes each key.

As built (Q782-Q784): the welcome's `AccountList` in two lists, also on the start screen with no working account; OpenRouter's and Mistral AI's logos from Lobe Icons, as the others; Settings › Accounts' API keys with four rows and Get a key; the account's name is now "Mistral AI". `accounts.e2e.ts` saves and removes both keys in the settings; `welcome.e2e.ts` checks the two lists.

### 8. The help, the site, privacy

- The help: `connect-your-ai.md` in English and French, with the `writing-help` skill; the FAQ if it names the providers.
- The site: the providers in `apps/site/src/i18n/{en,fr}.ts` (the home page's YourAI section).
- Privacy: `legal/{en,fr}/privacy.md` says who the messages go to; OpenRouter passes them on to the model's provider.
- The agent's `spaka-help` skill.

### 9. The real checks and the release

- `e2e/agent-pi.e2e.ts` on each key, with `SPAKA_REAL_PI_OPENROUTER` and `SPAKA_REAL_PI_MISTRAL` like `SPAKA_REAL_PI_OPENAI` today: a complete website, a search, an image on OpenRouter.
- The measurements noted in the decisions' "Not verified yet" section, then removed once done.
- A changeset for each PR that touches the app, with a `Notes:` paragraph for the maker.

As built: `e2e/agent-pi.e2e.ts` runs on each key with `SPAKA_REAL_PI_OPENROUTER=1` or `SPAKA_REAL_PI_MISTRAL=1`, and on OpenRouter adds a generated image. Both passed on 2026-12-08:

- GPT-6.2 Sol through OpenRouter: the site in 91 s (28 calls), 2 searches with the web plugin, the maker's hand edit kept, one image by Nano Banana 2.1 into `media/`. 6 checks passed.
- Mistral Large 4: the site in 250 s (71 calls), 2 searches with Mistral's own, the hand edit kept. 5 checks passed (Google's suggestions and the image are not this account's).

## Risks

- **Mistral and strict tools**: pi-ai leaves them off, because Mistral Large 4 can stay silent for several minutes before a strict call. Malformed arguments are therefore possible: the probe will tell.
- **Kimi K3.1 Pro and Qwen3.8 Max** have never run in Spaka; Q761 provides that a model that fails leaves the list.
- **OpenRouter's web plugin** is billed on top of the tokens; the price of a search is to be noted in the probe's report.
