# Spaka v2 : plan de construction des templates publiés un par un sur R2 (Q560)

## État (2026-11-29) : les tranches 0 à 3 faites ; templates.spaka.app sert les 37 templates

| Tranche | Fait | Commits |
|---|---|---|
| 0. Les prérequis de Matt : le bucket, `templates.spaka.app`, le jeton | ✅ (l'alerte de budget, de Matt, non vérifiée ici) | |
| 1. Le catalogue au format 2 et la publication | ✅ | #25 (dfedf7e) |
| 2. Les vérifications d'un template : version et CHANGELOG.md | ✅ | #27 (5341bd4) ; get-spaka/templates#2 (82cde97) |
| 3. La CI de get-spaka/templates et la première publication | ✅ | #28 (60cac5f) ; get-spaka/templates#3 (3897100) |
| 4. L'app lit `templates.spaka.app` | ✅ | #29 (bc31e48) ; get-spaka/templates#5 (51f9141) |
| 5. La documentation et la vérification en vrai | ✅ | (cette PR) ; get-spaka/templates#6 (adb826f), #7 (819e0b4) ; #30 (`template:shoot --against`) |

## Contexte

Tu as constaté qu'une release GitHub ne peut pas porter plus de 1000 fichiers. Chaque template en prend trois (son .zip, sa couverture, son survol), donc le catalogue s'arrêterait vers 333 templates. Tu as aussi voulu qu'un merge ne publie que le template qui change, et pas tous les autres à nouveau. La décision est Q560, dans `docs/v2.0-decisions.md` (section « Templates »), avec l'[ADR 0016](../adr/0016-templates-published-one-by-one-to-r2.md) :
- tout part sur un bucket R2 à `https://templates.spaka.app` : `catalogue.json`, les couvertures, les survols et les .zip ;
- chaque version a son dossier, `templates/<id>/<version>/`, écrit une fois, jamais écrasé, jamais supprimé par la publication ; seul `catalogue.json` change. Une version peut être supprimée délibérément, une fois sortie du catalogue, en enlevant d'abord la règle du verrou ;
- chaque push sur main de get-spaka/templates publie les versions que main a et que le catalogue n'a pas, puis le catalogue en dernier. Il n'y a plus de releases ;
- une PR qui change les fichiers d'un template sans changer sa version échoue ;
- chaque template a un `CHANGELOG.md`, une entrée par version, exigée par la vérification de la PR ;
- un template dont le dossier quitte main quitte le catalogue, et ses fichiers restent sur R2.

Aucune app Spaka n'est encore publiée : aucune ne lit l'ancien format, et le passage se fait sans période de transition.

L'ordre est imposé par le paquetage. `pnpm package` et les `dist:*` prennent l'instantané du catalogue en ligne (`template:snapshot`). L'app ne peut donc passer à `templates.spaka.app` (tranche 4) qu'une fois l'adresse servie (tranche 3). D'ici là, elle continue de lire la release v17, et la CI de paquetage reste verte.

## Choix techniques (sans nouvelle décision de produit)

**Le catalogue, format 2**
- `{ format: 2, templates: [...] }` : une entrée par version publiée, avec le manifeste, `app` (la plus ancienne app qui l'ouvre, Q368), `zip: { path, sha256, size }`, `cover` et `hover`.
- Les chemins sont relatifs à l'adresse de base : `templates/aspect/1.1.2/template.zip`.
- `release` et `earlier` disparaissent : l'app prend, pour chaque id, la plus récente version qu'elle sait ouvrir, parmi toutes celles du catalogue.
- Le catalogue est reconstruit à chaque publication à partir de celui en ligne :
  - les versions déjà publiées des templates encore présents dans main ;
  - plus les nouvelles ;
  - sans les templates dont le dossier a quitté main.

**L'envoi vers R2**
- R2 parle l'API S3. Le script de publication signe ses requêtes avec `aws4fetch` (une petite bibliothèque MIT, sans dépendances), empaqueté dans le script comme le sont déjà les vérifications de l'app. Il tourne donc avec Node 24 seul, rien d'installé, comme `release.mjs` aujourd'hui.
- Un fichier de version part avec `If-None-Match: *` : R2 refuse d'écraser un objet qui existe. L'immuabilité tient donc côté serveur aussi, pas seulement dans le script. Un 412 sur un fichier dont le sha256 est déjà celui attendu passe (une publication reprise) ; un autre sha256 arrête tout.
- En-têtes :
  - fichiers de version : `Cache-Control: public, max-age=31536000, immutable` ;
  - `catalogue.json` : `Cache-Control: public, max-age=300` ;
  - types MIME posés à l'envoi.
- Ordre : les fichiers de toutes les nouvelles versions, puis le catalogue. Le catalogue ne nomme jamais un fichier absent.
- Ce qui est en ligne se lit par l'adresse publique (`GET https://templates.spaka.app/catalogue.json`). Le jeton ne sert qu'à écrire.

**Les secrets de la CI** (créés par Matt, jamais lus ni écrits par l'agent)
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` : les secrets de l'environnement GitHub `publish` de get-spaka/templates, ouvert à `main` seule ; le nom du bucket est la variable `R2_BUCKET`.
- Le jeton n'écrit que dans ce bucket (« Object Read & Write », limité au bucket), et le verrou sur `templates/` empêche même lui d'écraser une version.

**Le CHANGELOG.md d'un template**
- Des titres `## <version>`, la plus récente en haut, chacun suivi d'au moins une ligne.
- `template:check` exige une entrée pour la `version` du manifeste.
- Il reste hors du .zip : c'est l'historique du template, pas un fichier du site du maker.

**Le développement**
- `SPAKA_TEMPLATES_URL` continue de pointer l'app vers une autre adresse : un dossier publié localement, servi par les tests.
- `pnpm template:release` devient `pnpm template:publish <dossier>` : construit dans un dossier ce qui serait publié par rapport au catalogue en ligne, sans rien envoyer. Il garde `--catalogue <chemin ou adresse>` pour partir d'un autre catalogue.
- `template:release-script` devient `template:publish-script`, qui reconstruit `scripts/publish.mjs` dans le sous-module.

## Tranche 0. Les prérequis de Matt

Matt les fait lui-même : l'agent ne touche à aucun compte ni à aucun jeton. Le bucket est créé (Matt, 2026-11-29). Les réglages ci-dessous viennent d'une recherche dans la documentation de Cloudflare, sur le plan Free (2026-11-29). Ce qu'ils coûtent : presque rien. Le stockage (environ 0,5 Go aujourd'hui, à peu près 13 Mo de plus par version) reste sous les 10 Go gratuits de R2 pendant environ 700 versions. Les sorties sont gratuites. Ce que sert le cache n'atteint jamais R2. Le seul risque de coût, ce sont des requêtes qui contournent le cache ; les règles WAF le ferment.

**Le bucket**
1. Le bucket R2, par exemple `spaka-templates`, dans le compte Cloudflare de Spaka, en stockage Standard (pas Infrequent Access : pas de gratuité, des frais de lecture, 30 jours minimum).
2. L'adresse `r2.dev` fermée : le cache, le WAF et la protection contre les bots n'y marchent pas, et le bucket y resterait joignable malgré les règles du domaine.
3. Un verrou (bucket lock) sur le préfixe `templates/`, sans fin. Une version publiée ne peut plus être écrasée ni supprimée, même avec un jeton volé ou par un bug : R2 répond 409. Il n'empêche ni les nouvelles versions ni `catalogue.json`, à la racine. Pour retirer un jour une version, un administrateur enlève d'abord la règle.
4. Pas de CORS : l'app télécharge depuis son processus principal, pas depuis une page.

**Le domaine `templates.spaka.app`** (la zone spaka.app sur Cloudflare)
5. Le domaine personnalisé du bucket, l'accès public par lui seul. TLS 1.2 au minimum, « Always Use HTTPS ».
6. **Bot Fight Mode reste éteint.** Il vaut pour toute la zone, peut défier les requêtes qui ne viennent pas d'un navigateur (celles de l'app), et sur le plan Free aucune règle ne l'en exempte : l'app ne pourrait plus télécharger ses templates.
7. Une règle WAF personnalisée, action « Block » (5 sur le plan Free, sans regex) :
   ```
   (http.host eq "templates.spaka.app") and (
     not http.request.method in {"GET" "HEAD"}
     or http.request.uri.query ne ""
     or not (http.request.uri.path eq "/catalogue.json" or starts_with(http.request.uri.path, "/templates/"))
   )
   ```
   Ni l'app ni l'instantané n'emploient de query string : les bloquer arrête les requêtes qui contournent le cache. Tout autre chemin est bloqué avant R2, car le WAF passe avant le cache.
8. La règle de limitation de débit (une sur le plan Free, comptée par IP sur 10 s) : chemins commençant par `/templates/`, environ 120 requêtes par 10 s, puis blocage. Elle reste large, car `template:snapshot` télécharge les 74 images à la suite au paquetage ; la tranche 4 mesure son débit réel.
9. Une Cache Rule pour `http.host eq "templates.spaka.app"` : « Eligible for cache », Edge TTL et Browser TTL « Use cache-control header if present ». Sans elle, `catalogue.json` ne serait pas mis en cache (Cloudflare ne cache pas le `.json` par défaut). Avec elle, les en-têtes du script décident : un an `immutable` pour les fichiers de version, 5 minutes pour le catalogue. Rien n'est jamais à purger. Le Smart Tiered Cache est automatique pour R2. Cache Reserve n'est pas utile.

**Le jeton et la CI**
10. Un jeton d'API R2 « Object Read & Write », limité à ce bucket.
11. Ses trois valeurs (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) comme secrets d'un **environnement** GitHub `publish` de get-spaka/templates, autorisé pour la branche `main` seule ; le nom du bucket comme variable `R2_BUCKET`. Un workflow lancé par une PR ne peut jamais les lire.

**La dépense**
12. Une alerte de budget sur le compte, par exemple à 5 $ (Billable Usage, ou Notifications). Elle couvre R2 sans pouvoir l'isoler, et part le lendemain du seuil atteint. Le tableau de bord de R2 montre les opérations de classe A et B.

**Fait (2026-11-29)**, par `cf` 1.0.0-rc.6, Matt connecté par `cf auth login --no-use-keyring` (la session gardée dans le dossier temporaire, jamais dans le trousseau, puis supprimée).
- Déjà en place : bucket `spaka-templates` en Standard (WEUR), `r2.dev` fermé, pas de CORS, `templates.spaka.app` rattaché avec son certificat, TLS 1.3 au minimum (plus strict que 1.2), « Always Use HTTPS », Bot Fight Mode éteint.
- Posés : le verrou `template-versions-forever` sur `templates/` ; la règle WAF, la limitation de débit et la Cache Rule, chacune la première de sa phase sur la zone `spaka.app`.
- Vérifié de l'extérieur, sans jeton :
  - `/catalogue.json` et un chemin sous `/templates/` répondent 404 ;
  - `/`, `/autre`, `/?x=1`, `/catalogue.json?x=1` et un POST répondent 403 ;
  - `http://` redirige vers `https://` ;
  - `r2.dev` répond 401 ;
  - un `fetch` de Node, comme celui de l'app, passe sans défi.
- La règle de débit ne peut regarder que le chemin (plan Free) : elle vaut aussi pour un chemin `/templates/…` des autres sites de `spaka.app`.
- Reste à Matt : le jeton R2 de la CI, l'environnement `publish` et ses secrets, l'alerte de budget (Billable Usage ; `cf` ne couvre que Workers et Durable Objects).

**Fini quand** :
- `https://templates.spaka.app/catalogue.json` répond 404 (le bucket est vide) ;
- `https://templates.spaka.app/?x=1` et `https://templates.spaka.app/autre` répondent 403 ;
- l'adresse `r2.dev` ne répond plus ;
- l'environnement `publish` et ses secrets figurent dans les réglages du dépôt.

## Tranche 1. Le catalogue au format 2 et la publication

Dans `apps/desktop/src/main/templates/`, `publish.ts` s'ajoute à côté de `release.ts`, qui reste tant que la CI des templates fait des releases (tranche 3) et que l'app lit le format 1 (tranche 4). On y trouve :
  - le type du catalogue au format 2 ;
  - `planPublish(root, online)`, qui renvoie les versions à publier et le catalogue qui suivra ;
  - `buildVersion`, qui construit le .zip (sans `CHANGELOG.md` ni les couvertures) et les images d'une version, après la vérification d'un template fini, paquets en ligne compris (Q546) ;
  - `publish(plan, bucket)`.
- `bucket` est une interface (`put(path, bytes, headers)`) : R2 par `aws4fetch` en CI, un dossier en local et dans les tests.
- `publish-main.ts` est l'entrée du script empaqueté ; R2 est dans `publish-r2.ts`, pour que l'app ne charge jamais `aws4fetch`. Les commandes `template:publish` et `template:publish-script` s'ajoutent aux deux anciennes, qui partent à la tranche 3.
- Le lecteur de l'app (`library.ts`, `parseCatalogue`) reste au format 1 jusqu'à la tranche 4.

Tests unitaires, avec un faux bucket en mémoire qui refuse d'écraser comme R2 :
- rien à publier quand le catalogue en ligne a déjà toutes les versions ;
- une seule version nouvelle publie ses trois fichiers puis le catalogue, dans cet ordre ;
- un template retiré de main quitte le catalogue, et ses fichiers ne sont pas supprimés ;
- un 412 sur des octets identiques passe, sur des octets différents arrête avant le catalogue ;
- un template qui échoue à sa vérification arrête tout, sans rien envoyer.

**Fini quand** `pnpm template:publish <dossier>` sur le sous-module, à partir d'un catalogue vide, écrit les 37 templates dans la disposition prévue, avec un catalogue au format 2 que relit `planPublish` sans rien trouver à publier.

**Fait (2026-11-29).**
- `pnpm template:publish --to <dossier> --empty` sur le sous-module, paquets vérifiés en ligne : 37 versions, 112 fichiers, 483 Mo, dans `templates/<id>/<version>/`. Relancé avec `--catalogue <dossier>/catalogue.json` : « Nothing to publish ».
- Les 37 .zip sont identiques, octet pour octet, à ceux de v17. La première publication de la tranche 3 n'a donc à reprendre de v17 que ses 26 versions anciennes, qui viennent de v16.
- 13 tests unitaires (`publish.test.ts`), dont le bucket R2 contre un faux `fetch` : la requête signée, `If-None-Match: *`, le 412, et une erreur qui ne montre jamais le jeton.
- Le vrai `If-None-Match: *` de R2 sera vérifié à la tranche 3, avec le vrai bucket.

## Tranche 2. Les vérifications d'un template : version et CHANGELOG.md

- `checkTemplate` exige un `CHANGELOG.md` qui a une entrée pour la version du manifeste ; `FORMAT.md` dit son format.
- Une vérification de PR, `template:changed <base>` : pour chaque template dont un fichier change par rapport à la base :
  - sa version doit avoir changé et ne doit pas être déjà dans le catalogue en ligne ;
  - il passe la vérification d'un template fini.
  
  Un dossier supprimé passe : il quittera le catalogue.
- Les 37 templates reçoivent leur `CHANGELOG.md`, une entrée pour leur version actuelle (« As published in v17 »), sans reconstruire leur historique depuis git. C'est une PR de get-spaka/templates, et une version de plus pour aucun d'eux : le `CHANGELOG.md` n'entre pas dans le .zip, donc rien ne change dans ce qui est publié. La règle « fichiers changés, version changée » ignore donc `CHANGELOG.md`.
- Le skill `making-templates` (étape 6) dit d'écrire l'entrée du CHANGELOG avec la nouvelle version.

**Fini quand** une PR d'essai qui change Aspect sans changer sa version échoue en disant pourquoi, et passe une fois la version et l'entrée ajoutées.

**Fait (2026-11-29).**
- `checkTemplate` exige, pour un template fini, un `CHANGELOG.md` dont la première entrée est la version de son `template.json`, chaque entrée `## x.y.z` suivie de ce qu'elle change. Pour un template importé, il n'est ni exigé ni signalé.
- `node scripts/publish.mjs . --changed-since <ref>` (ou `pnpm template:changed`) : pour chaque template dont un fichier change depuis la base, `CHANGELOG.md` à part, la version doit avoir monté, ne pas être publiée déjà, et le template doit passer la vérification d'un template fini, paquets en ligne. Un catalogue pas encore publié (404) compte pour vide. Les dossiers qui ne sont pas des templates (`scripts/`, `.github/`) sont ignorés.
- Dans get-spaka/templates :
  - les 37 `CHANGELOG.md` (« As published in release v17, the first on packages ») ;
  - `.github/workflows/check.yml`, sans secret ;
  - `FORMAT.md` et `README.md` ;
  - `scripts/publish.mjs`, laissé hors de Biome comme `release.mjs`.
- Essayé sur trois commits d'essai d'Aspect, avec le script empaqueté :
  - fichiers changés sans nouvelle version : refusé ;
  - version 1.2.1 sans entrée : refusé ;
  - version et entrée : « ready to publish ».
- 144 tests des templates, dont les nouveaux ; le skill `making-templates` (étape 6) demande l'entrée et `pnpm template:changed`.

## Tranche 3. La CI de get-spaka/templates et la première publication

Elle demande la tranche 0.
- `.github/workflows/publish.yml`, sur push vers main :
  - lint, puis `node scripts/publish.mjs . --bucket r2` ;
  - `concurrency: { group: publish, cancel-in-progress: false }`, pour que deux merges rapprochés publient l'un après l'autre.
  - le job tourne dans l'environnement `publish`, le seul qui a les secrets.
- `.github/workflows/check.yml`, sur pull request : le lint et `template:changed` contre la base.
- `release.yml` est supprimé. Les releases v16 et v17 restent sur GitHub.
- La première publication part du catalogue de v17 :
  - un script de migration, lancé une fois en CI (`workflow_dispatch`), copie les fichiers de v17 dans la disposition par version, en vérifiant chaque sha256 contre le catalogue de v17 ;
  - il prend aussi les versions anciennes que le catalogue liste sous `earlier` ;
  - il écrit ensuite le catalogue au format 2.

  Les octets restent ceux de v17 : aucune version n'est reconstruite. Le push suivant ne trouve rien à publier.
- `README.md` et `scripts/README.md` du dépôt disent le nouveau chemin ; `FORMAT.md` garde la règle de la version.

**Fini quand** `https://templates.spaka.app/catalogue.json` liste les 37 templates au format 2. Chaque fichier qu'il nomme doit répondre avec le sha256 et la taille annoncés (vérifié par un script, depuis cette machine, sans jeton). Et un merge d'essai (une coquille corrigée dans un template, version et entrée ajoutées) doit publier cette seule version.

**Fait jusqu'ici (2026-11-29).**
- `--from-release <catalogue d'une release>` reprend les fichiers d'une release tels quels, chaque .zip vérifié contre la taille et le sha256 de son catalogue, sans rien reconstruire.
  - Essayé dans un dossier depuis v17 : 63 versions (37 de v17, 26 anciennes de v16), 726 Mo.
  - Relancé, et après une publication depuis main : rien à envoyer.
- Vers R2, le script lit le catalogue dans le bucket lui-même, pas à travers le cache de 5 minutes : deux merges rapprochés ne partent jamais du même catalogue. Sans catalogue dans le bucket, une publication depuis main refuse ; seule la reprise d'une release part de rien.
- `.github/workflows/publish.yml` :
  - sur push vers main, et à la main avec `from_release` ;
  - dans l'environnement `publish`, une publication à la fois ;
  - tant qu'aucun catalogue n'est publié, il saute la publication avec un avertissement qui dit de lancer la reprise.
- `release.yml` est supprimé, et le README dit le nouveau chemin.
- **La première publication (2026-11-29).**
  - L'environnement `publish` de get-spaka/templates : ouvert à `main` seule, ses trois secrets, `R2_BUCKET=spaka-templates`, rien au niveau du dépôt. Matt l'a créé avec le jeton R2 « Object Read & Write » limité au bucket.
  - get-spaka/templates#2 et #3 ont été mergés en squash par `gh stack merge` (82cde97, 3897100).
  - Le « Publish » lancé par le push a sauté la publication, faute de catalogue, comme prévu.
  - Lancé à la main avec le catalogue de v17 (run 46248330284) : « 63 versions published, to R2; the catalogue lists 37 templates, 63 versions », puis « Nothing to publish » depuis main.
  - Vérifié depuis cette machine par `templates.spaka.app` : le catalogue au format 2 (37 templates, 63 versions, `max-age=300`, servi par le cache) ; les 189 fichiers qu'il nomme répondent 200, chaque .zip avec la taille et le sha256 annoncés (`immutable`, un an), chaque image en `image/webp`. 189 requêtes espacées n'ont pas touché la limitation de débit.
- Le merge d'essai avec une vraie correction est fait à la tranche 5.

## Tranche 4. L'app lit `templates.spaka.app`

- `library.ts` :
  - `TEMPLATES_URL = "https://templates.spaka.app"` ;
  - le catalogue est lu à `<url>/catalogue.json` ;
  - les fichiers sont lus à `<url>/<path>` ;
  - le cache reste `template-cache/templates/<id>/<version>/` ;
  - `parseCatalogue` ne lit que le format 2.
- `snapshotMain` prend, pour l'instantané livré, le catalogue et les images des seules versions que cette version de l'app ouvrira. Son débit reste sous la limitation de la tranche 0 (environ 120 requêtes par 10 s) : à mesurer, et à ralentir s'il le faut.
- `e2e/templates-download.e2e.ts` sert un dossier publié par `template:publish` sur un serveur local, à la place d'une release. Ses cas restent ceux d'aujourd'hui :
  - pas d'instantané ;
  - les images ;
  - un téléchargement vérifié et gardé ;
  - hors ligne ;
  - un .zip altéré refusé.
- Les autres e2e qui passent par `SPAKA_TEMPLATES_URL` (`images-field`, `agent-questions`) suivent.
- Le pointeur du sous-module passe au commit de la tranche 3, dans la même PR.

**Fini quand** `pnpm package` prend l'instantané depuis `templates.spaka.app`, et que l'app paquetée, lancée en arrière-plan (`SPAKA_BACKGROUND=1`) avec un cache vide, montre les 37 templates, en ouvre un en grand et le télécharge depuis `templates.spaka.app`.

- **Fait (2026-11-29).**
  - `release-main.ts`, `release-entry.ts`, `pnpm template:release` et `template:release-script` sont retirés. `release.ts` ne garde que le lecteur du format 1, pour reprendre une release (`--from-release`). Un catalogue au format 1 laissé en cache par une app plus ancienne n'est pas lu : l'app prend celui qu'elle livre.
  - Les tests de l'app paquetée (`library.test.ts`) tournent sur un dossier publié par `planPublish`. Les deux e2e (`templates-download`, `agent-questions`) servent un dossier publié par `template:publish --to … --empty`. `images-field` ne passe pas par l'adresse. Le cas du .zip altéré est couvert par le test unitaire, comme avant.
  - Le pointeur du sous-module était déjà au commit de la tranche 3 (39bb36a).
  - Le skill `making-templates` (étape 6) décrit déjà le merge qui publie, sans tag : la commande qu'il citait n'existe plus.
  - `template:snapshot` : 37 templates, 74 images, 75 requêtes en 2,9 s depuis `templates.spaka.app`. C'est sous la limite de 120 par 10 s, donc pas de ralentissement.
  - `pnpm package`, puis l'app paquetée lancée en arrière-plan, cache vide : 37 cartes, Reel ouvert en grand, ses images de pages montrées, le template rangé dans `template-cache/templates/reel/`.
  - get-spaka/templates#5 retire `scripts/release.mjs` et ses mentions ; `publish.mjs` reconstruit est inchangé.

## Tranche 5. La documentation et la vérification en vrai

- `docs/v2.0-decisions.md` : le paragraphe « As built » de Q560.
- La ligne de `docs/plans/README.md`.
- Le skill `making-templates` (étape 6 et son « Done when ») :
  - le merge sur main publie ;
  - plus de tag ;
  - le pointeur du sous-module bouge par une PR de l'app.
- La mémoire est mise à jour.
- Une vraie vérification, de bout en bout : un template changé pour de vrai dans une PR de get-spaka/templates (une correction attendue, choisie avec Matt), mergé, publié seul. Puis vu dans l'app paquetée avec la nouvelle version, l'ancienne restant téléchargeable par son chemin.

**Fini quand** le skill décrit le nouveau chemin et que la vérification en vrai est passée et notée ici.

- **Fait (2026-11-29).**
  - La correction choisie avec Matt : les 26 avertissements du lint de get-spaka/templates, dans six templates (Batten, Coteau, Cursus, Decal, Heats, Saucer), chacun en 1.1.1. Chaque template photographié avant et après : ses 80 images de pages sont les mêmes, à des poussières de rendu près. La comparaison est devenue `pnpm template:shoot <dossier> --against <ref>` (#30).
  - Q561 en chemin, à la demande de Matt : chaque ligne d'un CHANGELOG.md porte un type de Conventional Commits, exigé par la vérification ; les 37 entrées de v17 sont réécrites (templates#6).
  - Le merge de templates#6 a publié… à moitié : R2 a répondu 500 au troisième fichier (`batten/1.1.1/hover.webp`), le catalogue n'a pas été écrit. La relance a buté dès le premier fichier sur `409 ObjectLockedByBucketPolicy` : le verrou refuse un fichier déjà là avant de lire `If-None-Match`, et le script n'attendait que le 412. `publish-r2.ts` prend désormais ce 409 pour « déjà là » (puis compare les octets) et retente les pannes de R2 (5xx, pas de réponse) après 1, 3 et 9 s (templates#7).
  - Le push du merge de templates#7 a publié les six versions seules (run 46259802839) : les deux fichiers de Batten « already there », le catalogue à 37 templates, 69 versions.
  - L'app paquetée (celle de la tranche 4), cache vide, lancée en arrière-plan une fois le nouveau catalogue servi : Batten listé en 1.1.1, ouvert en grand, téléchargé dans `template-cache/templates/batten/1.1.1/`. 1.1.0 reste téléchargeable par son chemin. Le catalogue a mis environ cinq minutes à arriver : le cache de Cloudflare a deux étages, et l'un s'était rempli 26 s avant la fin de la publication.

## Hors de ce plan

- Une page de templates sur spaka.app qui lirait le même catalogue.
- Les templates proposés par les makers (Q266), qui passeront par le même chemin de PR.
- Supprimer un jour des versions que plus aucune app ne lit.
