# Prompts pour coder Ultimate Chess Analyzer (raccourci « Claude AgentRouter »)

## Contexte (déjà fait)

- Dépôt GitHub public : https://github.com/raptor856/chess-analyser (remote `origin`, branche `main`).
- Le site est publié sur https://raptor856.github.io/chess-analyser/ par `.github/workflows/pages.yml` à chaque push sur `main`.
- **Contraintes GitHub Pages** (site 100 % statique) :
  - `next.config` : `output: 'export'`, `basePath` et `assetPrefix` = `process.env.NEXT_PUBLIC_BASE_PATH ?? ''`, `images: { unoptimized: true }`, `trailingSlash: true`.
  - Aucune route API Next.js, aucun code serveur : tout tourne dans le navigateur (Chess.com et Lichess s'appellent directement depuis le client).
  - Chemins vers les fichiers de `public/` (Stockfish .wasm, worker) toujours préfixés par le basePath.
  - Pas d'en-têtes COOP/COEP sur Pages : utiliser la version mono-thread de Stockfish (ou détecter `crossOriginIsolated` et basculer).
  - `npm run build` doit produire le dossier `out/`.

Règle : **un prompt = une étape**. Après chaque étape qui marche : `/clear`, puis prompt suivant.

---

## Prompt 1 — Mise en place + GitHub

```
Lis SPEC.md en entier. C'est le cahier des charges complet du projet. Ne code pas tout d'un coup : on avance étape par étape, je te donnerai chaque étape.

Pour cette étape uniquement :
1. Crée un projet Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui + lucide-react dans le dossier courant.
2. Pas de PostgreSQL/Prisma pour l'instant : stockage local dans le navigateur avec IndexedDB (Dexie). On ajoutera un backend plus tard.
3. Installe : chess.js, chessground (ou @lichess-org/chessground), recharts, zod, @tanstack/react-query, dexie, vitest, @playwright/test.
4. Crée l'arborescence décrite en section 17 : src/app (pages), src/components, src/lib/chess (règles), src/lib/engine (Stockfish), src/lib/analysis (classification + explications), src/lib/import (PGN/FEN, Chess.com, Lichess), src/lib/stats, src/lib/db.
5. Écris ARCHITECTURE.md (court, 1 page max) : rôle de chaque dossier et flux des données.
6. Crée un CLAUDE.md de projet de moins de 30 lignes : stack, commandes (dev, test, build), règles (pas de données fictives, tester avant de dire que c'est fini).
7. Ajoute un .gitignore (node_modules, .next, .env*).
8. Vérifie que `npm run dev` démarre et que `npm run build` passe.
9. Respecte les contraintes GitHub Pages du haut de PROMPTS.md (export statique, basePath).
10. Le dépôt git et le remote existent déjà : commit puis `git push`.

Arrête-toi à la fin et dis-moi ce qui marche.
```

## Prompt 2 — Stockfish

```
Relis SPEC.md section 4 et ARCHITECTURE.md. Étape : moteur Stockfish uniquement.
- Cherche la dernière version stable de Stockfish disponible en WebAssembly (paquet npm officiel "stockfish" ou build officiel). Indique la version choisie.
- Fais tourner le moteur dans un Web Worker, communication UCI.
- Crée src/lib/engine : démarrage, réglages (profondeur, temps, MultiPV, threads, hash), analyse d'une position FEN, annulation, lecture des lignes "info" (depth, seldepth, nodes, nps, time, score cp/mate, pv).
- Normalise toujours le score du point de vue des Blancs (attention au trait et aux mats).
- Cache : même FEN + mêmes paramètres = pas de recalcul.
- Ajoute la licence GPLv3 de Stockfish (fichier COPYING ou mention dans README + page "À propos").
- Tests vitest pour le parsing UCI et la normalisation des scores (cp, mate, changement de camp).
- Petite page /engine-test qui analyse une FEN et affiche les infos en direct, pour vérifier.
Lance les tests et la page, corrige, commit, push.
```

## Prompt 3 — Échiquier

```
Relis SPEC.md section 3. Étape : composant échiquier.
Chessground + chess.js : glisser-déposer, clic-clic, tactile, coups légaux, dernier coup, promotion (choix de pièce), roque, en passant, inversion, coordonnées, flèches multiples colorées, annotations de cases, chargement FEN, plein écran.
Barre d'évaluation verticale reliée au moteur (étape 2), animée légèrement.
Tests vitest pour promotion, roque, en passant, FEN invalide.
Lance, vérifie dans le navigateur, corrige, commit, push.
```

## Prompt 4 — Import PGN / FEN

```
Relis SPEC.md section 10. Étape : import PGN et FEN.
Collage de texte, fichier .pgn, plusieurs parties par fichier. Validation avec zod + chess.js : PGN invalide, coup illégal, métadonnées manquantes, FEN invalide, avec messages d'erreur clairs.
Sauvegarde des parties dans IndexedDB. Export PGN.
Tests vitest avec de vrais PGN (dont un avec promotion et un invalide).
Commit, `git push`.
```

## Prompt 5 — Analyse complète + classification

```
Relis SPEC.md sections 5 et 12 (précision). Étape : analyse de partie et classification des coups.
- Analyse chaque position de la partie (barre de progression réelle, annulable).
- Pour chaque coup : éval avant/après (même point de vue), meilleur coup, PV, perte, profondeur, nœuds, alternatives (MultiPV).
- Classification dans src/lib/analysis avec seuils configurables dans un seul fichier, documentés dans docs/classification.md. Brillant / coup unique / théorie : critères supplémentaires vérifiables (sacrifice réel, seul coup qui ne perd pas, présence dans le livre d'ouvertures), jamais seulement une faible perte.
- Précision par joueur : formule documentée, sans prétendre copier Chess.com.
- Tests vitest sur des positions connues (mat, gaffe évidente, seul coup).
Commit, `git push`.
```

## Prompt 6 — Page d'analyse

```
Relis SPEC.md sections 7, 15 et 21. Étape : page d'analyse.
Échiquier + barre d'éval au centre, liste des coups avec icônes de catégorie à droite, infos moteur, variantes cliquables (arbre séparé de la partie), graphique d'évaluation et précision en bas. Navigation boutons + flèches clavier + lecture auto. Notation française (R D T F C) ou internationale au choix.
Palette de la section 2, thème sombre/clair/système. Responsive mobile.
Test Playwright : importer un PGN, lancer l'analyse, naviguer.
Commit, `git push`.
```

## Prompt 7 — Explications

```
Relis SPEC.md section 6. Étape : explications pédagogiques.
Détecteurs de motifs dans src/lib/analysis/motifs (un fichier par famille : tactique, structure de pions, roi, activité). Chaque détecteur doit prouver le motif sur la position réelle (cases, pièces concernées). Si rien n'est sûr : explication factuelle prudente.
Panneau d'explication avec la structure de la section 6.
Tests vitest : une position par motif (fourchette, clouage, enfilade, pion isolé, doublé, colonne ouverte, etc.).
Commit, `git push`.
```

## Prompt 8 — Chess.com et Lichess

```
Relis SPEC.md sections 8, 9 et 11. Étape : imports en ligne.
Chess.com : API publique PubAPI (profil, stats, archives mensuelles), filtres cadence/résultat/couleur/date, import une ou plusieurs parties, analyse en lot.
Lichess : API officielle (utilisateur, export des parties en PGN/NDJSON en streaming), filtres.
Gestion des erreurs, 404, limitation de débit (429 → attente et nouvelle tentative), import interrompu reprenable. Aucune connexion, aucun mot de passe.
Page profil joueur avec tableau triable et stats réelles uniquement.
Tests vitest avec réponses API enregistrées (fixtures).
Commit, `git push`.
```

## Prompt 9 — Statistiques et ouvertures

```
Relis SPEC.md sections 12 et 13. Étape : tableau de bord statistique et ouvertures.
Stats calculées seulement à partir des parties analysées en base. Graphiques Recharts.
Ouvertures : base ECO (données libres lichess-org/chess-openings, licence CC0), détection, page bibliothèque, premier coup hors théorie.
Tests vitest des calculs.
Commit, `git push`.
```

## Prompt 10 — Mode position + finitions

```
Relis SPEC.md sections 14, 16 et 20. Étape : mode analyse de position libre (éditeur de position, trait, jouer contre le moteur), page d'accueil, paramètres, états de chargement et d'erreur partout.
Lance tous les tests (vitest + Playwright) et `npm run build`. Liste ce qui manque encore par rapport à SPEC.md, honnêtement.
Commit, `git push`.
```

## Ensuite

Section 22 (bonus) : un prompt par fonctionnalité, seulement quand tout le reste marche.

Si DeepSeek bloque ou tourne en rond sur un bug : `/clear`, puis
`Lis ARCHITECTURE.md et le fichier X. Le bug est : ... Corrige seulement ça.`
