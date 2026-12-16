"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Upload, Users, Search, BarChart3, Star, History, AlertTriangle, FileText } from "lucide-react";
import { normalizeGames } from "@/lib/db/normalize";
import { db, type StoredGame } from "@/lib/db";
import { computePlayerStats, type AnalyzedGameRecord } from "@/lib/stats/analyzeStats";
import AppShell from "@/components/AppShell";

interface HistoryRow { id?: number; label: string; createdAt: number; params: { depth?: number; multiPV?: number } }

export default function DashboardPage() {
  const [games, setGames] = useState<StoredGame[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [favorites, setFavorites] = useState<number[]>([]);
  const [player, setPlayer] = useState("");

  useEffect(() => {
    db.games.toArray().then(normalizeGames).then(setGames).catch(() => setGames([]));
    db.analyses.orderBy("createdAt").reverse().limit(20).toArray().then((r) => setHistory(r as unknown as HistoryRow[])).catch(() => setHistory([]));
    db.favorites.toArray().then((f) => setFavorites(f.map((x) => x.gameId))).catch(() => setFavorites([]));
  }, []);

  const analyzed = games.filter((g) => g.analysis);
  const players = useMemo(() => {
    const set = new Set<string>();
    for (const g of games) { if (g.white) set.add(g.white); if (g.black) set.add(g.black); }
    return [...set].sort();
  }, [games]);
  useEffect(() => { if (!player && players.length > 0) setPlayer(players[0]); }, [players, player]);

  const records: AnalyzedGameRecord[] = analyzed.map((g) => ({
    id: g.id, pgn: g.pgn, white: g.white, black: g.black, result: g.result, date: g.date, analysis: g.analysis!,
  }));
  const stats = player ? computePlayerStats(records, player) : null;

  // Erreurs récurrentes : catégories les plus fréquentes chez le joueur
  const recurring = stats ? [
    { name: "Imprécision", n: stats.categories.inaccuracy },
    { name: "Erreur", n: stats.categories.mistake },
    { name: "Grosse erreur", n: stats.categories.blunder },
  ] : [];

  const quickLinks = [
    { href: "/import/", label: "Importer un PGN", icon: Upload },
    { href: "/players/", label: "Rechercher un joueur", icon: Users },
    { href: "/analysis/", label: "Analyser une partie", icon: Search },
    { href: "/stats/", label: "Statistiques", icon: BarChart3 },
    { href: "/report/", label: "Rapport", icon: FileText },
  ];

  return (
    <AppShell>
      <main className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-6">
        <div>
          <h1 className="text-2xl font-bold">Tableau de bord</h1>
          <p className="text-sm text-[var(--fg2)]">Vue d&apos;ensemble de vos parties, analyses et favoris.</p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Parties en base" value={games.length} />
          <Stat label="Parties analysées" value={analyzed.length} />
          <Stat label="Favorites" value={favorites.length} />
          <Stat label="Analyses enregistrées" value={history.length} />
        </div>

        <div className="flex flex-wrap gap-2">
          {quickLinks.map((q) => {
            const Icon = q.icon;
            return (
              <Link key={q.href} href={q.href} className="inline-flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-sm hover:bg-[var(--panel-hover)]">
                <Icon size={15} /> {q.label}
              </Link>
            );
          })}
        </div>

        {games.length === 0 && (
          <div className="flex flex-col items-start gap-2 rounded-lg border border-dashed border-[var(--border)] p-5 text-sm text-[var(--fg2)]">
            <AlertTriangle size={18} />
            <p>Aucune partie pour l&apos;instant. Importez un PGN ou recherchez un joueur Chess.com / Lichess pour commencer.</p>
          </div>
        )}

        {games.length > 0 && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3">
              <h2 className="mb-2 text-sm font-semibold">Analysé par joueur</h2>
              <select aria-label="Joueur" value={player} onChange={(e) => setPlayer(e.target.value)} className="mb-3 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm">
                {players.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
              {stats ? (
                <>
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <Stat label="Victoires" value={stats.wins} small />
                    <Stat label="Nulles" value={stats.draws} small />
                    <Stat label="Défaites" value={stats.losses} small />
                    <Stat label="Précision moy." value={stats.avgAccuracy !== null ? `${stats.avgAccuracy.toFixed(1)} %` : "—"} small />
                    <Stat label="Coups brillants" value={stats.categories.brilliant} small />
                    <Stat label="Meilleurs coups" value={stats.categories.best} small />
                  </div>
                  <div className="mt-3 h-36">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={recurring}>
                        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                        <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                        <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                        <Bar dataKey="n" fill="var(--imprecision)" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="mt-1 text-[10px] text-[var(--fg2)]">Erreurs récurrentes : répartition des imprécisions/erreurs/grosses erreurs sur les parties analysées.</p>
                </>
              ) : <p className="text-xs text-[var(--fg2)]">Aucune partie analysée pour ce joueur.</p>}
            </div>

            <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3">
              <h2 className="mb-2 flex items-center gap-1 text-sm font-semibold"><Star size={14} /> Favorites & dernières parties</h2>
              <div className="flex flex-col gap-1 text-sm">
                {analyzed.slice(0, 6).map((g) => (
                  <div key={g.id} className="flex items-center justify-between border-b border-[var(--border)] pb-1">
                    <span>{g.white ?? "?"} vs {g.black ?? "?"} · {g.result ?? "*"}</span>
                    <Link href="/analysis/" className="text-xs text-[var(--accent)] hover:underline">Ouvrir</Link>
                  </div>
                ))}
                {analyzed.length === 0 && <p className="text-xs text-[var(--fg2)]">Aucune partie analysée enregistrée.</p>}
              </div>
              {favorites.length > 0 && (
                <p className="mt-2 text-xs text-[var(--fg2)]">{favorites.length} partie(s) marquée(s) favorite(s) (étoile dans l&apos;analyse).</p>
              )}
            </div>
          </div>
        )}

        {history.length > 0 && (
          <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3">
            <h2 className="mb-2 flex items-center gap-1 text-sm font-semibold"><History size={14} /> Historique des analyses</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="text-left text-[var(--fg2)]"><th className="p-1">Date</th><th className="p-1">Partie</th><th className="p-1">Profondeur</th><th className="p-1">MultiPV</th></tr></thead>
                <tbody>
                  {history.map((h) => (
                    <tr key={h.id} className="border-t border-[var(--border)]">
                      <td className="p-1">{new Date(h.createdAt).toLocaleString("fr-FR")}</td>
                      <td className="p-1">{h.label}</td>
                      <td className="p-1">{h.params.depth ?? "—"}</td>
                      <td className="p-1">{h.params.multiPV ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </AppShell>
  );
}

function Stat({ label, value, small }: { label: string; value: string | number; small?: boolean }) {
  return (
    <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3">
      <div className="text-xs text-[var(--fg2)]">{label}</div>
      <div className={`mono font-semibold tabular ${small ? "text-base" : "text-xl"}`}>{value}</div>
    </div>
  );
}
