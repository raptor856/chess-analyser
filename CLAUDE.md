# Ultimate Chess Analyzer

- Stack : Next.js (App Router, export statique), TypeScript, Tailwind CSS v4, shadcn/ui, lucide-react, chess.js, chessground, Stockfish WASM, recharts, zod, TanStack Query, Dexie (IndexedDB), vitest, Playwright.
- Commandes : `npm run dev`, `npm run test`, `npm run build` (→ `out/`), `npm run test:e2e`.
- Contraintes GitHub Pages : `basePath` = `NEXT_PUBLIC_BASE_PATH`, pas de routes API Next.js, assets `public/` préfixés par le basePath, Stockfish mono-thread (pas de COOP/COEP).
- Règles : aucune donnée fictive ; tester avant de dire que c'est fini ; ne pas prétendre imiter les algorithmes propriétaires de Chess.com.
