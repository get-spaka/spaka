# Clair et sombre : deux modes, les palettes du site, le choix du visiteur

## État (2026-11-29) : tranches 0 à 7 faites ; à commiter

| Tranche | Fait | Commits |
|---|---|---|
| 0. Les propositions visuelles et les choix de Benjamin | ✅ | [propositions](https://claude.ai/artifact/N5Xvaqx9GDYB3vdvLM2wRN), [placement de Modes](https://claude.ai/artifact/5CLU5urNKzrFSz6x2QGNiT), [Save as a palette](https://claude.ai/artifact/RdwnE9FU3LqUNyf9dtMuNb) |
| 1. Les décisions (Q564-Q570), l'ADR 0017, ce plan | ✅ | (à commiter) |
| 2. Le runtime : le bloc sombre déplié par `themeStyle()`, le script d'en-tête, les attributs épargnés par l'aperçu | ✅ | (à commiter) ; `modes.test.ts`, `theme.test.ts`, `scripts.test.ts`, e2e `modes` (export statique sur un appareil clair puis sombre, choix du visiteur gardé d'une visite à l'autre, mode de l'aperçu gardé à un nouveau rendu) |
| 3. La lecture et l'écriture du thème : deux blocs dans `theme-file.ts`, l'IPC avec le mode | ✅ | (à commiter) ; `theme-file.test.ts`, e2e `modes` (lecture et écriture de chaque mode ; un site dont le bloc sombre est retiré ne montre plus de mode) |
| 4. Les palettes du site : leur fichier, l'IPC, les vignettes, « Save as a palette » et la note Undo | ✅ | (à commiter) ; `palette-library.test.ts`, `history.test.ts`, e2e `theme-palettes` |
| 5. L'onglet Thème : la section Modes, les demandes à l'agent, le sélecteur Light / Dark, « Both modes » | ✅ | (à commiter) ; e2e `modes` (le sélecteur, les vignettes filtrées, l'aperçu qui montre le mode réglé puis le sien) et `theme-palettes` (un seul mode : une liste, les deux demandes de palette, le bouton des deux modes en tête) |
| 6. L'agent : `save_palette`, les instructions, la skill web-design (la question au maker, le switch et le menu) | ✅ | (à commiter) ; `save-palette.test.ts`, `tools.test.ts`, `session.test.ts` |
| 7. Un essai avec un vrai agent | ✅ Claude, ⏳ Gemini | (à commiter) ; e2e `agent-modes` (voir plus bas) |

## Contexte

Un site n'avait qu'une palette. Le bouton « Ask for a dark palette » demandait à l'agent de la remplacer, et la palette sombre n'apparaissait nulle part parmi les vignettes : un clic sur une autre l'effaçait. Benjamin a demandé trois choses :

- deux demandes, une palette claire et une palette sombre ;
- des palettes gardées ;
- des sites qui proposent les deux modes, avec dans l'onglet Thème le réglage de chacun.

## Ce qui est décidé

Voir `docs/v2.0-decisions.md`, section « Light and dark » (Q564-Q570), et l'[ADR 0017](../adr/0017-light-and-dark-in-one-theme-css.md). En bref :

- **Les deux états.** Un site a un seul mode, ou Light & dark : c'est tout ce qui se règle. La façon dont le visiteur obtient son mode est écrite dans le site par l'agent ; ce n'est pas un réglage.
- **La section Modes**, en tête de l'onglet :
  - un seul mode : « This website has one mode. », le bouton « Give the website light & dark », et une ligne qui dit ce que voient les visiteurs et ce que fait l'agent ;
  - Light & dark : le sélecteur Light / Dark, et « To go back to one mode, ask in the conversation. ».
- **Revenir à un seul mode** ne se fait pas dans l'onglet. On le demande dans la conversation, et l'agent retire le bloc sombre ainsi que le switch ou le menu du site.
- **Les palettes**, en deux groupes :
  - « This website's » : Site's own, puis celles que l'agent ou le maker ont enregistrées ;
  - « Spaka's » : les douze de Spaka.

  Jamais celles d'un autre site. Sur un site Light & dark, seules les palettes du mode réglé sont montrées ; une lune marque les palettes sombres.
- **Les demandes à l'agent, sous les palettes** : sur un site à un seul mode, « Ask for a light palette » et « Ask for a dark palette », qui remplacent la palette du site ; sur un site Light & dark, une seule demande, pour le mode réglé.
- **Les couleurs retouchées** (Q570) :
  - « Save as a palette », à droite de Colors, les garde parmi les palettes du site ;
  - les palettes du site se retouchent sur place ;
  - choisir une autre palette remplace les retouches non enregistrées, avec une note « … · Undo ».
- **Le choix du visiteur.** L'agent demande au maker comment les visiteurs obtiennent leur mode : en suivant l'appareil, ou par un switch clair/sombre, ou par un menu clair/sombre/appareil, dans le header ou dans le footer. Le choix du visiteur est gardé dans `localStorage` et appliqué avant le premier affichage.

## Ce qui est construit

### 2. Le runtime

- `packages/runtime/src/theme.ts`, `themeStyle()` :
  - reprend le bloc `:root[data-spaka-mode="dark"]` dans `@media (prefers-color-scheme: dark) { :root:not([data-spaka-mode="light"]) }`, avec son `color-scheme` ;
  - ajoute `--spaka-modes: 2`, qui dit au script que le site a deux modes ;
  - la variante `dark:` de Tailwind suit `data-spaka-mode-shown`.

  `darkBlock()` et `hasLightAndDark()` lisent `theme.css`.
- `packages/runtime/src/modes.ts` :
  - un script synchrone qui lit `localStorage["spaka-mode"]` dans un try/catch ;
  - il pose `data-spaka-mode` (le choix du visiteur) et `data-spaka-mode-shown` (le mode montré) ;
  - il répond aux `[data-spaka-mode-set="light|dark|device|toggle"]` et aux `select[data-spaka-mode]` ;
  - `window.__spakaMode` sert à l'aperçu.
- `head.ts` : le script vient juste après le thème. Il est toujours présent dans l'aperçu ; dans un export, seulement quand le thème a un bloc sombre (`exportHead(theme, assets)`). Ses appelants sont `hosts/site.ts` et le builder statique.
- `apps/desktop/src/preload/preview.ts` :
  - un nouveau rendu garde les deux attributs ;
  - un message `{ type: "mode" }` montre un mode sans le garder ;
  - `setTheme` recalcule le mode.

### 3. La lecture et l'écriture du thème

- `apps/desktop/src/main/theme/theme-file.ts` :
  - `readTheme(css, mode)` : en sombre, les couleurs du bloc sombre par-dessus les valeurs communes ;
  - `writeTheme(css, values, mode)` : en sombre, les couleurs vont dans le bloc sombre et le reste dans `:root`. Le bloc sombre est écrit en fin de fichier, à la première couleur sombre ;
  - `hasDarkMode` et `themeColors`.
- `apps/desktop/src/main/index.ts` :
  - `theme:get(mode)` dit aussi `lightAndDark` ;
  - `theme:show(values, mode)`, `theme:apply(values, own, mode)` et `theme:show-mode`.

### 4. Les palettes du site

- **La bibliothèque.** `apps/desktop/src/main/theme/palette-library.ts` gère un fichier `palettes.json` par site, dans `projects.dataFor(id)`, à côté d'`own-palette.json` (`paletteLibraryFor` dans `index.ts`) :
  - chaque palette a un id, un nom, sombre ou non, ses seules couleurs `--theme-color-*` et sa date ;
  - la dernière enregistrée vient en premier ;
  - les mêmes couleurs ne sont pas gardées deux fois, et un nom déjà pris reçoit un numéro ;
  - `update` retouche une palette sans changer son nom ni sa place.
- **L'IPC** : `palettes:list`, `palettes:save(colors, name)` (sombre ou non d'après la clarté du fond) et `palettes:update(id, colors)`.
- **Site's own** a sa version sombre, `own-palette-dark.json`. Par défaut, ce sont les couleurs du premier bloc sombre écrit par l'agent (`firstByAgent(path, hasDarkMode)` dans `history.ts`).
- **Dans `ThemeTab.tsx`** :
  - les deux groupes « This website's » et « Spaka's » ;
  - « Save as a palette » dans le titre de Colors quand aucune vignette ne correspond aux couleurs. La copie est nommée d'après la palette de Spaka d'où part la retouche (« Forest, edited »), sinon « My palette » ;
  - la note « Your changes to Forest were replaced · Undo », qui appelle `history:undo` et se ferme au bout de 8 secondes.

### 5. L'onglet Thème

- **La section Modes**, en tête de `apps/desktop/src/renderer/components/ThemeTab.tsx` :
  - un seul mode : `one-mode`, puis `ask-both` (« Give the website light & dark ») et sa ligne ;
  - Light & dark : le sélecteur (`mode-light`, `mode-dark`) et `modes-back`.
- **Les demandes sous les palettes** : `ask-light` et `ask-dark` côte à côte sur un site à un seul mode ; `ask-mode` (le mode réglé) sur un site Light & dark.
- **« Both modes »** est placé au-dessus de Shape et des polices, qui servent aux deux modes.
- **L'aperçu** montre le mode réglé et retrouve le sien quand on quitte l'onglet.
- **Les textes** : `apps/desktop/src/shared/strings/en.ts` contient les messages à l'agent ; `Conversation.tsx` envoie celui que l'onglet lui passe et revient sur la conversation.

### 6. L'agent

- **L'outil `save_palette({ name, place: "root" | "dark", colors })`**, dans `apps/desktop/src/main/agent/spaka-tools.ts` et `apps/desktop/src/main/theme/save-palette.ts` :
  - il exige les douze couleurs, sinon rien n'est écrit ;
  - il écrit le bon bloc de `theme.css` et range la palette parmi celles du site ;
  - il nomme les couleurs difficiles à lire.

  L'outil a son libellé dans l'activité. Il est refusé en mode plan, comme les autres outils qui écrivent, et un rejeu le refait pour de vrai.
- **`apps/desktop/src/main/agent/instructions.ts`** :
  - un seul mode ou Light & dark, et le second bloc ;
  - toujours passer par `save_palette` ;
  - ce que veut dire chaque demande de l'onglet ;
  - comment revenir à un seul mode.
- **`apps/desktop/skills/web-design/SKILL.md`, « Light & dark »** :
  - la seconde palette garde le caractère de la première ;
  - la question au maker tient en une carte de quatre choix (l'appareil, recommandé ; un switch dans le header ; un switch dans le footer ; un menu dans le footer), et ce qu'il dit d'autre est écrit tel quel ;
  - le balisage du switch et du menu, sans script ;
  - `dark:` est réservé à ce qui change au-delà des couleurs.

### 7. L'essai avec un vrai agent

L'e2e `agent-modes.e2e.ts` est à lancer à la demande : `SPAKA_REAL_AGENT=1` pour Claude, dans l'app packagée ; `SPAKA_REAL_PI=1` pour Gemini. Il écrit `e2e/.runs/agent-modes/<agent>.json` et des captures.

Avec Claude (Opus 5.5), le 2026-11-29, les deux tests passent, en 9 minutes.

- **Une boulangerie claire.** « Give the website light & dark », et le maker répond « switch dans le header ».
  - L'agent garde la palette claire et écrit un bloc sombre de 12 couleurs, enregistré comme palette sombre du site.
  - Il pose la carte de quatre choix, puis écrit un switch soleil/lune à côté de « Call the shop ». Le tour prend 23 s.
  - L'export montre le mode de l'appareil, clair ou sombre. Avec l'appareil en sombre, un clic sur le switch puis un rechargement : la page reste claire.
- **Un bar sombre.** D'abord « Ask for a light palette » : la palette est remplacée et le site garde un seul mode. Puis « Give the website light & dark », avec le choix recommandé : la palette sombre d'origine revient dans le bloc sombre, et l'agent n'ajoute ni switch ni menu.
- **Observé :**
  - en construisant la boulangerie, l'agent a enregistré deux fois sa palette claire (« … morning » et « … morning 2 », seul l'accent diffère) ;
  - dans le bar en clair, il a gardé exprès des sections à fond sombre fixe.

## Reste

- L'essai avec Gemini (`SPAKA_REAL_PI=1`), qui attend une clé dans `.env`.
- Renommer et retirer une palette du site : rien n'en a été dessiné.
- Les palettes enregistrées pendant la construction, quand l'agent retouche la même palette (voir la tranche 7).

## Vérification

- `pnpm check` ; les tests nommés ci-dessus.
- Les e2e `modes`, `theme-palettes`, `theme`, `export` ; `agent-modes` avec un vrai agent.
