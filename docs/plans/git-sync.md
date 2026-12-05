# Git sync : un projet tenu à jour avec un dépôt git, dans les deux sens

## État (2026-12-04) : conçu, écrans choisis ; tranche 1 en revue, tranches 2 et 3 construites

| Tranche | Fait | Commits |
|---|---|---|
| 0. Les propositions visuelles et les choix de Matt (Q736, Q737) | ✅ | [propositions](https://claude.ai/artifact/6d7PKUrEXvrDrRHViwJ6WR) |
| 1. Les décisions (Q720-Q731, Q736-Q737, Q739), l'ADR 0023, le glossaire, ce plan | ⏳ | #104 |
| 2. Le moteur git : le git du maker, isomorphic-git en repli, une seule interface | ✅ | #109 ; `engine.test.ts` (les deux moteurs contre `git http-backend`), `synced.test.ts` |
| 3a. Connecter un dépôt, côté app : l'adresse, les identifiants, le dépôt vide, le premier push ; déconnecter, reconnecter | ✅ | #112 ; `git-sync.test.ts` (les deux moteurs), `engine.test.ts` |
| 3b. Connecter un dépôt, l'écran : le groupe Git sync des réglages du site, l'IPC, le e2e `git-sync-connect` | ✅ | #112 ; `e2e/git-sync-connect.e2e.ts` |
| 4. L'envoi : un commit par snapshot, poussé aussitôt, en file hors ligne | ✅ | ce PR ; `syncer.test.ts` (les deux moteurs), `e2e/git-sync.e2e.ts` |
| 5. Le titre des commits écrit par l'agent | ✅ (l'essai avec un vrai agent reste à faire, tranche 9) | ce PR ; `pi/tools.test.ts`, `syncer.test.ts`, `session.real.test.ts` |
| 6. Le retour : vérifier, fusionner, appliquer entre deux tours ; les conflits à la Lovable ; les fichiers trop gros | ✅ | ce PR ; `syncer.test.ts`, `e2e/git-sync.e2e.ts` |
| 7. Changer de branche | ✅ | `syncer.test.ts` (les deux moteurs), `e2e/git-sync.e2e.ts` |
| 8. Ouvrir un projet depuis un dépôt git | ✅ | `git-sync.test.ts` (les deux moteurs), `e2e/git-sync-open.e2e.ts` |
| 9. L'aide, et un essai réel sur GitHub et GitLab, macOS et Windows | ⏳ l'aide ✅ ; l'essai réel reste à faire, avec Matt | `apps/site/src/content/docs/{,fr/}docs/git-sync.md` |

## Contexte

Matt veut que les makers à l'aise avec git puissent donner l'adresse d'un dépôt et que leur projet s'y synchronise. On a étudié Lovable ([GitHub](https://docs.lovable.dev/integrations/github), [git sync](https://docs.lovable.dev/integrations/git-sync-overview)) et Bolt ([git](https://support.bolt.new/integrations/git)) :

- **Ce que fait Lovable.**
  - Il crée toujours un dépôt neuf et ne sait pas en importer un.
  - Il synchronise une branche dans les deux sens : chaque changement devient un commit de son bot, avec le membre en co-auteur, et un push sur GitHub revient par webhook.
  - Quand les deux côtés ont bougé, son travail part sur une branche `lovable-sync`, et le projet prend la version de GitHub.
- **Ce dont on se plaint chez lui.** Des changements écrasés par un push venu de GitHub, une synchro qui ne part pas, et l'impossibilité d'importer un dépôt.
- **Ce que fait Bolt.** Il importe un dépôt existant, vérifie GitHub toutes les 30 s environ, et fait choisir le maker en cas de conflit.

Spaka diffère sur deux points :

- **Une app locale.** Spaka ne reçoit pas de webhook : il va voir le dépôt.
- **Un historique sans git.** Spaka a déjà son historique en snapshots, qui reste tel quel. La Git sync s'y ajoute.

## Ce qui est décidé

Voir `docs/v2.0-decisions.md`, section « Git sync » (Q720-Q731), et l'[ADR 0023](../adr/0023-git-sync-runs-the-makers-git-on-a-repository-kept-outside-the-project.md). En bref :

- **Le dépôt.**
  - N'importe quel hébergeur, donné par son adresse. Le dépôt existe déjà et il est vide (Q720, Q721).
  - Se reconnecter est permis à un dépôt qui porte déjà ce même projet, c'est-à-dire le même identifiant.
- **Le moteur** (Q722) :
  - le git du maker s'il est là ;
  - sinon isomorphic-git, en HTTPS, avec un jeton gardé au coffre, ou la connexion GitHub de GitHub Pages pour github.com (Q587 amendé) ;
  - une adresse SSH sans git installé est refusée.
- **Le `.git`** est dans les données de Spaka, hors du dossier du projet (Q723).
- **Le contenu** (Q724) :
  - ce que garde l'historique, plus `.spaka/project.json`, `skills/`, `connectors.json` et `plugins.json` ;
  - jamais `node_modules`, les secrets, les enregistrements collectés ou de test, ni les fichiers de travail de Spaka.
- **Le rythme** (Q725) :
  - un commit par snapshot, poussé aussitôt ;
  - une vérification à l'ouverture, puis toutes les 5 minutes, plus un bouton **Sync** ;
  - « Synced 2 min ago » affiché ;
  - le retour s'applique entre deux tours de l'agent, en un snapshot à lui.
- **Les commits** (Q726) :
  - auteur Spaka, le maker en `Co-authored-by` ; Spaka signe avec le bot de Spaka Publish sur github.com, `noreply@spaka.app` ailleurs (Q739) ;
  - un titre court donné par l'agent, avec le message du maker dans le corps ;
  - « Edited by hand in Spaka » et « Restored … » pour les autres snapshots.
- **La branche** (Q727) : une seule, `main` par défaut, changeable ensuite.
- **Les conflits et les refus** (Q728, Q729) :
  - un conflit se règle à la Lovable, sur `spaka-sync` ou `spaka-sync-<date>`, et l'état d'avant reste dans l'historique ;
  - un push refusé, sur une branche protégée par exemple, prend le même chemin ;
  - un fichier trop gros arrête la synchro en le nommant.
- **Ouvrir depuis un dépôt** (Q730, Q731) :
  - Spaka clone dans `Documents/Spaka/<nom>` et garde l'identifiant du dépôt ;
  - il refuse un dépôt sans projet Spaka, ou un projet déjà présent sur cet ordinateur.

## Ce qui est construit

### 2. Le moteur git

Dans `apps/desktop/src/main/git-sync/` :

- **`synced.ts`** : `synced(path)` et `syncedFiles(dir)`. C'est la règle de l'historique (`tracked()`), sans les enregistrements de test, avec `.spaka/project.json`, `skills/`, `connectors.json` et `plugins.json` (Q724). Le `.gitignore` du maker ne décide de rien : les deux moteurs ajoutent la liste avec `force`.
- **`engine.ts`** : l'interface `GitEngine` (`probe`, `init`, `head`, `commit`, `fetch`, `merge`, `push`), les issues d'une fusion (`up-to-date`, `fast-forward`, `merged`, `conflict` avec ses fichiers) et d'un push (`behind`, `refused` avec les mots de l'hôte). On y trouve aussi `GitSyncError` et ses genres (`not-found`, `refused`, `unreachable`, `ssh-without-git`, `failed`).
- **`system-git.ts`** :
  - `findGit()` cherche le git du maker dans le PATH, puis aux endroits habituels (Homebrew, Git for Windows). Sur macOS, `/usr/bin/git` ne compte que si les outils de développement sont là.
  - `SystemGit` lance ce git avec `--git-dir` et `--work-tree`, et des `-c` qui écartent la config du maker : fins de ligne, signature, hooks, fsmonitor.
  - Il passe `GIT_TERMINAL_PROMPT=0` : rien n'attend une saisie.
  - Une fusion en conflit est annulée (`merge --abort`).
- **`iso-git.ts`** : `IsoGit`, en HTTPS seulement, avec `auth` (un jeton, ou la connexion GitHub) ; un identifiant refusé n'est jamais redemandé. Une fusion en conflit ne touche à rien (`abortOnConflict`), et une fusion réussie met le dossier à jour par un `checkout`.
- **`open.ts`** : `openEngine()` prend le git du maker s'il est là, sinon isomorphic-git, et refuse une adresse SSH s'il n'y a pas de git.
- **`test-git-server.ts`**, pour les tests seulement : des dépôts nus servis en HTTP par `git http-backend`, avec un jeton demandé si on le veut.

Les mêmes tests passent sur les deux moteurs :
- un dépôt vide ou absent ;
- ce que contient le premier commit ;
- pas de commit sans changement, et un fichier retiré qui est retiré du dépôt ;
- le `.git` du maker laissé tel quel ;
- l'avance rapide, la fusion, le conflit annulé et poussé sur `spaka-sync` ;
- le push en retard, et le push refusé par un hook ;
- pour isomorphic-git, le jeton bon, faux ou absent.

### 3a. Connecter, déconnecter, côté app

- **`git-sync.ts`**, la classe `GitSync` :
  - `connect(project, { url, branch, token, github, maker })` sonde le dépôt, fait le dépôt local sur la branche choisie (`main` par défaut), puis :
    - **un dépôt vide** reçoit le premier commit, « Start syncing with Spaka », par Spaka avec le maker en `Co-authored-by`, poussé aussitôt (`started`) ;
    - **un dépôt non vide** n'est accepté que s'il porte le même identifiant dans `.spaka/project.json` (Q721, Q731). Sinon, `not-empty` ou `other-project`, et rien n'est gardé ;
    - **le même projet** : Spaka cherche, parmi les 200 derniers commits de la branche, celui dont les fichiers sont exactement ceux du dossier. C'est le sommet (`in-step`), un commit plus ancien (`behind` : la suite revient à la prochaine synchro, tranche 6), ou aucun (`diverged` : l'état du projet est commité à part, et la prochaine synchro prend le chemin du conflit, Q728). Rien n'est poussé ;
    - **une branche que le dépôt n'a pas** est faite à partir du projet tel qu'il est, au-dessus de l'état retrouvé ou du sommet de la branche regardée (Q727).
  - L'identité du maker vient de la config de son git (`user.name`, `user.email`). Avec isomorphic-git, ou si son git ne la donne pas, elle est demandée (`identity`) et gardée dans les réglages.
  - Le jeton est scellé par le coffre dans `git-sync-token.bin` ; la connexion GitHub est relue à chaque ouverture, son jeton ne durant que 8 heures. L'utilisateur qui va avec un jeton dépend de l'hôte (`x-access-token`, `oauth2` pour GitLab, `x-token-auth` pour Bitbucket).
  - Spaka signe avec l'adresse du bot de Spaka Publish sur github.com, pour son avatar, et `noreply@spaka.app` ailleurs (`spakaFor(url)`, Q739).
  - `disconnect` oublie le dépôt local, les réglages et le jeton ; le dépôt et le dossier restent tels quels.
  - `engine(project)` rouvre le moteur gardé, signé comme à la connexion.
  - Une seule opération à la fois par projet.
- **Le moteur** gagne `init(branch)`, `identity()`, `log`, `files`, `read` et `adopt` (la branche locale pointe sur un commit, l'index aussi, le dossier ne bouge pas), et `blobId` calcule l'identifiant git d'un contenu sans dépôt.

### 3b. Connecter, déconnecter, l'écran

- **`GitSyncSettings.tsx`**, le groupe **Git sync** des réglages du site, entre **Published website or app** et **Advanced** (Q736) :
  - avec le git du maker : l'adresse, **Connect**, qui vérifie sans rien garder (`check`), puis les coches (« The repository is empty. » ou « already holds this website or app », « Your git (2.54.0) reaches it with your own keys. »), la branche, le co-auteur lu dans son git (ou demandé), et **Connect and send this website or app** ;
  - sans git : l'adresse en HTTPS, la connexion GitHub pour github.com ou un jeton, le nom et l'e-mail, puis le même bouton ;
  - connecté : l'adresse, le menu ··· (**Copy address**, **Disconnect…** avec sa confirmation), la branche, l'état (« In step · synced … ») et, après une reconnexion en retard ou divergente, ce qui se passera à la prochaine synchro.
- **L'IPC** : `git-sync:state`, `git-sync:check`, `git-sync:connect`, `git-sync:disconnect`. Les refus du service sont dits avec les mots de l'app (`strings/en.ts`, `site.gitSync.errors`), et ceux du dépôt avec ses propres mots.
- **`e2e/git-sync-connect.e2e.ts`**, l'app en arrière-plan, le git de la machine, des dépôts nus donnés par leur chemin : le dépôt vérifié puis envoyé (auteur `Spaka <noreply@spaka.app>`, le maker en co-auteur, lu dans un `GIT_CONFIG_GLOBAL` du test) ; déconnecté puis reconnecté (« already holds ») ; un dépôt non vide refusé.
- **Pas encore** : le bouton de la barre de l'aperçu et sa popover (Q736) arrivent avec l'envoi (tranche 4), quand il y a un état à montrer ; **Sync** avec le retour (tranche 6) ; le choix de branche en menu avec la tranche 7. La légende du groupe connecté (« Checks the repository every 5 minutes… ») ne devient vraie qu'avec les tranches 4 et 6.

### 4 et 6. L'envoi et le retour

- **`syncer.ts`**, la classe `Syncer`, une par projet ouvert et connecté, tout son travail à la file :
  - **l'envoi** : chaque snapshot de `History` (sauf `sync`) devient un commit des fichiers suivis, poussé aussitôt. Les fichiers du dépôt que Spaka n'envoie pas (`.github`, un `README` ajouté par un développeur…) restent dans ses commits ;
  - **le message** (`commitMessage`) : pour un tour, le titre de l'agent (tranche 5) ou en attendant la première ligne du message du maker, coupée à 72 caractères, le message entier en corps ; « Edited by hand in Spaka » ; « Restored "…" » ; « Changes made outside Spaka ». Toujours `Co-authored-by: <maker>` ;
  - **hors d'atteinte** : les commits attendent dans le dépôt local (la file, c'est la branche en avance), l'état passe à `waiting` (« 2 waiting »), nouvelles tentatives à 15 s, 30 s, 1 min, 2 min puis 5 min ;
  - **le retour** : à l'ouverture, toutes les 5 minutes, au clic sur **Sync** et quand un push est en retard. Un snapshot « outside » d'abord, puis `fetch` et fusion ; si l'agent est en plein tour, la fusion attend la fin du tour (`turnEnded`). Une fusion réussie s'écrit dans le dossier, devient un snapshot `sync` au titre du commit reçu (« From the repository: … » dans l'historique), recharge l'aperçu, relance l'installation si `package.json` a changé, et l'agent en est prévenu (`AgentNotes.fromRepository`) ;
  - **un conflit, un push refusé, une reconnexion divergente** (Q728) : l'état du projet part sur `spaka-sync`, `spaka-sync-<date>` ou `spaka-sync-<date>-<heure>` ; le dossier prend la version du dépôt, en snapshot `sync` ; l'état passe à `conflict` avec le snapshot d'avant, pour **Get mine back** (Q737), qui restaure ce snapshot, et sa restauration est un commit poussé comme un autre ;
  - **un fichier trop gros** (Q729) : la limite de GitHub (100 Mo) est vérifiée avant de commiter ; ailleurs, l'erreur du push est lue (« File X is N MB »). La synchro s'arrête et la notice nomme le fichier.
- **L'écran** (Q736, version A ; Q737) : `GitSyncBar.tsx`, le bouton de la barre de l'aperçu, à gauche de Publish (la branche et le point vert, orange ou rouge ; « Syncing… » ; « 2 waiting »), sa popover (l'état, **Sync**, l'adresse et la branche, les trois derniers commits avec leurs auteurs, « Checks every 5 minutes », **Settings…**) ; la notice sous la barre, d'un conflit (**Get mine back**, **Copy branch name**, **Dismiss**) ou d'une synchro arrêtée (**Sync**, **Settings…**).
- **L'IPC** : `git-sync:status` (et son événement), `git-sync:sync`, `git-sync:dismiss`, `git-sync:mine-back`.
- **`e2e/git-sync.e2e.ts`** : le bouton et sa popover ; un fichier changé hors de Spaka envoyé au clic sur Sync ; le commit d'un développeur revenu dans le dossier et dans l'historique ; un conflit, `spaka-sync` dans le dépôt, la version du dépôt dans le dossier, puis **Get mine back**.
### 5. Le titre donné par l'agent

- **L'outil `title_turn(title)`**, dans `spaka-tools.ts`, donc pour les deux harnais, n'est donné qu'à un site connecté à un dépôt : la clé des outils (`toolsKey`) gagne `git`, et la session repart avec lui à la connexion ou à la déconnexion. Sa description tient lieu de consigne : un titre de commit, en anglais, à l'impératif, 72 caractères au plus, une fois à la fin d'un tour qui change des fichiers. Rien n'est ajouté aux instructions des autres projets.
- **Le titre** est gardé jusqu'à la fin du tour, puis passé au snapshot `turn` (`{ title }`), et oublié au message suivant. La synchro le coupe à 72 caractères ; sans titre, c'est la première ligne du message du maker.
- La ligne d'activité dit « Titling the commit: … ».
- **L'essai avec un vrai agent** est écrit (`session.real.test.ts`, trois tours en français, deux titres en anglais attendus) mais pas encore fait : il faut le compte des essais réels. Il passe à la tranche 9, avec Gemini par Pi.

### 4 et 6, la suite

- **Pas encore** : les limites de GitLab et Bitbucket vérifiées avant le commit, plutôt que lues dans l'erreur.

### 7. Changer de branche

- **`Syncer.switchTo(branch)`**, jamais pendant un tour (`busy`) : une synchro d'abord (le dossier commité, ce qui attend poussé, ce qui est revenu fusionné). Si quelque chose attend encore, rien ne change (`unsent`). Puis :
  - **une branche du dépôt** : le dossier prend sa version, en snapshot `sync` (« The branch … »), et l'aperçu se recharge ;
  - **une branche nouvelle** part du projet tel qu'il est et est poussée aussitôt.
  Les réglages retiennent la branche ; un conflit en cours est oublié.
- **`GitSync.branches`** lit les branches du dépôt (`probe`).
- **L'écran**, comme la proposition (Q727) : dans le groupe **Git sync** des réglages, la branche devient un menu : les branches du dépôt, la courante cochée, puis **New branch from this version…**, qui ouvre un champ pour son nom, et la phrase « Switching shows the branch's version… ». Le menu est grisé pendant un tour.
- **L'IPC** : `git-sync:branches`, `git-sync:switch`.
- **Tests** : passer sur une branche du dépôt (ce qui attendait parti sur main), y commiter, revenir ; une branche nouvelle ; refusé pendant un tour ou pour un nom que git ne prend pas ; et le e2e, des réglages.

### 8. Ouvrir depuis un dépôt

- **`GitSync.clone(request, place)`** (Q730, Q731) : un dépôt local temporaire lit la branche (celle demandée, la branche par défaut du dépôt, `main`, ou la première) et son `.spaka/project.json`. Un dépôt vide ou sans projet Spaka est refusé (« This repository doesn't hold a Spaka website or app. »). `place` donne le dossier, ou refuse un projet déjà sur cet ordinateur (« This website or app is already on this computer, in Documents › Spaka › … »). Les fichiers du sommet y sont écrits, ceux du dépôt compris (un `.github`), puis le projet est connecté comme les autres et se trouve en phase. Rien ne reste après un refus ou un échec. La connexion d'un dossier qui n'est plus sur cet ordinateur est oubliée.
- **Le dossier** : `<dossier des projets>/<nom du site>`, `<nom> 2` s'il est pris (Q730). Le projet s'ouvre par `openFolder`, qui garde l'identifiant.
- **Corrigé en passant** : la recherche de l'état du projet parmi les commits ne compare que les fichiers que Spaka envoie. Un dépôt avec un `.github` ne paraît plus divergent à la reconnexion.
- **L'écran**, comme la proposition : **Open from a git repository…** dans la barre latérale, sous **Open a folder…**, et son dialogue (l'adresse, « It goes in Documents › Spaka, and stays in step with the repository. », sans git la connexion GitHub ou un jeton et le nom et l'e-mail, **Cancel**, **Open**).
- **L'IPC** : `git-sync:opening`, `git-sync:open`.
- **Tests** : `git-sync.test.ts`, ouvert sur un « autre ordinateur » (ses propres données) avec un `.github` du développeur, en phase ; refusé vide, sans projet, ou déjà là, sans rien laisser. Le e2e `git-sync-open` : deux apps, la seconde ouvre le site de la première, les deux se synchronisent par le dépôt ; un dépôt sans projet et un projet déjà là refusés.

### 9. L'aide

- **Le guide** « Keep your website or app in a git repository » (`git-sync.md`), en anglais et en français, écrit avec la compétence `writing-help` : connecter (avec ou sans git), suivre la synchro, ce qui devient un commit, le retour et les conflits, changer de branche, ouvrir depuis un dépôt, déconnecter, et les limites. Il prend la place 9 ; Windows et sécurité et les questions passent à 10 et 11.
- **La carte** du guide dans l'index, **une question** dans la FAQ (« Can a developer work on my website or app too? »), et une section **Git sync** dans l'aide de l'agent dans l'app (`spaka-help`).
- **Pas encore** : aucune image du guide, faute de vues Git sync dans `site-captures` ; l'essai réel (un vrai dépôt GitHub et GitLab, macOS et Windows, l'agent qui titre ses commits avec Claude puis Gemini) se fait avec Matt.

**Ce qui reste ouvert :**

- Avec isomorphic-git et la connexion GitHub, l'app Spaka Publish n'atteint que les dépôts qu'elle a créés ou que le maker lui a donnés (Q587 amendé). L'écran (3b) doit le dire et mener à la page de l'installation de l'app quand GitHub refuse.

## Les tranches

### 0. Les propositions visuelles

Une page HTML publiée en artifact, dans le look de l'app, en clair et en sombre. Deux à quatre versions côte à côte pour chaque écran, la recommandée en premier :

- **où l'on connecte** :
  - les réglages avancés du site (aujourd'hui le seul réglage avancé est le base path) ;
  - un onglet « Git » des réglages du site ;
  - une ligne du dialogue Publish ;
- **la connexion** :
  - l'adresse et sa vérification (joignable, vide) ;
  - la branche ;
  - le moteur trouvé ;
  - le jeton, ou le choix de la connexion GitHub, quand isomorphic-git est utilisé ;
  - le premier push et ses étapes réelles ;
- **l'état** : « Synced 2 min ago », « Syncing… », « 3 changes waiting » hors ligne, une erreur, le bouton Sync. Il faut aussi choisir sa place : la barre de l'aperçu à côté de Publish, ou les réglages seulement ;
- **la notice de conflit** : la branche `spaka-sync` et le retour possible dans l'historique ;
- **le changement de branche** ;
- **la notice d'un fichier trop gros** ;
- **« Open from a git repository »** dans l'écran de démarrage ou le menu File, avec ses refus ;
- **le snapshot venu du dépôt dans l'historique**.

Matt a choisi la version A (Q736) : un bouton dans la barre de l'aperçu, à gauche de Publish, et une popover ; la connexion dans un groupe **Git sync** des réglages du site. Il garde aussi **Get mine back** sur le bandeau de conflit (Q737).

### 1. Les documents

`docs/v2.0-decisions.md` (Q720-Q731, Q587 amendé), `docs/adr/0023-…`, `GLOSSARY.md` (**Git sync**), ce plan et sa ligne dans `docs/plans/README.md`.

### 2. Le moteur git

Un module `apps/desktop/src/main/git-sync/` en deux parties.

**L'interface `GitEngine`**, avec deux implémentations :

- **Les opérations** : `probe(url)`, joignable et vide ou non ; `clone`, `fetch`, `merge` (réussi ou en conflit, sans marqueurs), `commit(files, message, author, coAuthor)`, `push(branch)`, `pushTo(newBranch)`, `branches`, `checkout`.
- **`SystemGit`** lance le `git` trouvé (`git --version`) avec `--git-dir`/`--work-tree` et des options complètes (`-c core.autocrlf=false`, `-c merge.ff=…`, `-c user.*`) ; rien ne dépend de la config du maker, sauf ses identifiants.
- **`IsoGit`** utilise isomorphic-git et son client http Node, avec un `onAuth` qui lit le coffre ou le jeton GitHub de `github-account.ts`.
- **Le choix de l'implémentation** se fait automatiquement, par projet, à la connexion. Il est gardé avec les réglages de la synchro.

**Ce qui est suivi** (Q724) : le fichier `info/exclude` du dépôt local est écrit à partir de `tracked()` (`history/history.ts`), avec les exceptions de `.spaka`. Un même test vérifie que l'historique et la synchro gardent les mêmes fichiers.

**Tests** :

- les deux moteurs, contre un dépôt nu local : en `file://` pour le git système, derrière un petit serveur `git http-backend` pour isomorphic-git ;
- dans `os.tmpdir()`, supprimés en `afterEach` ;
- les cas : dépôt vide, non vide, injoignable, adresse SSH sans git.

### 3. Connecter, déconnecter

- **Où sont gardés les réglages** : l'adresse, la branche, le moteur et la date de la dernière synchro sont dans les données de Spaka, sous `projects/<id>/git-sync.json`, pas dans le dossier du projet. Le jeton est au coffre.
- **Connecter** :
  1. `probe`. Un dépôt non vide n'est accepté que s'il porte le même identifiant dans `.spaka/project.json` (Q721).
  2. Avec isomorphic-git, Spaka demande l'identité du maker (nom, e-mail) une fois. Avec le git système, il la lit dans sa config.
  3. Le premier commit, « Start syncing with Spaka », qui contient l'état courant, est poussé sur `main` (ou la branche choisie).
- **Déconnecter** oublie le `.git` local, les réglages et le jeton.
- **IPC et écrans** : ceux choisis à la tranche 0.
- **e2e `git-sync-connect`** : l'app en mode arrière-plan, un dépôt nu local, la connexion puis le premier commit lu dans le dépôt.

### 4. L'envoi

- **D'un snapshot à un commit** : `History` émet un événement à chaque snapshot, et la synchro en fait un commit des fichiers suivis.
- **Le message** : le titre (tranche 5, en attendant la première ligne du message du maker), le corps et `Co-authored-by: <maker>`.
- **Une file persistante** des commits à pousser : un push à chaque ajout, des tentatives avec délai croissant hors ligne, l'état exposé à l'interface (« 3 changes waiting »).
- **Les restaurations** : un retour à un snapshot est un commit comme un autre (« Restored … »). On ne fait jamais de force-push.
- **Tests** : unitaires sur la file et le message ; e2e où un tour d'agent rejoué et une édition à la main donnent deux commits dans le dépôt nu.

### 5. Le titre donné par l'agent

- **Un outil `title_turn(title)`** dans les deux harnais : pour Claude, par le serveur MCP de Spaka ; pour Pi, un outil de Spaka.
- **Une ligne dans les instructions** : à la fin d'un tour qui a changé des fichiers, donner un titre court à l'impératif, en anglais, qui dit ce qui a changé. On le demande seulement quand la Git sync est connectée, pour ne rien coûter aux autres projets.
- **Le titre** est gardé avec le snapshot (un champ `title`). Sans titre, c'est la première ligne du message du maker, coupée à 72 caractères.
- **Tests** : `tools.test.ts`, `session.test.ts`, et une vérification avec un vrai agent (Claude puis Gemini) sur trois tours.

### 6. Le retour

- **Quand vérifier** : à l'ouverture du projet, toutes les 5 minutes tant qu'il est ouvert, et au clic sur Sync. Un `fetch`, puis rien si la branche n'a pas bougé.
- **Quand appliquer** : seulement entre deux tours. Pendant un tour, le retour attend la fin.
- **Une fusion sans conflit** se fait, puis s'écrit dans le dossier. On prend ensuite un snapshot d'un nouveau genre, `sync`, au nom des commits reçus. L'aperçu se recharge, et un `package.json` changé lance l'installation existante (Q536). Le résultat de la fusion est poussé.
- **Un conflit, ou un push refusé** (Q728) :
  1. les commits du projet sont poussés sur `spaka-sync`, ou `spaka-sync-<date>` si cette branche porte des commits d'un autre ;
  2. le dossier prend l'état du dépôt, en snapshot `sync` ;
  3. la notice choisie à la tranche 0 s'affiche.
- **Un fichier trop gros** (Q729) : la limite de l'hôte est connue pour GitHub (100 Mo), GitLab et Bitbucket. Ailleurs, on la lit dans l'erreur du push. La synchro s'arrête, et la notice nomme le fichier.
- **Tests** : unitaires sur le choix fusion, `spaka-sync` ou `spaka-sync-<date>`. Le e2e `git-sync-pull` couvre :
  - un commit poussé par un autre clone, qui revient dans l'aperçu ;
  - un conflit, qui donne la branche, l'état du dépôt et le retour possible dans l'historique ;
  - un push refusé par un hook `pre-receive` du dépôt nu.

### 7. Changer de branche

Le changement se fait en quatre temps :

1. Spaka pousse ce qui attend.
2. Il fait un `checkout` de la branche choisie, ou en crée une à partir de l'état courant.
3. Le dossier prend l'état de cette branche, en snapshot `sync`.
4. Les réglages retiennent la nouvelle branche.

Ce n'est pas permis pendant un tour.

**Test** : un e2e qui passe sur une branche, puis revient.

### 8. Ouvrir depuis un dépôt

« Open from a git repository » se passe ainsi :

1. Le maker donne l'adresse, puis le choix du moteur et des identifiants se fait comme à la tranche 3.
2. Spaka clone dans un dossier temporaire et vérifie que `.spaka/project.json` existe.
3. Il refuse un identifiant déjà connu sur cet ordinateur, en disant où est ce projet (Q731).
4. Il déplace le clone dans `Documents/Spaka/<nom>` (`<nom> 2` si le nom est pris).
5. Il ouvre le projet avec un snapshot `start`, et la synchro reste connectée.

**Le refus pour un dépôt sans projet Spaka** : « This repository doesn't hold a Spaka website or app. »

**Test** : un e2e où un projet poussé par une première app s'ouvre dans une seconde app, avec ses propres données, et où les deux se synchronisent.

### 9. L'aide et l'essai réel

- **L'aide** : un guide « Sync your website or app with a git repository », en anglais et en français, écrit avec la skill writing-help, dans la voix de `VOICE.md`. Il dit :
  - pour qui c'est fait ;
  - qu'il faut un dépôt vide ;
  - ce qui part et ce qui ne part jamais ;
  - ce que veut dire une branche `spaka-sync`.
- **L'essai réel**, par Matt :
  - un dépôt GitHub en SSH avec le git du Mac ;
  - un dépôt GitLab en HTTPS avec jeton, sans git (isomorphic-git) ;
  - Windows sans Git for Windows, avec la connexion GitHub ;
  - un développeur qui pousse depuis son éditeur pendant que l'agent travaille.

## Hors de ce plan

- Choisir un dépôt non vide qui ne porte pas ce projet, et importer un site qui n'est pas un projet Spaka.
- Des webhooks : il faudrait un relais sur les serveurs de Spaka.
- Résoudre un conflit par l'agent, ou par un choix du maker comme le fait Bolt.
- Git LFS pour les gros médias.
