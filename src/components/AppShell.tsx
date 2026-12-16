import Link from "next/link";
import ThemeToggle from "./ThemeToggle";

const NAV = [
  { href: "/", label: "Accueil" },
  { href: "/import/", label: "Importer" },
  { href: "/players/", label: "Joueurs" },
  { href: "/stats/", label: "Statistiques" },
  { href: "/openings/", label: "Ouvertures" },
  { href: "/position/", label: "Position" },
  { href: "/settings/", label: "Paramètres" },
  { href: "/analysis/", label: "Analyse" },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--bg2)] px-4 py-2">
        <div className="flex items-center gap-4">
          <Link href="/" className="font-semibold">Ultimate Chess Analyzer</Link>
          <nav className="flex gap-1">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded px-2 py-1 text-sm text-[var(--fg2)] hover:bg-[var(--panel-hover)] hover:text-[var(--fg)]">
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
        <ThemeToggle />
      </header>
      {children}
    </div>
  );
}
