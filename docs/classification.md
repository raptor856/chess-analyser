# Classification des coups, précision et Elo estimé

Les évaluations proviennent uniquement de Stockfish (POV Blancs, ramenées au joueur au trait).

## Perte en probabilité de victoire

Chaque évaluation (cp, POV joueur au trait) est convertie en probabilité de victoire :

`win%(cp) = 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)`

Les mats sont convertis en ±1500 cp (dégressif avec la distance). La perte d'un coup est la chute
en points de pourcentage : `winDrop = max(0, win%(avant, meilleur coup) - win%(après, coup joué))`.
Cette approche évite de surclasser en « grosse erreur » des petits écarts en cp quand la position
est déjà décidée (comme le font les interfaces d'analyse modernes).

## Seuils (`src/lib/analysis/thresholds.ts`)

| Catégorie | Critère |
|---|---|
| Coup forcé | un seul coup légal |
| Théorie | coup dans la base ECO et winDrop ≤ 8 % |
| Coup brillant | sacrifice réel ≥ 150 cp (SEE), winDrop ≤ 2 %, évaluation ≥ +50 cp |
| Coup unique | joué = meilleur coup, écart ≥ 100 cp avec le 2e meilleur coup (MultiPV 2) et éval ≥ 0 |
| Meilleur coup | joué = 1er coup de la PV ou winDrop ≤ 0,2 % |
| Excellent coup | winDrop ≤ 2 % |
| Très bon coup | winDrop ≤ 4,5 % |
| Bon coup | winDrop ≤ 8 % |
| Imprécision | winDrop ≤ 14 % |
| Erreur | winDrop ≤ 22 % |
| Grosse erreur | winDrop > 22 % |

## Précision

- Probabilité de victoire ci-dessus ;
- par coup : `accuracy = clamp(103.1668100711649 * exp(-0.043544153754487161 * winDrop) - 3.166924740191411, 0, 100)`
- par joueur : moyenne arithmétique des accuracies de ses coups.

C'est une formule propre au projet (inspirée des métriques ouvertes), pas une copie de Chess.com.

## Elo estimé

`src/lib/analysis/elo.ts` : table interpolée précision moyenne → Elo indicatif
(50 % ≈ 650, 70 % ≈ 1200, 80 % ≈ 1550, 85 % ≈ 1800, 90 % ≈ 2100, 100 % ≈ 2900).
Estimation grossière, dépendante de la qualité/du nombre de coups analysés et de la profondeur —
elle ne remplace pas le classement réel du joueur.

## Modes d'analyse

L'analyse complète d'une partie à profondeur 25 utilise un pool de workers Stockfish (parallèle) et,
sans limite de temps explicite, un budget `movetime` par position pour viser ≈ 40 s au total
(`budgetMovetime`). Le bouton « +1 profondeur » relance à profondeur+1 en réutilisant le cache.

## Alignement Lichess (sources publiques)

Le modèle suit la formule ouverte de Lichess (lila `AccuracyPercent.scala`, `Advice.scala`, scalachess `eval.scala`) :

- `win%(cp) = 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)` avec cp borné à ±1000 ;
- seuils jugés sur la chute de « winning chances » (win%/100) : imprécision ≥ 0,10, erreur ≥ 0,20, grosse erreur ≥ 0,30 ;
- règles de mat (MateAdvice) : mat perdu / mat encaissé classés selon l'évaluation restante (< -999 cp → imprécision, < -700 → erreur, sinon grosse erreur) ;
- précision par coup : `100` si le coup ne fait pas baisser la win% du joueur, sinon `clamp(103.1668100711649 * exp(-0.04354415386753951 * drop) - 3.166924740191411 + 1, 0, 100)`
- précision de partie : moyenne de la moyenne pondérée par volatilité (écart-type de win% sur fenêtre glissante bornée 0,5–12) et de la moyenne harmonique des accuracies des coups.

## Note sur l'Elo estimé

L'estimation est volontairement atténuée vers 1000 quand moins de 20 coups d'un joueur ont été analysés (échantillon trop petit). Elle reste indicative.
