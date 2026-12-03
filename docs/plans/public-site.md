# Spaka v2 : plan de construction du site public spaka.app (Q593-Q605)

## État (2026-12-02) : les tranches 1 à 9 construites, la mise en ligne prête, pas encore en ligne

Matt a demandé toutes les tranches d'un coup, avec sa relecture après (2026-12-02) : les propositions visuelles des tranches 3 et 5 n'ont pas été faites, la version recommandée a été construite. La mise en ligne attend la tranche 0.

| Tranche | Fait | Commits |
|---|---|---|
| 0. Les prérequis de Matt : déploiement, DNS, mesure d'audience, éditeur | Fait (2026-12-02) : l'éditeur (Q612) et Web Analytics. Les secrets de déploiement attendent la mise en ligne, que Matt fera après sa relecture en local | |
| 1. Le squelette : `apps/site`, Astro, deux langues, la mise en page Spotlight, le déploiement | Fait (2026-12-02) ; en ligne une fois les secrets de la tranche 0 posés | #47 |
| 2. La page d'accueil : le premier écran Spotlight et ses sections | Fait (2026-12-02), à itérer avec Matt | #48 (da1367d, c8fb7f6, 255648e) |
| 3. Le téléchargement : la page, les boutons qui reconnaissent le système, GitHub Releases | Fait (2026-12-02), sans propositions visuelles | #49 (c720f8a) |
| 4. Les captures de la vraie app, prises par un script | Fait (2026-12-02) | #50 (2b8d23a) |
| 5. La galerie des templates | Fait (2026-12-02), sans propositions visuelles | #51 (a34f528) |
| 6. L'aide : Starlight, dix guides | Fait (2026-12-02) | #52 (1fa1be3) |
| 7. Le blog et le changelog | Fait (2026-12-02) ; les billets attendent la relecture et la signature de Matt | #53 (33c0e28) |
| 8. Le français partout | Fait (2026-12-02) ; des termes français nouveaux attendent l'accord de Matt | #54 (9e6ae49) |
| 9. Confidentialité, mentions légales, référencement, mise en ligne | Fait (2026-12-02) ; la mise en ligne est prête et attend la relecture de Matt | #55 (edb4547) |
| Vérifier | Fait (2026-12-02) : chaque page dans Chromium, les liens, le bouton Télécharger | #56 (16306c6) |
| Ce qui restait des tranches 2, 5 et 9 : les logos des IA, le budget et Lighthouse, le niveau de mouvement, la mise en ligne préparée | Fait (2026-12-02) | #58 (76c5ade, 72cebdc, e19f2d4) |
| Première relecture de Matt : le reflet des boutons qui restait visible à la fin de son passage, le faisceau qui suit la souris (Q613), la page de la fenêtre de l'app dévoilée en même temps que son liseret | Fait (2026-12-02) | #58 (40a08a5, 87f23ec, 8401ac9, d14f62e) |
| Deuxième relecture de Matt : l'aide et le blog dans l'allure du site, sombres par défaut avec un bouton pour passer en clair (Q615) | Fait (2026-12-02) | #58 (deb678b) |
| Troisième relecture de Matt : les titres éclairés entiers (le « g » de « Blog »), l'en-tête de l'aide dessiné comme celui du site, à la même place sur chaque page (Q615) | Fait (2026-12-02) | #58 (fdd921b) |
| Quatrième relecture de Matt : sur la page d'un template, l'aperçu téléphone à droite des détails, l'aperçu ordinateur en dessous (Q616) | Fait (2026-12-02) | #58 (4b08995) |
| Cinquième relecture de Matt : GitHub et les langues en icônes grises, le globe ouvrant le menu des langues (Q617) ; plus de ligne sous les boutons « Coming soon » de l'accueil (Q618) | Fait (2026-12-03) | #58 (0aa4cbc) |
| La voix de Spaka (`VOICE.md`) et deux skills pour écrire, le blog (`writing-blog-posts`) et l'aide (`writing-help`), essayés chacun sur un vrai texte (Q619-Q621) | Fait (2026-12-03) | wk/writing-skills (b1393b6) |
| Le blog et l'aide dans la voix de Spaka : l'aide parcourue contre l'app, les notes de 0.2.0 et la page de téléchargement à 38 templates et au bac à sable de Windows (ADR 0019), les trois billets de lancement réécrits à « nous », courts et du côté du créateur ; `VOICE.md` et les skills gardent hors du texte l'intérieur de Spaka et l'organisation du travail | Fait (2026-12-03), billets à signer par Matt ; chaque billet raconte une histoire (relecture de Matt) ; le site, l'aide, les billets et les notes de 0.2.0 disent « site ou app » (Q622) | wk/site-voice (26d3622, 8c24c7c, 586b754, 4095d21, cdd9bbb, 87a127d, f06e51d, ffaa1a8, 2d52594, 8d4439f, be93452, f07ed5c, d5dc475, 3c5053e) |

## Contexte

Q373 voulait le site public en dernier, après la 0.2.0, et les téléchargements sur la page GitHub Releases. Mais la fenêtre « À propos » de l'app pointe déjà vers `https://spaka.app`, la demande à la Public Suffix List attend un site public, et la 0.2.0 attend de toute façon les secrets de signature de Matt. Le 2026-12-02, Matt a décidé de faire le site maintenant (Q593) : un site de logiciel moderne qui montre Spaka en mouvement, avec de la lumière, et qui fait télécharger l'app.

La direction artistique a pris trois tours, dans l'artefact « Spaka Site Directions » (https://claude.ai/artifact/F9kJNr4MMR51yWThsTuvJv) :
- **tour 1** : quatre directions éditoriales ;
- **tour 2** : huit concepts ;
- **tour 3** : trois variantes d'un vrai site de logiciel.

Les deux premiers tours ont été écartés : ils ne ressemblaient pas à un site de logiciel. Matt a donné T3 Code (https://t3.codes) en exemple, et demandé de faire mieux pour les captures, avec des animations, de la lumière et des effets. Il a retenu **A · Spotlight** (Q605).

Décisions, dans `docs/v2.0-decisions.md` (section « The public site ») :
- **Q593** : avant la 0.2.0, en ligne dès qu'il est prêt. Les boutons mènent au dépôt GitHub tant qu'aucune version n'est publiée.
- **Q594** : les pages. Accueil, téléchargement, galerie, aide, blog, changelog, confidentialité et mentions légales.
- **Q595** : Astro, dans `apps/site` de ce dépôt, servi à `spaka.app`. `www` y mène.
- **Q596** : anglais à `/`, français à `/fr/`, un bandeau « Voir en français », jamais de redirection forcée. Le français vouvoie, et ses mots vont au glossaire.
- **Q597** : la promesse. « Your computer. Your favorite model. Free and open source. »
- **Q598** : l'interface reconstruite en code pour le premier écran, de vraies captures et vidéos pour le reste.
- **Q599** : l'hébergement Spaka montré comme une fonction, sans prix, sans recueillir d'e-mail.
- **Q600** : le violet garde sa place, avec le S provisoire et un mot-symbole.
- **Q601** : dix guides par tâche avec Starlight, à `/docs`. L'aide et le blog suivent le mode clair ou sombre de l'appareil ; depuis Q615, ils sont sombres par défaut et clairs au choix du visiteur.
- **Q602** : le blog. Annonces et billets de fond, trois au lancement, et un changelog à part.
- **Q603** : une page par template, et « Download Spaka to use it ».
- **Q604** : Cloudflare Web Analytics.
- **Q605** : Spotlight.

## Ce qui ne change pas

- L'app ne change pas, à une exception près : la fenêtre « À propos » qui pointe déjà vers `https://spaka.app` (`apps/desktop/src/shared/open-source.ts`). La galerie n'ouvre pas l'app (pas de lien `spaka://`, Q603).
- Les fichiers se téléchargent toujours depuis GitHub Releases ; le site ne les héberge pas. La publication d'une version reste celle de `docs/releasing.md`.
- Le README garde son lien vers la page des versions ; il pointera aussi vers le site.
- L'hébergement des sites des makers (get-spaka/hosting, `*.spaka.app`) n'est pas touché. Le site public est servi par son propre Worker. Voir la tranche 0 pour le DNS : la route `*.spaka.app/*` du Worker de répartition attrape aussi `www`.

## Travailler à côté d'une autre session

Une autre session travaille sur d'autres parties de Spaka. Le site vit dans son dossier à lui, `apps/site`, et ne touche ni `apps/desktop` ni `packages/`, sauf deux exceptions :
- **la tranche 4** ajoute un script de captures dans `e2e/` ;
- **`pnpm-lock.yaml`** change avec les dépendances d'Astro. Pour éviter les conflits, la tranche 1 ajoute toutes les dépendances du site d'un coup, sur une branche à jour de `main`, et elle est fusionnée vite.

La CI Linux vérifie le site (Biome, `astro check`, ses tests). Les e2e de l'app ne se lancent pas pour une modification de `apps/site` (`e2e/changed.ts` l'ignore, vérifié à la tranche 1).

## Tranche 0. Les prérequis de Matt

- Un jeton d'API Cloudflare limité au déploiement du Worker du site, sur le compte de Spaka, en secret du dépôt (`CLOUDFLARE_SITE_TOKEN`), avec l'identifiant du compte en secret à côté (`CLOUDFLARE_ACCOUNT_ID`, jamais écrit dans le dépôt).
- Le domaine principal `spaka.app` en domaine personnalisé du Worker du site, le jour de la mise en ligne (tranche 9). Pour `www.spaka.app`, une règle de redirection (Single Redirect) vers `spaka.app` : la route générique `*.spaka.app/*` du Worker de répartition l'emporte sur un domaine personnalisé, comme on l'a vu pour `api.spaka.app`, mais les règles de redirection passent avant les Workers. Une route `www.spaka.app/*` vers le Worker du site servirait les mêmes pages à deux adresses, sans rediriger : le Worker n'a que des fichiers statiques. À vérifier le jour venu.
- Un site Cloudflare Web Analytics pour `spaka.app` : **créé par Matt** (2026-12-02), en configuration automatique. Cloudflare ajoute lui-même son script aux pages servies à `spaka.app` ; le site n'en porte aucun (Q604).
- Qui édite le site, pour les mentions légales : **réglé par Q612** (2026-12-02). Un particulier, à titre non professionnel, identifié auprès de l'hébergeur (LCEN art. 6) ; contact `hello@spaka.app`. Reste à faire suivre cette adresse vers la boîte de Matt (Email Routing de Cloudflare).
- Le jour où le site est en ligne : la demande à la Public Suffix List, mise de côté jusque-là (voir publish-on-spaka, tranche 0).
- La mise en ligne elle-même : la variable de dépôt `SPAKA_SITE_DOMAIN=spaka.app`. Le workflow déploie alors aussi au domaine (`wrangler deploy --domain`), et `checks/online.check.ts` refuse tant que les mentions légales ont du « à compléter ». Un enregistrement DNS déjà posé sur `spaka.app` empêche Wrangler d'y attacher le Worker : l'enlever avant.

## Tranche 1. Le squelette

- `apps/site`, paquet `@spaka/site` : Astro (sortie statique), TypeScript, Tailwind. Sur la page d'accueil, des îlots sans framework (Astro, Motion pour les séquences, CSS `animation-timeline` pour le scroll). Lenis seulement si le défilement le demande. Jamais GSAP.
- L'i18n d'Astro : `en` à la racine, `fr` sous `/fr/`. Les textes sont dans des fichiers par langue, et un test vérifie que les deux langues ont les mêmes clés. Le bandeau « Voir en français » se décide dans le navigateur, d'après `navigator.languages`. Le choix de le fermer est gardé dans `localStorage`, dans un try/catch.
- Les valeurs de Spotlight en variables CSS :
  - noir `#050507`, texte `#F4F3F8`, gris `#A6A4B3` ;
  - violet d'action `#6E6CC0`, avec son dégradé `#8A87F0` à `#6E6CC0` ;
  - lumière `#A9A6FF` et `#C7C5FF`, vert « Online » `#4ADE80` ;
  - Inter (variable) et Geist Mono, copiées dans le site, sans service de polices.
- L'en-tête (logo, Templates, Help, Blog, Changelog, langue, GitHub, Download) et le pied de page.
- Le déploiement : un Worker à fichiers statiques (`wrangler.jsonc` dans `apps/site`), déployé par un workflow à chaque push sur `main` qui touche `apps/site`, chaque jour (le catalogue des templates et la dernière version), et à chaque version publiée (`release: published`). Les pull requests ont une adresse d'aperçu (`*.workers.dev`).
- Fini quand une page vide aux couleurs de Spotlight est en ligne à une adresse d'aperçu, en deux langues.

**Fait (2026-12-02).** Tel que construit :
- Les dépendances du site sont toutes là, celles des tranches suivantes comprises (Starlight, Motion, `@astrojs/sitemap`, `@astrojs/rss`), avec Inter et Geist Mono par Fontsource : les polices sont copiées dans le site au build. `@astrojs/check` n'accepte pas encore TypeScript 7 : le site a son TypeScript 6, pour `astro check` seulement. Le lockfile change aussi pour Vitest, résolu avec Vite 8.4.1 au lieu de 8.3.7 (Astro demande Vite 8.4).
- Les mots sont dans `src/i18n/en.ts` et `fr.ts`. Le type de `fr` exige les mêmes clés, et `i18n.test.ts` le vérifie aussi, avec le chemin d'une page dans l'autre langue et la langue que préfère le navigateur. Le bandeau marche dans les deux sens : il propose la page en français à un navigateur qui préfère le français, et en anglais à l'inverse.
- Les valeurs de Spotlight sont des couleurs Tailwind (`night`, `snow`, `mist`, `dusk`, `violet`, `glow`…) dans `src/styles/global.css`. Le faisceau de la planche pointait vers le haut, hors de la page : il descend maintenant.
- Le Worker (`wrangler.jsonc`) sert `dist/` : `/fr/inconnu` reçoit la 404 française, déplacée par le build à `fr/404.html`, là où le Worker la cherche. La date de compatibilité suit le `workerd` de Wrangler (2026-11-15).
- `.github/workflows/site.yml` construit le site. Il le met en ligne à son adresse `workers.dev` (push sur `main`, chaque jour, à chaque version publiée) et donne à chaque pull request son adresse d'aperçu (`wrangler versions upload --preview-alias pr-<n>`). Sans les secrets, il construit et le dit dans le résumé du run.
- Biome lit seulement l'en-tête des fichiers `.astro` : ses règles d'imports et de variables inutilisés y sont coupées (`biome.json`).
- `e2e/changed.ts` ignorait déjà `apps/site` ; `changed.e2e.ts` le vérifie.

## Tranche 2. La page d'accueil

D'abord la page complète de la planche A, ajustée, à l'adresse d'aperçu. Matt la regarde, et on itère section par section.

- **Le premier écran.**
  - La grille qui s'estompe, le faisceau violet et les tuiles des IA, avec leurs logos officiels et dans le respect de leurs chartes.
  - Le titre (Q597), le bouton Télécharger qui reconnaît le système (tranche 3), et « View the code ».
  - La fenêtre de Spaka reconstruite en HTML d'après la vraie app, en apparence sombre, avec son liseré de lumière. L'agent écrit, une ligne de lumière balaie l'aperçu pendant que la page apparaît, puis le bouton passe à Publishing… puis Online.
  - Le popover Publish et une question de l'agent en relief. Au scroll, la fenêtre se redresse.
- **Les sections**, dans l'ordre de Q605 :
  - votre ordinateur : le dossier de fichiers, le bac à sable de macOS, rien en ligne avant de publier ;
  - votre IA : les cinq façons de se connecter, avec un halo qui suit le pointeur ;
  - modifier à la main : la sélection lumineuse, la barre d'édition, les commentaires ;
  - les templates : deux bandes qui défilent ;
  - publier : le dialogue avec l'adresse `<nom>.spaka.app` et les autres hébergeurs ;
  - open source : un terminal et MIT ;
  - l'appel final.
- **Réduire les animations** : sous `prefers-reduced-motion: reduce`, la page est complète et immobile. La fenêtre montre son état final.
- **Le budget** : le premier écran affiché en moins de 1,5 s sur une 4G simulée, pas de défilement qui saccade, Lighthouse au-dessus de 90 partout. Un test Playwright prend la page en clair, en sombre et à la largeur d'un téléphone.

## Tranche 3. Le téléchargement

- Au build, le site lit la dernière version publiée de get-spaka/spaka par l'API de GitHub : version, date, fichiers et tailles. S'il n'en trouve pas, le bouton dit « Coming soon » et mène au dépôt (Q593).
- Le bouton reconnaît le système (`navigator.userAgentData`, puis le user agent) :
  - **Mac avec Apple silicon** : le `.dmg` ;
  - **Mac Intel** : il dit honnêtement que Spaka n'y tourne pas encore ;
  - **Windows** : l'installeur bêta ;
  - **Linux** : « pas encore ».
- La page `/download` :
  - la version en grand, avec sa date et le lien vers ses notes ;
  - une carte par système avec ses prérequis : macOS 13 ou plus récent, Apple silicon ; Windows x64 en bêta ;
  - les notes de Windows : l'avertissement de SmartScreen, puis Git for Windows ;
  - ce qu'il faut avoir : un compte Claude, ChatGPT ou Gemini, ou une clé d'API ;
  - les trois étapes : télécharger, glisser dans Applications, connecter son IA.
- Propositions visuelles de la page avant de la construire (AGENTS.md).

## Tranche 4. Les captures de la vraie app

- Un script e2e, sur le modèle de `e2e/screens-sheet.e2e.ts`, lance l'app empaquetée en arrière-plan (`SPAKA_BACKGROUND=1`, jamais de fenêtre ni de focus) avec l'agent rejoué. Il prend en apparence sombre :
  - les vues que montrent les sections : l'édition à la main, les commentaires, le thème, le dialogue Publish, la galerie de blocs, l'onglet Content ;
  - de courtes vidéos, enregistrées image par image et encodées en WebM et MP4 ;
  - pour l'aide, les mêmes vues en clair.
- Les captures vont dans `apps/site/src/assets/app/`. On les reprend à chaque version, et une PR montre ce qui a changé.
- Le script range ses fichiers temporaires avec `os.tmpdir()` (Q563) et arrête l'app à la fin.

## Tranche 5. La galerie des templates

- Au build, le catalogue de `https://templates.spaka.app/catalogue.json` (format 2) : la dernière version de chaque template, ses images (couverture, pages), sa catégorie, son niveau de mouvement, ses polices, sa description.
- `/templates` : la grille, filtrée par catégorie comme l'écran de démarrage de l'app.
- `/templates/<id>` : les pages en grand, ce que le template sait faire, puis « Download Spaka to use it ».
- Propositions visuelles avant de construire.

## Tranche 6. L'aide

- Starlight à `/docs`, accordé à Spotlight : en sombre, les couleurs de Spotlight ; en clair, les mêmes en clair. Il suit l'appareil et a un bouton pour changer (Q601). Remplacé par Q615 : sombre par défaut, l'en-tête du site et une lune pour passer en clair.
- Les dix guides, en anglais, écrits depuis les décisions et vérifiés dans l'app :
  - installer Spaka ;
  - connecter son IA ;
  - partir d'un template ;
  - décrire un site depuis zéro ;
  - modifier à la main et commenter ;
  - contenus et formulaires ;
  - le thème ;
  - publier ;
  - Windows et sécurité ;
  - questions fréquentes.
- Les captures en clair et en sombre de la tranche 4.

## Tranche 7. Le blog et le changelog

- `/blog` : une collection de contenus Astro, avec un flux RSS. Les trois billets du lancement (Q602) sont rédigés par l'agent depuis les décisions, puis relus et signés par Matt.
- `/changelog` : les fichiers `docs/releases/*.md`, du plus récent au plus ancien.

## Tranche 8. Le français partout

- Toutes les pages et les guides en français, avec les mots de `GLOSSARY.md` (« In French »). On y ajoute au fil de l'eau les termes qui manquent, avec l'accord de Matt.
- Le titre : « Votre ordinateur. Votre IA préférée. Gratuit et open source. »

## Tranche 9. Confidentialité, mentions légales, référencement, mise en ligne

- `/privacy` dit ce que le site mesure (Cloudflare Web Analytics, sans cookie) et ce que l'app mesure (Aptabase, ses statistiques). `/legal` donne les mentions légales, avec les éléments de la tranche 0.
- Le référencement :
  - le plan du site, `robots.txt` ;
  - les balises `hreflang` entre les deux langues ;
  - une image de partage par page, faite au build ;
  - les données structurées `SoftwareApplication`.
- La mise en ligne à `spaka.app` et `www`, dès que le site est prêt (Q593). Matt fait alors la demande à la Public Suffix List.

## Tel que construit, tranches 2 à 9

- **Tranche 2.** La page d'accueil est dans `src/components/Home.astro` et `src/components/home/`, ses animations dans `src/styles/home.css`, en CSS seulement : Motion n'a pas servi et quitte les dépendances. La fenêtre rejoue en 12 s la conversation d'un vrai site (Halina's, depuis Spindle) : l'agent lit et écrit, une ligne balaie l'aperçu, le bouton passe à Publishing… puis Online. Le liseré de lumière tourne autour d'elle (`@property`), elle se redresse au scroll (`animation-timeline: view()`) et se replie sur un écran étroit (container queries). Les tuiles des IA et la section « votre IA » portent les marques des services (`src/assets/ai/`, prises aux icônes de LobeHub, MIT ; Simple Icons n'a pas celle d'OpenAI). ChatGPT et OpenAI partagent la marque d'OpenAI.
  - **Le budget**, mesuré par `checks/budget.check.ts` en 4G lente simulée (150 ms, 1,6 Mbit/s), à 1440 et 390 px. Avant : l'accueil affichait son titre à 1,8 s, la galerie téléchargeait 4,7 Mo. Après : l'accueil à 1,0 s pour 295 Ko, la galerie à 1,1 s pour 347 Ko, aucune page d'arrivée au-delà de 1,1 s. Ce qui a changé :
    - le titre monte depuis 1 % d'opacité, si bien que le navigateur le compte affiché dès qu'il commence à monter ;
    - les images des vidéos arrivent quand leur section approche ;
    - les couvertures des templates sont mises aux tailles affichées au build, et l'image de survol n'est chargée qu'au survol ;
    - une police de secours taillée comme Inter, sans décalage quand Inter arrive ;
    - le gris secondaire passe à `#807e8f` (`#6b6979` en clair), pour un contraste de 4,5.
    Lighthouse donne 96 à 100 dans ses quatre catégories, sur dix pages d'arrivée. Précharger Inter a été essayé et écarté : la police prenait la bande passante des styles, et le premier affichage reculait.
- **Tranche 3.** `src/lib/release.ts` lit la dernière version au build ; dans la CI, une erreur de GitHub fait échouer le build, pour que le site en ligne garde ses boutons. `SPAKA_SITE_RELEASE` nomme un fichier à lire à la place, pour les vérifications. `src/lib/platform.ts` reconnaît le système, avec l'architecture des client hints de Chromium.
- **Tranche 4.** `e2e/site-captures.e2e.ts` (`SPAKA_SITE_CAPTURES=1`) prend huit vues de l'app empaquetée, en clair et en sombre, à 2880 × 1800, et deux vidéos, l'agent qui construit et une modification à la main, en WebM et MP4.
- **Tranche 5.** Le catalogue de `templates.spaka.app` ne porte que la couverture : les images des pages viennent du sous-module des templates, toutes les pages sur ordinateur et l'accueil sur téléphone. Les descriptions du catalogue sont en anglais, marquées comme telles sur les pages françaises. Le niveau de mouvement (Q603) et les polices viennent du tableau de `docs/template-briefs/inventory.md` : les noms de polices tirés des fichiers de licence sortaient mal (« Leaguegothic »).
- **Tranche 6.** Starlight à `/docs`, ses couleurs prises à Spotlight, sa recherche par Pagefind. Dix guides et leur index ; les captures de la tranche 4 suivent le thème de la page (`AppPicture`).
- **Tranche 7.** Les billets dans `src/content/blog/<langue>/`, un flux RSS par langue ; un billet pas encore traduit apparaît dans l'autre langue, avec une note. Le changelog lit `docs/releases/`.
- **Tranche 8.** Les guides et les billets en français. Les libellés de l'app restent en anglais, comme l'app les montre. L'outil est « un outil de création de sites » : « créateur » est le mot du maker.
- **Tranche 9.**
  - `/privacy` et `/legal` dans `src/content/legal/`. Les mentions légales nomment l'hébergeur et un contact, l'éditeur étant un particulier à titre non professionnel (Q612).
  - Une image de partage par page, l'aide comprise, dessinée au build par satori avec Inter puis mise en JPEG par sharp (`src/pages/og/[card].jpg.ts`) ; celle d'un template montre son accueil.
  - `robots.txt`, `SoftwareApplication` sur l'accueil et le téléchargement. Le plan du site vient de Starlight (`sitemap-index.xml`, avec les `hreflang`).
  - Les visites sont comptées par la configuration automatique de Web Analytics : aucun script ni jeton dans le site.
  - La mise en ligne à `spaka.app` est prête : elle attend la variable `SPAKA_SITE_DOMAIN` (tranche 0), et `checks/online.check.ts` la retient tant que les mentions légales ne sont pas complètes. `www` reste une règle de redirection à poser dans Cloudflare, puis vient la demande à la Public Suffix List.
- **Vérifier.** `apps/site/checks/` (`pnpm --filter @spaka/site check`), lancé par le workflow du site après son build et avant de déployer :
  - chaque adresse de chaque page, ancres et plan du site compris ;
  - chaque page à 1280 et 390 px, et, pour les pages de lecture, sombres sur un appareil en clair puis claires une fois le thème clair choisi (Q615) ;
  - le bouton Télécharger avec et sans version publiée, sur un Mac Apple silicon, un Mac Intel, Windows et Linux ;
  - le budget en 4G lente et Lighthouse à 90 au moins (`budget.check.ts`) ;
  - ce que demande la mise en ligne à `spaka.app` (`online.check.ts`, seulement une fois `SPAKA_SITE_DOMAIN` posée).

## Vérifier

- `pnpm --filter @spaka/site build` et `astro check` passent dans la CI Linux.
- Un test Playwright passe chaque page dans les deux langues, en clair et en sombre là où ça s'applique, à la largeur d'un téléphone et d'un bureau, et vérifie qu'aucun lien ne casse.
- Le bouton Télécharger est essayé avec et sans version publiée (un faux GitHub dans le test).
