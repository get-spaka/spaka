# Spaka v2 : plan de construction, de meilleurs scores Lighthouse pour tous les sites (Q740-Q754)

## État (2026-12-05) : fait

| Tranche | Fait | Commits |
|---|---|---|
| 0. La mesure : Lighthouse sur chaque template, servi comme une fois publié | premier relevé fait (41 templates, export Node) ; `pnpm lighthouse:templates [dossier…] [--json] [--against] [--out]` refait la mesure avec le code de l'app | 2f8bf306 |
| 1. Les polices : des secours aux mêmes mesures, et le préchargement | fait : fontaine 1.0.3, secours dans `site.css`, noms dans le thème et les règles, fichiers latins du titre et du texte préchargés | #124 |
| 2. Le cache des `load` partagé sur Cloudflare | fait : Cache API, clés faites avec le jeton du site | #121 |
| 3. Moins de requêtes qui bloquent l'affichage | fait : le thème et le garde dans la page | #119, hosting#13 |
| 4. Le poids : CSS minifiée, cache long, htmx là où il sert | fait : htmx seulement avec `hx-`, paquets `immutable`, `site.css` minifié par lightningcss | #119, #122, hosting#13 |
| 5. Les scripts du site regroupés avec ce qu'ils importent, à l'export | fait : mode `scripts` de l'hôte de build ; Swash passe de 59 Ko compressés (Motion entier) à 26 Ko ; un import non résolu garde l'ancien export | #125 |
| 6. L'icône par défaut | fait : `favicon.svg` de Spaka et son lien | #119 |
| 7. Les `sizes` des images, l'image du haut (Q748), WebP à 75 (Q749) | skill et 65 blocs de la galerie faits ; restent les templates (tranche 8) | #123 |
| 8. Les défauts propres aux templates | fait : 42 templates en version de correctif (image du haut, `sizes`, contraste, libellés, décalages, blocs de Pail) ; textes estompés : Pocket, Ember et Transfer en version A, Bolster et Decal gardés | templates#22 |
| 9. La vérification : avant et après, sur tous les templates et sur Swash en ligne | plateforme puis templates mesurés sur les 42 (tableaux ci-dessous) ; la mesure a trouvé trois défauts de plateforme, corrigés : bundle et `import.meta.resolve` (#125), minification avec daisyUI (#122), italique du titre préchargé (Q754, #124) ; Swash republié et mesuré en ligne : 100 partout | #130, #133 |

### Ce que la plateforme a gagné (tranches 1 à 7, 2026-12-05)

Les 41 templates du premier relevé, mêmes versions, export Node, `pnpm lighthouse:templates --against` ; moyennes :

| | Performance | Accessibilité | Bonnes pratiques | SEO | CLS | LCP |
|---|---|---|---|---|---|---|
| Mobile, avant | 84,5 | 98,3 | 96 | 99,8 | 0,050 | 5,0 s |
| Mobile, après | 88,8 | 98,4 | 100 | 99,8 | 0,012 | 3,9 s |
| Desktop, avant | 94,7 | 97,9 | 96 | 99,8 | 0,039 | 1,2 s |
| Desktop, après | 97,8 | 98,1 | 100 | 99,8 | 0,003 | 0,9 s |

Templates au-dessus de 0,1 de CLS : 9 → 2 sur mobile (Linen, Pocket), 6 → 0 sur desktop. Aucune erreur de console, scripts regroupés compris. L'export Node local ne compresse pas : le LCP mobile y reste plus long qu'en ligne.

### Ce que les templates ont gagné (tranche 8, 2026-12-05)

Les 42 templates, avant (ceux de `main` sur la nouvelle plateforme) et après leurs corrections ; moyennes :

| | Performance | Accessibilité | CLS | LCP |
|---|---|---|---|---|
| Mobile, avant | 88,8 | 98,8 | 0,012 | 3,9 s |
| Mobile, après | 89,7 | 99,8 | 0,011 | 3,6 s |
| Desktop, avant | 97,8 | 98,6 | 0,003 | 0,9 s |
| Desktop, après | 99,3 | 99,8 | 0,007 | 0,7 s |

Mesuré avant le préchargement de l'italique (Q754), qui fait passer Linen de 0,18 à 0 de CLS sur mobile. Bonnes pratiques et SEO à 100 partout. Bolster et Decal restent à 96 en accessibilité, leurs textes estompés gardés par choix.

### Swash en ligne (tranche 9, 2026-12-05)

Swash republié sur `swash-surf.spaka.page` avec l'app construite depuis `main` (847184b) et le template téléchargé depuis `templates.spaka.app`, Swash 1.0.1. Lighthouse 13.6.0, trois passes de chaque côté, la médiane :

| | Performance | Accessibilité | Bonnes pratiques | SEO | LCP | CLS |
|---|---|---|---|---|---|---|
| Mobile, avant | 98 | 96 | 96 | 100 | | |
| Mobile, après | 100 | 100 | 100 | 100 | 1,7 s | 0,014 |
| Desktop, avant | 94 | 96 | 96 | 100 | | |
| Desktop, après | 100 | 100 | 100 | 100 | 0,4 s | 0,013 |

La première passe mobile donne 99 en performance. Publiée d'abord avec Swash 1.0.0 (le sous-module du dépôt, que lit l'app en développement), la plateforme seule donnait déjà 100 en performance et en bonnes pratiques ; l'accessibilité y restait à 96, les petits libellés que corrige 1.0.1. Le seul conseil restant : 22 Ko de JavaScript inutilisé dans `scripts/ladder.js`.

## Contexte

Le 2026-12-04, Swash est le premier site publié pour de vrai sur `spaka.page`. Lighthouse lui donne :

| | Performance | Accessibilité | Bonnes pratiques | SEO |
|---|---|---|---|---|
| Mobile | 98 | 96 | 96 | 100 |
| Desktop | 94 | 96 | 96 | 100 |

Presque tout ce qui coûte des points vient de la plateforme, et donc de tous les sites. Matt veut que chaque amélioration vaille pour tous les sites et pas seulement pour un template (Q740).

Ce qui coûte des points sur Swash :

- **Le décalage dû aux polices** (CLS 0,154 en desktop, le plus gros coût). Les trois polices de Sofia Sans arrivent après le texte et le décalent.
- **La réponse lente.** L'accueil répond en 600 à 700 ms, contre 200 ms pour `/school`. Sa météo passe par un `load` avec `cache = "30m"`, mais ce cache vit dans la mémoire d'un seul isolat du Worker (`server.ts`, une `Map`) : souvent vide, il laisse la page rappeler Open-Meteo.
- **Trois requêtes avant le premier affichage** : `theme.css` (722 octets), le garde des cookies (647 octets) et `site.css`, soit environ 100 à 150 ms sur mobile.
- **Le poids** :
  - `site.css` n'est pas minifié (4 Ko de trop) ;
  - htmx (15 Ko) se charge sur chaque page, même sans `hx-` ;
  - Motion pèse 63 Ko, dont 54 Ko ne servent pas, parce que les paquets sont servis entiers ;
  - les fichiers versionnés (`/assets/packages/motion@14.9.0.js`) sont revalidés à chaque visite.
- **`/favicon.ico` en 404** : une erreur dans la console de tout site sans icône.
- **Des images trop grandes** : `sizes="100vw"` par défaut (`media.ts`), si bien que l'image du haut, affichée en demi-largeur, se télécharge en 960 px (35 à 60 Ko de trop).
- **Un contraste insuffisant** dans le haut de l'accueil, propre au template.

## Les décisions (Matt, 2026-12-04)

- **Q740.** On améliore la plateforme pour tous les sites, et on mesure sur tous les templates, avant et après. Les défauts propres à un template sont corrigés dans le dépôt des templates.
- **Q741.** Les polices d'un site ont des secours aux mêmes mesures. À l'export, chaque `@font-face` du site reçoit une police locale ajustée (`size-adjust`, `ascent-override`, `descent-override`, `line-gap-override`), placée juste après elle dans chaque `font-family`, comme le font fontaine ou next/font. Les polices du haut de page sont préchargées.
- **Q742.** Sur Cloudflare, le résultat d'un `load` qui a un `cache` est gardé dans le Cache API, partagé par toutes les requêtes d'un même datacenter, en plus de la mémoire de l'isolat. Sur Node, la mémoire suffit, puisqu'il n'y a qu'un processus.
- **Q743.** `theme.css` est écrit dans la page, et le garde des cookies (Q738) est injecté dans la page par le dispatch Worker au lieu d'être servi à `/_spaka/cookie-guard.js`. On revient sur le fichier séparé de Q738, qui visait une CSP `'self'` qu'aucun site Spaka n'a.
- **Q744.** À l'export, `site.css` est minifié. Les fichiers versionnés par leur nom (`/assets/packages/<nom>@<version>…`) sont servis `immutable` pour un an, par un `_headers` de Workers assets et par l'hôte Node. htmx ne se charge que sur les pages qui s'en servent.
- **Q745.** À l'export seulement, Rolldown regroupe chaque script du site avec ce qu'il importe vraiment. L'aperçu garde la carte d'import et les paquets entiers, qui rendent chaque modification instantanée.
- **Q746.** Un site sans icône reçoit l'icône de Spaka. Plus tard, on proposera au maker de donner la sienne.
- **Q747.** La skill web-design fait écrire à l'agent un vrai `sizes` pour toute image qui ne prend pas toute la largeur, et les templates sont corrigés de même. `sizes="100vw"` reste le défaut pour une image sans `sizes`.
- **Q748** (2026-12-05). L'image du haut, la plus grande peinture de la page, est marquée par qui écrit la page : la skill web-design fait mettre `fetchpriority="high"` et jamais `loading="lazy"`, et les templates sont corrigés de même. Pas de règle dans le builder, qui ne voit pas la page affichée.
- **Q749** (2026-12-05). Les copies WebP du builder passent de la qualité 80 à 75.
- **Q754** (2026-12-05). Une page dont le premier titre (`h1`) contient un mot en italique (`<em>`, `<i>`) précharge aussi l'italique latin de la police des titres : arrivé tard, il recoupait le titre de Linen (CLS 0,18 sur téléphone). Des secours mesurés pour l'italique ont été essayés et ont empiré les choses (Codicil de 0,016 à 0,168).

## Tranche 0. La mesure

- Un script, `pnpm lighthouse:templates`, fait passer Lighthouse (une version fixe) sur la page d'accueil de chaque template, servie comme une fois publiée, en mobile et en desktop. Il écrit un tableau des scores, CLS et LCP compris, et les audits qui échouent.
- Le premier relevé donne la ligne de départ de chaque template et la liste des défauts propres aux templates (tranche 8).

## Tranche 1. Les polices

- `packages/builder` : après la compilation de `site.css`, lire les `@font-face`, mesurer chaque fichier de police et écrire les `@font-face` de secours. Le paquet fontaine fait cette transformation ; reste à vérifier qu'il tient sur les polices variables et sans réseau.
- Précharger, dans le head de l'export, le fichier latin normal de chaque famille utilisée par les variables du thème pour les titres et le texte.
- Tests sur Swash : CLS mesuré avant et après.

## Tranche 2. Le cache des `load` sur Cloudflare

- `packages/runtime` : sur l'hôte Worker, `caches.default` avec une clé faite du site, du module et des arguments, et une durée tirée de `cache`. La mémoire de l'isolat reste en premier.
- Tests : un faux Cache API, et un e2e qui vérifie qu'un deuxième isolat lit le cache.

## Tranche 3. Moins de requêtes bloquantes

- `exportHead` écrit le thème dans un `<style>` au lieu d'un lien vers `/theme.css`.
- get-spaka/hosting : le dispatch Worker injecte le garde dans un `<script>` au lieu de `<script src>`. `/_spaka/cookie-guard.js` reste servi un temps pour les pages déjà en cache.

## Tranche 4. Le poids

- `site.css` minifié à l'export (l'option de Tailwind).
- Un `_headers` dans `public/` pour Cloudflare et la même règle dans l'hôte Node : `/assets/packages/*` en `public, max-age=31536000, immutable`.
- htmx seulement sur une page qui a un attribut `hx-` ou un formulaire relié à un module serveur ou à un datasource.

## Tranche 5. Les scripts regroupés à l'export

- `packages/builder` : Rolldown, déjà là pour les modules serveur, regroupe `scripts/*.js` avec leurs imports et les découpe en morceaux partagés. Plus de carte d'import dans l'export.
- Les e2e vérifient que le site exporté bouge comme l'aperçu (Swash, Ember et un template qui utilise Lenis ou OGL).

## Tranche 6. L'icône par défaut

- À l'export, un site sans icône reçoit l'icône de Spaka (`favicon.ico` et un `<link rel="icon">`), prise dans les ressources de l'app.
- À faire plus tard, hors de ce plan : proposer au maker de donner son icône.

## Tranche 7. Les `sizes` des images

- La skill web-design : une image en colonne ou dans une carte reçoit un `sizes` qui dit sa largeur réelle.
- Les templates corrigés dans get-spaka/templates, d'après le relevé.

## Tranche 8. Les défauts propres aux templates

Le relevé du 2026-12-04 (41 templates) : l'image du haut sans `fetchpriority` sur 25, des petits textes peu contrastés sur 16, un `aria-label` qui remplace le texte visible sur 8 (surtout le lien d'accueil du header), des notes en étoiles sans `role="img"` (Earshot, Pocket), un `tablist` sans `tab` (Covered), des images sans dimensions (Folio, Heats, Plinth, Spindle), l'ordre des titres de Batten, le lien « Start » de Bolster, un champ sans libellé chez Earshot. Overhead, Reel et Shim n'ont rien en propre.


- D'après le relevé de la tranche 0 (contraste, libellés, ordre des titres…), dans get-spaka/templates, une version de correctif par template.

## Tranche 9. La vérification

- Le relevé refait sur tous les templates, comparé à celui de la tranche 0.
- Swash republié, et Lighthouse sur `swash-surf.spaka.page`.
