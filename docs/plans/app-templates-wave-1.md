# Spaka v2 : les templates d'apps, vague 1

Décidée avec Matt le 2026-12-03 (Q624-Q644, consignées dans `docs/v2.0-decisions.md` : « App templates » et « Plugins », avec des ajouts à « Forms and collected data », « Templates (build step 5) » et « Packages and server modules »), et [ADR 0020](../adr/0020-plugins-are-npm-packages-that-describe-themselves.md) pour les plugins. La fiche de la vague, approuvée : https://claude.ai/artifact/M2vScbWAomJx5tBTSqSrKw. Les propositions de l'écran de départ : https://claude.ai/artifact/XNocBP4mDx5jzdP8JSWPqJ (B choisie). Le vocabulaire (template d'app, champ au maker, lien privé, tâche planifiée, seed, plugin) est dans `GLOSSARY.md`.

## État (2026-12-04) : tranches 0 à 15 construites, le lot 1 refait en Basecoat ; le lot 2 en cours

| Tranche | Fait | Commits |
|---|---|---|
| 0. Le plan, les décisions, l'ADR 0020, le glossaire | ✅ | 5e75c5b (#71) |
| 1. La catégorie `product` et l'écran de départ B | ✅ | e82515a (#72) ; templates a9602af (get-spaka/templates#9) |
| 2. La limite par action | ✅ | 02867bf (#75) |
| 3. Les champs au maker et `data.set` | ✅ | c1b806f (#76) |
| 4. Les seeds de l'aperçu | ✅ | 5f047ba (#77) ; 3a29ad8 (#86, la remise à zéro sous Windows) |
| 5. Les tâches planifiées | ✅ | cc089c3 (#78) ; get-spaka/hosting#5 (le cron du Worker dispatch) |
| 6. Les plugins : le champ `spaka`, le scope `@get-spaka`, get-spaka/plugins | ✅ | 4624a1e (#79) ; get-spaka/plugins ac78763, `@get-spaka/hello` 0.1.0 publié avec provenance |
| 7. Le plugin e-mail et les DNS de l'hébergement | ✅ construite | f1fc834 (#80) ; get-spaka/plugins 9477112 (#1), `@get-spaka/email` 0.1.0 publié avec provenance ; get-spaka/hosting 2289084 (#6, les DNS du site). Reste : la configuration Cloudflare de l'hébergement, l'essai sur un nom spaka.app de test, les envois réels avec les clés de Matt |
| 8. Les tests des apps, `template:test` (au lieu de `template:flows`, Q666) | ✅ construite | 138bf7a (#83) ; ae4ea5a (#89, `site.clock` Q690 et le champ `status` Q691) ; templates 5ec3db0 (get-spaka/templates#10, la CI qui joue les tests) |
| 9. making-templates apprend les apps | ✅ construite | b3e7181 (#84) ; templates 1ba801a (get-spaka/templates#12, FORMAT.md : seeds, tâches, le guide d'une app) |
| 10. Les tendances et les six briefs | ✅ | 7e29740 (#82, Q680-Q682 : les noms définitifs, clair et sombre) |
| 11. Lot 1 : Shim, Dowel, Fingerpost | ✅ | templates a39e17e (Shim, #15), 467cf54 (Dowel, #13), 53e16a2 (Fingerpost, #14), publiés sur R2 ; relus par Matt, corrigés après sa relecture |
| 12. Basecoat pour les apps, un kit par projet (ADR 0022, Q710) | ✅ | 7981103 (#95) |
| 13. making-templates : l'allure d'une app (Q707-Q709) | ✅ | 03aa88a (#94) |
| 14. Le lot 1 refait : Shim, Dowel, Fingerpost (Q711) | ✅ | c15edec (#97) ; templates#16, templates#17 |
| 14.1 Les trois briefs sur la direction A, approuvés | ✅ | dfb9f29 |
| 14.2 Shim, Dowel, Fingerpost refaits en Basecoat (2.0.0) | ✅ | templates 1adc1f9, f0a6420 ; 1184049, et le cache des loads suivant l'horloge |
| 14.3 Prises de vue, looks, tests aux trois endroits, revue de l'auteur | ✅ | validé (Matt, 2026-12-04) ; templates#16 |
| 15. Les blocs d'app de la galerie (Q712, Q717) | ✅ | a04eeb8 (#100) |
| 15.1 Propositions visuelles de l'onglet Blocs, version A ; 81 blocs en 13 familles `app-…` (Q717) | ✅ | validé (Matt, 2026-12-04) |
| 15.2 La galerie selon le kit : l'onglet, `find_blocks` et `use_block` offrent à une app ses blocs ; règles et licence shadcn/ui | ✅ | #100 |
| 15.3 Les 81 blocs, dessinés sous trois palettes et à 390 px | ✅ | #100 ; validé (Matt, 2026-12-04) |
| 16. Lot 2 : Bunting, Corkboard, Calends | 🚧 | |
| 16.1 Propositions visuelles : trois directions par app, en Basecoat (Q709) | ✅ | choisies (Matt, 2026-12-04) : Bunting A, Corkboard B, Calends C (Q719) |
| 16.2 Les trois briefs réécrits sur la direction choisie, et leurs lignes d'inventaire | ✅ | validés (Matt, 2026-12-04) |
| 16.3 Les trois apps construites, chacune sur sa branche de get-spaka/templates | ✅ | templates f15db8f (Bunting, #18), cd73cc1 (Corkboard, #19), bdccab5 (Calends, #20) ; le script des vérifications refait pour les blocs d'app, db88e6d (#21) |
| 16.4 Prises de vue, looks, tests aux trois endroits, adaptation par le vrai agent, revue de l'auteur | 🚧 | prises de vue, looks et tests aux trois endroits passés ; revue validée (Matt, 2026-12-04) ; publiés en 1.0.0. Reste : l'adaptation par le vrai agent, et l'alerte de problème du moteur, encore en classes daisyUI sur un site Basecoat |

Les tranches 1 à 5 ne dépendent pas l'une de l'autre. La 6 vient avant la 7. La 8 suppose les 3, 4, 5 et 7. Les lots attendent les tranches 1 à 9 (Q643 : plugins et e-mail d'abord). La 14 suppose les 12 et 13, la 15 sort de la 14, et le lot 2 (16) attend la 15.

## D'où l'on part

- 38 templates, tous des sites à lire. La catégorie `app` tient trois sites de produit : Pocket, Covered et Heats.
- Un site sait déjà garder ce que les visiteurs envoient (datasources collectées, `review: true`, records de test dans l'aperçu, Contenu par le jeton de gestion), faire tourner son propre code (modules serveur : load, action, route), parler SQL à sa base avec des migrations, garder des secrets et utiliser des packages. Il se publie en Node, sur Cloudflare et bientôt sur l'hébergement Spaka (plan publish-on-spaka). Swash montre l'ensemble : réservations en SQL, calendrier `.ics` servi par une route.
- Ce qui manque pour des apps :
  - les comptes visiteurs, laissés à un plan à part (Q624) ;
  - l'e-mail ;
  - l'état d'un record changé après son envoi ;
  - une limite d'envois qui convienne à un vote ;
  - des exemples dans les tables SQL ;
  - des tâches à heure fixe.

## Ce que la vague fait

**Six apps, deux lots de trois (Q625, Q628).** Les noms étaient des noms de travail ; les briefs ont choisi les noms définitifs (Q681), donnés ici avec l'ancien entre parenthèses.

| App | Ce que c'est | Exemple de la fiche | Lot | Mouvement | Teinte de départ |
|---|---|---|---|---|---|
| Shim (Saddle) | rendez-vous avec une personne | True Line Bike Fit, un studio d'étude posturale vélo | 1 | still | h 238, bleu acier |
| Dowel (Tinker) | inscriptions à un événement, avec liste d'attente | Fix-it Saturday, l'atelier de réparation d'une bibliothèque | 1 | still | h 182, vert machine-outil |
| Fingerpost (Furrow) | annuaire avec propositions | Hollis Farm Stands, les fermes en vente directe | 1 | gentle | h 116, vert pousse |
| Bunting | tableau de créneaux | la fête de Maple Street | 2 | gentle | h 64, orange fanion |
| Corkboard (Ballot) | boîte à idées avec votes | la bibliothèque de Linden | 2 | still | h 312, violet tampon |
| Calends (Quorum) | trouver une date | Second Thursday, un club de lecture | 2 | gentle | h 325, framboise |

Le détail de chaque app (écrans, données, modules, e-mails, tâches, signature, parcours) est dans la fiche ; les briefs le reprennent.

**L'outil seul, calme (Q626, Q627).** L'accueil est l'outil, avec un en-tête et un pied de page courts (où, qui, contact) ; pas de pages vitrine. Mouvement still ou gentle. Le signe propre à chaque app est porté par l'outil, jamais par un hero animé. Les teintes viennent des plages que l'inventaire laisse libres (Q644).

**Les règles communes (Q644).**

- Sans compte, un lien privé : un jeton tiré au hasard, en SQL, jamais dans un record.
- Record ou SQL :
  - ce que le maker lit, trie, exporte ou modère est un record ;
  - ce qui doit tenir quand deux personnes cliquent en même temps, les jetons, et ce que son auteur change lui-même sont en SQL.
- L'état d'un record est un champ au maker, changé dans Contenu et par les modules (Q634, Q635).
- L'app s'ouvre pleine grâce aux seeds (Q636).
- Sans clé d'e-mail, l'app marche.
- Publier une app demande un serveur.

**Les catégories et l'écran de départ (Q629, Q630).** Les six prennent `app` ; Pocket, Covered et Heats passent en `product`. Une seule grille : la chip App suit Product, les apps se mêlent aux sites par leur nom, chaque carte d'app porte « App ».

**Les contrôles (Q631, Q632).** En plus de `template:check`, `template:shoot` et `templates-again`, chaque app a ses parcours, joués dans l'aperçu, dans l'export Node et sous `wrangler dev` avec une D1 locale. Chaque app est aussi adaptée une fois par le vrai agent.

## Tranches

Chaque tranche qui change ce que le maker voit commence par des propositions visuelles publiées en artifact (AGENTS.md), et seule la version choisie est construite. L'app lancée pour un contrôle tourne en arrière-plan (`SPAKA_BACKGROUND=1`) ; les tests font leurs fichiers dans `os.tmpdir()` et les retirent.

### 1. La catégorie `product` et l'écran de départ B

- `TEMPLATE_CATEGORIES` (`apps/desktop/src/shared/ipc.ts`) gagne `product`, avant `app`. `start.categories.product: "Product"` dans `strings/en.ts`. `template:check` et `FORMAT.md` du dépôt des templates l'acceptent.
- La carte d'une app porte « App » à côté de son nom, comme dans la version B.
- Dans get-spaka/templates : Pocket, Covered et Heats en `"category": "product"`, une nouvelle version chacun avec sa ligne de CHANGELOG. Leur champ `app` demande la version de l'app qui connaît `product` ; une app plus ancienne garde leurs versions actuelles. À vérifier d'abord : ce que fait une app plus ancienne d'une catégorie qu'elle ne connaît pas dans le catalogue.
- Les mots « website or app » viennent de la PR #69 (Q622, Q623) ; cette tranche s'appuie dessus.
- Contrôle : un e2e de l'écran de départ, les chips Product et App.

### 2. La limite par action

- Un module d'action exporte `limit`, par exemple `"30/10m"` (envois / fenêtre en minutes ou en heures). Sans export, 5 par 10 minutes, comme aujourd'hui (Q532).
- Même compteur par visiteur dans l'aperçu, le serveur Node, le Worker Cloudflare et l'hébergement Spaka. Une valeur illisible est une erreur que l'agent lit dans la console de l'aperçu.
- Le skill server-modules le dit. Tests unitaires du lecteur de limite et du compteur, un e2e qui atteint la limite.

### 3. Les champs au maker et `data.set`

- Dans `_datasource.yaml`, un champ se déclare au maker (le nom exact de la clé se règle au début de la tranche). Le formulaire ne le montre pas, l'endpoint `/_data/<name>` refuse qu'un visiteur l'envoie, sa valeur de départ vient de la définition.
- `data.set(datasource, id, champs)` dans le contexte des modules : il ne change que des champs au maker, et refuse les autres avec un message clair. Il travaille sur les records de test dans l'aperçu et sur les records publiés ailleurs.
- Contenu : le maker change les champs au maker d'un record publié (un nouvel appel de l'API de gestion) ou de test. Propositions visuelles d'abord.
- Le CSV porte les champs au maker. Le skill server-modules et les instructions de l'agent les décrivent.
- Contrôles : tests du runtime et de l'API de gestion, un e2e Contenu sur un site Node publié en local.

### 4. Les seeds de l'aperçu

- Les fichiers `server/seeds/*.sql` sont joués dans l'ordre, après les migrations, quand la base de l'aperçu est créée ou remise à zéro. Si l'aperçu ne sait pas encore remettre sa base à zéro, la tranche ajoute un moyen à l'agent et au maker.
- Aucun builder ne les emporte. `template:check` vérifie qu'ils passent sur une base neuve.
- Le skill server-modules et making-templates le disent : l'adaptation remplace les exemples par ceux du métier du maker.

### 5. Les tâches planifiées

- Un module exporte son horaire et une fonction `task(ctx)`, avec le même contexte qu'un load (`env`, `data`, `sql`). Le format de l'horaire et son fuseau (celui du site) se règlent au début de la tranche.
- Dans l'aperçu, les tâches tournent à leur heure tant que le projet est ouvert. L'agent peut en lancer une tout de suite, et ce qu'elle dit va dans la console de l'aperçu.
- Le serveur Node les fait tourner lui-même. L'export Cloudflare les déclare en `triggers.crons` dans `wrangler.jsonc`, avec un handler `scheduled`. L'export statique refuse un site qui en a.
- L'hébergement Spaka : vérifier d'abord si Workers for Platforms fait tourner les crons d'un Worker de site. Sinon, le Worker de dispatch, avec son propre cron, appelle les tâches dues de chaque site (dans get-spaka/hosting).
- Contrôles : e2e dans l'aperçu et en Node ; `wrangler dev --test-scheduled` pour Cloudflare.

### 6. Les plugins : le champ `spaka`, le scope `@get-spaka`, get-spaka/plugins

- Le champ `spaka` d'un `package.json` dit :
  - ce que le plugin donne au site ;
  - les secrets qu'il attend (nom, à quoi il sert, où le trouver) ;
  - une note pour l'agent.

  Spaka le lit à l'ajout : les secrets passent par `ask_secret`, et la note rejoint ce que l'agent sait du site.
- Les règles des packages (Q500) admettent un package `@get-spaka` publié avec provenance depuis get-spaka/plugins, quels que soient son âge et ses téléchargements. À trancher dans la tranche : s'il échappe aussi aux 7 jours d'une version, pour qu'une correction arrive sans attendre. Tranché : oui (Q657).
- Dans les Packages du site, un plugin se montre comme tel. Propositions visuelles d'abord. Tranché : un groupe Plugins avant Packages (Q656) ; Spaka demande lui-même ses secrets requis à l'ajout (Q658).
- Le dépôt get-spaka/plugins : un dossier par plugin, publié sur npmjs.com par GitHub Actions avec provenance (trusted publishing). Le premier plugin y est un plugin d'essai, pour roder la chaîne.
- Pour Matt : créer l'organisation `@get-spaka` sur npmjs.com et y déclarer le dépôt comme éditeur de confiance. Fait : la première publication de chaque plugin est un 0.0.0 par `scripts/first-publish.sh`, qui déclare aussi l'éditeur de confiance (Q659).

### 7. Le plugin e-mail et les DNS de l'hébergement

- `@get-spaka/email` : `send({ to, subject, text, html, replyTo })` depuis un module, par Resend ou Postmark selon la clé donnée (`RESEND_API_KEY` ou `POSTMARK_SERVER_TOKEN`), avec l'adresse d'envoi en secret ou en réglage.
- Dans l'aperçu, rien ne part (Q642) : Spaka donne au module un moyen de garder l'e-mail, et l'app le montre. Où et comment se décide sur propositions visuelles.
- Sur l'hébergement Spaka (Q641) :
  - get-spaka/hosting gagne un appel qui pose des enregistrements DNS sous le nom du site seulement : TXT, CNAME et MX pour SPF, DKIM, return-path et DMARC.
  - Le plugin demande le domaine au service d'e-mail, en reçoit les enregistrements, les fait poser, puis demande la vérification.
  - Le maker voit « e-mail ready » dans les réglages du site.
- Le mode avancé montre les enregistrements à recopier, pour un domaine à lui ailleurs. Les écrans de mise en route passent par des propositions visuelles.
- Contrôles : tests du plugin contre des faux services ; un envoi réel par Resend et par Postmark avec les clés de Matt dans `.env`, comme pour les autres vérifications réelles.

Telle que construite (Q660-Q665, [ADR 0021](../adr/0021-a-plugin-sets-itself-up-through-a-module-spaka-runs.md)) :

- Les e-mails gardés : une entrée E-mails dans l'onglet Contenu, l'e-mail ouvert à la place de la page (version A). Le runtime de l'aperçu pose `Symbol.for("spaka.outbox")`, que le plugin appelle au lieu d'envoyer ; l'app garde les 100 derniers par site.
- Rien de propre à l'e-mail dans l'app : chaque plugin a sa page dans les réglages du site (version C), avec ses réglages, ses secrets et où il en est, que lit son module de mise en route (`setup`), lancé par Spaka sous le modèle de permissions de Node.
- Les secrets gardés par Spaka (`"server": false`) ne vont qu'à la mise en route ; les réglages sont dans `.spaka/plugins.json`, lus en `env`.
- get-spaka/hosting gagne `PUT`/`GET /sites/{name}/dns`, des enregistrements par plugin sous le nom du site seulement.
- Contrôles : tests du plugin contre de faux Resend et Postmark (get-spaka/plugins) ; `e2e/plugin-email.e2e.ts`, avec une doublure du plugin, garde un e-mail, montre la page du plugin, publie sur un faux hébergement et y pose les enregistrements.

### 8. Les tests des apps, `template:test` (d'abord nommé « le banc des parcours, `template:flows` »)

- `pnpm template:flows <dossier>` joue les parcours d'une app dans trois endroits :
  - l'aperçu, l'app en arrière-plan ;
  - l'export Node, sur un port libre dans un dossier temporaire ;
  - l'export Cloudflare sous `wrangler dev`, avec une D1 locale.
- Les parcours s'écrivent dans le dossier du template (un fichier à côté de `TEMPLATE.md`). Ils lancent les tâches à la demande et lisent les e-mails gardés, Node et Cloudflare compris.
- Les deux requêtes simultanées (la même heure, la dernière place) sont jouées pour de vrai, en parallèle.
- La CI du dépôt des templates le lance sur les apps changées, comme `template:check`.

Telle que construite (Q666-Q669) :

- Les parcours sont des tests Vitest, dans le dossier `tests/` du template, jamais dans un site ni dans son .zip, et les changer seuls ne demande pas de nouvelle version (Matt voulait quelque chose de standard). Ils importent `site` de `@spaka/test` (`apps/desktop/src/main/templates/test-site.ts`) : `site.page("/")`, `site.as("anne").send("join", {…})` (chaque nom est un visiteur à lui, avec sa limite), `site.task("remind")`, `site.mails()`, `site.place`, `site.keepsMail`.
- `pnpm template:test <dossier> [--place preview,node,cloudflare]` (`apps/desktop/src/main/templates/app-tests.ts`) tourne dans Node seul, sans Electron ni fenêtre : le moteur de l'aperçu sans sa fenêtre (`preview/site-runtime.ts`, partagé avec l'aperçu), l'export Node sur un port libre, l'export Cloudflare sous `wrangler dev` avec une D1 locale.
- Chaque endroit a une base neuve : les migrations, puis les seeds, joués aussi dans les exports pour les tests seulement (Q668). Les tests d'un fichier passent dans l'ordre.
- Les e-mails ne se lisent que dans l'aperçu, où rien ne part ; les exports n'ont pas de clé de service, rien ne part non plus (Q667). Un test qui les lit s'écrit `test.runIf(site.keepsMail)`.
- Le visiteur : l'aperçu et le serveur Node croient un `x-forwarded-for` venu de la machine même, le Worker lit `cf-connecting-ip`, que `wrangler dev` laisse passer ; c'est ce qui sépare les visiteurs et leurs limites.
- Les modules serveur de l'aperçu tournent avec le Node qui lance la commande : un Node 26 ne fait plus que retirer les types (pas d'`enum`), Node 24 et Electron les transforment.
- La CI de get-spaka/templates (Q669) : un job `tests` sur Linux, pour chaque template changé qui a un `tests/`, avec le code de Spaka pris sur le `main` de get-spaka/spaka. Le dépôt étant public, une pull request de n'importe qui y exécute son code : `pull_request` seulement, jamais `pull_request_target`, un jeton en lecture seule, aucun secret, aucun identifiant gardé sur le disque, aucun cache écrit, des actions épinglées à leur commit. Il ne joue rien tant que ce `main` n'a pas `template:test`.
- Contrôles : l'app de contrôle Rollcall (`e2e/fixtures/templates/rollcall`, une feuille d'inscription de trois places, avec `@get-spaka/email`) et ses six tests, qui passent dans les trois endroits ; `e2e/template-test.e2e.ts` lance la commande, vérifie qu'un test qui échoue la fait échouer en nommant l'endroit, et que rien ne reste.

### 9. making-templates apprend les apps

- Ce qu'est une app : l'outil seul, calme, ses écrans.
- La règle record ou SQL, le lien privé, les champs au maker, les seeds, les e-mails facultatifs, les tâches, la limite par action.
- Les parcours à écrire. Le guide qui dit qu'il faut un serveur pour publier.

Telle que construite :

- Une page à part, `.claude/skills/making-templates/APPS.md`, lue quand le template est une app ; SKILL.md y renvoie aux étapes qu'elle change (le brief, la construction, le guide, les contrôles, la CI). Elle renvoie elle-même au skill server-modules (limite, `data.set`, seeds, tâches), au skill datasources (champs au maker, records de test) et à FORMAT.md plutôt que de les répéter.
- Elle dit : ce qu'est une app (l'outil seul, calme, sa signature dans l'outil, publiée sur un serveur, sans secret) ; où va chaque chose (record, champ au maker, tables à elle) ; le lien privé (`?t=<jeton>`, tiré par l'action, gardé en SQL, lu par un `load`, revérifié par l'action) ; les e-mails par `@get-spaka/email` ; les tâches faites une fois ; la limite par action ; l'app ouverte pleine (seeds et records de test) ; les tests à écrire, un par chose qu'un visiteur ou une tâche fait et par façon dont elle peut mal tourner.
- FORMAT.md (get-spaka/templates) gagne les seeds et les tâches dans `server/`, et le guide d'une app qui dit d'abord qu'elle se publie sur un serveur.

### 10. Les tendances et les six briefs

- Comme pour les vagues de sites : une étude des tendances par sujet, pour comprendre ce que les gens attendent d'un tel outil, sans rien en reprendre. Puis six briefs écrits ensemble et approuvés ensemble.
- Chaque brief part de la fiche : écrans, données, modules, e-mails, tâches, signature, parcours, teinte de départ. Il fixe les polices, la palette et le niveau de mouvement, et vérifie le nom.
- L'inventaire gagne les six, avec leurs teintes.

### 11 et 16. Les deux lots

- Chaque app est construite par une session à elle, dans sa worktree et sur sa branche `template/<id>` de get-spaka/templates, trois à la fois. Chacune est relue ici, puis mergée et publiée sur R2 par la CI (Q560).
- Pour chacune :
  - `template:check`, `template:shoot` et sa feuille de relecture ;
  - `template:test` dans les trois endroits ;
  - une adaptation par le vrai agent (`e2e/agent-template.e2e.ts`) ;
  - sa ligne d'inventaire et son CHANGELOG.
- Leur champ `app` demande la version de l'app qui a les tranches 1 à 8.

### 12 à 15. Des apps qui ressemblent à des produits

Une fois construites, Shim, Dowel et Fingerpost ressemblaient à des sites, avec des couleurs et des polices laides. Les causes et trois directions par app sont sur la [page des propositions](https://claude.ai/artifact/SF8wNHYPqaN9Li9PThyLVQ) ; les décisions sont Q707 à Q712, prises par Matt le 2026-12-04.

**12. Basecoat pour les apps (ADR 0022, Q710, Q715).** En cinq pas, chacun commité quand il marche :

| Pas | Fait | Commits |
|---|---|---|
| 12.1 Un `package.json` toujours là ; son champ `spaka` tient le kit et les réglages des plugins (Q715) | ✅ | 168f3cd |
| 12.2 Basecoat compilé avec la variante `dark` de Spaka, servi par l'aperçu et compilé par les builders selon le kit | ✅ | c31238b |
| 12.3 L'agent : ses instructions selon le kit, `set_kit` pour un projet sans page, la galerie et `template:check` selon le kit | ✅ | 4bb8b6b |
| 12.4 L'onglet Thème pour un projet en Basecoat, après ses propositions visuelles (Q716, version A) | ✅ | ad77fc6 |
| 12.5 Les contrôles de toute l'app : un projet en Basecoat dans l'aperçu et l'export, clair et sombre, un swap htmx | ✅ | 26d1dc4 |

- Un projet a un kit, choisi à sa création : Basecoat pour une app, qu'elle vienne d'un template ou d'une demande du maker ; daisyUI pour un site. Il est écrit dans le champ `spaka` du `package.json` du site, `"spaka": { "kit": "basecoat" }`, absent pour daisyUI ; tout projet a donc un `package.json`, écrit à sa création ou à son ouverture (Q715).
- Les réglages des plugins quittent `.spaka/plugins.json` pour ce même champ, `"spaka": { "plugins": { "@get-spaka/email": { … } } }` ; le fichier d'un site existant y est repris à son ouverture, puis retiré (Q715).
- Le champ `spaka` est à Spaka : l'agent qui écrit `package.json` le retrouve comme il était, comme ses dépendances (Q536). Un projet sans page peut être fait app par l'outil `set_kit` de l'agent, quand le maker en demande une ; ensuite le kit ne change plus.
- Le pont des variables de Basecoat (`--background`, `--primary`, `--muted`, `--border`, `--ring`, `--radius`…) vers celles du thème, à côté de `BRIDGE_CSS` (`packages/runtime/src/theme.ts`).
- Basecoat compilé depuis ses sources avec la variante `dark` de Spaka (`DARK_VARIANT`), pour l'aperçu (servi comme `daisyui.css` dans `VENDOR`) et par les builders (`siteStylesheet`), ses composants sous le `@layer components` du site, comme daisyUI (`layers.ts`).
- Son script, servi et exporté pour un projet en Basecoat.
- L'agent, ses skills (web-design, site-scripts) et `template:check` disent les classes du kit du projet.
- Les réglages Shape de l'onglet Thème traduits pour Basecoat, ou ceux qui ne s'y traduisent pas cachés pour une app.
- Contrôle : un projet en Basecoat rendu dans l'aperçu et dans l'export Node, en clair et en sombre, ses composants à script (dropdown, tabs) qui tiennent après un swap htmx.

**13. making-templates apprend l'allure d'une app (Q707-Q709).**
- `APPS.md` gagne « How an app looks », qui remplace pour une app les règles du skill web-design, et `SKILL.md` y renvoie aux étapes 1, 2, 3 et 5 au lieu de parler d'un site.
- Le brief d'une app étudie des produits pour leur allure, n'a pas de move, et s'approuve sur des maquettes en artifact (Q709).
- `docs/template-briefs/inventory.md` dit ses nouvelles règles pour les apps : polices et teintes distinctes entre apps seulement (Q708).

**14. Le lot 1 refait (Q711).**
- Les trois briefs réécrits sur la direction A, approuvés sur les maquettes de la page des propositions, et leurs lignes d'inventaire.
- Shim, Dowel et Fingerpost réécrits en Basecoat : pages, parts, styles, thème. Les données, les modules, les seeds, les e-mails et les tests restent.
- Pour chacune, comme pour un lot : `template:check`, `template:shoot` et sa feuille relue par Matt ; `template:test` dans les trois endroits ; une adaptation par le vrai agent ; une nouvelle version majeure et son CHANGELOG ; la publication.

**15. Les blocs d'app (Q712).**
- Tirés des trois apps refaites : la coque, les contrôles, les listes et tableaux à états, les états, la liste et la carte.
- Écrits en Basecoat, depuis shadcn/ui et ses blocks, la partie application de HyperUI et les nôtres, tous sous licence MIT ; leurs licences gardées à côté de la galerie et dans « Made with ».
- Une catégorie « app » que `find_blocks` propose à un projet en Basecoat.
- Leurs propositions visuelles d'abord.
- Élargi (Q717, Matt, 2026-12-04) : 81 blocs en 13 familles `app-…` (coque, contrôles, formulaires et réglages, tableaux, listes, chiffres, calendrier, colonnes et grilles, messages, fiches, accès, états, carte), inspirés des blocs d'application de shadcnblocks.com sans les copier ; l'onglet les groupe par famille (version A). Une famille `app-…` est celle d'une app : un projet en Basecoat n'est offert que celles-là, un site que les autres, les blocs du projet d'abord dans les deux cas. Un bloc d'app tient ses exemples dans son HTML, sans datasource ; l'agent les remplace par une boucle sur les `load` de l'app. Livrés en une PR. `SPAKA_GALLERY_SHEET=app` les dessine sous trois palettes.

## Ce qui reste hors de ce plan

- La connexion des visiteurs : son propre plan, avant une vague 2 d'apps d'équipe (tableau de bord interne, inventaire, annuaire privé ou portail client) (Q624).
- Les hooks de plugins, par exemple un e-mail quand une proposition est approuvée ou qu'une idée change d'état (Q639).
- Les plugins d'autres auteurs, et un plugin de paiement.
- Les précommandes avec stock et le prêt d'objets, envisagés et laissés de côté (Q628).
- Le déploiement sur Cloudflare depuis Spaka (tranche 8 du plan packages-and-server-modules, mise de côté).
