# Spaka v2 : plan de construction de la publication sur spaka.app (Q571-Q580)

## État (2026-12-01) : les tranches 1 à 6 et 8 faites ; rien n'est déployé, en attendant la tranche 0

| Tranche | Fait | Commits |
|---|---|---|
| 0. Les prérequis de Matt : le dépôt, Workers for Platforms, la zone, l'e-mail | le dépôt, créé par l'agent avec l'accord de Matt (2026-11-30) ; Workers for Platforms acheté par Matt, le namespace `spaka-sites` et la base D1 `spaka-hosting` créés par l'agent à sa demande ; la zone, l'Email Service sur `mail.spaka.app` et les jetons faits par Matt, l'API et le Worker de répartition déployés par la CI (2026-12-01). Reste la Public Suffix List, que Matt remet au jour où le site public de Spaka sera en ligne | hosting b03d7d4, 16240f5, #1, #2, #4 |
| 1. Le paquet : manifeste, besoins du site, progression | ✅ | #36 |
| 2. Les services d'hébergement dans l'app, le dossier d'abord | ✅ | #37 |
| 3. get-spaka/hosting : les noms, les déploiements, le Worker de répartition | ✅, non déployé | get-spaka/hosting#1 |
| 4. Les comptes Spaka : le lien par e-mail | ✅, non déployé | get-spaka/hosting#2, #40 |
| 5. Le service Spaka dans l'app | ✅, sans écran (la tranche 6) | #41 |
| 6. Les écrans A et F : le dialogue, la mise en ligne, la réussite | ✅ (Q582, version A) | #42 |
| 7. L'écran C : le bouton Publish qui dit l'état | ✅ (Q591, version A allégée) | #45 |
| 8. Les autres façons de publier, lisibles par un débutant | ✅ (Q583, version A) | #43 |
| 9. GitHub Pages par son API | conçue (Q584-Q589), étapes 0 à 5 faites (app `spaka-publish`, essai réussi, chemin de base, compte, service, écrans), étape 6 : essai réel réussi sur macOS, Windows à faire ; liste des sites dans les réglages (Q590) faite | |
| 10. La vérification en vrai et la documentation | la skill `spaka-help` réécrite sur l'app telle qu'elle est (2026-12-03) ; essai réel de Swash réussi sur macOS (2026-12-04, `e2e/spaka-hosting-real.e2e.ts`) après les correctifs de `site.json` et des types de fichiers ; reste Windows, et le retour en arrière, pas encore construit | #70, hosting#11, hosting#12 |

## Contexte

La revue du 2026-11-29 (l'artefact « Publier avec Spaka ») a montré que publier un site demande sept à neuf étapes, dont la moitié hors de Spaka : un dossier, Netlify Drop, un compte chez eux, puis l'adresse à recopier dans les réglages. L'app ne sait pas si le site est en ligne, et une mise à jour oblige à tout refaire. Matt veut que l'hébergement de Spaka, sur `<nom>.spaka.page`, devienne la voie recommandée, et que les autres façons restent ouvertes aux makers techniques.

Décisions, dans `docs/v2.0-decisions.md` (section « Publishing ») :
- **Q571, les écrans** : A, la première publication s'ouvre sur l'adresse, avec un seul bouton et les autres hébergeurs en rangée de logos. C, ensuite le bouton Publish dit l'état du site et ouvre un popover qui publie les changements. F, entre le clic et le résultat, les vraies étapes, puis un écran de réussite avec un QR code.
- **Q572** : un site est publié à un seul endroit.
- **Q573** : Spaka ne vend pas de noms de domaine pour l'instant.
- **Q574** : l'hébergement commence par les seuls sous-domaines.
- **Q575** : un builder fabrique un paquet, un hosting service le met en ligne ([ADR 0018](../adr/0018-a-builder-makes-a-bundle-a-hosting-service-puts-it-online.md), qui remplace Q534).
- **Q576, Q580** : le compte Spaka se connecte par un lien envoyé par e-mail, par le service d'e-mail de Cloudflare.
- **Q577** : l'ordre. D'abord le paquet, puis spaka.app, puis les écrans.
- **Q578** : Workers for Platforms.
- **Q579** : le code de l'hébergement vit dans un dépôt privé, get-spaka/hosting.

## Ce qui ne change pas

- Les trois builders gardent ce qu'ils produisent : les pages, les copies WebP, `worker.mjs` avec D1 et ses migrations, `server.mjs` avec compose et Caddy.
- L'API de gestion `/_spaka/` et le token de gestion (Q177, Q183, Q191). Pour un site sur spaka.app, l'app envoie elle-même le token comme secret du Worker et connaît l'adresse : l'onglet Content marche sans réglage, et le runtime n'a rien à apprendre.
- Les façons actuelles (Netlify Drop, Cloudflare et le serveur par dossier, avec leurs guides) restent derrière les logos du dialogue A.
- Le déploiement sur le compte Cloudflare du maker (ADR 0015, l'ancienne tranche 8 des paquets) n'est pas dans ce plan. Il deviendra un service de plus.
- Hors du plan : les domaines personnels sur spaka.app (Q574), la vente de domaines (Q573). GitHub Pages par son API y est entré le 2026-12-01 (Q584, tranche 9) ; Netlify a quitté le dialogue (Q585), et les autres services tiers restent dehors.

## Tranche 0. Les prérequis de Matt

Matt les fait lui-même : l'agent ne touche à aucun compte ni à aucun jeton.
1. Le dépôt privé `get-spaka/hosting`.
2. Workers for Platforms sur le compte Cloudflare de Spaka (il demande le plan Workers payant), et un dispatch namespace, par exemple `spaka-sites`.
3. Dans la zone `spaka.page` (Q732, 2026-12-04 ; d'abord `spaka.app`) : un enregistrement générique `*.spaka.page` vers le Worker de répartition, et une règle qui redirige `spaka.page` et `www.spaka.page` vers `https://spaka.app`. Les noms de Spaka (`api`, `mail`, `templates`, le site) restent sur `spaka.app`, hors de la route.
4. L'Email Service de Cloudflare (en bêta publique au 2026-11-30, avec le plan Workers payant) : `mail.spaka.app` ajouté comme domaine d'envoi (Compute & AI › Email Service › Onboard Domain), avec les enregistrements DNS qu'il pose sous ce nom (le MX de rebond, SPF, DKIM) et une politique DMARC sur `_dmarc.mail.spaka.app`. Un sous-domaine à part (Q592) : sa réputation d'envoi ne se mêle pas au domaine des sites. L'API envoie de `hello@mail.spaka.app`. Vérifier qu'un e-mail de connexion arrive dans une vraie boîte, hors des spams.
5. Le jeton de la CI de get-spaka/hosting, limité aux Workers, à D1 et au namespace, dans un environnement GitHub ouvert à `main` seule.
6. La demande d'inscription de `spaka.app` dans la Public Suffix List, à faire tôt : la revue prend des semaines. Elle isole les cookies d'un site à l'autre, et un site d'un maker ne pourra pas poser de cookie pour tous les autres. **Revu le 2026-12-04** : les sites passent à `<nom>.spaka.page` (Q732), et c'est `spaka.page` qui ira sur la liste, pas `spaka.app`. La liste demande, avant toute demande, 2 000 à 3 000 créateurs ayant un site sous le domaine, plus de deux ans d'enregistrement, une adresse de rôle qui répond sous 30 jours, `abuse@` et `security@` qui marchent, une page pour signaler les abus et un `security.txt` (Q734, faits sur spaka.app). La demande attend donc les créateurs ; d'ici là, le Worker de répartition retire l'attribut `Domain` des cookies des sites (Q733).

## Tranche 1. Le paquet : manifeste, besoins du site, progression

Dans `packages/builder` (ADR 0018). Le dialogue Publish ne change pas.
- **`analyse(project): SiteNeeds`**, une fonction pure, à côté de `collectedUse`. Elle donne les pages qui montrent ce que les visiteurs envoient, les formulaires, les modules serveur qui ont une `action` ou une `route`, ceux qui écrivent des fichiers, les secrets et les paquets.
- **`supports(needs)`** : chaque builder dit ce qu'il sait faire, avec ses raisons. `check` disparaît, et les avertissements de `staticServerWarnings` et de Cloudflare sur les fichiers deviennent des raisons connues avant l'export.
- **`build` rend un `SiteBundle`** : `kind` (`static`, `worker`, `node`), `dir`, `manifest` (chemin → sha256, taille, type), `secrets` (les noms), `migrations`, `warnings`, `pages`. `Output` calcule le sha256 au moment où il écrit. Le build va dans `builds/<id du projet>/` des données de l'app. Le dossier précédent est remplacé.
- **`BuildIO`** : `onProgress(step, done, total)` pour `pages`, `images`, `modules` et `bundle`, et `signal`, vérifié entre deux pages et entre deux images.
- Les en-têtes et les redirections restent ce qu'ils sont aujourd'hui, écrits par chaque builder. Les écrire de façon neutre attendra un service qui en a besoin.
- Tests : `builders.test.ts` et `index.test.ts` vérifient le manifeste (les empreintes, les fichiers), `supports` sur les fixtures (Swash refusé en statique, avec la raison) et l'arrêt par `signal`.

**Ce qui a été construit** (2026-11-30), et ce qui a bougé :
- `packages/builder/src/builder.ts` : `SiteNeeds`, `Reason`, `Support`, `SiteBundle`, `ManifestEntry`, `BuildIO`, `BuildStep`, `BundleKind`. Le builder garde son `id` (`static`, `node`, `cloudflare`, la façon de publier telle que l'app la nomme : textes, statistiques, guides) et gagne `kind` (`static`, `node`, `worker`). `check` disparaît, remplacé par `supports(needs)`.
- `supports` rend `{ refused, limits }`. Une raison refusée empêche le build : un site statique dont une page montre ce que les visiteurs envoient. Une limite est ce que le site fait dans l'aperçu et ne fera pas une fois publié, dit avant l'export, et le build continue, comme aujourd'hui : un module serveur qui répond aux formulaires sur un site statique, un module qui écrit des fichiers sur un Worker. Swash n'est donc pas refusé en statique : ses réservations sont une limite. En faire un refus serait une décision de produit.
- `analyse(project, host?)` dans `shared.ts` rend les pages qui montrent ce que les visiteurs envoient, les formulaires, les modules qui répondent (d'après le serveur de l'aperçu) et ceux qui écrivent des fichiers. Les secrets et les paquets n'y sont pas : aucun builder n'en dépend, ils viendront avec le service qui en a besoin (tranche 5). `reasonLine` met chaque raison en mots, avec les phrases d'avant.
- `SiteBundle` : `kind`, `dir`, `files`, `manifest` (sha256, taille, type par extension, `contentType`), `pages`, `fragments`, `warnings`, `name`. Les noms des secrets et des migrations attendent la tranche 5. `Output` tient le manifeste à mesure qu'il écrit.
- `BuildIO` : les étapes `pages`, `images`, `modules` et `files` (les fichiers du projet copiés tels quels ; c'était `bundle` dans le plan), et `signal`, vérifié avant chaque page, chaque image, chaque fichier et le bundle des modules serveur.
- `BuildOptions.earlier` (`env`, `wranglerConfig`) remplace `earlierEnv` : le builder Cloudflare ne lit plus `wrangler.jsonc` dans son dossier de sortie, l'app le lui donne. C'est ce qui permettra de construire ailleurs que dans le dossier du maker (tranche 2). `BuildOptions.needs` évite d'analyser deux fois.
- Le build va toujours dans le dossier choisi par le maker : le dossier de travail de l'app vient avec le service « dossier », tranche 2.
- `apps/desktop/src/main/export.ts` passe par `analyse` et `supports`, et lit `.env` et `wrangler.jsonc` avant de vider le dossier. Ce que voit le maker ne change pas.
- Vérifié : `pnpm typecheck`, les tests unitaires (2321), et les e2e `export`, `servers`, `published` et `server-exports`. Deux tests d'`export` qui capturent l'aperçu ont expiré une fois, puis sont passés au second lancement.

## Tranche 2. Les services d'hébergement dans l'app, le dossier d'abord

- `apps/desktop/src/main/publish/services/` : l'interface `HostingService` de l'ADR 0018, un fichier par service.
- **`folder`** reprend ce que fait `exportProject` aujourd'hui : `exportFolder`, la marque `.spaka-export`, ce qu'un nouvel export garde (`data`, `node_modules`, `.wrangler`, `wrangler.jsonc`) et le `.env` fusionné (Q556). Il copie le paquet dans le dossier choisi.
- `export.ts` devient `publish/publish.ts` : il construit, puis il remet le paquet au service. Les IPC `export:*` restent, pour que le dialogue actuel marche tel quel.
- `export.json` (dans les données de l'app, par site) devient `publish.json` : le service, le dossier ou l'id du site chez le service, l'adresse, le dernier déploiement, l'empreinte de son manifeste et l'instantané d'historique publié. On lit l'ancien fichier pour reprendre son contenu.
- `stats.ts` : `PUBLISH_WAYS` gagne `spaka`.
- Tests : les e2e `export`, `servers`, `published` et `server-exports` passent sans changement, et les fichiers produits restent identiques.

**Ce qui a été construit** (2026-11-30), et ce qui a bougé :
- `apps/desktop/src/main/publish/services/service.ts` : `HostingService` (`id`, `accepts`, `earlier`, `deploy`), `Place` (le service, l'id du site chez lui, l'adresse), `Earlier`, `Deployment`, `DeployIO` et `manifestPrint`, l'empreinte d'un manifeste entier. `names`, `deployments`, `domains` et `management` viendront avec le service Spaka (tranche 5) : aucun service ne s'en sert encore.
- `publish/services/folder.ts` : le service « dossier », avec `exportFolder`, la marque, ce qu'un nouvel export garde et la copie du paquet fichier par fichier, avec sa progression et son arrêt. Le `.env` et `wrangler.jsonc` d'avant sont lus par `earlier`, avant que rien ne soit remplacé.
- `export.ts` devient `publish/publish.ts` : `publishProject` construit dans `build/`, dans les données de l'app pour ce site (`projects.dataFor`), vide ce dossier avant le build et le supprime après, même en cas d'échec. Un service qui ne prend pas la sorte du builder est refusé avant le build.
- `publish/state.ts` : `publish.json` (la façon, les dossiers, le dernier déploiement avec l'empreinte de son manifeste) remplace `export.json`, lu une fois puis supprimé. L'instantané d'historique publié attend la tranche 7, qui s'en sert.
- Les IPC `export:*` et le dialogue ne changent pas. `PUBLISH_WAYS` gagnera `spaka` avec le service Spaka (tranche 5).
- Vérifié : `pnpm typecheck`, les tests unitaires (2331, dont 13 nouveaux dans `publish/`), et les e2e `export`, `servers`, `published` et `server-exports` (21) : la page exportée ne diffère pas de l'aperçu.

## Tranche 3. get-spaka/hosting : les noms, les déploiements, le Worker de répartition

Dans le dépôt privé (Q579), en TypeScript sur Workers, testé avec wrangler en local. L'API est décrite dans un fichier OpenAPI, que l'app reprend pour ses types et son faux serveur.
- **Le Worker de répartition** sur `*.spaka.page` (d'abord `*.spaka.app`, Q732) : il lit le nom d'hôte, trouve le Worker du site dans le namespace et lui passe la requête. Un nom inconnu reçoit une page « Ce site n'existe pas » de Spaka.
- **Les noms** : `GET /names/:name`, qui dit libre, pris, réservé ou invalide, avec des suggestions. Règles : de 3 à 63 caractères, `a-z`, `0-9` et `-`, sans tiret en tête ni en fin. Une liste de noms réservés : `www`, `api`, `app`, `templates`, `admin`, `mail`, `status`, `docs`, `help`, `login`, `sites`, ceux de Spaka et des marques connues.
- **Les sites** : `PUT /sites/:name` réserve le nom pour le compte. Le site a sa base D1, créée au premier déploiement.
- **Les déploiements**, par empreinte :
  1. `POST /sites/:id/deployments` reçoit le manifeste et répond avec les empreintes manquantes ;
  2. `PUT /uploads/:sha256` reçoit chaque fichier manquant ;
  3. `POST /deployments/:id/finalize` applique les migrations D1, pose les secrets (le token de gestion compris) et remplace le Worker du site par le nouveau, avec ses assets.

  `GET /sites/:id/deployments` liste les déploiements et `POST /sites/:id/rollback` revient au précédent (l'API le permet ; aucun écran n'en a besoin pour l'instant).
- Les limites de départ (taille d'un fichier, du site, nombre de déploiements par heure) sont des constantes du dépôt, en attendant l'offre.
- La CI de get-spaka/hosting déploie l'API et le Worker de répartition à chaque push sur `main`.

**Ce qui a été construit** (2026-11-30, get-spaka/hosting#1), et ce qui a bougé :
- Le dépôt privé `get-spaka/hosting`, créé avec `gh` (Matt, 2026-11-30), cloné dans `~/dev/spaka-hosting`. Aucune dépendance d'exécution : Biome, TypeScript, Vitest et wrangler aux versions du monorepo. `README.md` dit ce qui reste à faire de la tranche 0.
- **L'API** (`src/api.ts`, décrite dans `openapi.yaml`), avec sa base D1 `spaka-hosting` (`migrations/0001_hosting.sql` : comptes, sessions, sites, migrations appliquées, déploiements). Le déploiement suit ce que fait Cloudflare. La session d'envoi des assets reçoit le manifeste et rend elle-même les empreintes qui manquent (le sha256 tronqué à 16 octets, ce que Cloudflare demande). L'app envoie donc les fichiers par groupe, `POST /deployments/:id/uploads/:group`, et non un par un (`PUT /uploads/:sha256`). La finalisation reçoit les modules (`worker.mjs`, `modules.mjs`, `site.json`, `server/*.mjs`), les migrations et `deploy` (la date de compatibilité et `runWorkerFirst`, que l'app lit dans `wrangler.jsonc`, et les secrets, dont `SPAKA_TOKEN` exigé). `.env`, le README et `package.json` ne partent jamais.
- La base D1 d'un site est créée à son premier déploiement, et chaque migration ne s'applique qu'une fois (`site_migrations`). Un refus de Cloudflare marque le déploiement comme échoué, et le déploiement en ligne reste.
- **Le retour en arrière n'est pas construit.** Cloudflare garde les assets, mais l'API ne garde pas les modules d'un déploiement : revenir au précédent demande de les ranger (dans R2, par exemple). Aucun écran n'en a besoin pour l'instant.
- **Le Worker de répartition** (`src/dispatch.ts`) : le premier label du nom d'hôte est le nom du site et celui de son Worker. Un nom inconnu, réservé ou invalide, ou un nom d'hôte plus profond, reçoit la page de Spaka. Un site qui plante reçoit une page 502, sans le détail de son erreur.
- Cloudflare passe par une interface (`src/platform.ts`) : `src/cloudflare.ts` appelle son API, et les tests utilisent un faux.
- Les sessions sont lues par le sha256 de leur token. Les tables sont prêtes pour la tranche 4.
- La CI vérifie chaque PR (`pnpm check`). Elle déploie sur `main` une fois la variable `DEPLOY` mise à `true` dans l'environnement `production`, avec le jeton.
- **À surveiller à la tranche 0** (jusqu'au passage à `spaka.page`, Q732) : la route `*.spaka.app/*` attrape aussi les sous-domaines de Spaka. `templates.spaka.app` (le bucket R2) a besoin d'une route sans Worker, sinon le catalogue ne serait plus servi (README, étape 3).
- Vérifié : `pnpm check` (21 tests : l'API sur le SQLite de Node avec les mêmes migrations, le faux Cloudflare, les requêtes envoyées à l'API de Cloudflare). `wrangler deploy --dry-run` construit les deux Workers. `wrangler dev` de l'API, avec sa D1 locale, répond aux noms et refuse une réservation sans session. Rien n'est vérifié contre Cloudflare lui-même : aucun compte n'est prêt.

## Tranche 4. Les comptes Spaka : le lien par e-mail

- `POST /auth/start {email}` envoie le lien, par le service d'e-mail de Cloudflare (Q580), et rend un code d'attente. L'e-mail est en anglais, court, et donne le nom de l'appareil qui a demandé la connexion.
- Le lien ouvre une page de spaka.app qui confirme la connexion. Le lien peut s'ouvrir sur un autre appareil, le téléphone par exemple : l'app ne reçoit donc pas de redirection locale, comme `wrangler login`. Elle interroge `POST /auth/poll {code}` toutes les deux secondes, pendant au plus 15 minutes, puis reçoit sa session.
- La session va dans le Vault de l'app (comme les comptes des agents), jamais dans un projet. Réglages › Accounts gagne une ligne « Spaka », avec l'adresse e-mail et « Sign out ».
- Côté hébergement : les comptes et les sessions dans une base D1 de get-spaka/hosting, une limite d'envois par adresse et par heure, et un lien valable 15 minutes et une seule fois.

**Ce qui a été construit** (2026-11-30, get-spaka/hosting#2 et #40), et ce qui a bougé :
- **L'hébergement** (`src/sign-in.ts`, `migrations/0002_sign_in.sql`). `POST /auth/start {email, device}` répond pareil, que l'adresse ait un compte ou non. Le compte naît à la confirmation de son premier lien.
- **Le lien ouvre une page de l'API** (`api.spaka.app/auth/confirm/…`), et non de spaka.app. Cette page a un bouton « Sign in » : ouvrir le lien ne confirme rien. Sans ce bouton, les antivirus des messageries, qui ouvrent les liens des e-mails, connecteraient l'app à la place du maker.
- La session dure 90 jours. Le code, le lien et la session ne sont gardés que par leur sha256.
- Les limites : 5 e-mails par adresse et par heure, et 20 connexions par adresse IP. Une demande de plus d'un jour est effacée.
- `POST /auth/sign-out` et `GET /account` (le compte et ses sites) complètent l'API.
- L'e-mail passe par une interface (`src/mailer.ts`), branchée sur le binding `EMAIL` de l'Email Service, et remplacée par un faux dans les tests.
- **Le client de l'app** (`apps/desktop/src/main/publish/spaka-account.ts`). `SpakaAccount` envoie la demande avec le nom de l'ordinateur, puis interroge `/auth/poll` à l'intervalle que donne l'hébergement. Une coupure d'internet passagère n'arrête pas la connexion.
- L'attente s'arrête au bout de 15 minutes, sur une annulation, ou quand une nouvelle demande la remplace. Chaque refus garde son code (`bad-email`, `too-many-sign-ins`, `sign-in-over`, `unreachable`…), que l'écran formulera.
- La session est chiffrée par le Vault, dans `spaka-account.bin` des données de l'app. Une session refusée par l'hébergement, ou périmée, déconnecte le maker.
- L'adresse de l'API est `https://api.spaka.app`. Elle se change pour un `wrangler dev` local, en vue de la variable `SPAKA_HOSTING_API` à brancher avec l'écran.
- **L'écran, choisi parmi quatre propositions (Q581, version C)** : le compte Spaka n'est pas une ligne de Réglages › Accounts. Il est le bouton rond en haut de la barre des Réglages, comme le compte Apple dans les Réglages de macOS. Déconnecté, le bouton dit « Sign in, with your Spaka account ». En attente, il dit « Check your e-mail ». Connecté, il porte l'initiale de l'adresse, en violet.
- Sa page (`renderer/settings/SpakaPage.tsx`, la page `spaka` des Réglages) a trois états :
  - déconnecté : l'adresse et « Send link », avec l'erreur de l'hébergement dite sous le champ ;
  - en attente : « Check your e-mail », l'adresse, et « Cancel » ;
  - connecté : l'adresse, les sites du compte sur spaka.app avec « Open », et « Sign out ».
- Les comptes de l'agent restent dans la catégorie Accounts.
- Le branchement : les canaux `spaka:*`, et l'événement `spaka:account` à chaque changement. `SPAKA_HOSTING_API` remplace l'adresse de l'API, pour un `wrangler dev` local ou pour le faux hébergement des vérifications.
- Vérifié :
  - `pnpm check` de get-spaka/hosting (30 tests, dont 9 de connexion) ;
  - les tests de `spaka-account.test.ts` (8) ;
  - `e2e/spaka-account.e2e.ts`, l'app en arrière-plan contre un faux hébergement local : l'adresse refusée, l'attente, la confirmation, les sites, la recherche, la déconnexion, l'annulation ;
  - `wrangler deploy --dry-run`, qui voit le binding `EMAIL` ;
  - le parcours entier avec `wrangler dev` et une D1 locale, où l'e-mail est écrit sur le disque au lieu de partir : `SpakaAccount` demande, le lien est confirmé, la session arrive, puis `/account` et la déconnexion.
- Rien n'est vérifié contre le vrai Email Service : le domaine n'est pas encore ajouté.

## Tranche 5. Le service Spaka dans l'app

- `publish/services/spaka.ts` : `names`, `deploy` (le paquet `worker` de la tranche 1, envoyé par empreinte, avec la progression de l'envoi) et `management`.
- L'adresse de l'API vient de `SPAKA_HOSTING_URL`, qui pointe sur `https://api.spaka.app` par défaut, comme `SPAKA_TEMPLATES_URL` pour les templates. Les tests la font pointer sur un faux serveur dans `e2e/`, écrit à partir du fichier OpenAPI.
- Après un déploiement, l'app enregistre l'adresse du site (le `siteUrl` de Q183) : l'onglet Content lit les envois sans réglage.
- Un site publié ailleurs avant (Netlify, un dossier) passe sur Spaka sans rien perdre de son projet. L'ancien endroit n'est plus suivi (Q572).
- Tests : un e2e publie Swash sur le faux serveur, vérifie que seuls les fichiers changés partent la deuxième fois, et que l'onglet Content lit les réservations.

**Ce qui a été construit** (2026-11-30, #41), et ce qui a bougé :
- `publish/services/spaka.ts` : le service `spaka` prend le paquet `worker` du builder Cloudflare.
  - `checkName` demande `GET /names/:name` : libre, déjà au maker, pris (avec des noms libres), réservé ou invalide.
  - `deploy` réserve le nom (`PUT /sites/:name`), envoie le manifeste, puis chaque groupe de fichiers manquants, avec la progression par fichier. Il finalise enfin avec `worker.mjs`, `modules.mjs`, `site.json`, les morceaux de `server/` faits par Rolldown et les migrations.
  - Le README, `package.json`, `.env` et `wrangler.jsonc` ne partent jamais. La date de compatibilité et `run_worker_first` sont lus dans `wrangler.jsonc`, et les secrets (dont `SPAKA_TOKEN`) dans `.env` : c'est ce que `wrangler deploy --secrets-file .env` ferait.
  - `earlier` ne rend rien : l'hébergement garde lui-même la base et les secrets.
  - Les refus gardent leur code (`taken` avec ses suggestions, `signed-out`, `file-too-large`…). Un arrêt n'envoie plus rien.
- L'adresse de l'API vient de `SPAKA_HOSTING_API`, et non de `SPAKA_HOSTING_URL` : c'est le nom pris à la tranche 4.
- Dans `index.ts`, la publication est mise en commun (`publishOpen`) entre le dossier (`export:run`) et Spaka (`spaka:publish`). `spaka:check-name` vérifie un nom.
  - Après une mise en ligne, le `siteUrl` du site devient `https://<nom>.spaka.page` : l'onglet Content lit les envois sans réglage. Le dossier choisi avant reste noté dans `publish.json`, et le déploiement dit son service (`place.service`).
  - Les statistiques comptent `published` avec `way: "spaka"`.
- Les pages d'un Worker sont dans `site.json`, et non dans `public/`. « Seuls les fichiers changés partent » vaut donc pour les styles et les images. Les pages repartent à chaque fois avec les modules, ce qui est peu de chose.
- Vérifié :
  - `spaka.test.ts` (4 tests) ;
  - `e2e/spaka-hosting.e2e.ts`, contre `e2e/fake-hosting.ts` (un faux hébergement selon `openapi.yaml`, gardé pour la tranche 6). Le site d'une boulangerie, avec un module serveur, une migration et un secret, part une première fois, puis une seconde avec moins de fichiers, et son adresse est notée ;
  - contre le vrai `wrangler dev` de get-spaka/hosting : la connexion et les noms. Le déploiement demande l'API de Cloudflare, donc la tranche 0.
- **Pas vérifié** : la lecture des réservations dans l'onglet Content depuis un site en ligne. Elle demande un vrai déploiement, et passe à la tranche 10.

## Tranche 6. Les écrans A et F : le dialogue, la mise en ligne, la réussite

D'après les maquettes A et F de l'artefact, à reprendre dans `ExportDialog.tsx`, qui devient `PublishDialog.tsx`.
- **A, la première fois** : l'adresse proposée d'après le nom du site (le `slug` des builders), modifiable, vérifiée pendant la saisie (`names`). Puis « Publish to <nom>.spaka.page ». Sans compte, le clic commence par la connexion de la tranche 4. Le dialogue reste ouvert pendant ce temps et dit « Check your e-mail ».
- La rangée « or put it online elsewhere » : Netlify, Cloudflare, un serveur, un dossier, avec leurs logos (Simple Icons, CC0, copiés dans `renderer/assets/hosts/`). Un clic ouvre la façon actuelle de ce service, avec ses étapes. Ceux qui ne peuvent pas prendre le site sont marqués, avec la raison donnée par `supports`.
- **A, une fois en ligne** : l'adresse (copier, ouvrir), les changements pas encore en ligne avec « Update the website », et les envois des visiteurs. Pas de ligne pour le domaine (Q574).
- **F** : les étapes que donnent `onProgress` et l'envoi (pages, images, fichiers envoyés sur le total, bascule), avec « Cancel ». Puis la réussite : l'adresse, « Open the website », « Copy link », et un QR code (une petite bibliothèque, choisie dans la tranche).
- Les textes dans le bloc `export` de `en.ts`, en anglais américain, avec les mots du glossaire.
- Tests : l'e2e `export` gagne ces écrans sur le faux serveur. La feuille d'écrans (`e2e/screens-sheet.e2e.ts`) les montre en clair et en sombre.

**Ce qui a été construit** (2026-11-30, #42), et ce qui a bougé :
- Trois propositions détaillées ont été faites dans l'artefact « Publish Dialog Screens ». Matt a choisi la version A, un seul dialogue dont le contenu change (Q582).
- `PublishDialog.tsx` remplace `ExportDialog.tsx`. Il s'ouvre sur l'écran A :
  - la carte « On Spaka », avec le nom proposé d'après celui du site (le `slug` des builders, par `spaka:place`) ;
  - le nom est vérifié 300 ms après la frappe : libre, déjà au maker, pris avec deux noms libres à cliquer, réservé ou invalide. Les caractères qu'un nom ne peut pas porter ne se tapent pas ;
  - le bouton « Publish to <nom>.spaka.page ».
- Sans compte, la carte demande l'e-mail, puis attend le lien (« Check your e-mail », « Cancel »). La mise en ligne part toute seule dès la connexion.
- La rangée de logos (Netlify, Cloudflare, GitHub Pages, A server, A folder) vient de Simple Icons (CC0), dans `renderer/lib/host-logos.ts` et non `assets/hosts/` : ce sont des tracés, pas des fichiers.
  - Un clic ouvre l'ancienne façon de publier, devenue `PublishElsewhere.tsx`, avec la façon du logo choisie : Netlify et GitHub Pages pour le statique, Cloudflare, et le serveur pour Node. Un lien « Spaka's hosting » ramène à l'écran A.
  - Un point orange marque ceux qui ne gardent pas les envois, avec les pages en cause.
- L'écran F montre les étapes : pages, images, modules, envoi (avec sa barre), bascule. Elles viennent de l'événement `spaka:progress`, nourri par le `onProgress` du build et de l'envoi.
  - « Cancel » appelle `spaka:cancel-publish`, qui interrompt le build ou l'envoi. Le dialogue revient alors à l'écran A et dit que le site en ligne est celui d'avant.
  - Pendant la mise en ligne, Échap et le clic à côté ne ferment pas le dialogue.
- La réussite montre l'adresse, « Open the website », « Copy link », un QR code et « Done ». Le QR code est fait par `uqr` 0.1.3 (MIT, sans dépendance), en SVG, noir sur blanc dans les deux apparences (`QR_GROUND`).
- Une fois en ligne (`publish.json` dit `place.service: "spaka"`), le dialogue montre :
  - l'adresse, avec « Copy link » et « Open the website » ;
  - « Update the website » ;
  - « What visitors sent », qui ouvre l'onglet Content par `runCommand("tab-content")`, comme ⌘4 ;
  - « Publish somewhere else ».
  - Le nombre de changements en attente viendra avec la tranche 7.
- Les vérifications ne parlent jamais au vrai hébergement : `e2e/app.ts` pointe `SPAKA_HOSTING_API` sur un port fermé, et une vérification qui en a besoin lance `e2e/fake-hosting.ts`. Celui-ci peut ralentir l'envoi (`slow`) pour qu'on voie les étapes.
- Vérifié :
  - `e2e/publish-dialog.e2e.ts`, 4 tests : le nom proposé et vérifié, la connexion dans la carte puis la mise en ligne, les étapes, la réussite avec le QR code, l'état en ligne et Content, Cancel ;
  - les e2e `export`, `servers`, `start`, `preview`, `spaka-hosting` et `spaka-account`, adaptés au clic sur « A folder » ;
  - la feuille d'écrans ajoute la réussite et l'état en ligne.

## Tranche 7. L'écran C : le bouton Publish qui dit l'état

- Le bouton Publish de la barre de l'aperçu montre « Online » et le nombre de changements pas encore publiés. Ce nombre vient de l'historique : les fichiers publiés qui diffèrent entre l'instantané du dernier déploiement (`publish.json`) et maintenant, nommés par page. Il n'y a pas de build pour ça.
- Un clic ouvre un popover ancré au bouton : l'adresse, les pages changées et « Publish N changes ». Ni liste ni « Add a place » (Q572). La toute première fois, le clic ouvre le dialogue A.
- La vue native de la page couvrirait le popover : il passe par la vue de superposition des tooltips (d495b4c) ou par l'image de la page de Q392. On choisit dans la tranche, après un essai.
- Le repli de la barre quand elle est étroite (`PreviewPane.tsx`, où Publish perd son libellé) tient compte de l'état : un point vert seul.
- La publication lancée du popover passe par l'écran F, dans le popover lui-même ou dans le dialogue. Ce choix se fait en proposant les deux visuellement à Matt (AGENTS.md).

### Faite le 2026-12-01 (Q591, version A allégée)

Choisie parmi trois propositions. Matt a pris A, en demandant de l'alléger : plus de ligne d'adresse, et Copy link et Open en boutons icônes.
- **Les changements.** `publish.json` garde, avec le dernier déploiement, les fichiers d'où le bundle a été fait (`deployment.files` : chemin → empreinte, comme l'historique les garde, sans les enregistrements de test). `publish/changes.ts` compare ces fichiers à ceux d'aujourd'hui (`History.scan()`), sans build, et nomme chaque changement :
  - une page par son adresse, nouvelle ou retirée quand elle l'est ;
  - les pages des enregistrements d'une liste par le nom de la liste ;
  - le contenu par sa source de données ;
  - les images ensemble ;
  - le reste (styles, parts, le thème) comme « Every page ».
  Le nombre affiché est celui de ces lignes. Un site publié avant cette tranche n'a pas ces fichiers : le popover dit alors « Your changes since the last publishing go online. » et propose « Update the website ».
- **`publish:status`** donne l'état là où le site est en ligne avec un seul bouton, spaka.app ou GitHub Pages. Ailleurs (un dossier, les guides), il donne null, et le bouton reste « Publish » et ouvre le dialogue. L'état est relu quand l'historique change, quand le popover ou le dialogue s'ouvre ou se ferme, et à la fin d'une publication.
- **Le bouton** (`PublishState.tsx`) dit « Online », « Online · N changes », « Publishing… » (rempli au fil des étapes) ou « Not published » avec un point rouge. Replié en icône dans une barre étroite, il ne garde qu'un point : vert, orange s'il y a des changements, rouge en cas d'échec. Il a alors l'état pour nom accessible.
- **Le popover** est un Popover de Radix ancré au bouton.
  - Contenu : le nom du site et quand il a été publié, Copy link et Open en icônes dont les tooltips donnent l'adresse, les changements (six lignes au plus, puis « and N more ») et « Publish N changes ».
  - Pied : « What visitors sent » (pour spaka.app seulement) et « More… », qui ouvre le dialogue.
  - La publication s'y déroule : les vraies étapes (`StepList` en `compact`), puis « Everything is online. ».
  - On peut le fermer pendant ce temps. En cas d'échec, il dit pourquoi, ajoute que le site en ligne est celui d'avant, et propose « Try again ».
- **Au-dessus de la page.** Entre la vue de superposition des tooltips et l'image de la page (Q392), c'est l'image qui a été retenue, sans essai de la première : le popover est interactif, et l'image sert déjà sous le dialogue. Tant que le popover est ouvert, la page est donc une image.
- **Vérifié :**
  - `changes.test.ts`, 3 tests ;
  - `e2e/publish-dialog.e2e.ts`, 6 tests. Ils couvrent un fichier changé à la main et compté dans le popover, le bouton replié puis déplié en vue « page seule », la publication depuis le popover fermé en route, l'échec et « Try again » (`failNext` du faux hébergement) ;
  - `e2e/github-pages.e2e.ts`, en clair et en sombre ;
  - la feuille d'écrans, qui ajoute l'état du popover.
  Le faux hébergement n'enregistre plus une requête que l'app a annulée pendant son délai.

## Tranche 8. Les autres façons de publier, lisibles par un débutant

Ajoutée le 2026-12-01 à la demande de Matt. En essayant la tranche 6, il a cliqué un autre logo que Spaka et il est tombé sur l'ancien écran (`PublishElsewhere.tsx`). Il le trouve « vraiment mauvais et pas clair pour des débutants ». Ce qui ne va pas, vu sur sa capture :
- **Le logo cliqué est oublié.** Un clic sur Netlify ouvre « With a hosting service ». Le mot Netlify n'apparaît nulle part, et Netlify et GitHub Pages donnent le même écran.
- **Deux « Recommended » se contredisent** : Spaka dans la carte de l'écran A, puis « With a hosting service » ici.
- **L'introduction est abstraite** : « Spaka prepares your website; a hosting service puts it online. »
- **« Other ways to publish (advanced) » s'ouvre tout seul** quand on a cliqué Cloudflare ou A server. Node.js, un terminal et Docker sont alors dans les premières lignes.
- **Le parcours n'est pas annoncé.** L'étape 2 finit sur « Choose a folder… » sans dire ce qui vient après : glisser le dossier chez Netlify, puis recopier l'adresse.
- **« ← Spaka's hosting » se lit comme un titre**, pas comme un retour.

La direction, à confirmer par les propositions :
- **Un écran par logo.** Son titre est le service, avec son logo (« Publish on Netlify »), et la façon de publier est celle du logo : plus de choix entre façons dans cet écran.
- **Toutes les étapes sont visibles d'avance**, numérotées, en mots simples. Pour Netlify : enregistrer le site dans un dossier, ouvrir Netlify Drop, y glisser le dossier, recopier l'adresse. L'étape en cours est marquée.
- **Ce que le service ne fait pas** est dit en une ligne, avec les pages en cause : par exemple, les envois des visiteurs ne sont pas gardés.
- **Cloudflare et A server disent d'abord ce qu'il faut** (un compte, un terminal), avec un retour visible vers Spaka.
- **L'écran qui suit l'export**, avec ses guides, est revu dans la même passe.
- **D'abord des propositions visuelles** (AGENTS.md) : deux à quatre versions dans l'app, en clair et en sombre, la recommandée en premier. Seule la version choisie est construite.
- **Tests** : les e2e `export`, `servers` et `start` suivent les nouveaux écrans, et la feuille d'écrans les montre.

**Ce qui a été construit** (2026-12-01, #43) :
- Les propositions sont dans l'artefact « Publish Elsewhere Screens ». Matt a choisi la version A (Q583).
- Pour l'adresse, Matt a d'abord demandé si les hébergeurs permettent d'automatiser le déploiement et de récupérer l'URL :
  - Netlify le permet (empreintes des fichiers puis envoi de ceux qui manquent, OAuth ou « deploy and claim ») ;
  - GitHub Pages aussi (connexion par code, dépôt, Pages, tout par l'API) ;
  - Cloudflare seulement avec un jeton collé par le maker.
  
  D'où Q584 et la tranche 9. En attendant, aucune étape ne demande l'adresse : elle n'apparaît que si elle est dans les réglages du site.
- `PublishElsewhere.tsx` est réécrit : un écran par service, avec le logo, un titre au nom du service et une ligne qui dit ce qu'il coûte.
  - La liste numérotée commence par « Save your website in a folder », puis les étapes propres au service. Netlify : Drop, glisser, compte. GitHub Pages : dépôt, envoi des fichiers, Pages. Cloudflare et le serveur : les commandes du guide du builder, avec Copy.
  - Avant l'enregistrement, les étapes sont grisées. Ensuite, l'étape en cours est en violet, et un clic sur son bouton la coche avec celles d'avant.
- Le dossier proposé est `<dossier des projets>/Exports/<nom du site>` (`export:default-folder`). « Change… » en choisit un autre. Un dossier qui n'est pas vide reçoit un sous-dossier, comme avant.
- Le dossier se glisse depuis le dialogue (`export:drag`, `webContents.startDrag` avec l'icône du dossier). « Show the folder » reste à côté. Pour GitHub, seul « Show the folder » est proposé : un dossier glissé ajouterait son nom aux adresses.
- `publish.json` garde le dossier de chaque service (`hosts`). Rouvert, l'écran passe aux étapes de mise à jour, avec « Move to Spaka's hosting » pour les services non techniques et « See all the steps ».
- Les autres cas :
  - un service qui ne peut pas prendre le site dit pourquoi et propose « Publish on Spaka » ;
  - un formulaire sur Netlify ou GitHub Pages demande son service de formulaires en tête ;
  - le domaine personnel s'ouvre au pied de l'écran.
- « Publish somewhere else », depuis l'état en ligne, ouvre la rangée de logos.
- Le choix entre façons, les façons avancées et les anciens textes de l'export sont retirés.
- **Netlify retiré** (Q585, le même jour) : en essayant l'écran, Matt a relevé qu'il demandait de glisser un dossier que Spaka connaît déjà. Netlify Drop ne prend qu'un dossier glissé à la main, et son API demanderait un compte connecté ou un jeton sur notre serveur. Le logo, ses étapes, ses liens et le glisser du dossier (`export:drag`) sont retirés.
- **Vérifié** :
  - les e2e `export` (GitHub Pages : la première fois, les étapes cochées, le domaine, puis la mise à jour) ;
  - `servers` (le refus sur GitHub Pages, le serveur avec sa commande, les formulaires sur GitHub Pages) ;
  - `start` et `publish-dialog` ;
  - la feuille d'écrans.

## Tranche 9. GitHub Pages par son API

Décidée le 2026-12-01 (Q584), Netlify en est sorti avec Q585. Conçue le même jour (Q586-Q588, artefact « GitHub Pages Publishing », version A).

**Ce que GitHub permet et impose** (vérifié dans sa documentation le 2026-12-01) :
- La connexion par code (« device flow ») marche sans secret dans l'app, une fois activée dans les réglages de l'app GitHub. Le code vit 15 minutes, et on interroge GitHub toutes les 5 secondes au moins.
- Une app OAuth classique devrait demander le droit `repo` pour les points de l'API Pages, c'est-à-dire tous les dépôts du maker, privés compris. D'où la GitHub App à droits fins (Q587). Elle a d'office accès aux dépôts qu'elle crée.
- Sur GitHub Free, Pages ne sert que des dépôts publics. Un site de projet est servi sous `https://<compte>.github.io/<dépôt>/`. D'où le chemin de base (Q586).
- Une branche publiée passe par Jekyll, sauf avec un fichier `.nojekyll` à sa racine. `POST /repos/{o}/{r}/pages` prend `source: {branch, path: "/"}` et rend `html_url`. `GET /repos/{o}/{r}/pages/builds/latest` dit quand la construction est finie.
- Les limites :
  - 5000 requêtes par heure ;
  - surtout 80 écritures par minute et 500 par heure (une requête qui écrit compte pour 5 points) ;
  - 10 constructions de Pages par heure ;
  - 1 Go par site, 100 Go de bande passante par mois.

  Il faut donc n'envoyer que les fichiers changés, et y aller au pas.

**0. Les prérequis de Matt : enregistrer la GitHub App.** Pas à pas, d'après la documentation de GitHub (« Registering a GitHub App ») :

1. Ouvrir le formulaire au nom de l'organisation get-spaka, pour que l'app s'affiche « by get-spaka » : github.com → photo de profil → Your organizations → Settings de get-spaka → Developer settings → GitHub Apps → **New GitHub App**.
2. **GitHub App name** : `Spaka` (34 caractères au plus, unique sur tout GitHub ; s'il est pris, `Spaka Publish`). C'est le nom que le maker lit quand il donne son accord.
3. **Description** : « Publishes the websites you make with Spaka on GitHub Pages. »
4. **Homepage URL** : `https://spaka.app`.
5. **Callback URL** : vide. La connexion par code n'en a pas besoin.
6. **Expire user authorization tokens** : laisser coché. Le jeton dure 8 heures et se renouvelle pendant 6 mois.
7. **Request user authorization (OAuth) during installation** : décoché. **Enable Device Flow** : **coché**. **Setup URL** et **Redirect on update** : vides.
8. **Webhook** : décocher **Active**. Spaka n'écoute aucun événement.
9. **Repository permissions** :
   - **Administration** : Read and write. C'est la permission que demande la création d'un dépôt (`POST /user/repos`) ;
   - **Contents** : Read and write (fichiers, arbres, commits, refs) ;
   - **Pages** : Read and write ;
   - **Metadata** : Read-only (imposée par GitHub).

   Tout le reste à No access, Workflows compris. Aucune permission d'organisation ni de compte.
10. **Where can this GitHub App be installed?** : **Any account**. Puis **Create GitHub App**.
11. Sur la page de l'app créée, copier le **Client ID** (il commence par `Iv`) et le donner à l'agent. Il n'est pas secret et va dans l'app, comme `HOSTING_API`. Ne générer **ni client secret ni clé privée** : la connexion par code n'en demande pas, et aucun secret n'est dans l'app.
12. Ne pas encore installer l'app sur un compte. L'essai (étape 1) dira si l'accord donné par la connexion par code suffit, ou si le maker doit aussi installer l'app sur son compte. Un jeton d'utilisateur de GitHub App ne touche en effet que ce que l'app et l'utilisateur peuvent tous deux atteindre.

**1. Un essai d'abord** (`docs/spikes/`). Avec un jeton obtenu par la connexion par code, il s'agit de :
- créer un dépôt public (`POST /user/repos`, `auto_init`) ;
- y écrire par l'API Git (blobs, arbre, commit, ref) ;
- activer Pages, puis lire la fin de la construction.

**Fait le 2026-12-01** ([rapport](../spikes/github-pages.md)), avec l'app `spaka-publish` sur le compte de Matt :
- La connexion par code et le renouvellement du jeton marchent avec le seul Client ID.
- Le dépôt est créé, écrit par l'API Git, Pages activé, et le site est construit en 27 à 33 s.
- **Mais l'accord donné par le code ne suffit pas** : sans installation de l'app sur son compte, GitHub refuse tout (403). Le maker doit aussi installer l'app. Une installation sur certains dépôts suffit, et les dépôts que l'app crée la rejoignent d'eux-mêmes.
- La connexion de l'écran GitHub Pages gagne donc une étape, l'installation : deux étapes annoncées dès le départ, le code puis « Allow Spaka on your account » (Q589, version A de l'artefact « GitHub App Install Step »).

**2. Le chemin de base** (Q586) :
- `BuildOptions.basePath` dans `@spaka/builder`. L'export statique réécrit toutes les adresses internes qu'il écrit : `href`, `src`, `srcset`, `url()` des styles, les attributs htmx, le sitemap, `robots.txt` et la page 404.
- Le réglage « Base path » rejoint la section avancée des réglages du site, gardé dans `project.json`. Il sert à tous les exports.
- GitHub Pages le remplit avec `/<dépôt>/` à la première publication dans un dépôt. Ensuite, il garde la valeur du maker.
- Tests : unitaires dans le builder, et un export servi sous un sous-chemin, comparé à l'aperçu (e2e `export`).

**Fait le 2026-12-01**, tel que construit :
- **La réécriture** : `packages/builder/src/base-path.ts` et `Output`, qui réécrit chaque `.html` et `.css` écrit. Elle couvre :
  - les attributs `href`, `src`, `srcset`, `action`, `formaction`, `poster`, `hx-get` et les autres requêtes htmx ;
  - le `data-modules` du script de démarrage et le `content` d'une meta qui est une adresse ;
  - les `url()` et `@import` des styles en ligne, des blocs `<style>` et des feuilles ;
  - l'import map.
- **Ce qui reste tel quel** : le code des scripts du site, et les adresses qui ne partent pas de la racine.
- **Pas de sitemap, de `robots.txt` ni de page 404** : l'export statique n'en écrit pas aujourd'hui, donc il n'y a rien à réécrire.
- **Les exports avec un serveur** (Node, Cloudflare) sont servis à la racine de leur adresse. Avec un chemin de base, ils le disent dans un avertissement, sans rien réécrire.
- **Le réglage** : `basePath` dans `project.json`, rendu normal (`/a/b/`, absent pour `/`), par `projects:set-base-path`. Il est dans la section « Advanced » des réglages du site.
- **Les tests** : `base-path.test.ts`, `builders.test.ts`, `projects.test.ts`, et l'e2e `export` qui sert l'export sous `/margot/` (0,00 % de différence avec l'aperçu, tout ce qu'il charge sous le chemin de base).
- Le remplissage par GitHub Pages viendra avec l'étape 4.

**3. Le compte GitHub dans l'app** (Q587) :
- `main/publish/github-account.ts`, sur le modèle de `spaka-account.ts` : la connexion par code (`login/device/code`, puis l'attente du jeton), le jeton et son renouvellement gardés par le Vault, le nom du compte (`GET /user`), l'installation de l'app lue par `GET /user/installations` (Q589), la déconnexion. Le jeton de renouvellement change à chaque renouvellement : le nouveau remplace l'ancien dans le Vault.
- Les canaux IPC suivent ceux de Spaka.
- La page du compte Spaka, dans les réglages, gagne « Connected for publishing » : GitHub, le compte, où l'app est installée avec « Manage on GitHub », les dépôts créés par Spaka, et « Disconnect ».

**Fait le 2026-12-01**, tel que construit :
- **`main/publish/github-account.ts`** :
  - la connexion par code, puis l'installation cherchée toutes les 3 s jusqu'à ce qu'elle soit trouvée ; elle est cochée seule si l'app est déjà installée ;
  - le jeton renouvelé 5 min avant sa fin, le nouveau jeton de renouvellement gardé ;
  - un renouvellement refusé oublie le compte ;
  - `request()` renvoie une fois un appel refusé en 401 avec un jeton renouvelé ;
  - la déconnexion oublie le compte sur l'ordinateur. Sans secret, l'app ne peut pas révoquer le jeton chez GitHub : il finit en 8 heures, et l'installation se retire depuis « Manage on GitHub ».
- **Les canaux** : `github:account` (et son événement), `github:connect`, `github:cancel`, `github:disconnect`, `github:check` et `github:open` (`code` copie le code puis ouvre la page, `install`, `manage`). `SPAKA_GITHUB` fait passer github.com et son API par un faux GitHub.
- **La page du compte Spaka** gagne « Connected for publishing », affiché une fois GitHub connecté : le compte, où l'app est installée, « Manage on GitHub » ou « Install on GitHub », et « Disconnect ».
- **Reste pour l'étape 4** : la liste des dépôts créés par Spaka, qui viendra de l'état de publication.
- **Les tests** : `github-account.test.ts`, contre un faux GitHub qui répond comme dans l'essai 5. L'e2e de la page viendra avec le faux GitHub de l'étape 6.

**4. Le service GitHub Pages** (ADR 0018) :
- `main/publish/services/github.ts`, un `HostingService` dont la place est `{service: "github", id: "<compte>/<dépôt>", url}`.
- **`checkName`** : le dépôt n'existe pas (libre), existe et vient de Spaka (à soi), ou existe déjà (pris, avec « -2 »).
- **`deploy`** :
  - le dépôt public est créé au besoin, avec `.nojekyll` ;
  - les empreintes Git des fichiers du bundle sont calculées sur place et comparées à l'arbre en ligne ;
  - seuls les fichiers changés deviennent des blobs, au pas des limites de GitHub ;
  - puis l'arbre, le commit et la ref ;
  - Pages est activé la première fois, et l'envoi attend la fin de la construction.
- **Les étapes de l'écran F** : pages, images, envoi (n sur m fichiers), puis « GitHub builds the website ».
- Après une publication, l'adresse du site (`siteUrl`) est gardée, comme pour Spaka.

**Fait le 2026-12-01**, tel que construit :
- **`main/publish/services/github.ts`** (`githubService`, `githubPlace`, `pagesAddress`, `gitBlobSha`).
- **Les dépôts de Spaka** portent le topic `spaka-website`, qui distingue ceux que Spaka a créés. Un dépôt du maker sans ce topic n'est jamais écrit : `checkName` le dit « taken » et propose `-2` et `-3`. Le dépôt `<compte>.github.io` est servi à la racine.
- **L'envoi** compare les empreintes Git avec l'arbre en ligne :
  - les fichiers texte changés passent dans la requête de l'arbre ;
  - les autres sont envoyés en blobs, à 800 ms d'écart ;
  - un arbre complet retire ce qui a disparu, en gardant le `README.md` et un `CNAME` ;
  - sans changement, il n'y a pas de commit.
- **Un nom pris hors de portée** (un dépôt privé hors de l'installation) répond 422 à la création, et l'envoi s'arrête sur « taken ».
- **Pages** est activé la première fois. L'étape « build » (`DeployIO.onStep`) attend que GitHub ait construit le commit publié, 10 min au plus.
- **Les canaux** : `github:check-name`, `github:publish` (et `github:progress`), `github:cancel-publish`, `github:place`. Le chemin de base devient `/<dépôt>/` à la première publication dans un dépôt (Q586). La statistique `published` compte `github`.
- **`e2e/fake-github.ts`** fait le faux GitHub de l'étape 6 : connexion par code, installation, dépôts, API Git, Pages et ses constructions, et le site servi sous `/<dépôt>/`. Les tests unitaires s'en servent déjà (`services/github.test.ts`).
- **Reste** : la liste des dépôts de Spaka dans les réglages (`GET /user/installations/{id}/repositories`, filtrée par le topic), les mots des erreurs dans l'écran (étape 5), et le chemin de base rempli à la première publication, vérifié par l'e2e (étape 6).

**5. Les écrans** (Q588 et Q589, versions A), dans l'écran GitHub Pages du dialogue :
- pas encore connecté : une carte « Connect your GitHub account » qui annonce les deux étapes, « 1. Enter a code on GitHub » et « 2. Allow Spaka on your account », avec la phrase sur les droits ;
- étape 1 : le code, « Copy and open GitHub », l'attente et « Cancel » ;
- étape 2, une fois le code accepté : le conseil sur le choix de GitHub, « Open GitHub » vers la page d'installation, l'attente ; cochée seule si l'app est déjà installée ;
- connecté : « Connected as … · Change », le nom proposé d'après le site et vérifié, puis « Publish to <compte>.github.io/<nom> » ;
- ensuite, les écrans de Spaka : les étapes, la réussite avec le QR code, puis l'état en ligne avec « Update the website » et « The repository on GitHub » ;
- un site qui garde ce que les visiteurs envoient reste refusé, comme en tranche 8 ;
- les étapes à la main de la tranche 8 disparaissent pour GitHub Pages.

**Fait le 2026-12-01**, tel que construit :
- **`renderer/components/PublishGitHub.tsx`** fait tout l'écran GitHub Pages du dialogue :
  - pas connecté : la carte qui annonce les deux étapes et la phrase sur les droits ;
  - étape 1 : le code, « Copy and open GitHub », l'attente et Cancel ;
  - étape 2 : le conseil, « Open GitHub », l'attente ;
  - connecté : « Connected as … · Change », le nom proposé et vérifié, et le bouton ;
  - puis les étapes (« GitHub builds the website », about a minute), la réussite avec QR code, et l'état en ligne avec « Update the website », « The repository on GitHub » et « Publish somewhere else ».
- **`PublishElsewhere`** lui laisse l'écran de GitHub une fois le refus passé. Il y ajoute la case des services de formulaire et l'aide pour un domaine à soi.
- **Ce qui a été retiré** : les étapes à la main de GitHub (chaînes, `github-new` et `github-home`, « Show the folder », « Move to Spaka's hosting »).
- **Le dialogue** s'ouvre sur l'état GitHub Pages quand le site y a été publié en dernier. Il ne se ferme pas pendant la publication.
- **`PublishParts.tsx`** porte ce que Spaka et GitHub partagent : la liste des étapes, la réussite, le lien copié, « 2 hours ago ».
- **Les e2e** :
  - `e2e/github-pages.e2e.ts` passe tout le chemin contre le faux GitHub, avec des captures claires et sombres (`github-*.png`). Il vérifie la connexion, l'installation, le nom pris, la publication, le chemin de base rempli et le site servi sous `/<dépôt>/`, l'état en ligne, une mise à jour qui n'écrit rien, et les réglages.
  - `export.e2e` vérifie les étapes à la main sur Cloudflare ; la feuille d'écrans montre la connexion GitHub.

**6. Les vérifications** :
- un faux GitHub (`e2e/fake-github.ts` : la connexion par code, l'installation, les dépôts, l'API Git, Pages et ses constructions) pour les e2e : connexion, nom pris, première publication, mise à jour qui n'envoie que ce qui change, Cancel ;
- le chemin de base servi ;
- la feuille d'écrans ;
- un vrai essai par Matt avec la GitHub App, sur macOS puis sur Windows.

**Essai réel sur macOS, réussi le 2026-12-01** : Matt a connecté son compte `mattallty` par l'app de dev (code, puis l'installation déjà faite, cochée seule) et publié un site sur `mattallty.github.io/<dépôt>/`. Le message « Spaka's hosting does not answer » est venu de `api.spaka.app`, pas encore déployée (tranche 0) : GitHub Pages se prend dans la rangée des autres hébergeurs. **Reste** : le même essai sur Windows.

**La liste des sites sur GitHub Pages (Q590, version A2), faite le 2026-12-01** :
- `services/github.ts` gagne `sites()` : les dépôts de l'installation (`GET /user/installations/{id}/repositories`, 10 pages de 100 au plus), gardés s'ils portent le topic `spaka-website`, le dernier mis à jour d'abord ; le compte donne `installId()`.
- `github:sites` y ajoute le nom du site de cet ordinateur publié en dernier dans chaque dépôt ; null quand GitHub ne répond pas.
- `SpakaPage.tsx` : la ligne du compte garde sa phrase sur toute la largeur, Manage on GitHub et Disconnect passent dans un menu ··· ; les sites suivent en retrait, avec l'adresse, le nom du site ou du dépôt, « updated … », l'icône du dépôt et Open ; les états lecture, aucun site, et GitHub qui ne répond pas avec Try again.
- Vérifié par `services/github.test.ts` et `e2e/github-pages.e2e.ts` (captures `github-settings-*` et `github-settings-menu-*`).

## Tranche 10. La vérification en vrai et la documentation

- Swash publié pour de vrai sur `swash-surf.spaka.page` : les réservations gardées dans D1 et lues par l'onglet Content, une mise à jour qui n'envoie que ce qui change, un retour en arrière par l'API. À faire sur macOS et sur Windows.
**Essai réel sur macOS, 2026-12-04.** `e2e/spaka-hosting-real.e2e.ts` le refait à la main : `SPAKA_REAL_HOSTING_EMAIL=spaka-team@proton.me`, puis on confirme le lien reçu par e-mail.
- La première publication a échoué à la dernière étape, avec « 10162 module site.json has unsupported Content-Type application/json ». L'API de Cloudflare ne prend pas de module JSON, ce que les faux des tests ne savaient pas. Depuis get-spaka/hosting#11, l'API envoie `site.json` comme un module JavaScript qui l'exporte.
- Une fois en ligne, les scripts du site ne se chargeaient pas : tous ses fichiers étaient servis sans `Content-Type`. L'API les envoyait à Cloudflare en base64, sans type, et Cloudflare sert un fichier avec le type reçu à l'envoi. Depuis get-spaka/hosting#12 :
  - chaque fichier part avec le type de mime-db (le paquet `mime`, celui de wrangler) ;
  - l'extension entre dans l'empreinte du fichier, si bien que les fichiers déjà envoyés sans type repartent avec le leur (65 pour Swash).
  
  La console de `/lessons` est maintenant propre.
- Après ces correctifs, l'essai passe en entier :
  - Swash est en ligne sur `swash-surf.spaka.page`, avec le garde des cookies (Q738) en tête de ses pages ;
  - un cours réservé sur le site en ligne est relu par l'onglet Content depuis la base D1 du site ;
  - une page ajoutée part avec le `site.json` du Worker, sans fichier téléversé à nouveau, et elle est en ligne.
- **Reste :**
  - l'essai sur Windows ;
  - le retour en arrière, que l'API n'a pas encore ;
  - les enregistrements DNS d'un plugin e-mail, que Swash n'utilise pas. Ils sont à essayer avec un site qui envoie des e-mails, ce qui dira aussi si le jeton de l'API a le droit d'écrire dans la zone `spaka.page`.

- La skill `spaka-help`, le README, `GLOSSARY.md` (Bundle, Builder, Hosting service sont déjà réécrits) et la ligne de ce plan dans `docs/plans/README.md`.

## À trancher avant l'ouverture à tous

Ce sont des questions pour Matt, hors de la construction :
- L'offre : est-ce gratuit avec des limites ? Avec une mention « Made with Spaka » ? Quels quotas ?
- Les conditions d'utilisation et la procédure contre l'hameçonnage et les abus (signalement, suspension d'un site).
- Une page d'état de l'hébergement.
