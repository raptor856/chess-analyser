"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from "recharts";
import { Brain, CheckCircle2, XCircle, RotateCcw, Shuffle, BookMarked, Plus, Trash2, Puzzle, Target, Flag } from "lucide-react";
import { Chess, type Square } from "chess.js";
import { normalizeGames } from "@/lib/db/normalize";
import { db, type StoredGame, type TrainingRecord, type RepertoireEntry, type SavedPosition } from "@/lib/db";
import { replayPgn } from "@/lib/analysis/analyzeGame";
import { detectOpening } from "@/lib/stats/openings";
import { computePlayerStats, type AnalyzedGameRecord } from "@/lib/stats/analyzeStats";
import { applyMove, isValidFen } from "@/lib/chess/rules";
import { getEngine } from "@/lib/engine/worker";
import { formatScore } from "@/lib/engine/uci";
import { formatSan } from "@/lib/chess/notation";
import { pvToSan } from "@/lib/analysis/motifs/utils";
import { Button } from "@/components/ui/button";
import AppShell from "@/components/AppShell";
import { useToast } from "@/components/Toast";

const Chessboard = dynamic(() => import("@/components/Chessboard"), { ssr: false });

const TABS = ["Entraînement", "Positions favorites", "Répertoire", "Exercices", "Rapport"] as const;
type Tab = (typeof TABS)[number];

interface PuzzleItem {
  gameId: number;
  ply: number;
  fen: string;
  bestUci: string;
  playedSan: string;
  category: string;
  white?: string;
  black?: string;
}

interface CriticalMoment {
  gameId: number;
  label: string;
  ply: number;
  san: string;
  loss: number;
  category: string;
  evalBefore: string;
  evalAfter: string;
}

export default function TrainingPage() {
  const [tab, setTab] = useState<Tab>("Entraînement");
  const [games, setGames] = useState<StoredGame[]>([]);
  const [positions, setPositions] = useState<SavedPosition[]>([]);
  const [repertoire, setRepertoire] = useState<RepertoireEntry[]>([]);
  const [training, setTraining] = useState<TrainingRecord[]>([]);
  const [favorites, setFavorites] = useState<number[]>([]);

  async function refresh() {
    try {
      const all = await db.games.toArray().then(normalizeGames);
      setGames(all);
      setPositions(await db.positions.orderBy("createdAt").reverse().toArray());
      setRepertoire(await db.repertoire.orderBy("createdAt").reverse().toArray());
      setTraining(await db.training.orderBy("createdAt").reverse().limit(100).toArray());
      setFavorites((await db.favorites.toArray()).map((f) => f.gameId));
    } catch { /* ignore */ }
  }
  useEffect(() => { void refresh(); }, []);

  const analyzed = useMemo(() => games.filter((g) => g.analysis), [games]);

  return (
    <AppShell>
      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-bold">Entraînement & bonus</h1>
        <div className="flex flex-wrap gap-1 border-b border-[var(--border)]">
          {TABS.map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-t px-3 py-2 text-sm ${tab === t ? "border border-b-0 border-[var(--border)] bg-[var(--panel)] font-medium" : "text-[var(--fg2)] hover:text-[var(--fg)]"}`}>
              {t}
            </button>
          ))}
        </div>

        {tab === "Entraînement" && <TrainingTab analyzed={analyzed} onSaved={refresh} />}
        {tab === "Positions favorites" && <FavoritesTab games={games} favorites={favorites} positions={positions} onRefresh={refresh} />}
        {tab === "Répertoire" && <RepertoireTab games={analyzed} repertoire={repertoire} onRefresh={refresh} />}
        {tab === "Exercices" && <ExercisesTab analyzed={analyzed} onSaved={refresh} />}
        {tab === "Rapport" && <ReportTab analyzed={analyzed} training={training} />}
      </main>
    </AppShell>
  );
}

/* ---------- Entraînement : rejouer des positions critiques + détection des moments critiques ---------- */

function TrainingTab({ analyzed, onSaved }: { analyzed: StoredGame[]; onSaved: () => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<"critical" | "play">("critical");
  const [selectedGameId, setSelectedGameId] = useState<number | "">("");
  const [critical, setCritical] = useState<CriticalMoment[]>([]);
  const [idx, setIdx] = useState(0);
  const [fen, setFen] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [solved, setSolved] = useState<"pending" | "correct" | "wrong">("pending");
  const [score, setScore] = useState({ ok: 0, total: 0 });

  const game = analyzed.find((g) => g.id === selectedGameId);

  function loadCritical() {
    if (!game?.analysis) return;
    const items: CriticalMoment[] = [];
    for (const m of game.analysis.moves) {
      if (m.loss >= 150 || m.category === "brilliant" || m.category === "blunder") {
        items.push({
          gameId: game.id!, label: `${m.moveNumber}${m.color === "w" ? "." : "..."} ${m.san}`,
          ply: m.ply, san: m.san, loss: m.loss, category: m.category,
          evalBefore: formatScore(m.evalBefore), evalAfter: formatScore(m.evalAfter),
        });
      }
    }
    setCritical(items);
    setIdx(0);
    setScore({ ok: 0, total: 0 });
    setFeedback(null);
  }

  useEffect(() => {
    if (mode !== "critical" || !game?.analysis || critical.length === 0) { setFen(null); return; }
    const cur = critical[idx];
    const m = game.analysis.moves.find((x) => x.ply === cur.ply);
    setFen(m?.fenBefore ?? null);
    setFeedback(null);
    setSolved("pending");
  }, [mode, idx, critical, game]);

  const curMoment = critical[idx];
  const curMove = curMoment && game?.analysis ? game.analysis.moves.find((x) => x.ply === curMoment.ply) : null;

  function onTrainMove(nextFen: string) {
    if (!fen || !curMove || solved !== "pending") return;
    const from = nextFen === curMove.fenAfter;
    // Accept any move whose resulting FEN matches engine's best line first move
    let correct = false;
    if (curMove.bestMove) {
      try {
        const c = new Chess(fen);
        const m = c.move({ from: curMove.bestMove.slice(0, 2), to: curMove.bestMove.slice(2, 4), promotion: curMove.bestMove[4] as never });
        if (m && c.fen() === nextFen) correct = true;
      } catch { /* ignore */ }
    } else if (from) correct = true;
    setSolved(correct ? "correct" : "wrong");
    setScore((s) => ({ ok: s.ok + (correct ? 1 : 0), total: s.total + 1 }));
    setFeedback(correct ? "Bien joué !" : `Le meilleur coup était ${curMove.explanation.bestSan ?? curMove.bestMove}. Joué : ${curMove.san} (${curMove.explanation.categoryLabel}).`);
    void db.training.add({ gameId: curMoment.gameId, ply: curMoment.ply, fen, bestUci: curMove.bestMove, playedSan: curMove.san, category: curMove.category, correct, createdAt: Date.now() }).then(onSaved);
    if (correct) setFen(nextFen);
  }

  // Rejouer une partie contre le moteur (onglet play)
  const [playFen, setPlayFen] = useState<string | null>(null);
  const [playHistory, setPlayHistory] = useState<{ san: string; fen: string }[]>([]);
  const [result, setResult] = useState("");

  function startReplay() {
    if (!game) return;
    const r = replayPgn(game.pgn);
    const start = r.fens[Math.max(0, r.fens.length - 1)];
    setPlayFen(r.fens[0]);
    setPlayHistory([]);
    setResult("");
    void start;
  }

  // déduire le coup joué par l'utilisateur à partir du FEN
  async function onPlayMove(nextFen: string) {
    if (!playFen) return;
    const c = new Chess(playFen);
    const found = c.moves({ verbose: true }).find((m) => {
      const t = new Chess(playFen);
      t.move({ from: m.from, to: m.to, promotion: m.promotion });
      return t.fen() === nextFen;
    });
    const san = found?.san ?? "?";
    setPlayFen(nextFen);
    setPlayHistory((h) => [...h, { san, fen: nextFen }]);
    const after = new Chess(nextFen);
    if (after.isCheckmate()) { setResult(after.turn() === "w" ? "Les Noirs gagnent par mat" : "Les Blancs gagnent par mat"); return; }
    if (after.isDraw() || after.isStalemate()) { setResult("Nulle"); return; }
    // Engine reply
    try {
      const res = await getEngine().analyze(nextFen, after.turn() as "w" | "b", { depth: 8, multiPV: 1 });
      const best = res.bestMove;
      if (best && best !== "(none)") {
        const r = applyMove(nextFen, best.slice(0, 2) as Square, best.slice(2, 4) as Square, (best[4] ?? undefined) as never);
        if (r.ok && r.fen) {
          setPlayFen(r.fen);
          setPlayHistory((h) => [...h, { san: `(moteur) ${r.san}`, fen: r.fen! }]);
          const chk = new Chess(r.fen);
          if (chk.isCheckmate()) setResult(chk.turn() === "w" ? "Les Noirs gagnent par mat" : "Les Blancs gagnent par mat");
        }
      }
    } catch { /* ignore */ }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button variant={mode === "critical" ? "default" : "secondary"} onClick={() => setMode("critical")}><Target size={14} /> Positions critiques</Button>
        <Button variant={mode === "play" ? "default" : "secondary"} onClick={() => setMode("play")}><RotateCcw size={14} /> Rejouer contre le moteur</Button>
        <select aria-label="Partie d'entraînement" value={selectedGameId} onChange={(e) => setSelectedGameId(e.target.value ? Number(e.target.value) : "")} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm">
          <option value="">— Choisir une partie analysée —</option>
          {analyzed.map((g) => <option key={g.id} value={g.id}>{g.white} vs {g.black}</option>)}
        </select>
        {mode === "critical" ? <Button onClick={loadCritical} disabled={!game}>Charger les moments critiques</Button> : <Button onClick={startReplay} disabled={!game}>Démarrer</Button>}
        <select aria-label="Partie pour liste critique" className="hidden" />
      </div>

      {mode === "critical" && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="w-full max-w-[560px]">
            {fen ? <Chessboard fen={fen} playable={solved === "pending"} onMove={onTrainMove} orientation="white" /> : <div className="flex aspect-square items-center justify-center rounded border border-dashed border-[var(--border)] p-6 text-sm text-[var(--fg2)]">Choisissez une partie puis chargez les moments critiques (erreurs, grosses erreurs, coups brillants).</div>}
          </div>
          <div className="flex flex-col gap-3 text-sm">
            {critical.length > 0 && curMoment && curMove && (
              <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3">
                <div className="font-semibold">Position {idx + 1}/{critical.length}</div>
                <div className="mt-1 text-xs text-[var(--fg2)]">Coup joué dans la partie : {curMoment.san} ({curMoment.category}) · éval avant {curMoment.evalBefore} → après {curMoment.evalAfter}</div>
                <div className="mt-2 text-xs">À vous de trouver le meilleur coup pour {curMove.color === "w" ? "les Blancs" : "les Noirs"}.</div>
                {feedback && (
                  <div className={`mt-2 flex items-start gap-2 rounded p-2 text-xs ${solved === "correct" ? "bg-[color-mix(in_srgb,var(--best)_15%,transparent)] text-[var(--best)]" : "bg-[color-mix(in_srgb,var(--error)_15%,transparent)] text-[var(--error)]"}`}>
                    {solved === "correct" ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                    <span>{feedback}</span>
                  </div>
                )}
                {solved !== "pending" && (
                  <div className="mt-2 flex gap-2">
                    {idx + 1 < critical.length
                      ? <Button size="sm" onClick={() => setIdx((i) => i + 1)}>Suivant</Button>
                      : <Button size="sm" onClick={() => setIdx(0)}><Shuffle size={12} /> Recommencer</Button>}
                  </div>
                )}
                <div className="mt-2 text-xs text-[var(--fg2)]">Score : {score.ok}/{score.total}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {mode === "play" && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="w-full max-w-[560px]">
            {playFen ? <Chessboard fen={playFen} playable={!result} onMove={onPlayMove} orientation="white" /> : <div className="flex aspect-square items-center justify-center rounded border border-dashed border-[var(--border)] p-6 text-sm text-[var(--fg2)]">Sélectionnez une partie analysée puis démarrez pour la rejouer contre Stockfish.</div>}
          </div>
          <div className="flex flex-col gap-2 text-sm">
            {result && <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2 font-semibold">{result}</div>}
            {playHistory.length > 0 && (
              <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-xs">
                <div className="mb-1 font-semibold">Coups</div>
                <div className="mono flex flex-wrap gap-1">
                  {playHistory.map((h, i) => <span key={i}>{i % 2 === 0 ? `${Math.floor(i / 2) + 1}.` : ""} {formatSan(h.san, "fr")}</span>)}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Positions favorites ---------- */

function FavoritesTab({ games, favorites, positions, onRefresh }: { games: StoredGame[]; favorites: number[]; positions: SavedPosition[]; onRefresh: () => void }) {
  const toast = useToast();
  const [selGame, setSelGame] = useState<number | "">("");
  const [ply, setPly] = useState(0);
  const [name, setName] = useState("");
  const game = games.find((g) => g.id === selGame);
  const replay = useMemo(() => { try { return game ? replayPgn(game.pgn) : null; } catch { return null; } }, [game]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <label>Partie
          <select value={selGame} onChange={(e) => { setSelGame(e.target.value ? Number(e.target.value) : ""); setPly(0); }} className="ml-1 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-xs">
            <option value="">—</option>
            {games.map((g) => <option key={g.id} value={g.id}>{g.white} vs {g.black}</option>)}
          </select>
        </label>
        {replay && (
          <>
            <label>Coup (demi-coup)
              <input type="number" min={0} max={replay.fens.length - 1} value={ply} onChange={(e) => setPly(Math.max(0, Math.min(replay.fens.length - 1, Number(e.target.value))))} className="ml-1 w-16 rounded border border-[var(--border)] bg-[var(--bg2)] px-1 py-1 text-xs" />
            </label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom de la position" className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-xs" />
            <Button size="sm" onClick={async () => {
              const fen = replay.fens[ply];
              await db.positions.add({ name: name || `Position ${game?.white} vs ${game?.black} coup ${ply}`, fen, createdAt: Date.now() });
              setName("");
              toast("success", "Position favorite ajoutée");
              onRefresh();
            }}><Plus size={12} /> Ajouter</Button>
          </>
        )}
      </div>
      {replay && game && <div className="w-full max-w-[480px]"><Chessboard fen={replay.fens[ply]} playable={false} /></div>}

      <h2 className="flex items-center gap-1 text-lg font-semibold"><Flag size={16} /> Parties favorites ({favorites.length})</h2>
      <div className="grid gap-2 sm:grid-cols-2">
        {favorites.map((gid) => {
          const g = games.find((x) => x.id === gid);
          return (
            <div key={`fav-${gid}`} className="flex items-center justify-between rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-sm">
              <span>{g ? `${g.white} vs ${g.black}` : `Partie #${gid}`}</span>
              <Button size="sm" variant="ghost" onClick={async () => { await db.favorites.where("gameId").equals(gid).delete(); onRefresh(); }}><Trash2 size={12} /></Button>
            </div>
          );
        })}
        {favorites.length === 0 && <p className="text-sm text-[var(--fg2)]">Aucune partie favorite (étoile dans la page Analyse).</p>}
      </div>
      <h2 className="text-lg font-semibold">Positions sauvegardées ({positions.length})</h2>
      <div className="grid gap-2">
        {positions.length === 0 && <p className="text-sm text-[var(--fg2)]">Aucune position sauvegardée (page Position ou Import FEN).</p>}
        {positions.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-sm">
            <div>
              <div className="font-medium">{p.name}</div>
              <div className="mono text-xs text-[var(--fg2)]">{p.fen}</div>
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant="secondary" onClick={() => { sessionStorage.setItem("uca-load-fen", p.fen); window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/position/`; }}>Ouvrir</Button>
              <Button size="sm" variant="ghost" onClick={async () => { if (p.id) { await db.positions.delete(p.id); onRefresh(); } }}><Trash2 size={12} /></Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- Répertoire d'ouvertures ---------- */

function RepertoireTab({ games, repertoire, onRefresh }: { games: StoredGame[]; repertoire: RepertoireEntry[]; onRefresh: () => void }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [line, setLine] = useState("");
  const [color, setColor] = useState<"w" | "b">("w");

  async function add() {
    const moves = line.trim().split(/\s+/).filter(Boolean);
    if (!name.trim() || moves.length === 0) return;
    // valider la ligne avec chess.js
    const c = new Chess();
    try {
      for (const m of moves) c.move(m);
    } catch {
      toast("error", "Ligne SAN invalide");
      return;
    }
    await db.repertoire.add({ name: name.trim(), line: moves, color, createdAt: Date.now() });
    setName(""); setLine("");
    toast("success", "Ligne ajoutée au répertoire");
    onRefresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom de la ligne" className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-xs" />
        <input value={line} onChange={(e) => setLine(e.target.value)} placeholder="Coups SAN : e4 e5 Nf3 Nc6" className="min-w-[240px] flex-1 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 font-mono text-xs" />
        <select value={color} onChange={(e) => setColor(e.target.value as "w" | "b")} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-xs">
          <option value="w">Blancs</option>
          <option value="b">Noirs</option>
        </select>
        <Button size="sm" onClick={add}><Plus size={12} /> Ajouter</Button>
      </div>
      <p className="text-xs text-[var(--fg2)]">Suggestions issues des parties analysées :</p>
      <OpeningSuggestions games={games} />
      <h2 className="flex items-center gap-1 text-lg font-semibold"><BookMarked size={16} /> Mon répertoire ({repertoire.length})</h2>
      {repertoire.length === 0 && <p className="text-sm text-[var(--fg2)]">Aucune ligne enregistrée.</p>}
      {repertoire.map((r) => (
        <div key={r.id} className="flex items-center justify-between rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-sm">
          <div>
            <span className="font-medium">{r.name}</span> <span className="text-xs text-[var(--fg2)]">({r.color === "w" ? "Blancs" : "Noirs"})</span>
            <div className="mono text-xs text-[var(--fg2)]">{r.line.join(" ")}</div>
          </div>
          <Button size="sm" variant="ghost" onClick={async () => { await db.repertoire.delete(r.id!); onRefresh(); }}><Trash2 size={12} /></Button>
        </div>
      ))}
    </div>
  );
}

function OpeningSuggestions({ games }: { games: StoredGame[] }) {
  const toast = useToast();
  const suggestions = useMemo(() => {
    const set = new Map<string, { eco: string | null; name: string | null; line: string; count: number }>();
    for (const g of games) {
      if (!g.analysis) continue;
      const sans = g.analysis.moves.map((m) => m.san);
      const det = detectOpening(sans);
      if (!det.name) continue;
      const key = `${det.eco}|${det.name}`;
      const row = set.get(key) ?? { eco: det.eco, name: det.name, line: sans.slice(0, Math.max(det.matchedPlies, 1)).join(" "), count: 0 };
      row.count++;
      set.set(key, row);
    }
    return [...set.values()].sort((a, b) => b.count - a.count).slice(0, 8);
  }, [games]);
  if (suggestions.length === 0) return <p className="text-xs text-[var(--fg2)]">Analysez des parties pour obtenir des suggestions.</p>;
  return (
    <div className="grid gap-1 sm:grid-cols-2">
      {suggestions.map((s) => (
        <div key={`${s.eco}-${s.name}`} className="flex items-center justify-between gap-2 rounded border border-[var(--border)] p-2 text-xs">
          <div>
            <span className="font-medium">{s.name}</span> <span className="mono text-[var(--fg2)]">{s.eco}</span> · {s.count} partie(s)
            <div className="mono text-[var(--fg2)]">{s.line}</div>
          </div>
          <Button size="sm" variant="secondary" onClick={async () => {
            await db.repertoire.add({ name: s.name ?? "Ouverture", line: s.line.split(" "), color: "w", createdAt: Date.now() });
            toast("success", "Ajouté au répertoire");
          }}><Plus size={12} /></Button>
        </div>
      ))}
    </div>
  );
}

/* ---------- Exercices : quiz, finale, analyse multi-profondeur, positions similaires ---------- */

function ExercisesTab({ analyzed, onSaved }: { analyzed: StoredGame[]; onSaved: () => void }) {
  const toast = useToast();
  const [sub, setSub] = useState<"quiz" | "endgame" | "depths" | "similar">("quiz");
  const [selGame, setSelGame] = useState<number | "">("");
  const [puzzles, setPuzzles] = useState<PuzzleItem[]>([]);
  const [pIdx, setPIdx] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const [result, setResult] = useState<"ok" | "ko" | null>(null);
  const [selectedSan, setSelectedSan] = useState<string | null>(null);

  const game = analyzed.find((g) => g.id === selGame);

  function buildPuzzles() {
    if (!game?.analysis) return;
    const items: PuzzleItem[] = [];
    for (const m of game.analysis.moves) {
      if (["blunder", "mistake", "inaccuracy"].includes(m.category) && m.bestMove) {
        items.push({ gameId: game.id!, ply: m.ply, fen: m.fenBefore, bestUci: m.bestMove, playedSan: m.san, category: m.category, white: game.white, black: game.black });
      }
    }
    setPuzzles(items.sort(() => Math.random() - 0.5).slice(0, 10));
    setPIdx(0); setAnswer(null); setResult(null);
  }

  const puzzle = puzzles[pIdx];
  const bestSan = useMemo(() => puzzle ? pvToSan(puzzle.fen, [puzzle.bestUci])[0] ?? puzzle.bestUci : null, [puzzle]);
  const candidates = useMemo(() => {
    if (!puzzle) return [];
    const c = new Chess(puzzle.fen);
    return c.moves({ verbose: true }).map((m) => m.san);
  }, [puzzle]);

  // Analyse multi-profondeur
  const [depthResults, setDepthResults] = useState<{ depth: number; score: string; best: string; nodes: number }[]>([]);
  const [depthFen, setDepthFen] = useState("");
  const [depthBusy, setDepthBusy] = useState(false);

  async function runDepthComparison() {
    const fen = depthFen.trim() || (game?.analysis ? game.analysis.moves[0].fenBefore : "");
    if (!isValidFen(fen)) { toast("error", "FEN invalide"); return; }
    setDepthBusy(true);
    setDepthResults([]);
    try {
      for (const d of [4, 8, 12]) {
        const res = await getEngine().analyze(fen, fen.split(" ")[1] === "b" ? "b" : "w", { depth: d, multiPV: 1 });
        const l = res.finalLines[0];
        setDepthResults((prev) => [...prev, { depth: d, score: l ? formatScore(l.score) : "—", best: res.bestMove ?? "—", nodes: l?.nodes ?? 0 }]);
      }
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "Erreur");
    } finally { setDepthBusy(false); }
  }

  // Analyse des finales : positions avec peu de matériel
  const endgames = useMemo(() => {
    const out: { gameId: number; ply: number; fen: string; pieces: number; label: string }[] = [];
    for (const g of analyzed) {
      if (!g.analysis) continue;
      for (const m of g.analysis.moves) {
        if (m.ply % 2 !== 0) continue;
        const board = new Chess(m.fenAfter).board();
        let pieces = 0;
        for (const row of board) for (const cell of row) if (cell && cell.type !== "k" && cell.type !== "p") pieces++;
        if (pieces <= 4 && !out.some((x) => x.gameId === g.id)) {
          out.push({ gameId: g.id!, ply: m.ply, fen: m.fenAfter, pieces, label: `${g.white} vs ${g.black} (coup ${m.moveNumber})` });
        }
      }
    }
    return out.slice(0, 10);
  }, [analyzed]);

  // Recherche de positions similaires (même pièces simplifiées : signature matériel + trait)
  const [simFen, setSimFen] = useState("");
  const [simResults, setSimResults] = useState<{ gameId: number; label: string; ply: number; fen: string; dist: number }[]>([]);

  function pieceSignature(fen: string): string {
    try {
      const c = new Chess(fen);
      const counts: Record<string, number> = { wq: 0, wr: 0, wb: 0, wn: 0, wp: 0, bq: 0, br: 0, bb: 0, bn: 0, bp: 0 };
      for (const row of c.board()) for (const cell of row) {
        if (!cell) continue;
        if (cell.type === "k") continue;
        counts[`${cell.color}${cell.type}`]++;
      }
      return `${fen.split(" ")[1]}|${Object.entries(counts).map(([k, v]) => `${k}${v}`).join(",")}`;
    } catch { return ""; }
  }

  function findSimilar() {
    const target = simFen.trim();
    if (!isValidFen(target)) { toast("error", "FEN invalide"); return; }
    const turn = target.split(" ")[1];
    const tSig = pieceSignature(target);
    const results: { gameId: number; label: string; ply: number; fen: string; dist: number }[] = [];
    for (const g of analyzed) {
      if (!g.analysis) continue;
      for (const m of g.analysis.moves) {
        if (m.fenAfter.split(" ")[1] !== turn) continue;
        if (pieceSignature(m.fenAfter) === tSig) {
          results.push({ gameId: g.id!, label: `${g.white} vs ${g.black} coup ${m.moveNumber}`, ply: m.ply, fen: m.fenAfter, dist: 0 });
          break;
        }
      }
    }
    setSimResults(results.slice(0, 15));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <Button variant={sub === "quiz" ? "default" : "secondary"} size="sm" onClick={() => setSub("quiz")}><Puzzle size={12} /> Quiz</Button>
        <Button variant={sub === "endgame" ? "default" : "secondary"} size="sm" onClick={() => setSub("endgame")}>Finales</Button>
        <Button variant={sub === "depths" ? "default" : "secondary"} size="sm" onClick={() => setSub("depths")}>Profondeurs</Button>
        <Button variant={sub === "similar" ? "default" : "secondary"} size="sm" onClick={() => setSub("similar")}>Positions similaires</Button>
      </div>

      {sub === "quiz" && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <select value={selGame} onChange={(e) => setSelGame(e.target.value ? Number(e.target.value) : "")} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm">
              <option value="">— Choisir une partie analysée —</option>
              {analyzed.map((g) => <option key={g.id} value={g.id}>{g.white} vs {g.black}</option>)}
            </select>
            <Button onClick={buildPuzzles} disabled={!game}>Générer le quiz</Button>
          </div>
          {puzzle && bestSan && (
            <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3 text-sm">
              <div className="font-semibold">Question {pIdx + 1}/{puzzles.length}</div>
              <div className="mt-1 text-xs text-[var(--fg2)]">Position avant le coup joué ({puzzle.playedSan}). Trouvez le meilleur coup.</div>
              <div className="mt-2 grid grid-cols-2 gap-1 sm:grid-cols-4">
                {candidates.map((san) => (
                  <button key={san} disabled={result !== null} onClick={() => {
                    setSelectedSan(san); setAnswer(san);
                    const ok = san === bestSan;
                    setResult(ok ? "ok" : "ko");
                    void db.training.add({ gameId: puzzle.gameId, ply: puzzle.ply, fen: puzzle.fen, bestUci: puzzle.bestUci, playedSan: san, category: puzzle.category, correct: ok, createdAt: Date.now() }).then(onSaved);
                  }} className={`mono rounded border px-2 py-1 text-xs ${result && san === bestSan ? "border-[var(--best)] text-[var(--best)]" : result && san === selectedSan ? "border-[var(--error)] text-[var(--error)]" : "border-[var(--border)] hover:bg-[var(--panel-hover)]"}`}>
                    {san}
                  </button>
                ))}
              </div>
              {result && (
                <div className="mt-2 text-xs">
                  {result === "ok" ? <span className="text-[var(--best)]"><CheckCircle2 size={12} className="inline" /> Bonne réponse !</span> : <span className="text-[var(--error)]"><XCircle size={12} className="inline" /> Mauvaise réponse. Le meilleur coup était {bestSan}.</span>}
                  <div className="mt-2"><Button size="sm" onClick={() => { setPIdx((i) => (i + 1) % puzzles.length); setAnswer(null); setResult(null); }}>Suivant</Button></div>
                </div>
              )}
            </div>
          )}
          {puzzles.length === 0 && <p className="text-sm text-[var(--fg2)]">Générez un quiz à partir des erreurs de vos parties analysées.</p>}
        </div>
      )}

      {sub === "endgame" && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-[var(--fg2)]">Positions de finale (≤ 4 pièces non-roi/pion) trouvées dans vos parties analysées.</p>
          {endgames.length === 0 && <p className="text-sm text-[var(--fg2)]">Aucune finale détectée.</p>}
          {endgames.map((e) => (
            <div key={`${e.gameId}-${e.ply}`} className="flex items-center justify-between rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-sm">
              <div>
                <div>{e.label}</div>
                <div className="mono text-xs text-[var(--fg2)]">{e.fen}</div>
              </div>
              <Button size="sm" variant="secondary" onClick={() => { sessionStorage.setItem("uca-load-fen", e.fen); window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/position/`; }}>Analyser</Button>
            </div>
          ))}
        </div>
      )}

      {sub === "depths" && (
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex flex-wrap gap-2">
            <input value={depthFen} onChange={(e) => setDepthFen(e.target.value)} placeholder="FEN (vide = position initiale)" className="min-w-[260px] flex-1 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 font-mono text-xs" />
            <Button onClick={runDepthComparison} disabled={depthBusy}>{depthBusy ? "Analyse…" : "Comparer les profondeurs"}</Button>
          </div>
          {depthResults.length > 0 && (
            <table className="w-full text-xs">
              <thead><tr><th className="text-left">Profondeur</th><th className="text-left">Évaluation</th><th className="text-left">Meilleur coup</th><th className="text-left">Nœuds</th></tr></thead>
              <tbody>
                {depthResults.map((r) => (
                  <tr key={r.depth} className="border-t border-[var(--border)]"><td className="mono">{r.depth}</td><td className="mono">{r.score}</td><td className="mono">{r.best}</td><td className="mono">{r.nodes.toLocaleString("fr-FR")}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {sub === "similar" && (
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex flex-wrap gap-2">
            <input value={simFen} onChange={(e) => setSimFen(e.target.value)} placeholder="FEN de référence" className="min-w-[260px] flex-1 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 font-mono text-xs" />
            <Button onClick={findSimilar}>Rechercher</Button>
          </div>
          {simResults.map((r) => (
            <div key={`${r.gameId}-${r.ply}`} className="rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-xs">
              <div>{r.label}</div>
              <div className="mono text-[var(--fg2)]">{r.fen}</div>
            </div>
          ))}
          {simResults.length === 0 && <p className="text-xs text-[var(--fg2)]">Recherche par signature de matériel et trait identiques dans les parties analysées.</p>}
        </div>
      )}
    </div>
  );
}

/* ---------- Rapport de progression ---------- */

function ReportTab({ analyzed, training }: { analyzed: StoredGame[]; training: TrainingRecord[] }) {
  const [player, setPlayer] = useState("");
  const records: AnalyzedGameRecord[] = analyzed.map((g) => ({ id: g.id, pgn: g.pgn, white: g.white, black: g.black, result: g.result, date: g.date, analysis: g.analysis! }));
  const players = useMemo(() => {
    const set = new Set<string>();
    for (const g of analyzed) { if (g.white) set.add(g.white); if (g.black) set.add(g.black); }
    return [...set].sort();
  }, [analyzed]);
  const active = player || players[0] || "";
  const stats = active ? computePlayerStats(records, active) : null;

  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex flex-wrap gap-2">
        <select value={active} onChange={(e) => setPlayer(e.target.value)} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm">
          {players.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>
      {!stats && <p className="text-[var(--fg2)]">Aucune partie analysée. Analysez des parties pour générer un rapport.</p>}
      {stats && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Stat label="Parties analysées" value={stats.games} />
            <Stat label="Précision moyenne" value={stats.avgAccuracy !== null ? `${stats.avgAccuracy.toFixed(1)} %` : "—"} />
            <Stat label="Taux de victoire" value={stats.winRate !== null ? `${(stats.winRate * 100).toFixed(1)} %` : "—"} />
            <Stat label="Grosses erreurs" value={stats.categories.blunder} />
            <Stat label="Imprécisions" value={stats.categories.inaccuracy} />
            <Stat label="Coups brillants" value={stats.categories.brilliant} />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3">
              <h2 className="mb-2 text-sm font-semibold">Précision dans le temps</h2>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={stats.accuracyOverTime}>
                    <CartesianGrid stroke="var(--border)" />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                    <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                    <Line type="monotone" dataKey="white" name="Blancs" stroke="var(--accent)" connectNulls />
                    <Line type="monotone" dataKey="black" name="Noirs" stroke="var(--info)" connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3">
              <h2 className="mb-2 text-sm font-semibold">Erreurs par partie</h2>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.errorsPerGame}>
                    <CartesianGrid stroke="var(--border)" />
                    <XAxis dataKey="gameId" tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                    <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                    <Bar dataKey="errors" fill="var(--error)" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
          <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3">
            <h2 className="mb-1 text-sm font-semibold">Rapport d&apos;entraînement</h2>
            <p className="text-xs">
              {training.length === 0
                ? "Aucun exercice réalisé pour l'instant (onglet Entraînement ou Exercices)."
                : `${training.length} exercice(s) réalisé(s) · ${training.filter((t) => t.correct).length} réussite(s) · ${training.filter((t) => !t.correct).length} échec(s).`}
            </p>
            {training.length > 0 && (
              <div className="mt-2 flex flex-col gap-1 text-xs">
                {training.slice(0, 8).map((t) => (
                  <div key={t.id} className="flex items-center gap-2">
                    {t.correct ? <CheckCircle2 size={12} className="text-[var(--best)]" /> : <XCircle size={12} className="text-[var(--error)]" />}
                    <span className="mono">{t.playedSan}</span>
                    <span className="text-[var(--fg2)]">{t.category} · {new Date(t.createdAt).toLocaleDateString("fr-FR")}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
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
