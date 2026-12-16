"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from "recharts";
import { normalizeGames } from "@/lib/db/normalize";
import { db, type StoredGame } from "@/lib/db";
import { computePlayerStats, computeOpeningStats, type AnalyzedGameRecord, type PlayerStats } from "@/lib/stats/analyzeStats";
import { CATEGORY_LABELS, type MoveCategory } from "@/lib/analysis/classify";
import { detectOpening } from "@/lib/stats/openings";
import AppShell from "@/components/AppShell";
import { categoryStyle } from "@/components/MoveIcon";
import { estimateElo } from "@/lib/analysis/elo";

export default function StatsPage() {
  const [games, setGames] = useState<StoredGame[]>([]);
  const [player, setPlayer] = useState("");

  useEffect(() => {
    db.games.toArray().then(normalizeGames).then((all) => setGames(all.filter((g) => g.analysis))).catch(() => setGames([]));
  }, []);

  const players = useMemo(() => {
    const set = new Set<string>();
    for (const g of games) { if (g.white) set.add(g.white); if (g.black) set.add(g.black); }
    return [...set].sort();
  }, [games]);

  useEffect(() => { if (!player && players.length > 0) setPlayer(players[0]); }, [players, player]);

  const records: AnalyzedGameRecord[] = useMemo(
    () => games.filter((g) => g.analysis).map((g) => ({
      id: g.id, pgn: g.pgn, white: g.white, black: g.black, result: g.result, date: g.date, analysis: g.analysis!,
    })),
    [games]
  );
  const stats: PlayerStats | null = player ? computePlayerStats(records, player) : null;
  const openingStats = useMemo(() => (player ? computeOpeningStats(records, player) : []), [records, player]);

  // Résultats par cadence (déduit du TimeControl du PGN si présent)
  const byCadence = useMemo(() => {
    const map = new Map<string, { name: string; V: number; N: number; D: number }>();
    const u = player.toLowerCase();
    for (const r of records) {
      if (r.white?.toLowerCase() !== u && r.black?.toLowerCase() !== u) continue;
      const isWhite = r.white?.toLowerCase() === u;
      const res = r.result === "1/2-1/2" ? "N" : isWhite ? (r.result === "1-0" ? "V" : "D") : (r.result === "0-1" ? "V" : "D");
      const tc = /\[TimeControl "([^"]+)"\]/.exec(r.pgn)?.[1] ?? "—";
      const label = tc === "—" ? "inconnue" : tc.startsWith("-") ? "correspondance" : Number(tc.split("+")[0]) < 180 ? "bullet" : Number(tc.split("+")[0]) < 600 ? "blitz" : Number(tc.split("+")[0]) < 1800 ? "rapide" : "classique";
      const row = map.get(label) ?? { name: label, V: 0, N: 0, D: 0 };
      row[res]++;
      map.set(label, row);
    }
    return [...map.values()];
  }, [records, player]);

  // Ouvertures avec détection
  const openingRows = useMemo(() => {
    const u = player.toLowerCase();
    return records
      .filter((r) => r.white?.toLowerCase() === u || r.black?.toLowerCase() === u)
      .map((r) => {
        const sans = r.analysis.moves.map((m) => m.san);
        const det = detectOpening(sans);
        return { name: det.name ?? "Inconnue", eco: det.eco ?? "—", firstNonTheory: det.firstNonTheoryPly };
      });
  }, [records, player]);

  if (games.length === 0) {
    return (
      <AppShell>
        <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
          <h1 className="text-2xl font-bold">Statistiques</h1>
          <p className="text-sm text-[var(--fg2)]">Aucune partie analysée enregistrée. Importez une partie puis lancez son analyse sur la page Analyse.</p>
        </main>
      </AppShell>
    );
  }

  const categoryData = stats
    ? (Object.entries(stats.categories) as [MoveCategory, number][]).map(([k, v]) => ({ name: CATEGORY_LABELS[k], count: v, fill: categoryStyle(k).color }))
    : [];

  const cards: [string, string | number][] = stats ? [
    ["Parties analysées", stats.games],
    ["Victoires", stats.wins],
    ["Défaites", stats.losses],
    ["Nulles", stats.draws],
    ["Taux de victoire", stats.winRate !== null ? `${(stats.winRate * 100).toFixed(1)} %` : "—"],
    ["Précision moyenne", stats.avgAccuracy !== null ? `${stats.avgAccuracy.toFixed(1)} %` : "—"],
    ["Elo estimé", estimateElo(stats.avgAccuracy) ?? "—"],
    ["Avec les blancs", `${stats.white.wins}V ${stats.white.draws}N ${stats.white.losses}D`],
    ["Avec les noirs", `${stats.black.wins}V ${stats.black.draws}N ${stats.black.losses}D`],
    ["Imprécisions", stats.categories.inaccuracy],
    ["Erreurs", stats.categories.mistake],
    ["Grosses erreurs", stats.categories.blunder],
    ["Coups brillants", stats.categories.brilliant],
    ["Meilleurs coups", stats.categories.best],
    ["Évaluation moyenne", stats.avgEval !== null ? (stats.avgEval / 100).toFixed(2) : "—"],
  ] : [];

  return (
    <AppShell>
      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-bold">Statistiques</h1>
        <select aria-label="Joueur" value={player} onChange={(e) => setPlayer(e.target.value)} className="w-fit rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm">
          {players.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        {stats && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {cards.map(([label, value]) => (
                <div key={label} className="rounded border border-[var(--border)] bg-[var(--panel)] p-3">
                  <div className="text-xs text-[var(--fg2)]">{label}</div>
                  <div className="mono text-base font-semibold tabular">{value}</div>
                </div>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <ChartCard title="Évolution des performances (précision par partie)">
                <LineChart data={stats.accuracyOverTime}>
                  <CartesianGrid stroke="var(--border)" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                  <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <Line type="monotone" dataKey="white" name="Blancs" stroke="var(--accent)" connectNulls />
                  <Line type="monotone" dataKey="black" name="Noirs" stroke="var(--info)" connectNulls />
                </LineChart>
              </ChartCard>
              <ChartCard title="Erreurs par partie">
                <BarChart data={stats.errorsPerGame}>
                  <CartesianGrid stroke="var(--border)" />
                  <XAxis dataKey="gameId" tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                  <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                  <Bar dataKey="errors" fill="var(--error)" />
                </BarChart>
              </ChartCard>
              <ChartCard title="Répartition des catégories de coups">
                <BarChart data={categoryData} layout="vertical" margin={{ left: 60 }}>
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: "var(--fg2)" }} width={100} />
                  <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                  <Bar dataKey="count" fill="var(--accent)" />
                </BarChart>
              </ChartCard>
              <ChartCard title="Performances avec les blancs / noirs">
                <BarChart data={[
                  { name: "Blancs", V: stats.white.wins, N: stats.white.draws, D: stats.white.losses },
                  { name: "Noirs", V: stats.black.wins, N: stats.black.draws, D: stats.black.losses },
                ]}>
                  <CartesianGrid stroke="var(--border)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                  <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <Bar dataKey="V" name="Victoires" stackId="a" fill="var(--best)" />
                  <Bar dataKey="N" name="Nulles" stackId="a" fill="var(--fg2)" />
                  <Bar dataKey="D" name="Défaites" stackId="a" fill="var(--error)" />
                </BarChart>
              </ChartCard>
              <ChartCard title="Résultats par cadence">
                <BarChart data={byCadence}>
                  <CartesianGrid stroke="var(--border)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                  <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <Bar dataKey="V" name="Victoires" stackId="a" fill="var(--best)" />
                  <Bar dataKey="N" name="Nulles" stackId="a" fill="var(--fg2)" />
                  <Bar dataKey="D" name="Défaites" stackId="a" fill="var(--error)" />
                </BarChart>
              </ChartCard>
              <ChartCard title="Résultats par ouverture">
                <BarChart data={openingStats.slice(0, 10).map((o) => ({ name: o.name ?? "?", V: o.wins, N: o.draws, D: o.losses }))} layout="vertical" margin={{ left: 80 }}>
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 9, fill: "var(--fg2)" }} width={140} />
                  <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <Bar dataKey="V" name="Victoires" stackId="a" fill="var(--best)" />
                  <Bar dataKey="N" name="Nulles" stackId="a" fill="var(--fg2)" />
                  <Bar dataKey="D" name="Défaites" stackId="a" fill="var(--error)" />
                </BarChart>
              </ChartCard>
            </div>

            <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3">
              <h2 className="mb-2 text-sm font-semibold">Ouvertures jouées</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className="text-left text-[var(--fg2)]"><th className="p-1">Ouverture</th><th className="p-1">ECO</th><th className="p-1">1er coup hors théorie</th></tr></thead>
                  <tbody>
                    {openingRows.slice(0, 20).map((o, i) => (
                      <tr key={i} className="border-t border-[var(--border)]"><td className="p-1">{o.name}</td><td className="mono p-1">{o.eco}</td><td className="p-1">{o.firstNonTheory ?? "—"}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </main>
    </AppShell>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactElement }) {
  return (
    <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3">
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
      </div>
    </div>
  );
}
