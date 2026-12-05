# Des checks e2e beaucoup plus rapides et sûrs sur macOS et Windows (#126)

## État (2026-12-05) : en cours, une seule PR

| Partie | Fait | Commits |
|---|---|---|
| 1. Un échec ne cache plus les autres : sur une PR, ni `--bail`, ni annulation, ni matrice arrêtée ; main garde l'arrêt rapide (Q751) | ✅ | `ci.yml` |
| 2. Les temps de chaque système (`durations.json` par macOS et Windows), trois shards sur macOS, les rapports de Vitest gardés à nouveau (Q752) | ✅ | `ci.yml`, `e2e/sequencer.ts`, `scripts/e2e-durations.ts`, `e2e/durations.json` |
| 2b. Les checks e2e sur Linux pour chaque PR, en huit shards, sous xvfb ; macOS et Windows sur main et avec la case cochée (Q753) | ⏳ premier essai | `ci.yml` |
| 3. Les checks instables trouvés et corrigés, leurs `FLAKY_ON_*` retirés : `content` ×2, `plugin-email`, `server-modules`, `media`, `plan` | ⏳ | |
| 4. Les checks les plus lents raccourcis, sans rien vérifier de moins : `gallery` (les palettes), `templates-again` (pocket), `agent-pi-replay`, `kindly-reply`, `template-test`, `start` | ⏳ | |
| 4b. Les sites que plusieurs fichiers construisent préparés une fois par run, puis copiés dans l'app de chaque fichier | ⏳ | |
| 5. Mesuré sur la CI avant et après ; `durations.json` refait depuis les rapports | ⏳ | |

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
   - `durations.json` devient `{ seconds: { macos, windows } }`. Un Linux prend les temps de macOS.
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
