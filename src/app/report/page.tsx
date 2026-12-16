"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from "recharts";
import { Printer, CheckCircle2, XCircle } from "lucide-react";
import { normalizeGames } from "@/lib/db/normalize";
import { db, type StoredGame, type TrainingRecord } from "@/lib/db";
import { computePlayerStats, type AnalyzedGameRecord } from "@/lib/stats/analyzeStats";
import { CATEGORY_LABELS, type MoveCategory } from "@/lib/analysis/classify";
import { estimateElo } from "@/lib/analysis/elo";
import { categoryStyle } from "@/components/MoveIcon";
import AppShell from "@/components/AppShell";

export default function ReportPage() {
  const [games, setGames] = useState<StoredGame[]>([]);
  const [training, setTraining] = useState<TrainingRecord[]>([]);
  const [player, setPlayer] = useState("");

  useEffect(() => {
    db.games.toArray().then(normalizeGames).then((all) => setGames(all.filter((g) => g.analysis))).catch(() => setGames([]));
    db.training.orderBy("createdAt").reverse().toArray().then(setTraining).catch(() => setTraining([]));
  }, []);

  const records: AnalyzedGameRecord[] = useMemo(
    () => games.map((g) => ({ id: g.id, pgn: g.pgn, white: g.white, black: g.black, result: g.result, date: g.date, analysis: g.analysis! })),
    [games]
  );
  const players = useMemo(() => {
    const set = new Set<string>();
    for (const g of games) { if (g.white) set.add(g.white); if (g.black) set.add(g.black); }
    return [...set].sort();
  }, [games]);
  useEffect(() => { if (!player && players.length > 0) setPlayer(players[0]); }, [players, player]);
  const stats = player ? computePlayerStats(records, player) : null;

  const errorsByCategory = stats
    ? (["blunder", "mistake", "inaccuracy"] as MoveCategory[]).map((k) => ({ name: CATEGORY_LABELS[k], count: stats.categories[k], color: categoryStyle(k).color }))
    : [];

  return (
    <AppShell>
      <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6 print:max-w-none">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <h1 className="text-2xl font-bold">Rapport</h1>
          <Button onClick={() => window.print()} />
        </div>
        <div className="hidden print:block">
          <h1 className="text-2xl font-bold">Rapport de progression — Ultimate Chess Analyzer</h1>
        </div>

        {games.length === 0 ? (
          <p className="text-sm text-[var(--fg2)]">Aucune partie analysée. Importez puis analysez des parties pour générer le rapport.</p>
        ) : (
          <>
            <select aria-label="Joueur" value={player} onChange={(e) => setPlayer(e.target.value)} className="w-fit rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm print:hidden">
              {players.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            {stats && (
              <>
                <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Stat label="Parties analysées" value={stats.games} />
                  <Stat label="Victoires / Nulles / Défaites" value={`${stats.wins} / ${stats.draws} / ${stats.losses}`} />
                  <Stat label="Précision moyenne" value={stats.avgAccuracy !== null ? `${stats.avgAccuracy.toFixed(1)} %` : "—"} />
                  <Stat label="Elo estimé" value={estimateElo(stats.avgAccuracy) ?? "—"} />
                  <Stat label="Taux de victoire" value={stats.winRate !== null ? `${(stats.winRate * 100).toFixed(1)} %` : "—"} />
                  <Stat label="Grosses erreurs" value={stats.categories.blunder} />
                  <Stat label="Erreurs" value={stats.categories.mistake} />
                  <Stat label="Imprécisions" value={stats.categories.inaccuracy} />
                  <Stat label="Coups brillants" value={stats.categories.brilliant} />
                </section>

                <section className="grid gap-4 md:grid-cols-2">
                  <Card title="Précision dans le temps">
                    <LineChart data={stats.accuracyOverTime}>
                      <CartesianGrid stroke="var(--border)" />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                      <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                      <Legend wrapperStyle={{ fontSize: 10 }} />
                      <Line type="monotone" dataKey="white" name="Blancs" stroke="var(--accent)" connectNulls />
                      <Line type="monotone" dataKey="black" name="Noirs" stroke="var(--info)" connectNulls />
                    </LineChart>
                  </Card>
                  <Card title="Erreurs par partie">
                    <BarChart data={stats.errorsPerGame}>
                      <CartesianGrid stroke="var(--border)" />
                      <XAxis dataKey="gameId" tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                      <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                      <Bar dataKey="errors" fill="var(--error)" />
                    </BarChart>
                  </Card>
                  <Card title="Erreurs récurrentes">
                    <BarChart data={errorsByCategory} layout="vertical" margin={{ left: 60 }}>
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                      <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                      <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                      <Bar dataKey="count" fill="var(--imprecision)" />
                    </BarChart>
                  </Card>
                  <Card title="Résultats">
                    <BarChart data={[{ name: "Blancs", V: stats.white.wins, N: stats.white.draws, D: stats.white.losses }, { name: "Noirs", V: stats.black.wins, N: stats.black.draws, D: stats.black.losses }]}>
                      <CartesianGrid stroke="var(--border)" />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                      <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                      <Bar dataKey="V" name="Victoires" stackId="a" fill="var(--best)" />
                      <Bar dataKey="N" name="Nulles" stackId="a" fill="var(--fg2)" />
                      <Bar dataKey="D" name="Défaites" stackId="a" fill="var(--error)" />
                    </BarChart>
                  </Card>
                </section>

                <section className="rounded border border-[var(--border)] bg-[var(--panel)] p-3">
                  <h2 className="mb-2 text-sm font-semibold">Rapport d&apos;entraînement</h2>
                  {training.length === 0 ? (
                    <p className="text-xs text-[var(--fg2)]">Aucun exercice réalisé (page Entraînement).</p>
                  ) : (
                    <>
                      <p className="text-xs">{training.length} exercice(s) · {training.filter((t) => t.correct).length} réussite(s) · {training.filter((t) => !t.correct).length} échec(s).</p>
                      <div className="mt-2 flex flex-col gap-1 text-xs">
                        {training.slice(0, 12).map((t) => (
                          <div key={t.id} className="flex items-center gap-2">
                            {t.correct ? <CheckCircle2 size={12} className="text-[var(--best)]" /> : <XCircle size={12} className="text-[var(--error)]" />}
                            <span className="mono">{t.playedSan}</span>
                            <span className="text-[var(--fg2)]">{t.category} · {new Date(t.createdAt).toLocaleDateString("fr-FR")}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </main>
    </AppShell>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3">
      <div className="text-xs text-[var(--fg2)]">{label}</div>
      <div className="mono text-lg font-semibold tabular">{value}</div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactElement }) {
  return (
    <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3">
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      <div className="h-48 w-full">
        <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
      </div>
    </div>
  );
}

function Button({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-[#17191c] hover:bg-[var(--accent-hover)]">
      <Printer size={14} /> Exporter PDF (impression)
    </button>
  );
}
