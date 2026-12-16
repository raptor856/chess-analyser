"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from "recharts";
import { Upload, FileText, Trash2, ExternalLink, BookOpen } from "lucide-react";
import { parsePgnText, type ParsedGame, type ImportIssue } from "@/lib/import/pgn";
import { deleteGame, listGames, saveGames } from "@/lib/import/store";
import { db, type StoredGame } from "@/lib/db";
import { isValidFen, normalizeFen } from "@/lib/chess/rules";
import { computePlayerStats, computeOpeningStats, type AnalyzedGameRecord } from "@/lib/stats/analyzeStats";
import { CATEGORY_LABELS, type MoveCategory } from "@/lib/analysis/classify";
import { Button } from "@/components/ui/button";
import AppShell from "@/components/AppShell";
import { useToast } from "@/components/Toast";

export default function ImportPage() {
  const toast = useToast();
  const [text, setText] = useState("");
  const [games, setGames] = useState<ParsedGame[]>([]);
  const [errors, setErrors] = useState<ImportIssue[]>([]);
  const [stored, setStored] = useState<StoredGame[]>([]);
  const [message, setMessage] = useState("");
  const [fenInput, setFenInput] = useState("");
  const [fenResult, setFenResult] = useState<{ ok: boolean; message: string; fen?: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [savedFen, setSavedFen] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState("");

  async function refresh() {
    try { setStored(await listGames()); } catch { setStored([]); }
  }
  useEffect(() => { void refresh(); }, []);
  useEffect(() => { setSelected(new Set()); }, [stored.length]);

  function toggle(id: number) {
    setSelected((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  }
  async function deleteSelected() {
    if (selected.size === 0) return;
    await db.games.bulkDelete([...selected]);
    setSelected(new Set());
    toast("info", `${selected.size} partie(s) supprimée(s)`);
    await refresh();
  }

  async function readFile(f: File) {
    if (!/\.(pgn|txt)$/i.test(f.name) && f.type !== "text/plain") {
      toast("error", "Format de fichier non supporté (attendu : .pgn)");
      return;
    }
    if (f.size > 5 * 1024 * 1024) { toast("error", "Fichier trop volumineux (max 5 Mo)"); return; }
    setText(await f.text());
    setGames([]); setErrors([]); setMessage(`Fichier chargé : ${f.name}`);
  }

  function validate() {
    const res = parsePgnText(text);
    setGames(res.games);
    setErrors(res.errors);
    setMessage(`${res.games.length} partie(s) valide(s), ${res.errors.length} erreur(s)`);
  }

  async function importAll() {
    if (games.length === 0) return;
    try {
      const ids = await saveGames(games.map((g) => ({
        pgn: g.pgn, white: g.white, black: g.black, result: g.result, date: g.date,
        event: g.event, eco: g.eco, opening: g.opening, source: "pgn" as const,
      })));
      setMessage(`${ids.length} partie(s) importée(s) dans IndexedDB`);
      toast("success", `${ids.length} partie(s) importée(s)`);
      await refresh();
    } catch (e) {
      const msg = `Erreur de sauvegarde : ${e instanceof Error ? e.message : String(e)}`;
      setMessage(msg);
      toast("error", msg);
    }
  }

  function validateFen() {
    const v = fenInput.trim();
    if (!v) { setFenResult({ ok: false, message: "FEN vide" }); return; }
    if (!isValidFen(v)) { setFenResult({ ok: false, message: "Position FEN invalide" }); return; }
    const norm = normalizeFen(v);
    setFenResult({ ok: true, message: `Position valide : ${norm}`, fen: norm });
  }

  async function loadFenInEditor() {
    if (!fenResult?.fen) return;
    sessionStorage.setItem("uca-load-fen", fenResult.fen);
    window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/position/`;
  }

  return (
    <AppShell>
      <main className="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-6">
        <h1 className="text-2xl font-bold">Importer</h1>

        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">PGN</h2>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) void readFile(f); }}
            className={`rounded-lg border-2 border-dashed p-3 transition-colors ${dragOver ? "border-[var(--accent)] bg-[var(--panel)]" : "border-[var(--border)]"}`}
          >
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={8}
              placeholder="Collez un ou plusieurs PGN ici, ou déposez un fichier .pgn…"
              className="w-full resize-y rounded border border-[var(--border)] bg-[var(--bg2)] p-2 font-mono text-sm"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-sm hover:bg-[var(--panel-hover)]">
                <Upload size={14} /> Choisir un fichier .pgn
                <input type="file" accept=".pgn,text/plain" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void readFile(f); e.target.value = ""; }} />
              </label>
              <Button onClick={validate}>Valider</Button>
              <Button variant="secondary" disabled={games.length === 0} onClick={importAll}>Importer dans le navigateur</Button>
            </div>
          </div>
          {message && <p className="text-sm" data-testid="message">{message}</p>}
          {errors.length > 0 && (
            <ul className="rounded-md border border-[var(--error)] p-3 text-sm text-[var(--error)]">
              {errors.map((e) => <li key={e.index}>Partie {e.index + 1} : {e.message}</li>)}
            </ul>
          )}
          {games.length > 0 && (
            <div className="flex flex-col gap-2">
              {games.map((g, i) => (
                <div key={i} className="rounded-md border border-[var(--border)] bg-[var(--panel)] p-3 text-sm">
                  <div className="font-medium">{g.white ?? "?"} vs {g.black ?? "?"} · {g.result} · {g.moveCount} demi-coups</div>
                  {g.warnings.length > 0 && <div className="text-[var(--imprecision)]">{g.warnings.join(" · ")}</div>}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">FEN</h2>
          <div className="flex flex-wrap gap-2">
            <input aria-label="FEN à valider" value={fenInput} onChange={(e) => { setFenInput(e.target.value); setFenResult(null); setSavedFen(null); }} placeholder="Collez une position FEN…" className="min-w-[280px] flex-1 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 font-mono text-xs" />
            <Button variant="secondary" onClick={validateFen}>Valider FEN</Button>
            {fenResult?.ok && (
              <>
                <Button variant="secondary" onClick={() => { const f = fenResult.fen!; setSavedFen(f); void db.positions.add({ name: `FEN ${new Date().toLocaleString("fr-FR")}`, fen: f, createdAt: Date.now() }); toast("success", "Position enregistrée"); }}>Sauvegarder</Button>
                <Button onClick={loadFenInEditor}>Ouvrir dans l&apos;éditeur</Button>
              </>
            )}
          </div>
          {fenResult && <p className={`text-sm ${fenResult.ok ? "" : "text-[var(--error)]"}`} data-testid="fen-message">{fenResult.message}</p>}
          {savedFen && <p className="mono text-xs text-[var(--fg2)]">Enregistrée : {savedFen}</p>}
        </section>

        <section className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Parties enregistrées ({stored.length})</h2>
            <div className="flex flex-wrap items-center gap-2">
              <input aria-label="Rechercher une partie" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher…" className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-xs" />
              <Button size="sm" variant="secondary" disabled={stored.length === 0} onClick={() => setSelected(new Set(stored.map((g) => g.id!)))}>Tout sélectionner</Button>
              <Button size="sm" variant="destructive" disabled={selected.size === 0} onClick={deleteSelected}>Supprimer la sélection ({selected.size})</Button>
            </div>
          </div>
          {stored.length === 0 && <p className="text-sm text-[var(--fg2)]">Aucune partie enregistrée pour l&apos;instant.</p>}
          {stored.filter((g) => {
            const q = search.trim().toLowerCase();
            if (!q) return true;
            return [g.white, g.black, g.result, g.date, g.source, g.eco].some((v) => (v ?? "").toLowerCase().includes(q));
          }).map((g) => (
            <div key={g.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm ${selected.has(g.id!) ? "border-[var(--accent)] bg-[var(--panel)]" : "border-[var(--border)] bg-[var(--panel)]"}`}>
              <div className="flex items-center gap-2">
                <input type="checkbox" aria-label={`Sélectionner ${g.white} vs ${g.black}`} checked={selected.has(g.id!)} onChange={() => toggle(g.id!)} />
                <span className="font-medium">{g.white ?? "?"} vs {g.black ?? "?"}</span>
                <span className="text-[var(--fg2)]"> · {g.result ?? "*"} · {g.source}{g.date ? ` · ${g.date}` : ""}</span>
                {g.analysis && <span className="ml-2 rounded bg-[var(--bg2)] px-1.5 py-0.5 text-xs text-[var(--best)]">analysée</span>}
              </div>
              <div className="flex items-center gap-1">
                <Link href="/analysis/" className="inline-flex items-center gap-1 rounded border border-[var(--border)] px-2 py-1 text-xs hover:bg-[var(--panel-hover)]"><ExternalLink size={12} /> Analyse</Link>
                <Button variant="destructive" size="sm" onClick={async () => { await deleteGame(g.id!); toast("info", "Partie supprimée"); await refresh(); }}><Trash2 size={12} /></Button>
              </div>
            </div>
          ))}
        </section>

        <CompareSection games={stored} />
      </main>
    </AppShell>
  );
}

function CompareSection({ games }: { games: StoredGame[] }) {
  const analyzed = useMemo(
    () => games.filter((g) => g.analysis).map((g) => ({
      id: g.id!, pgn: g.pgn, white: g.white ?? "?", black: g.black ?? "?", result: g.result ?? "*", date: g.date, analysis: g.analysis!,
    })),
    [games]
  );
  const [aId, setAId] = useState<number | "">("");
  const [bId, setBId] = useState<number | "">("");
  const [players, setPlayers] = useState<string[]>([]);
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");

  useEffect(() => {
    const set = new Set<string>();
    for (const g of analyzed) { set.add(g.white); set.add(g.black); }
    setPlayers([...set].sort());
  }, [analyzed]);
  useEffect(() => { if (!p1 && players.length) setP1(players[0]); if (!p2 && players.length > 1) setP2(players[1]); }, [players, p1, p2]);
  useEffect(() => { if (aId === "" && analyzed.length) setAId(analyzed[0].id); if (bId === "" && analyzed.length > 1) setBId(analyzed[1].id); }, [analyzed, aId, bId]);

  const records: AnalyzedGameRecord[] = analyzed.map((g) => ({ id: g.id, pgn: g.pgn, white: g.white, black: g.black, result: g.result, date: g.date, analysis: g.analysis }));
  const ga = analyzed.find((g) => g.id === aId);
  const gb = analyzed.find((g) => g.id === bId);
  const sa = ga ? computePlayerStats([{ id: ga.id, pgn: ga.pgn, white: ga.white, black: ga.black, result: ga.result, date: ga.date, analysis: ga.analysis }], ga.white) : null;
  const sb = gb ? computePlayerStats([{ id: gb.id, pgn: gb.pgn, white: gb.white, black: gb.black, result: gb.result, date: gb.date, analysis: gb.analysis }], gb.white) : null;
  const sp1 = p1 ? computePlayerStats(records, p1) : null;
  const sp2 = p2 ? computePlayerStats(records, p2) : null;

  if (analyzed.length === 0) {
    return (
      <section className="flex flex-col gap-2">
        <h2 className="flex items-center gap-1 text-lg font-semibold"><FileText size={16} /> Comparaison</h2>
        <p className="text-sm text-[var(--fg2)]">Analysez au moins deux parties (page Analyse) pour comparer parties et joueurs ici.</p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-center gap-1 text-lg font-semibold"><FileText size={16} /> Comparaison</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3 text-sm">
          <h3 className="mb-2 font-semibold">Comparer deux parties</h3>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Partie A" value={aId} onChange={(e) => setAId(Number(e.target.value))} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-xs">
              {analyzed.map((g) => <option key={g.id} value={g.id}>{g.white} vs {g.black}</option>)}
            </select>
            <select aria-label="Partie B" value={bId} onChange={(e) => setBId(Number(e.target.value))} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-xs">
              {analyzed.map((g) => <option key={g.id} value={g.id}>{g.white} vs {g.black}</option>)}
            </select>
          </div>
          {ga && gb && (
            <table className="mt-3 w-full text-xs">
              <thead><tr><th className="text-left">Métrique (Blancs de chaque partie)</th><th className="text-right">{ga.white}</th><th className="text-right">{gb.white}</th></tr></thead>
              <tbody>
                <tr><td>Précision</td><td className="text-right mono">{ga.analysis.whiteAccuracy?.toFixed(1) ?? "—"} %</td><td className="text-right mono">{gb.analysis.whiteAccuracy?.toFixed(1) ?? "—"} %</td></tr>
                <tr><td>Précision (Noirs)</td><td className="text-right mono">{ga.analysis.blackAccuracy?.toFixed(1) ?? "—"} %</td><td className="text-right mono">{gb.analysis.blackAccuracy?.toFixed(1) ?? "—"} %</td></tr>
                {(["blunder", "mistake", "inaccuracy", "brilliant", "best"] as MoveCategory[]).map((k) => (
                  <tr key={k}><td>{CATEGORY_LABELS[k]} (B/N)</td><td className="text-right mono">{ga.analysis.whiteSummary?.[k] ?? 0}/{ga.analysis.blackSummary?.[k] ?? 0}</td><td className="text-right mono">{gb.analysis.whiteSummary?.[k] ?? 0}/{gb.analysis.blackSummary?.[k] ?? 0}</td></tr>
                ))}
                <tr><td>Coups</td><td className="text-right mono">{ga.analysis.moves.length}</td><td className="text-right mono">{gb.analysis.moves.length}</td></tr>
              </tbody>
            </table>
          )}
          {sa && sb && (
            <div className="mt-3 h-32">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[
                  { name: "Précision", A: sa.avgAccuracy ?? 0, B: sb.avgAccuracy ?? 0 },
                  { name: "Victoires %", A: (sa.winRate ?? 0) * 100, B: (sb.winRate ?? 0) * 100 },
                ]}>
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                  <YAxis tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                  <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  <Bar dataKey="A" name={ga?.white ?? "A"} fill="var(--accent)" />
                  <Bar dataKey="B" name={gb?.white ?? "B"} fill="var(--info)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3 text-sm">
          <h3 className="mb-2 font-semibold">Comparer deux joueurs</h3>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Joueur A" value={p1} onChange={(e) => setP1(e.target.value)} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-xs">
              {players.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <select aria-label="Joueur B" value={p2} onChange={(e) => setP2(e.target.value)} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-xs">
              {players.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          {sp1 && sp2 && (
            <>
              <table className="mt-3 w-full text-xs">
                <thead><tr><th className="text-left">Métrique</th><th className="text-right">{p1}</th><th className="text-right">{p2}</th></tr></thead>
                <tbody>
                  <tr><td>Parties analysées</td><td className="text-right mono">{sp1.games}</td><td className="text-right mono">{sp2.games}</td></tr>
                  <tr><td>Taux de victoire</td><td className="text-right mono">{sp1.winRate !== null ? `${(sp1.winRate * 100).toFixed(1)} %` : "—"}</td><td className="text-right mono">{sp2.winRate !== null ? `${(sp2.winRate * 100).toFixed(1)} %` : "—"}</td></tr>
                  <tr><td>Précision moyenne</td><td className="text-right mono">{sp1.avgAccuracy?.toFixed(1) ?? "—"} %</td><td className="text-right mono">{sp2.avgAccuracy?.toFixed(1) ?? "—"} %</td></tr>
                  <tr><td>Grosses erreurs</td><td className="text-right mono">{sp1.categories.blunder}</td><td className="text-right mono">{sp2.categories.blunder}</td></tr>
                  <tr><td>Coups brillants</td><td className="text-right mono">{sp1.categories.brilliant}</td><td className="text-right mono">{sp2.categories.brilliant}</td></tr>
                </tbody>
              </table>
              <div className="mt-3 h-32">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={[
                    { name: "Précision", A: sp1.avgAccuracy ?? 0, B: sp2.avgAccuracy ?? 0 },
                    { name: "Victoires %", A: (sp1.winRate ?? 0) * 100, B: (sp2.winRate ?? 0) * 100 },
                  ]}>
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                    <YAxis tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                    <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <Bar dataKey="A" name={p1} fill="var(--accent)" />
                    <Bar dataKey="B" name={p2} fill="var(--info)" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
