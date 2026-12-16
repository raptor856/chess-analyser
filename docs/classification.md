# Classification des coups et précision

Les évaluations proviennent uniquement de Stockfish, normalisées du point de vue des Blancs puis
ramenées du point de vue du joueur qui a joué. Les pertes sont calculées en centipawns :

`perte = max(0, eval_avant_meilleur_coup (POV joueur) - eval_après_coup_joué (POV joueur))`

Les mats sont convertis en centipawns fictifs `±(10000 - n)` uniquement pour ordonner les pertes.
Les seuils sont définis dans `src/lib/analysis/thresholds.ts`.

| Catégorie | Critère |
|---|---|
| Coup forcé | un seul coup légal dans la position |
| Théorie | coup présent dans la base ECO (lichess-org/chess-openings) et perte ≤ 80 cp |
| Coup brillant | perte ≤ 20 cp, sacrifice réel ≥ 150 cp (SEE après le coup pour l'adversaire), évaluation du joueur ≥ +50 cp |
| Coup unique | coup joué = meilleur coup (perte 0), écart ≥ 100 cp avec le 2e meilleur coup MultiPV, éval ≥ -50 cp |
| Meilleur coup | coup joué = 1er coup de la PV du moteur ou perte = 0 |
| Excellent coup | perte ≤ 15 cp |
| Très bon coup | perte ≤ 40 cp |
| Bon coup | perte ≤ 80 cp |
| Imprécision | perte ≤ 150 cp |
| Erreur | perte ≤ 300 cp |
| Grosse erreur | perte > 300 cp |

## Précision

Formule propre au projet, inspirée des métriques ouvertes basées sur la probabilité de victoire (elle ne prétend pas reproduire celle de Chess.com) :

- probabilité de victoire à partir d'une évaluation en centipawns (POV du joueur au trait) :
  `winP(cp) = 1 / (1 + exp(-0.00368208 * cp))` puis `win% = 100 * winP`
- par coup : `accuracy = 103.1668100711649 * exp(-0.043544153754487161 * drop) - 3.166924740191411`
  avec `drop = max(0, win%_avant(cp après meilleur coup) - win%_après(cp du coup joué))`, bornée à [0, 100]
- par joueur : moyenne arithmétique des accuracies de ses coups.

Les pertes de mat sont converties en ±1500 cp (dégressif avec la distance) pour le calcul.
