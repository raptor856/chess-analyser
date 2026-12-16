"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";
import { db, type StoredGame } from "@/lib/db";
import { computePlayerStats, type AnalyzedGameRecord } from "@/lib/stats/analyzeStats";
import { CATEGORY_LABELS, type MoveCategory } from "@/lib/analysis/classify";
import AppShell from "@/components/AppShell";

export default function StatsPage() {
  const [games, setGames] = useState<StoredGame[]>([]);
  const [player, setPlayer] = useState("");

  useEffect(() => {
    db.games.toArray().then((all) => setGames(all.filter((g) => g.analysis))).catch(() => setGames([]));
  }, []);

  const players = useMemo(() => {
    const set = new Set<string>();
    for (const g of games) { if (g.white) set.add(g.white); if (g.black) set.add(g.black); }
    return [...set].sort();
  }, [games]);

  useEffect(() => { if (!player && players.length > 0) setPlayer(players[0]); }, [players, player]);

  const records: AnalyzedGameRecord[] = games
    .filter((g) => g.analysis)
    .map((g) => ({ id: g.id, pgn: g.pgn, white: g.white, black: g.black, result: g.result, date: g.date, analysis: g.analysis! }));
  const stats = player ? computePlayerStats(records, player) : null;

  const categoryData = stats
    ? (Object.entries(stats.categories) as [MoveCategory, number][]).map(([k, v]) => ({ name: CATEGORY_LABELS[k], count: v }))
    : [];

  return (
    <AppShell>
      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-bold">Statistiques</h1>
        {games.length === 0 ? (
          <p className="text-sm text-[var(--fg2)]">Aucune partie analysée enregistrée. Importez une partie puis lancez son analyse sur la page Analyse.</p>
        ) : (
          <>
            <select aria-label="Joueur" value={player} onChange={(e) => setPlayer(e.target.value)} className="w-fit rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm">
              {players.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            {stats && (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    ["Parties analysées", stats.games], ["Victoires", stats.wins], ["Défaites", stats.losses], ["Nulles", stats.draws],
                    ["Taux de victoire", stats.winRate !== null ? `${(stats.winRate * 100).toFixed(1)} %` : "—"],
                    ["Précision moyenne", stats.avgAccuracy !== null ? `${stats.avgAccuracy.toFixed(1)} %` : "—"],
                    ["Avec les blancs", `${stats.white.wins}V ${stats.white.draws}N ${stats.white.losses}D`],
                    ["Avec les noirs", `${stats.black.wins}V ${stats.black.draws}N ${stats.black.losses}D`],
                    ["Erreurs", stats.categories.inaccuracy + stats.categories.mistake + stats.categories.blunder],
                    ["Imprécisions", stats.categories.inaccuracy], ["Erreurs graves", stats.categories.mistake], ["Grosses erreurs", stats.categories.blunder],
                    ["Coups brillants", stats.categories.brilliant], ["Meilleurs coups", stats.categories.best],
                    ["Évaluation moyenne", stats.avgEval !== null ? (stats.avgEval / 100).toFixed(2) : "—"],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="rounded border border-[var(--border)] bg-[var(--panel)] p-3">
                      <div className="text-xs text-[var(--fg2)]">{label}</div>
                      <div className="mono text-lg font-semibold tabular">{value}</div>
                    </div>
                  ))}
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <ChartCard title="Précision dans le temps">
                    <LineChart data={stats.accuracyOverTime}>
                      <CartesianGrid stroke="var(--border)" />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                      <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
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
                  <ChartCard title="Résultats par couleur">
                    <BarChart data={[
                      { name: "Blancs", V: stats.white.wins, N: stats.white.draws, D: stats.white.losses },
                      { name: "Noirs", V: stats.black.wins, N: stats.black.draws, D: stats.black.losses },
                    ]}>
                      <CartesianGrid stroke="var(--border)" />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                      <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                      <Bar dataKey="V" stackId="a" fill="var(--best)" />
                      <Bar dataKey="N" stackId="a" fill="var(--fg2)" />
                      <Bar dataKey="D" stackId="a" fill="var(--error)" />
                    </BarChart>
                  </ChartCard>
                </div>
              </>
            )}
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
