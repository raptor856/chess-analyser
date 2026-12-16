"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Home, Upload, Users, BarChart3, BookOpen, Crosshair, Settings, Search, Menu, X, Info,
} from "lucide-react";
import ThemeToggle from "./ThemeToggle";
import { Dumbbell } from "lucide-react";

const NAV = [
  { href: "/", label: "Accueil", icon: Home },
  { href: "/dashboard/", label: "Tableau de bord", icon: BarChart3 },
  { href: "/import/", label: "Importer", icon: Upload },
  { href: "/players/", label: "Recherche joueur", icon: Users },
  { href: "/analysis/", label: "Analyse", icon: Search },
  { href: "/stats/", label: "Statistiques", icon: BarChart3 },
  { href: "/openings/", label: "Ouvertures", icon: BookOpen },
  { href: "/position/", label: "Position", icon: Crosshair },
  { href: "/training/", label: "Entraînement", icon: Dumbbell },
  { href: "/report/", label: "Rapport", icon: BarChart3 },
  { href: "/settings/", label: "Paramètres", icon: Settings },
  { href: "/about/", label: "À propos", icon: Info },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href.replace(/\/$/, "")));

  return (
      <div className="min-h-screen">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border)] bg-[var(--bg2)] px-3 py-2 md:px-4">
          <div className="flex items-center gap-3">
            <button type="button" aria-label="Menu" onClick={() => setMobileOpen((o) => !o)} className="rounded p-1.5 text-[var(--fg2)] hover:bg-[var(--panel-hover)] md:hidden">
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <Link href="/" className="font-semibold tracking-tight"><span className="text-[var(--accent)]">Ultimate</span> Chess Analyzer</Link>
          </div>
          <ThemeToggle />
        </header>
        <div className="flex">
          <aside className={`fixed inset-y-0 left-0 z-40 w-56 shrink-0 border-r border-[var(--border)] bg-[var(--bg2)] pt-14 transition-transform md:sticky md:top-[49px] md:z-auto md:h-[calc(100vh-49px)] md:translate-x-0 md:pt-2 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
            <nav className="flex flex-col gap-0.5 p-2">
              {NAV.map((n) => {
                const Icon = n.icon;
                const active = isActive(n.href);
                return (
                  <Link key={n.href} href={n.href} onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors ${active ? "bg-[var(--panel)] font-medium text-[var(--fg)]" : "text-[var(--fg2)] hover:bg-[var(--panel-hover)] hover:text-[var(--fg)]"}`}>
                    <Icon size={16} /> {n.label}
                  </Link>
                );
              })}
            </nav>
          </aside>
          {mobileOpen && <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setMobileOpen(false)} />}
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      </div>
  );
}
