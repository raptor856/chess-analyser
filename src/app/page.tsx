import Link from "next/link";
import AppShell from "@/components/AppShell";

const LINKS = [
  { href: "/import/", title: "Importer", desc: "Coller ou charger un PGN, plusieurs parties à la fois." },
  { href: "/players/", title: "Rechercher un joueur", desc: "Parties publiques Chess.com et Lichess." },
  { href: "/analysis/", title: "Analyser une partie", desc: "Stockfish, classification des coups, explications." },
  { href: "/position/", title: "Analyser une position", desc: "FEN libre, variantes, jouer contre le moteur." },
  { href: "/stats/", title: "Statistiques", desc: "Précision, résultats, catégories de coups." },
  { href: "/openings/", title: "Ouvertures", desc: "Detection ECO, bibliothèque, hors théorie." },
  { href: "/settings/", title: "Paramètres", desc: "Profondeur, MultiPV, notation, thème." },
];

export default function Home() {
  return (
    <AppShell>
      <main className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-12">
        <div>
          <h1 className="text-3xl font-bold">Ultimate Chess Analyzer</h1>
          <p className="mt-1 text-[var(--fg2)]">Analyse de parties d&apos;échecs avec Stockfish, 100 % dans le navigateur.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-lg border border-[var(--border)] bg-[var(--panel)] p-4 hover:bg-[var(--panel-hover)]">
              <div className="font-semibold">{l.title}</div>
              <div className="text-sm text-[var(--fg2)]">{l.desc}</div>
            </Link>
          ))}
        </div>
      </main>
    </AppShell>
  );
}
