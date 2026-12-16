"use client";

import { useEffect, useMemo, useState } from "react";
import {
  getChessComArchives, getChessComProfile, getChessComMonthlyGames, filterChessComGames,
  normalizeChessComGame, type NormalizedGame, type ChessComFilters,
} from "@/lib/import/chesscom";
import { getLichessUser, streamLichessGames, type LichessExportParams } from "@/lib/import/lichess";
import { saveImportedGames } from "@/lib/import/jobs";
import { normalizeGames } from "@/lib/db/normalize";
import { db, type StoredGame } from "@/lib/db";
import { Button } from "@/components/ui/button";
import AppShell from "@/components/AppShell";
import { useToast } from "@/components/Toast";

type Platform = "chesscom" | "lichess";

interface PlatformProfile {
  username: string;
  platform: Platform;
  title?: string;
  country?: string;
  joined?: number;
  lastOnline?: number;
  followers?: number;
  ratings?: { label: string; rating?: number; games?: number }[];
  raw: Record<string, unknown>;
}

const PERF_LABELS: Record<string, string> = {
  chess_blitz: "Blitz", chess_rapid: "Rapide", chess_bullet: "Bullet", chess_daily: "Quotidien",
  blitz: "Blitz", rapid: "Rapide", bullet: "Bullet", classical: "Classique", correspondence: "Correspondance",
};

export default function PlayersPage() {
  const toast = useToast();
  const [platform, setPlatform] = useState<Platform>("chesscom");
  const [username, setUsername] = useState("");
  const [profile, setProfile] = useState<PlatformProfile | null>(null);
  const [archives, setArchives] = useState<string[]>([]);
  const [month, setMonth] = useState("");
  const [games, setGames] = useState<NormalizedGame[]>([]);
  const [timeClass, setTimeClass] = useState("");
  const [result, setResult] = useState("");
  const [color, setColor] = useState("");
  const [since, setSince] = useState("");
  const [until, setUntil] = useState("");
  const [opponent, setOpponent] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [sortKey, setSortKey] = useState<"date" | "white" | "black" | "result" | "timeClass" | "eco">("date");
  const [sortDesc, setSortDesc] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [stored, setStored] = useState<StoredGame[]>([]);
  const [importedIds, setImportedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    db.games.toArray().then(normalizeGames).then((g) => {
      setStored(g);
      setImportedIds(new Set(g.map((x) => x.sourceId).filter(Boolean) as string[]));
    }).catch(() => {});
  }, []);

  async function lookup() {
    setBusy(true); setStatus("Recherche du profil…"); setProfile(null); setGames([]); setArchives([]); setSelected(new Set());
    const u = username.trim();
    try {
      if (platform === "chesscom") {
        const p = await getChessComProfile(u);
        const a = await getChessComArchives(u);
        const stats = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(u.toLowerCase())}/stats`).then((r) => (r.ok ? r.json() : {}));
        const ratings = Object.entries(stats as Record<string, { last?: { rating?: number } }>).filter(([k]) => k.startsWith("chess_")).map(([k, v]) => ({
          label: PERF_LABELS[k] ?? k, rating: v?.last?.rating,
        })).filter((x) => x.rating !== undefined);
        setProfile({
          username: p.username, platform: "chesscom", title: p.title, country: p.country,
          joined: p.joined ? p.joined * 1000 : undefined, lastOnline: p.last_online ? p.last_online * 1000 : undefined,
          followers: p.followers, ratings, raw: p as unknown as Record<string, unknown>,
        });
        setArchives(a);
        setMonth(a[a.length - 1] ?? "");
        setStatus(`Profil trouvé : ${p.username}`);
      } else {
        const user = await getLichessUser(u);
        const ratings = Object.entries(user.perfs ?? {}).map(([k, v]) => ({ label: PERF_LABELS[k] ?? k, rating: v.rating, games: v.games }));
        setProfile({
          username: user.username, platform: "lichess", title: user.title,
          joined: user.createdAt, lastOnline: user.seenAt,
          ratings, raw: user as unknown as Record<string, unknown>,
        });
        setStatus(`Profil trouvé : ${user.username}`);
      }
    } catch (e) {
      const msg = humanError(e);
      setStatus(`Erreur : ${msg}`);
      toast("error", msg);
    } finally { setBusy(false); }
  }

  async function loadGames() {
    setBusy(true); setStatus("Chargement des parties…"); setGames([]); setSelected(new Set());
    try {
      if (platform === "chesscom") {
        const raw = await getChessComMonthlyGames(month);
        const filters: ChessComFilters = {
          timeClass: timeClass || undefined,
          result: (result || undefined) as ChessComFilters["result"],
          color: (color || undefined) as ChessComFilters["color"],
          from: since || undefined, to: until || undefined,
        };
        let filtered = filterChessComGames(raw, username, filters);
        if (opponent.trim()) {
          const o = opponent.trim().toLowerCase();
          filtered = filtered.filter((g) => g.white.username.toLowerCase().includes(o) || g.black.username.toLowerCase().includes(o));
        }
        setGames(filtered.map((g) => normalizeChessComGame(g, username)));
      } else {
        const list: NormalizedGame[] = [];
        const params: LichessExportParams = {
          max: 100,
          perfType: timeClass || undefined,
          color: (color || undefined) as LichessExportParams["color"],
          since: since ? new Date(since).getTime() : undefined,
          until: until ? new Date(until).getTime() + 86399999 : undefined,
          vs: opponent.trim() || undefined,
        };
        const u = username.toLowerCase();
        await streamLichessGames(username, params, (g) => {
          if (result) {
            const isWin = (g.white.toLowerCase() === u && g.result === "1-0") || (g.black.toLowerCase() === u && g.result === "0-1");
            const isDraw = g.result === "1/2-1/2";
            if ((result === "win" && !isWin) || (result === "draw" && !isDraw) || (result === "loss" && (isWin || isDraw))) return;
          }
          list.push(g);
        });
        setGames(list);
      }
      setStatus("Parties chargées");
    } catch (e) {
      const msg = humanError(e);
      setStatus(`Erreur : ${msg}`);
      toast("error", msg);
    } finally { setBusy(false); }
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  }

  async function importGames(ids: string[]): Promise<number | null> {
    const chosen = games.filter((g) => ids.includes(g.sourceId));
    if (chosen.length === 0) return null;
    setBusy(true); setStatus("Import en cours…");
    try {
      const res = await saveImportedGames(chosen.map((g) => ({
        pgn: g.pgn, white: g.white, black: g.black, result: g.result, date: g.date,
        source: g.source, sourceId: g.sourceId, eco: g.eco,
      })));
      setStatus(`${res.saved} partie(s) importée(s), ${res.skipped} déjà présente(s)`);
      toast("success", `${res.saved} partie(s) importée(s)`);
      const all = await db.games.toArray().then(normalizeGames);
      setStored(all);
      setImportedIds(new Set(all.map((x) => x.sourceId).filter(Boolean) as string[]));
      const first = chosen[0];
      const found = all.find((x) => x.sourceId === first.sourceId && x.source === first.source);
      return found?.id ?? all[all.length - 1]?.id ?? null;
    } catch (e) {
      setStatus(`Erreur d'import : ${e instanceof Error ? e.message : String(e)}`);
      toast("error", "Erreur lors de l'import");
      return null;
    } finally { setBusy(false); }
  }

  async function importAndAnalyze(id: string) {
    const gameId = await importGames([id]);
    if (gameId) {
      window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/analysis/?game=${gameId}&analyze=1`;
    }
  }

  const filteredView = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? games.filter((g) => [g.white, g.black, g.result, g.date, g.eco, g.timeClass].some((v) => (v ?? "").toLowerCase().includes(q)))
      : games;
    const sorted = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "date") cmp = (a.date ?? "").localeCompare(b.date ?? "");
      else if (sortKey === "white") cmp = a.white.localeCompare(b.white);
      else if (sortKey === "black") cmp = a.black.localeCompare(b.black);
      else if (sortKey === "timeClass") cmp = (a.timeClass ?? "").localeCompare(b.timeClass ?? "");
      else if (sortKey === "eco") cmp = (a.eco ?? "").localeCompare(b.eco ?? "");
      else cmp = a.result.localeCompare(b.result);
      return sortDesc ? -cmp : cmp;
    });
    return sorted;
  }, [games, search, sortKey, sortDesc]);

  const userLower = username.toLowerCase();
  const myResult = (g: NormalizedGame): "V" | "N" | "D" => {
    if (g.result === "1/2-1/2") return "N";
    if (g.white.toLowerCase() === userLower) return g.result === "1-0" ? "V" : "D";
    return g.result === "0-1" ? "V" : "D";
  };
  const wins = games.filter((g) => myResult(g) === "V").length;
  const draws = games.filter((g) => myResult(g) === "N").length;
  const losses = games.length - wins - draws;
  const colorStats = {
    white: games.filter((g) => g.white.toLowerCase() === userLower).length,
    black: games.filter((g) => g.black.toLowerCase() === userLower).length,
  };
  const timeStats = useMemo(() => {
    const map = new Map<string, number>();
    for (const g of games) {
      const k = g.timeClass ?? "inconnu";
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    return [...map.entries()];
  }, [games]);

  function header(key: typeof sortKey) {
    return () => { if (sortKey === key) setSortDesc((d) => !d); else { setSortKey(key); setSortDesc(true); } };
  }

  const canLoad = platform === "chesscom" ? !!month : !!profile;

  return (
    <AppShell>
      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-bold">Recherche de joueur</h1>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Plateforme" value={platform} onChange={(e) => { setPlatform(e.target.value as Platform); setProfile(null); setArchives([]); setGames([]); setStatus(""); }} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm">
            <option value="chesscom">Chess.com</option>
            <option value="lichess">Lichess</option>
          </select>
          <input aria-label="Pseudonyme" value={username} onChange={(e) => setUsername(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void lookup(); }} placeholder="Pseudonyme (ex. Hikaru)" className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm" />
          <Button onClick={lookup} disabled={busy || !username.trim()}>Rechercher</Button>
        </div>
        {status && <p className="text-sm" data-testid="status">{status}</p>}
        <p className="text-xs text-[var(--fg2)]">API publiques uniquement (Chess.com PubAPI, Lichess API). Aucune connexion, aucun mot de passe, aucune donnée privée.</p>

        {profile && (
          <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-lg font-semibold">{profile.username}</span>
              {profile.title && <span className="rounded bg-[var(--accent)] px-1.5 py-0.5 text-xs font-bold text-[#17191c]">{profile.title}</span>}
              <span className="rounded border border-[var(--border)] px-1.5 py-0.5 text-xs">{profile.platform === "chesscom" ? "Chess.com" : "Lichess"}</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-[var(--fg2)] sm:grid-cols-4">
              {profile.country && <div>Pays : {profile.country.split("/").pop()}</div>}
              {profile.joined && <div>Inscrit : {new Date(profile.joined * (profile.joined < 1e12 ? 1000 : 1)).toLocaleDateString("fr-FR")}</div>}
              {profile.lastOnline && <div>Vu : {new Date(profile.lastOnline * (profile.lastOnline < 1e12 ? 1000 : 1)).toLocaleDateString("fr-FR")}</div>}
              {profile.followers !== undefined && <div>Abonnés : {profile.followers.toLocaleString("fr-FR")}</div>}
            </div>
            {profile.ratings && profile.ratings.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {profile.ratings.map((r) => (
                  <span key={r.label} className="rounded bg-[var(--bg2)] px-2 py-1 text-xs">
                    {r.label} : <strong className="mono">{r.rating ?? "—"}</strong>{r.games !== undefined ? ` (${r.games} parties)` : ""}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {platform === "chesscom" && archives.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-sm">Mois
              <select aria-label="Mois" value={month} onChange={(e) => setMonth(e.target.value)} className="ml-1 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm">
                {archives.map((a) => <option key={a} value={a}>{a.split("/").slice(-2).join("/")}</option>)}
              </select>
            </label>
          </div>
        )}
        {canLoad && (
          <div className="flex flex-wrap items-end gap-2 text-sm">
            <select aria-label="Cadence" value={timeClass} onChange={(e) => setTimeClass(e.target.value)} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1">
              <option value="">Toutes cadences</option>
              {[{ v: "bullet", l: "Bullet" }, { v: "blitz", l: "Blitz" }, { v: "rapid", l: "Rapide" }, { v: "classical", l: "Classique" }, { v: "daily", l: "Quotidien / correspondance" }].map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}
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
            <input aria-label="Adversaire" value={opponent} onChange={(e) => setOpponent(e.target.value)} placeholder="Adversaire" className="w-32 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1" />
            <Button variant="secondary" onClick={() => void loadGames()} disabled={busy}>Charger les parties</Button>
          </div>
        )}

        {games.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2"><div className="text-xs text-[var(--fg2)]">Parties</div><div className="mono text-lg font-semibold">{games.length}</div></div>
              <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2"><div className="text-xs text-[var(--fg2)]">V / N / D</div><div className="mono text-lg font-semibold">{wins} / {draws} / {losses}</div></div>
              <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2"><div className="text-xs text-[var(--fg2)]">Blancs / Noirs</div><div className="mono text-lg font-semibold">{colorStats.white} / {colorStats.black}</div></div>
              <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2"><div className="text-xs text-[var(--fg2)]">Cadences</div><div className="text-xs">{timeStats.map(([k, n]) => `${k}: ${n}`).join(" · ")}</div></div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <input aria-label="Rechercher dans les parties" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher (adversaire, ouverture, date…)" className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-xs" />
              <Button variant="secondary" size="sm" onClick={() => setSelected(new Set(filteredView.map((g) => g.sourceId)))}>Tout sélectionner</Button>
              <Button size="sm" variant="secondary" disabled={busy || selected.size === 0} onClick={() => void importGames([...selected])}>Importer la sélection ({selected.size})</Button>
              <Button size="sm" disabled={busy || selected.size === 0} onClick={() => void importAndAnalyze([...selected][0])}>Analyser la première</Button>
              <span className="text-xs text-[var(--fg2)]">{stored.length} partie(s) déjà en base</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--fg2)]">
                    <th className="p-1"></th>
                    <th className="cursor-pointer p-1 hover:text-[var(--fg)]" onClick={header("date")}>Date</th>
                    <th className="cursor-pointer p-1 hover:text-[var(--fg)]" onClick={header("white")}>Blancs</th>
                    <th className="cursor-pointer p-1 hover:text-[var(--fg)]" onClick={header("black")}>Noirs</th>
                    <th className="cursor-pointer p-1 hover:text-[var(--fg)]" onClick={header("result")}>Résultat</th>
                    <th className="cursor-pointer p-1 hover:text-[var(--fg)]" onClick={header("timeClass")}>Cadence</th>
                    <th className="cursor-pointer p-1 hover:text-[var(--fg)]" onClick={header("eco")}>ECO</th>
                    <th className="p-1"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredView.map((g) => (
                    <tr key={g.sourceId} className="border-b border-[var(--border)] hover:bg-[var(--panel-hover)]">
                      <td className="p-1"><input type="checkbox" checked={selected.has(g.sourceId)} onChange={() => toggle(g.sourceId)} /></td>
                      <td className="p-1 text-xs">{g.date ?? "—"}</td>
                      <td className={`p-1 ${g.white.toLowerCase() === userLower ? "font-semibold" : ""}`}>{g.white}</td>
                      <td className={`p-1 ${g.black.toLowerCase() === userLower ? "font-semibold" : ""}`}>{g.black}</td>
                      <td className="p-1">
                        <span className={`rounded px-1.5 py-0.5 text-xs font-bold ${myResult(g) === "V" ? "text-[var(--best)]" : myResult(g) === "D" ? "text-[var(--error)]" : "text-[var(--fg2)]"}`}>
                          {g.result} ({myResult(g)})
                        </span>
                      </td>
                      <td className="p-1 text-xs">{g.timeClass ?? "—"}</td>
                      <td className="mono p-1 text-xs">{g.eco ?? "—"}</td>
                      <td className="p-1">
                        <div className="flex items-center gap-1">
                          {importedIds.has(g.sourceId)
                            ? <span className="text-xs text-[var(--best)]">Importée</span>
                            : <Button size="sm" variant="secondary" disabled={busy} onClick={() => void importGames([g.sourceId])}>Importer</Button>}
                          <Button size="sm" disabled={busy} onClick={() => void importAndAnalyze(g.sourceId)} title="Importer puis analyser immédiatement">Analyser</Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredView.length === 0 && <p className="text-sm text-[var(--fg2)]">Aucune partie ne correspond aux filtres.</p>}
          </>
        )}
      </main>
    </AppShell>
  );
}

function humanError(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  if (/failed to fetch|networkerror|load failed/i.test(raw)) return "Réseau / API inaccessible (blocage navigateur, anti-bot ou hors-ligne). Vérifiez le pseudonyme ou réessayez.";
  return raw;
}
