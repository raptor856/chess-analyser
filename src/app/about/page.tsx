export default function AboutPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-6 py-10">
      <h1 className="text-2xl font-bold">À propos</h1>
      <p>Ultimate Chess Analyzer utilise Stockfish (Stockfish.js 19.0.2, distribution WebAssembly de Stockfish), publié sous licence GNU General Public License v3.</p>
      <p>Le texte complet de la licence est fourni dans <code>public/stockfish/Copying.txt</code> et dans le dépôt du projet.</p>
      <p>Les API publiques Chess.com et Lichess sont utilisées telles quelles, sans contournement.</p>
    </main>
  );
}
