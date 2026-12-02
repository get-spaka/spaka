# Spaka v2 : plan de construction du bac à sable sous Windows (ADR 0019, Q606-Q611)

## État (2026-12-02) : le spike est fait, le plan approuvé (avec Q610-Q611) ; la tranche 1 commence

| Tranche | Fait | Commits |
|---|---|---|
| 0. Le spike sur le runner Windows | ✅ | branche `spike/windows-sandbox` (non fusionnée), [rapport](../spikes/windows-sandbox.md) |
| 1. Le lanceur `spaka-sandbox.exe` | en cours : construit, vérifié sur macOS ; Windows sur le CI | |
| 2. Les droits accordés, et les modules serveur confinés | | |
| 3. Le harnais Pi sous Windows : un outil PowerShell, plus de porte | | |
| 4. Claude sous Windows : son outil PowerShell confiné, sans auto mode | | |
| 5. Plus de Git for Windows au premier lancement | | |
| 6. La vérification sur le CI Windows, et la documentation | | |

## Contexte

Tu as voulu que Spaka ait sous Windows un bac à sable du système, comme sous macOS. Jusqu'ici, rien n'y confinait le shell de l'agent ni les modules serveur. Claude tournait en auto mode, le Git Bash du harnais Pi passait par une porte (Q381, Q382), et les modules serveur n'avaient que le modèle de permissions de Node (Q510).

Le spike, cinq passes sur le runner Windows de GitHub, a trouvé un seul mécanisme qui confine sans droits d'administrateur et laisse tourner les programmes de Spaka : un **restricted token**.

- Node, Electron lancé en Node et Windows PowerShell y tiennent : écriture seulement dans les dossiers accordés, le dossier de l'utilisateur ni lu ni listé, le réseau et l'IPC de Node intacts.
- L'AppContainer arrête Node, Electron et MSYS2 dès leur démarrage.
- Git Bash ne démarre sous aucun token qui garde les fichiers de l'utilisateur hors de portée.
- Le vrai binaire de Claude a lancé son outil PowerShell confiné, face à une fausse API, sans clé.

Tes choix (2026-12-02), dans `docs/v2.0-decisions.md` (section « The sandbox on Windows ») et l'[ADR 0019](../adr/0019-on-windows-the-agents-shell-is-powershell-under-a-restricted-token.md) :

- **Q606** : le shell de l'agent sous Windows est Windows PowerShell, confiné par le lanceur de Spaka. C'est l'outil PowerShell de Claude, et un outil PowerShell pour le Pi.
- **Q607** : une fois le confinement vérifié sur le CI Windows, le shell y est traité comme sous macOS (Q221). Claude quitte l'auto mode, Spaka accorde chaque commande de son outil PowerShell, et la porte du Pi disparaît.
- **Q608** : plus de Git for Windows au premier lancement.
- **Q609** : un seul SID pour tout Spaka. L'agent d'un site pourrait lire les autres projets.

Avec le plan, tu as approuvé deux décisions de plus :

- **Q610** : les modules serveur tournent sous le même token, en plus des permissions de Node.
- **Q611** : sous Windows, les instructions de l'agent lui disent de télécharger avec node. Le TLS de Windows (Schannel) refuse les restricted tokens : `Invoke-WebRequest` et `curl.exe` échouent en https, alors que le `fetch` de Node marche.

## Choix techniques (sans nouvelle décision de produit)

**Le lanceur, `spaka-sandbox.exe`**

C'est le programme du spike, nettoyé, dans `apps/desktop/native/windows-sandbox/sandbox.c`. Il ne garde que le restricted token : plus d'AppContainer, plus de write-restricted, plus de `--objdir`.

- **Le token.** On part du token de l'utilisateur, avec ces réglages :
  - Administrators passe en deny-only ;
  - aucun privilège, sauf la traversée ;
  - les SIDs restrictifs sont le SID de Spaka, Everyone, Users et celui de la session de connexion ;
  - la DACL par défaut les laisse ouvrir ce que le programme crée.

  Le SID de Spaka est une constante, `S-1-5-21-…`, la même sur toutes les machines. Un autre utilisateur de la même machine reste protégé par le premier contrôle, celui de son propre SID.
- **RESTRICTED.** Il est retiré de la liste si la vérification de la tranche 1 montre que PowerShell et Electron s'en passent. Sinon, la clé HKEY_CURRENT_USER reste lisible, et l'ADR le dit.
- **Le job.** Il meurt avec le lanceur. Il limite l'interface : pas de presse-papiers, pas de handles USER hors du job, pas de réglages système, pas de bureau à changer. La vérification dit si PowerShell le supporte.
- **Les poignées.** Les poignées standard et le bloc de poignées du runtime C passent tels quels : c'est par là que passe le canal IPC de Node, vérifié dans le spike.
- **Deux usages.**
  - `spaka-sandbox.exe -- <ligne de commande>` lance le programme confiné.
  - Copié sous le nom `powershell.exe` ou `pwsh.exe`, il se fait passer pour le vrai. `SPAKA_SANDBOX_FOR_<NOM>` donne le vrai programme et ses premiers arguments. Un appel imbriqué, déjà sous le token, lance le vrai directement.
- **Les droits.** `--grant DIR`, `--grant-read DIR` et `--attributes DIR` accordent les droits. Ils ne touchent pas à un dossier qui a déjà l'entrée du SID, pour ne pas reparcourir le projet à chaque démarrage.
- **La construction.** `zig cc -target x86_64-windows-gnu`, par `apps/desktop/scripts/build-sandbox.mjs`. Le script est lancé par `build` sous Windows et par `package:win`. Le binaire n'est pas versionné. Le CI installe zig (`mlugg/setup-zig`) dans les jobs Windows `test`, `e2e` et `release`. Sur ton Mac, zig est déjà là.
- **La livraison.** `win.extraResources` le met dans `resources/sandbox/` du paquet Windows, avec les deux copies qui jouent PowerShell.

**Les droits accordés (`agent/windows-sandbox.ts`)**

Au démarrage de l'app sous Windows, en tâche de fond, avant le premier shell ou le premier module serveur, Spaka accorde au SID de Spaka :

- l'**écriture** sur le dossier des projets (`Documents\Spaka`) ;
- l'**écriture** sur le dossier temporaire de l'agent, `%TEMP%\Spaka\agent` ;
- la **lecture** sur le dossier de l'app (l'installation par utilisateur, ou l'Electron du checkout), et dans les données de Spaka, sur `bin` (le lanceur `node`), sur les compétences assemblées et sur `hosts` ;
- les **attributs seuls**, sans parcourir l'arbre, des dossiers au-dessus de ces dossiers qui sont dans le dossier de l'utilisateur (`Documents`, le dossier de l'utilisateur lui-même, `AppData`, `AppData\Local`…).

Pour les projets qui existent déjà, le premier passage parcourt leurs fichiers : environ 1,4 s pour 5 000. Les fichiers créés ensuite héritent des droits. Les dossiers de secrets et de base de données des modules serveur, dans les données de Spaka, sont accordés par site au démarrage de son processus.

**Les modules serveur (Q610)**

Sous Windows, `server-process.ts` lance Electron en Node à travers le lanceur, comme `sandbox-exec` le fait sous macOS. Les arguments `--permission` restent les mêmes.

**Le shell de l'agent**

- **Un nom d'outil de shell par système.** C'est `Bash` sous macOS et `PowerShell` sous Windows : une petite fonction `isShellTool`, utilisée par l'activité, les vérifications de tour, le live, les questions et l'accord des commandes.
- **Le Pi.** Sous Windows, son outil s'appelle `PowerShell`, avec la description de l'outil de Claude. `runShell` lance, à travers le lanceur, `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command <commande>`, avec `TEMP` et `TMP` sur le dossier temporaire de l'agent. `bash-gate.ts` et la carte « commande » disparaissent.
- **Claude.** Sous Windows :
  - `CLAUDE_CODE_USE_POWERSHELL_TOOL=1` ;
  - `PowerShell` à la place de `Bash` dans ses outils ;
  - le dossier des deux copies qui jouent PowerShell en tête de son PATH ;
  - `TEMP` sur le dossier temporaire de l'agent, que `additionalDirectories` reprend.

  `confinement.ts` met `win32` dans `SANDBOX_HOLDS` : `acceptEdits`, et le hook PermissionRequest accorde les commandes de l'outil PowerShell. Le réglage `sandbox` du binaire reste `enabled: false` sous Windows, puisqu'il n'y existe pas.
- **Les instructions (Q611).** Sous Windows, elles parlent de PowerShell, et disent de télécharger avec `node -e "…fetch…"`.

## Tranches

**1. Le lanceur.** `sandbox.c`, `build-sandbox.mjs`, zig sur le CI, `extraResources`. Le test `windows-sandbox.test.ts`, sous Windows seulement, lance PowerShell et Electron en Node confinés. Il attend ceci :
- l'écriture dans un dossier accordé : réussie ;
- l'écriture hors de ce dossier : refusée ;
- la lecture d'un fichier du dossier de l'utilisateur : refusée ;
- la liste de ce dossier : refusée ;
- une valeur de HKCU : refusée si RESTRICTED part ;
- le `fetch` https de Node : réussi ;
- l'IPC : réussi ;
- une commande imbriquée : réussie.

Les tests unitaires du lanceur sur macOS se limitent à la ligne de commande qu'on lui donne.

**2. Les droits et les modules serveur.** `windows-sandbox.ts`, appelé au démarrage. `server-process.ts` passe par le lanceur sous Windows. Le test de `server-process` sous Windows vérifie qu'un module ne lit pas le dossier de l'utilisateur, même par un chemin que `--permission` laisserait passer. Ce chemin, c'est le lien symbolique du spike des paquets : à essayer sous Windows, où créer un lien demande le mode développeur.

**3. Le Pi.** L'outil PowerShell, `runShell` à travers le lanceur, sans porte, et le nom d'outil par système. L'e2e `agent-pi-replay` passe aussi sous Windows : sous Windows, l'enregistrement rejoue son `rm -f …` en `Remove-Item -Force …` sous le nom d'outil `PowerShell`, puisque ce `-f` serait ambigu pour PowerShell.

**4. Claude.** Ses outils, son environnement, `SANDBOX_HOLDS` et l'accord des commandes PowerShell. Un test sous Windows reprend `probe-claude.mjs` du spike : le vrai binaire, face à une fausse API, lance une commande qui essaie d'écrire et de lire hors du projet, et le test lit les refus dans le résultat de l'outil.

**5. Git for Windows.** On retire :
- `git-bash.ts` et son test ;
- l'écran `GitForWindows.tsx` et ses canaux IPC ;
- le chemin de Git Bash donné aux agents ;
- l'e2e `git-for-windows.e2e.ts`.

Le premier lancement sous Windows ne montre plus cet écran : rien de nouveau n'est dessiné, donc pas de propositions visuelles, sauf si tu en veux une pour ce qui suit.

**6. La vérification et la documentation.** Une PR dont la case est cochée fait tourner, sur le CI Windows, les tests unitaires (les tranches 1, 2 et 4), le paquet (le lanceur est bien dans `resources/sandbox/`) et les e2e, dont le Pi rejoué. On met ensuite à jour :
- les statuts des ADR 0007 et 0019 ;
- « Not verified yet » ;
- la section « Distributing the app », pour ce que dit la beta ;
- les notes de version ;
- la ligne de ce plan dans `docs/plans/README.md`.

Ton essai sur un vrai PC reste à faire quand tu en auras un.

## Ce qui n'est pas couvert

- Le réseau n'est pas filtré : un restricted token ne se prête pas au pare-feu sans un utilisateur dédié.
- Ce que Users ou Everyone peut lire reste lisible : les autres disques, les dossiers à la racine de `C:\` qui le permettent.
- L'agent d'un site peut lire les autres projets (Q609).
- Linux reste sans confinement.
