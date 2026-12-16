# Rapport — ce qu'il reste à ajouter ou améliorer

## Fait récemment
- Notation recalculée en perte de probabilité de victoire (seuils type Chess.com : imprécision 8–14 %, erreur 14–22 %, grosse erreur > 22 %) → beaucoup moins de « grosse erreur » sur coups mineurs.
- Elo estimé par joueur (partie, stats, rapport) à partir de la précision.
- Analyse parallèle (pool de workers), profondeur par défaut 25, plafond ~40 s/partie, bouton « +1 profondeur ».
- Bouton « Analyser » direct depuis Chess.com/Lichess (import + analyse auto).
- Correction des analyses anciennes (IndexedDB), suppression des parties importées, page /report, variantes qui se jouent.

## Limites actuelles honnêtes
1. **Stockfish lite mono-thread par worker** : 40 de profondeur sur une partie reste long ; le budget 40 s plafonne le temps par position, donc à 25 profondeur effective plus basse sur les parties longues. Solution : build complet de Stockfish (94 Mo) si l'hébergement le permet, ou backend.
2. **Précision/Elo estimés** : formules ouvertes/indicatives, pas les algorithmes propriétaires de Chess.com. L'Elo estimé est une table grossière.
3. **Motifs tactiques heuristiques** : certains (surcharge, déviation, attraction) restent approximatifs et volontairement prudents.
4. **Pas de multithread WASM** : GitHub Pages n'envoie pas COOP/COEP ; seuls des workers parallèles sont utilisés.
5. **Imports Chess.com** : l'API publique peut renvoyer un challenge Cloudflare selon navigateur/réseau (non contourné, conformément aux règles).
6. **Stockage local uniquement** : IndexedDB/localStorage, pas de base partagée ni de compte utilisateur (pas de synchro multi-appareils).
7. **Analyse en lot** : séquentielle partie par partie (pas de parallélisme entre parties).
8. **Couverture e2e** : pas de test Playwright des pages d'import en ligne (API externes non mockées en e2e) ni du jeu contre le moteur.

## Idées d'amélioration
- Stockfish WASM full single-thread ou backend dédié pour la profondeur 40 réelle.
- Détection d'ouvertures par arbre (pas seulement préfixe de ligne ECO) et base plus riche.
- Exercices générés à partir des erreurs récurrentes détectées dans les stats.
- Export PDF natif (actuellement impression navigateur), export PGN enrichi (flèches/commentaires).
- Cache partagé des analyses et reprise d'analyse interrompue.
