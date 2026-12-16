import AppShell from "@/components/AppShell";

export default function AboutPage() {
  return (
    <AppShell>
      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-6 py-10">
        <h1 className="text-2xl font-bold">À propos</h1>
        <p className="text-sm">Ultimate Chess Analyzer est une application d&apos;analyse d&apos;échecs exécutée entièrement dans votre navigateur (site statique, aucune donnée envoyée à un serveur du projet).</p>
        <h2 className="mt-2 text-lg font-semibold">Moteur</h2>
        <p className="text-sm">Stockfish.js 19.0.2 (distribution WebAssembly lite mono-thread de Stockfish 19), © Chess.com, LLC et contributeurs Stockfish — GNU General Public License v3. Le texte de la licence est fourni dans <code>public/stockfish/Copying.txt</code> et dans le dépôt du projet.</p>
        <h2 className="mt-2 text-lg font-semibold">Échiquier</h2>
        <p className="text-sm">Chessground (Lichess) — GNU GPL v3. Pièces cburnett (Lichess) — licence libre du projet Lichess.</p>
        <h2 className="mt-2 text-lg font-semibold">Données et API</h2>
        <p className="text-sm">Les parties publiques Chess.com et Lichess sont récupérées via leurs API publiques officielles, sans connexion, sans mot de passe ni contournement. La base d&apos;ouvertures ECO provient de lichess-org/chess-openings (licence CC0).</p>
        <h2 className="mt-2 text-lg font-semibold">Stockage</h2>
        <p className="text-sm">Vos parties, analyses et réglages sont stockés localement dans votre navigateur (IndexedDB / localStorage).</p>
      </main>
    </AppShell>
  );
}
