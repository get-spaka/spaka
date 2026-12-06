# OpenRouter et Mistral, deux clés de plus pour le harnais de Spaka

Issue [#151](https://github.com/get-spaka/spaka/issues/151). Décisions Q761-Q765 (`docs/v2.0-decisions.md`, section « Other models, in Spaka's own harness »).

## État (2026-12-06) : conçu, rien de construit

| Tranche | Fait | Commits |
|---|---|---|
| 0. La sonde : chaque modèle listé essayé avec de vraies clés | | |
| 1. Les deux comptes et leurs modèles, côté app | | |
| 2. Les instructions suivent le modèle | | |
| 3. Un modèle sans effort ni images (Devstral 2) | | |
| 4. La recherche web de chaque fournisseur | | |
| 5. `generate_image` sur OpenRouter | | |
| 6. Les propositions visuelles | | |
| 7. Les écrans | | |
| 8. L'aide, le site, la confidentialité | | |
| 9. Les essais réels et la release | | |

## Ce que Matt a choisi (2026-12-06)

- **Q761, OpenRouter** : une liste courte, écrite à la main dans `models.json` : GPT-6.2 Sol par défaut, GPT-6.1 Terra, Gemini 4 Neon, Gemini 4 Hydrogen, Kimi K3.1 Pro et Qwen3.8 Max. Pas de Claude, qui reste sur l'Agent SDK. Un modèle qui échoue aux tâches de Spaka à la sonde sort de la liste.
- **Q762, Mistral** : Mistral Large 4 par défaut, Mistral Medium 3.5 et Devstral 2 ; Mistral Small 4 nomme les sites.
- **Q763, la recherche** : celle de chaque fournisseur, comme Q276 : le plugin web d'OpenRouter et l'outil `web_search` de l'API Conversations de Mistral. Sans recherche si l'une ne tient pas.
- **Q764, les images** : `generate_image` sur OpenRouter, Nano Banana 2.1 par défaut, et GPT Image 2.
- **Q765, la famille** : les instructions et les outils suivent le modèle, pas le compte (écrit par Matt dans l'issue).

Proposé par l'agent, sans question : GPT-6.1 Terra nomme les sites faits sur OpenRouter (le petit modèle de la liste, comme sur une clé OpenAI) ; dans l'ordre de repli d'un nouveau site (Q413-Q414), OpenRouter puis Mistral viennent après Vertex AI.

## Ce qui est déjà là

- `@earendil-works/pi-ai` 1.6.0 a les deux fournisseurs : `providers/openrouter` (417 modèles de chat, 74 d'images, l'API `openai-completions`, `anthropic-messages` pour Claude) et `providers/mistral` (34 modèles, l'API `mistral-conversations`). Les six modèles d'OpenRouter et les trois de Mistral y sont, avec leurs prix : pas de `like` à déclarer.
- OpenRouter restreint le catalogue à ce que la clé peut utiliser (`personalizeOpenRouterCatalog`, `GET /models/user`) ; la liste de Spaka reste celle de `models.json`.
- Le spike 3 a fait tourner Pi sur OpenRouter : GPT-6.1 Sol complet à 56 s (92 s sur ChatGPT Plus) ; Gemini 4 Hydrogen y envoie ses appels d'outils d'un bloc (`docs/spikes/harnesses.md`, section OpenRouter).
- Le code qui suppose quatre comptes : `PI_ACCOUNTS`, `familyOf()` et `CATALOGS` (`apps/desktop/src/main/agent/pi/models.ts`), `PiAccounts` et `KeyAccount` (`pi/accounts.ts`), `AGENT_ACCOUNTS`, `KeyAccount` et `AgentStatus.accounts` (`shared/ipc.ts`), la vérification de `agent:set-key` (`main/index.ts`), `NAMING_DEFAULTS` (`agent/naming.ts`), `IMAGE_ACCOUNTS` et `IMAGE_MODELS` (`shared/image-models.ts`), `images/generate.ts`, `canSearch()`, `withSearch()` et `sourcesIn()` (`pi/web-search.ts`), la page Accounts et `accountLine()` (`renderer/settings/SettingsPanel.tsx`), le panneau de première connexion (`renderer/components/SignInPanel.tsx`).

## Les tranches

### 0. La sonde

Un script hors de l'app, avec les clés de Matt dans `.env` (`OPENROUTER_API_KEY`, `MISTRAL_API_KEY`, comme Q438), qui mesure pour chacun des neuf modèles :
- les arguments d'un appel d'outil : envoyés au fil de l'écriture ou d'un bloc (ce qui décide de sa famille, Q765) ;
- un tour réel avec les outils de Spaka (Write, Edit, la question, le regard sur la page) : appels valides, fichiers écrits, temps jusqu'à la page complète ;
- les efforts que pi-ai lui donne ;
- la recherche : le plugin web d'OpenRouter et le `web_search` de Mistral, chacun dans une requête à part comme aujourd'hui, avec ses sources ;
- une image par l'API d'images d'OpenRouter, au format demandé.

Le rapport va dans `docs/spikes/openrouter-mistral.md`. Un modèle qui échoue est signalé à Matt avant la tranche 1.

### 1. Les deux comptes et leurs modèles

- `openrouter` et `mistral` dans `AGENT_ACCOUNTS`, `PI_ACCOUNTS`, `KeyAccount`, `AgentStatus.accounts`, `CATALOGS` et `models.json`, avec leur `default`.
- `openrouterProvider()` et `mistralProvider()` déclarés dans `PiAccounts` ; leurs clés dans `keys.bin` (le Vault), jamais lues dans l'environnement ; `connected()` et `apiKey()`.
- Un identifiant de modèle OpenRouter a deux barres (`openrouter/openai/gpt-6.2-sol`) : `accountOf()` et `parseModelId()` coupent à la première, à vérifier par un test.
- `NAMING_DEFAULTS` : `openrouter/openai/gpt-6.1-terra` et `mistral/mistral-small-2603`.
- Tests : `models.test.ts`, les comptes, `naming.test.ts`, `usableModel()` dans l'ordre de repli.

### 2. Les instructions suivent le modèle

- `familyOf(account, model)` : la famille selon ce que la sonde a mesuré pour chaque modèle (Gemini via OpenRouter : `gemini`, ses écritures en parties).
- `session.ts` lit la famille au début et quand le modèle change (aujourd'hui quand le compte change) : passer de GPT à Gemini sur la même clé OpenRouter change d'instructions et d'outils.
- Tests : `session.test.ts`, `tools.test.ts`.

### 3. Un modèle sans effort ni images

Devstral 2 est le premier modèle proposé sans raisonnement ni lecture d'images.
- Le menu des efforts : aujourd'hui une liste vide retombe sur tous les efforts (`model.tsx`, `Conversation.tsx`) ; il faut n'en montrer aucun.
- Le regard sur la page (Q314) : ne pas envoyer d'image à un modèle qui n'en lit pas ; l'outil lui rend ce qu'il peut sans l'image, ou n'est pas proposé. Le choix se fait sur ce que la sonde a montré.
- Les images jointes par le créateur dans la conversation, même règle.

### 4. La recherche web

- `canSearch()` reconnaît OpenRouter et Mistral ; `withSearch()` ajoute le plugin web à la requête d'OpenRouter et l'outil `web_search` à celle de Mistral ; `sourcesIn()` lit leurs citations.
- Tests sur des flux enregistrés, comme ceux de Google et d'OpenAI.

### 5. `generate_image` sur OpenRouter

- `openrouter` dans `IMAGE_ACCOUNTS`, `IMAGE_MODELS` avec Nano Banana 2.1 par défaut et GPT Image 2 ; `images/generate.ts` passe par l'API d'images d'OpenRouter.
- Tests : `imageModelFor()`, et la génération sur une réponse enregistrée.

### 6. Les propositions visuelles

Une page publiée en artefact, dans l'allure de l'app, en clair et en sombre, deux à quatre versions côte à côte, la recommandée d'abord :
- la page Accounts avec six comptes (où vont les deux clés, et où trouver chaque clé) ;
- le panneau de première connexion ;
- le menu des modèles, avec un groupe OpenRouter de six modèles et un modèle sans effort.

Matt en choisit une par écran ; ses choix prennent les numéros suivants.

### 7. Les écrans

La version choisie, construite ; les textes dans `shared/strings/en.ts`, dans la voix de `VOICE.md` ; le e2e des réglages enregistre et retire chaque clé.

### 8. L'aide, le site, la confidentialité

- L'aide : `connect-your-ai.md` en anglais et en français, avec la skill `writing-help` ; la FAQ si elle cite les fournisseurs.
- Le site : les fournisseurs dans `apps/site/src/i18n/{en,fr}.ts` (la section YourAI de l'accueil).
- La confidentialité : `legal/{en,fr}/privacy.md` dit à qui partent les messages ; OpenRouter les fait passer au fournisseur du modèle.
- La skill `spaka-help` de l'agent.

### 9. Les essais réels et la release

- `e2e/agent-pi.e2e.ts` sur chaque clé, avec `SPAKA_REAL_PI_OPENROUTER` et `SPAKA_REAL_PI_MISTRAL` comme `SPAKA_REAL_PI_OPENAI` aujourd'hui : un site complet, une recherche, une image sur OpenRouter.
- Les mesures notées dans la section « Not verified yet » des décisions, puis retirées une fois faites.
- Un changeset par PR qui touche l'app, avec un paragraphe `Notes:` pour le créateur.

## Risques

- **Mistral et les outils stricts** : pi-ai les laisse désactivés, car Mistral Large 4 peut rester muet plusieurs minutes avant un appel strict. Les arguments malformés sont donc possibles : la sonde le dira.
- **Kimi K3.1 Pro et Qwen3.8 Max** n'ont jamais tourné dans Spaka ; Q761 prévoit qu'un modèle qui échoue sorte de la liste.
- **Le plugin web d'OpenRouter** est facturé en plus des tokens ; le prix d'une recherche est à noter dans le rapport de la sonde.
