# Architecture — Ultimate Chess Analyzer

Site 100 % statique (Next.js App Router, `output: 'export'`), déployé sur GitHub Pages.
Aucun code serveur : toute la logique tourne dans le navigateur.

## Dossiers

- `src/app/` — pages (App Router). Chemins via `next/link`, assets de `public/` préfixés par `NEXT_PUBLIC_BASE_PATH`.
- `src/components/` — composants React réutilisables (échiquier, panneaux, graphiques…). `src/components/ui/` = primitives shadcn/ui.
- `src/lib/chess/` — règles, FEN/SAN, notations (chess.js).
- `src/lib/engine/` — Stockfish WebAssembly dans un Web Worker, protocole UCI, normalisation des scores, cache.
- `src/lib/analysis/` — classification des coups, précision, explications, motifs.
- `src/lib/import/` — PGN/FEN, API Chess.com et Lichess.
- `src/lib/stats/` — statistiques et ouvertures.
- `src/lib/db/` — stockage IndexedDB (Dexie).
- `docs/` — documentation (seuils de classification, précision…).
- `tests/` — tests vitest (+ Playwright e2e).

## Flux des données

Import (PGN / Chess.com / Lichess) → validation → IndexedDB (`games`)
→ page d'analyse → moteur (Web Worker Stockfish) position par position
→ classification + explications → affichage (échiquier, liste des coups, graphique)
→ statistiques calculées depuis les parties analysées stockées en IndexedDB.
