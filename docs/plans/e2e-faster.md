# Des checks e2e beaucoup plus rapides et sûrs sur macOS et Windows (#126)

## État (2026-12-05) : fait, une seule PR (#131)

| Partie | Fait | Commits |
|---|---|---|
| 1. Un échec ne cache plus les autres : sur une PR, ni `--bail`, ni annulation, ni matrice arrêtée ; main garde l'arrêt rapide (Q751) | ✅ | `96575a2` |
| 2. Les temps de chaque système (`durations.json` par macOS, Windows et Linux), trois shards sur macOS, les rapports de Vitest gardés à nouveau (Q752) | ✅ | `96575a2` |
| 2b. Les checks e2e sur Linux pour chaque PR, en huit shards, sous xvfb ; macOS et Windows sur main et avec la case cochée (Q753). Sur Linux : WebGL en logiciel en mode arrière-plan, la fenêtre des checks montrée (sa capture par CDP attend sinon pour rien), `agent-pi-replay` sauté (pas de shell pour l'agent), et `scripts/linux-e2e.sh` pour les lancer dans un conteneur | ✅ tous verts (run 47493175939) | `a76bcff`, `9e8aa42`, `0e73f5e`, `60d907d`, `138b49b`, `6d0c08e`, `e09277d`, `f310c9e` |
| 3. Les checks instables trouvés et corrigés, leurs `FLAKY_ON_*` retirés : `content` ×2, `server-modules`, `plugin-email`, `media`, `plan` ; et les deux checks de l'export que #122 et #125 avaient laissés en arrière (Q744, Q745) | ✅ | `6e2a546`, `75ad0f6`, `21b0513`, `dda6828`, `8a00480`, `87b4859` |
| 4. Les checks les plus lents raccourcis, sans rien vérifier de moins : `gallery` (six fenêtres à la fois), `templates-again` (deux frames par pas), `agent-pi-replay` (réponses dix fois plus rapides), les images de la preview par `capturePage`, `kindly-reply`, `github-pages` | ✅ | `89b067c`, `ad5c6be`, `37561c4`, `73041f2`, `890373b`, `aa25229` |
| 4b. Ce qui se répète préparé une fois par run : le pnpm de Spaka, son store et son cache partagés par les apps d'un run. La conversation de la boulangerie ne prend que 0,5 s : elle n'est pas partagée | ✅ | `ea928fc` |
| 5. Mesuré sur la CI avant et après ; `durations.json` refait depuis les rapports du run [47494196788](https://github.com/get-spaka/spaka/actions/runs/47494196788) | ✅ | `durations.json` |

## Mesuré

Le run de main [47485165408](https://github.com/get-spaka/spaka/actions/runs/47485165408) avant, celui de la PR [47494196788](https://github.com/get-spaka/spaka/actions/runs/47494196788) après, tous deux verts :

| | Avant | Après |
|---|---|---|
| Temps de tous les checks, macOS | 924 s | 435 s |
| Temps de tous les checks, Windows | 801 s | 464 s |
| Temps de tous les checks, Linux | | 329 s |
| Shard macOS le plus long (job entier) | 392 s, sur deux | 243 s, sur trois |
| Shard Windows le plus long (job entier) | 249 s | 262 s |
| Shard Linux le plus long (job entier) | | 93 s, sur huit |
| `gallery` sur macOS | 112,5 s | 49,3 s |
| `templates-again` sur Windows | 85,9 s | 30,4 s |
| `start` sur Windows | 71,5 s | 29,1 s |

Une PR attend maintenant son verdict de Linux en environ 1,5 minute de checks par shard ; macOS et Windows ne tournent que sur main et avec la case cochée.

Restent lents, pour une raison qu'un check ne règle pas :

- `templates-download` : zipper les 534 Mo des modèles au niveau 9 prend 13 des 17 s, presque tout sur des médias déjà compressés. Les ranger sans compression changerait ce qui est publié : c'est une décision de produit.
- `template-test` (Rollcall) : 7 de ses 12 s sont le démarrage de `wrangler dev`, que le check teste.
- `kindly-reply` sur le site exporté : 7 à 12 s pour l'export vers Node, que le check teste.

## Contexte

Matt trouve les checks e2e de la CI trop longs ([#126](https://github.com/get-spaka/spaka/issues/126)), et chaque échec coûte un run entier. Mesuré sur le run de main [47485165408](https://github.com/get-spaka/spaka/actions/runs/47485165408) du 2026-12-05 :

- **macOS donne le rythme.**
  - Le shard 1/2 a tenu 551 des 923 s de checks de macOS, parce que les shards étaient répartis sur un seul jeu de temps, commun aux deux systèmes : 297 s de checks, en plus d'environ 1,5 min de préparation et parfois 4 min d'attente d'un runner.
  - Windows tient 780 s de checks en quatre shards, d'environ 90 à 140 s chacun.
- **Quelques tests font l'essentiel du temps.** En millisecondes, sur macOS et Windows :

  | Test | macOS | Windows |
  |---|---|---|
  | `gallery`, les palettes | 93 944 | 60 774 |
  | `templates-again`, pocket | 33 193 | 81 060 |
  | `agent-pi-replay` | 29 777 | 34 032 |
  | `kindly-reply`, deux tests | 22 113 et 18 925 | |
  | `template-test`, Rollcall | 21 724 | |

- **Le premier échec arrête tout le run** (`--bail 1`, puis `gh run cancel`). Réparer main (#110) a donc demandé six runs pour trouver six échecs sans rapport entre eux.
- **Six checks instables** étaient sautés sur la CI ou cassaient des runs au hasard. Ils sont listés dans #126.
- **Les rapports JSON de Vitest n'étaient plus gardés.** `e2e/.runs` est un dossier caché, qu'`upload-artifact` laisse de côté depuis sa version 4.4. `durations.json` ne pouvait donc plus être refait depuis la CI.

## Ce qui change

1. **Q751 : un échec ne cache plus les autres.**
   - Sur main, le premier échec arrête toujours le run.
   - Partout ailleurs, chaque job et chaque check va jusqu'au bout : `fail-fast` dépend de main, `--bail 1` n'est passé que sur main, et l'étape « Stop the whole run on a failure » ne tourne que sur main.
2. **Q752 : les temps de chaque système.**
   - `durations.json` devient `{ seconds: { macos, windows, linux } }`. Un système sans ses temps prend ceux de macOS.
   - Le sequencer lit ceux de son système, et `scripts/e2e-durations.ts` lit un dossier de rapports téléchargés avec `gh run download` : il range chaque rapport sous son système, d'après le nom de l'artefact.
   - macOS passe à trois shards. Avec le job des tests unitaires, cela fait quatre des cinq runners macOS de l'organisation.
   - Simulé sur les temps de main : le shard macOS le plus long passe de 551 à 309 s de travail, soit environ 155 s à deux fichiers à la fois au lieu de 297.
3. **Les checks instables.** Chacun a sa cause nommée et corrigée, dans l'app quand l'app avait tort, dans le check sinon. Aucune attente fixe n'est ajoutée, et chaque `skipIf` est retiré.
4. **Les checks lents.** On regarde où va leur temps, puis on met en parallèle ce qui est indépendant, on retire les attentes plus longues que nécessaire, et on prépare une seule fois ce qui se répète. Les assertions restent les mêmes.

## Vérifier

- Les tests du sequencer (`e2e/sequencer.e2e.ts`), dont celui des temps par système.
- Chaque check instable passe dix fois de suite en local sous `CI=1`.
- Chaque check raccourci est mesuré avant et après.
- La PR tourne avec la case cochée, et ses temps par shard sont comparés à ceux du run de main ci-dessus.
