# Changesets et Conventional Commits dans get-spaka/spaka et get-spaka/templates

## État (2026-12-05) : fait (#146, templates#25, puis le submodule)

| Tranche | Fait | Commits |
|---|---|---|
| 1. Conventional Commits dans spaka : `commitlint.config.mjs`, le hook commit-msg de Lefthook (installé aussi dans les clones existants par `scripts/hooks.mjs`), le check du titre de PR (`pr-title.yml`), le modèle de PR et AGENTS.md (Q756) | ✅ #146 (`17a296d`) | `eda14b3` |
| 2. Changesets pour l'app : `.changeset/` (config, générateur du CHANGELOG avec le numéro de PR, README), `pnpm changeset`, les notes de version assemblées depuis les paragraphes « Notes: » (`scripts/release-notes.ts`), le check « Changeset » de la CI (`scripts/changeset-check.ts`), la PR « chore: release » (`version.yml`) (Q757) | ✅ #146 | `b0aae6e`, `c1ca434` |
| 3. Les checks des templates de Spaka acceptent Changesets : un changeset à la place d'une nouvelle version dans la PR, les titres `### … Changes` dans un CHANGELOG.md, `name` et `version` dans le package.json (la version égale à celle de template.json), retirés du package.json copié dans un site ; le skill making-templates (Q758) | ✅ #146 | `51268f9`, `d98e490`, `52127bc`, `4acf8f5` |
| 4. get-spaka/templates : `package.json` racine et workspace pnpm (`sharedWorkspaceLockfile: false`), un `package.json` `@spaka-templates/<id>` par template avec sa version, `.changeset/`, la synchro des versions vers template.json, la PR « chore: release templates », commitlint et le check du titre, `scripts/publish.mjs` refait, FORMAT.md et README.md | ✅ templates#25 (`3b87bb3`) | `d541a88`, `6c81b61`, `87c3786`, `d697ebf` |
| 5. Le submodule de spaka sur cette version de get-spaka/templates | ✅ ce commit | |

Reste à faire par Matt, administrateur de l'organisation : autoriser GitHub Actions à créer des pull requests dans les réglages de get-spaka (Settings, Actions, General, « Allow GitHub Actions to create and approve pull requests »), puis dans ceux des deux dépôts ; l'organisation le refuse aujourd'hui, et changesets/action ne peut pas ouvrir la PR « chore: release » sans. Le titre des squash merges est réglé sur « Pull request title » dans les deux dépôts (2026-12-05).

## Contexte

Matt veut des changelogs plus simples à produire dans les deux dépôts, et adopter Conventional Commits. Ses choix (2026-12-05) :

- Templates : de vrais Changesets, un `package.json` par template dont la version fait foi, recopiée dans template.json.
- Spaka : un CHANGELOG technique et des notes de version orientées produit, pour le changelog public du site ; ces notes s'écrivent dans chaque changeset (« Notes: »).
- Conventional Commits : le titre de PR vérifié par la CI, et un hook commit-msg avec commitlint dans les deux dépôts.
- Versions : une PR « Version » ouverte et tenue à jour par changesets/action ; pour spaka, Matt pousse ensuite le tag ; pour les templates, la fusion publie comme aujourd'hui.

Les raisons et les options écartées sont dans l'[ADR 0024](../adr/0024-versions-and-changelogs-are-made-by-changesets.md).

## Comment c'est fait

### Spaka

- Un seul paquet est versionné, `@spaka/desktop` ; `@spaka/site`, `@spaka/builder` et `@spaka/runtime` sont ignorés (`ignore`), les deux derniers étant livrés dans l'app : une PR qui les change demande un changeset pour `@spaka/desktop`. `privatePackages: { version: true, tag: false }` : l'app est privée, Changesets ne la versionnerait pas sinon, et le tag reste celui de Matt.
- Le générateur `.changeset/changelog.mjs` écrit la ligne Conventional Commits du changeset, sans hash, suivie de la PR lue dans le titre du commit de squash (« … (#145) »), et laisse de côté le paragraphe « Notes: ». `format: false` : Changesets passerait sinon Biome sur le CHANGELOG.md, que Biome ne sait pas formater.
- `pnpm release:version` lance `scripts/release-notes.ts` avant `changeset version`, qui efface les changesets : il lit `changeset status --output`, prend les notes des changesets de l'app et écrit `docs/releases/X.Y.Z.md`. En mode pré-version, rien : les changesets y restent d'une pré-version à l'autre.
- `scripts/changeset-check.ts` lit les fichiers de la PR depuis l'API de GitHub, comme le job « What changed » : un fichier de l'app (son code, ses scripts, ses skills, ses fichiers de build, son package.json, le `src/` de builder et runtime ; pas ses tests) demande un changeset ajouté qui nomme `@spaka/desktop`, ou vide. La PR `changeset-release/main` n'en demande pas.
- Une PR ouverte par le jeton de GitHub ne lance aucun workflow : `version.yml` demande donc `ci.yml` sur `changeset-release/main`, comme `ci-box.yml`.

### Templates

- La racine du dépôt devient un workspace pnpm dont chaque dossier est un paquet ; `pnpm install --filter spaka-templates` n'installe que Changesets, sans les dépendances des templates, et `sharedWorkspaceLockfile: false` garde un `pnpm-lock.yaml` par template. Le pnpm de Spaka installe un template avec `--ignore-workspace` : rien ne change pour `pnpm template:install`.
- Après `changeset version`, `scripts/sync-versions.mjs` recopie la version de chaque `package.json` dans son `template.json`.
- Le générateur du CHANGELOG écrit les lignes de Q561 ; Changesets ajoute `### Patch Changes` (ou Minor, Major) au-dessus des lignes, ce que `changelogProblems` accepte désormais. Un CHANGELOG.md existant garde son titre et son introduction : Changesets insère au-dessus du premier `## `.
- Ajouter `name` et `version` aux 44 `package.json` ne change aucun template : le check de PR laisse de côté un `package.json` qui ne change que par `name`, `version` et `private` (`releaseFieldsAlone`), sinon la PR des templates aurait demandé une nouvelle version de chacun.
