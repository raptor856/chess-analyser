"use client";

import { useState } from "react";
import {
  getChessComArchives, getChessComProfile, getChessComMonthlyGames, filterChessComGames,
  normalizeChessComGame, type NormalizedGame,
} from "@/lib/import/chesscom";
import { getLichessUser, streamLichessGames } from "@/lib/import/lichess";
import { saveImportedGames } from "@/lib/import/jobs";
import { Button } from "@/components/ui/button";
import AppShell from "@/components/AppShell";

type Platform = "chesscom" | "lichess";

export default function PlayersPage() {
  const [platform, setPlatform] = useState<Platform>("chesscom");
  const [username, setUsername] = useState("");
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [archives, setArchives] = useState<string[]>([]);
  const [month, setMonth] = useState("");
  const [games, setGames] = useState<NormalizedGame[]>([]);
  const [timeClass, setTimeClass] = useState("");
  const [result, setResult] = useState("");
  const [color, setColor] = useState("");
  const [since, setSince] = useState("");
  const [until, setUntil] = useState("");
  const [status, setStatus] = useState("");
  const [sortKey, setSortKey] = useState<"date" | "white" | "result" | "timeClass">("date");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  async function lookup() {
    setBusy(true); setStatus("Recherche du profil…"); setProfile(null); setGames([]); setArchives([]);
    try {
      if (platform === "chesscom") {
        const p = await getChessComProfile(username);
        setProfile(p as unknown as Record<string, unknown>);
        const a = await getChessComArchives(username);
        setArchives(a);
        setMonth(a[a.length - 1] ?? "");
        setStatus(`Profil trouvé : ${p.username}`);
      } else {
        const u = await getLichessUser(username);
        setProfile(u as unknown as Record<string, unknown>);
        setStatus(`Profil trouvé : ${u.username}`);
      }
    } catch (e) {
      setStatus(`Erreur : ${e instanceof Error ? e.message : String(e)}`);
    } finally { setBusy(false); }
  }

  async function loadGames() {
    setBusy(true); setStatus("Chargement des parties…"); setGames([]); setSelected(new Set());
    try {
      if (platform === "chesscom") {
        const raw = await getChessComMonthlyGames(month);
        const filtered = filterChessComGames(raw, username, {
          timeClass: timeClass || undefined,
          result: (result || undefined) as "win" | "loss" | "draw" | undefined,
          color: (color || undefined) as "white" | "black" | undefined,
          from: since || undefined, to: until || undefined,
        });
        setGames(filtered.map((g) => normalizeChessComGame(g, username)));
      } else {
        const list: NormalizedGame[] = [];
        await streamLichessGames(username, {
          max: 50,
          perfType: timeClass || undefined,
          color: (color || undefined) as "white" | "black" | undefined,
          since: since ? new Date(since).getTime() : undefined,
          until: until ? new Date(until).getTime() + 86399999 : undefined,
        }, async (g) => {
          if (result) {
            const isWin = (g.white.toLowerCase() === username.toLowerCase() && g.result === "1-0") || (g.black.toLowerCase() === username.toLowerCase() && g.result === "0-1");
            const isDraw = g.result === "1/2-1/2";
            const isLoss = !isWin && !isDraw;
            if ((result === "win" && !isWin) || (result === "draw" && !isDraw) || (result === "loss" && !isLoss)) return;
          }
          list.push(g);
        });
        setGames(list);
      }
      setStatus("Parties chargées");
    } catch (e) {
      setStatus(`Erreur : ${e instanceof Error ? e.message : String(e)}`);
    } finally { setBusy(false); }
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  }

  async function importSelected(ids: string[]) {
    const chosen = games.filter((g) => ids.includes(g.sourceId));
    if (chosen.length === 0) return;
    setBusy(true); setStatus("Import en cours…");
    try {
      const res = await saveImportedGames(chosen.map((g) => ({
        pgn: g.pgn, white: g.white, black: g.black, result: g.result, date: g.date,
        source: g.source, sourceId: g.sourceId,
      })));
      setStatus(`${res.saved} partie(s) importée(s), ${res.skipped} déjà présente(s)`);
    } catch (e) {
      setStatus(`Erreur d'import : ${e instanceof Error ? e.message : String(e)}`);
    } finally { setBusy(false); }
  }

  const sorted = [...games].sort((a, b) => {
    if (sortKey === "date") return (b.date ?? "").localeCompare(a.date ?? "");
    if (sortKey === "white") return a.white.localeCompare(b.white);
    if (sortKey === "timeClass") return (a.timeClass ?? "").localeCompare(b.timeClass ?? "");
    return a.result.localeCompare(b.result);
  });

  const wins = games.filter((g) => (g.white.toLowerCase() === username.toLowerCase() ? g.result === "1-0" : g.result === "0-1")).length;
  const draws = games.filter((g) => g.result === "1/2-1/2").length;
  const losses = games.length - wins - draws;

  return (
    <AppShell>
      <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-bold">Recherche de joueur</h1>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Plateforme" value={platform} onChange={(e) => setPlatform(e.target.value as Platform)} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm">
            <option value="chesscom">Chess.com</option>
            <option value="lichess">Lichess</option>
          </select>
          <input aria-label="Pseudonyme" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Pseudonyme" className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm" />
          <Button onClick={lookup} disabled={busy || !username}>Rechercher</Button>
        </div>
        {status && <p className="text-sm" data-testid="status">{status}</p>}

        {profile && (
          <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3 text-sm">
            <div className="font-semibold">{String(profile.username ?? profile.id)} {profile.title ? `(${String(profile.title)})` : ""}</div>
            <pre className="mt-1 overflow-x-auto text-xs text-[var(--fg2)]">{JSON.stringify(profile, null, 2)}</pre>
          </div>
        )}

        {archives.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-sm">Mois
              <select aria-label="Mois" value={month} onChange={(e) => setMonth(e.target.value)} className="ml-1 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm">
                {archives.map((a) => <option key={a} value={a}>{a.split("/").slice(-2).join("/")}</option>)}
              </select>
            </label>
            <Button variant="secondary" onClick={loadGames} disabled={busy || !month}>Charger les parties</Button>
          </div>
        )}
        {platform === "lichess" && profile && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={loadGames} disabled={busy}>Charger les parties</Button>
          </div>
        )}
        {(archives.length > 0 || (platform === "lichess" && profile)) && (
          <div className="flex flex-wrap gap-2 text-sm">
            <select aria-label="Cadence" value={timeClass} onChange={(e) => setTimeClass(e.target.value)} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1">
              <option value="">Toutes cadences</option>
              {["bullet", "blitz", "rapid", "classical", "daily", "correspondence"].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select aria-label="Résultat" value={result} onChange={(e) => setResult(e.target.value)} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1">
              <option value="">Tous résultats</option>
              <option value="win">Victoire</option>
              <option value="draw">Nulle</option>
              <option value="loss">Défaite</option>
            </select>
            <select aria-label="Couleur" value={color} onChange={(e) => setColor(e.target.value)} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1">
              <option value="">Les deux couleurs</option>
              <option value="white">Blancs</option>
              <option value="black">Noirs</option>
            </select>
            <input aria-label="Depuis" type="date" value={since} onChange={(e) => setSince(e.target.value)} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1" />
            <input aria-label="Jusqu'à" type="date" value={until} onChange={(e) => setUntil(e.target.value)} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1" />
          </div>
        )}

        {games.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>{games.length} partie(s) · {wins} V · {draws} N · {losses} D</span>
            <Button variant="secondary" size="sm" onClick={() => setSelected(new Set(games.map((g) => g.sourceId)))}>Tout sélectionner</Button>
            <Button size="sm" disabled={busy || selected.size === 0} onClick={() => importSelected([...selected])}>Importer la sélection ({selected.size})</Button>
          </div>
        )}

        {sorted.length > 0 && (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-left">
                <th className="p-1"></th>
                <th className="cursor-pointer p-1" onClick={() => setSortKey("date")}>Date</th>
                <th className="cursor-pointer p-1" onClick={() => setSortKey("white")}>Blancs</th>
                <th className="p-1">Noirs</th>
                <th className="cursor-pointer p-1" onClick={() => setSortKey("result")}>Résultat</th>
                <th className="cursor-pointer p-1" onClick={() => setSortKey("timeClass")}>Cadence</th>
                <th className="p-1"></th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((g) => (
                <tr key={g.sourceId} className="border-b border-[var(--border)]">
                  <td className="p-1"><input type="checkbox" checked={selected.has(g.sourceId)} onChange={() => toggle(g.sourceId)} /></td>
                  <td className="p-1">{g.date ?? "—"}</td>
                  <td className="p-1">{g.white}</td>
                  <td className="p-1">{g.black}</td>
                  <td className="p-1">{g.result}</td>
                  <td className="p-1">{g.timeClass ?? "—"}</td>
                  <td className="p-1"><Button size="sm" variant="secondary" disabled={busy} onClick={() => importSelected([g.sourceId])}>Importer</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </main>
    </AppShell>
  );
}
