# Classification des coups et précision

Les évaluations proviennent uniquement de Stockfish, normalisées du point de vue des Blancs puis
ramenées du point de vue du joueur qui a joué. Les pertes sont calculées en centipawns :

`perte = max(0, eval_avant_meilleur_coup (POV joueur) - eval_après_coup_joué (POV joueur))`

Les mats sont convertis en centipawns fictifs `±(10000 - n)` uniquement pour ordonner les pertes.
Les seuils sont définis dans `src/lib/analysis/thresholds.ts`.

| Catégorie | Critère |
|---|---|
| Coup forcé | un seul coup légal dans la position |
| Théorie | coup présent dans le livre d'ouvertures intégré et perte ≤ 100 cp |
| Coup brillant | perte ≤ 20 cp, sacrifice réel ≥ 150 cp (SEE après le coup pour l'adversaire), évaluation du joueur ≥ +50 cp |
| Coup unique | coup joué = meilleur coup (perte 0), écart ≥ 100 cp avec le 2e meilleur coup MultiPV, éval ≥ -50 cp |
| Meilleur coup | coup joué = 1er coup de la PV du moteur ou perte = 0 |
| Excellent coup | perte ≤ 25 cp |
| Très bon coup | perte ≤ 50 cp |
| Bon coup | perte ≤ 100 cp |
| Imprécision | perte ≤ 200 cp |
| Erreur | perte ≤ 400 cp |
| Grosse erreur | perte > 400 cp |

## Précision

Formule propre au projet (elle ne prétend pas reproduire celle de Chess.com) :

- par coup : `accuracy = 100 * exp(-perte / 200)`
- par joueur : moyenne arithmétique des accuracies de ses coups.
