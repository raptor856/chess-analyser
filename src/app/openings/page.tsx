"use client";

import { useEffect, useMemo, useState } from "react";
import { normalizeGames } from "@/lib/db/normalize";
import { db, type StoredGame } from "@/lib/db";
import { searchOpenings } from "@/lib/stats/openings";
import { computeOpeningStats, type AnalyzedGameRecord, type OpeningStats } from "@/lib/stats/analyzeStats";
import AppShell from "@/components/AppShell";

export default function OpeningsPage() {
  const [query, setQuery] = useState("");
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

  const records: AnalyzedGameRecord[] = games.map((g) => ({ id: g.id, pgn: g.pgn, white: g.white, black: g.black, result: g.result, date: g.date, analysis: g.analysis! }));
  const stats: OpeningStats[] = useMemo(() => (player ? computeOpeningStats(records, player) : []), [records, player]);
  const library = useMemo(() => searchOpenings(query, 80), [query]);

  return (
    <AppShell>
      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-bold">Ouvertures</h1>

        <h2 className="text-lg font-semibold">Mes ouvertures (parties analysées)</h2>
        {games.length === 0 ? (
          <p className="text-sm text-[var(--fg2)]">Aucune partie analysée enregistrée.</p>
        ) : (
          <>
            <select aria-label="Joueur" value={player} onChange={(e) => setPlayer(e.target.value)} className="w-fit rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm">
              {players.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left">
                    <th className="p-1">Ouverture</th><th className="p-1">ECO</th><th className="p-1">Coups</th>
                    <th className="p-1">Parties</th><th className="p-1">V/N/D</th><th className="p-1">Éval. moy.</th>
                    <th className="p-1">Erreurs typiques (impr./err./grosses)</th><th className="p-1">1er coup hors théorie</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.sort((a, b) => b.games - a.games).map((o, i) => (
                    <tr key={i} className="border-b border-[var(--border)]">
                      <td className="p-1">{o.name ?? "Inconnue"}</td>
                      <td className="mono p-1">{o.eco ?? "—"}</td>
                      <td className="mono p-1 text-xs">{o.line}</td>
                      <td className="p-1">{o.games}</td>
                      <td className="p-1">{o.wins}/{o.draws}/{o.losses} ({(o.winRate * 100).toFixed(0)} %)</td>
                      <td className="mono p-1">{o.avgEval !== null ? (o.avgEval / 100).toFixed(2) : "—"}</td>
                      <td className="p-1">{o.inaccuracyCount} / {o.mistakeCount} / {o.blunderCount}</td>
                      <td className="p-1">{o.firstNonTheoryPly ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <h2 className="mt-4 text-lg font-semibold">Bibliothèque d&apos;ouvertures (ECO, lichess-org/chess-openings, CC0)</h2>
        <input aria-label="Rechercher une ouverture" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher par nom ou code ECO…" className="max-w-md rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm" />
        <div className="max-h-[500px] overflow-y-auto rounded border border-[var(--border)]">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 bg-[var(--panel)]">
              <tr className="text-left"><th className="p-1">ECO</th><th className="p-1">Nom</th><th className="p-1">Coups</th></tr>
            </thead>
            <tbody>
              {library.map((e) => (
                <tr key={e.eco + e.pgn} className="border-b border-[var(--border)]">
                  <td className="mono p-1">{e.eco}</td>
                  <td className="p-1">{e.name}</td>
                  <td className="mono p-1 text-xs text-[var(--fg2)]">{e.pgn}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </AppShell>
  );
}
