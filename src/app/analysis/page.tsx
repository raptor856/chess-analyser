"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, CartesianGrid,
} from "recharts";
import {
  ChevronFirst, ChevronLeft, ChevronRight, ChevronLast, Play, Pause, FlipHorizontal, Download,
  Upload, Info, Star,
} from "lucide-react";
import { Chess } from "chess.js";
import { listGames, getGame, saveGames } from "@/lib/import/store";
import { normalizeGames } from "@/lib/db/normalize";
import { db, type StoredGame } from "@/lib/db";
import {
  analyzeGame, budgetMovetime, replayPgn, type GameAnalysis, type MoveAnalysis, type AnalyzeProgress,
} from "@/lib/analysis/analyzeGame";
import { CATEGORY_LABELS, type MoveCategory } from "@/lib/analysis/classify";
import { getEngine, getEnginePool } from "@/lib/engine/worker";
import { formatScore, scoreToCp, type EngineLine, type Score } from "@/lib/engine/uci";
import { formatSan, type NotationLang } from "@/lib/chess/notation";
import { parsePgnText, exportAnnotatedPgn } from "@/lib/import/pgn";
import { loadSettings } from "@/lib/settings";
import { pvToSan } from "@/lib/analysis/motifs/utils";
import { Button } from "@/components/ui/button";
import NumberField from "@/components/NumberField";
import MoveIcon, { categoryStyle } from "@/components/MoveIcon";
import { moveArrow, type Arrow } from "@/components/Chessboard";
import AppShell from "@/components/AppShell";
import ContextMenu from "@/components/ContextMenu";
import Modal from "@/components/Modal";
import { useToast } from "@/components/Toast";

const Chessboard = dynamic(() => import("@/components/Chessboard"), { ssr: false });
const EvalBar = dynamic(() => import("@/components/EvalBar"), { ssr: false });

interface VariantNode {
  id: string;
  parentId: string | null;
  uci: string;
  parentFen: string;
  fen: string;
  san: string;
  scoreText: string;
  pvSan: string[];
  depth: number;
}

interface LiveInfo {
  multipv: number;
  depth: number;
  seldepth?: number;
  nodes: number;
  nps: number;
  time: number;
  score: Score;
  pv: string[];
}

const EMPTY_ARROWS: Arrow[] = [];

function parseDisplayScore(s: string): Score | null {
  if (s.startsWith("-M")) return { type: "mate", value: -(Number(s.slice(2)) || 1) };
  if (s.startsWith("M")) return { type: "mate", value: Number(s.slice(1)) || 1 };
  const n = Number(s);
  return Number.isFinite(n) ? { type: "cp", value: Math.round(n * 100) } : null;
}

export default function AnalysisPage() {
  const toast = useToast();
  const [games, setGames] = useState<StoredGame[]>([]);
  const [game, setGame] = useState<StoredGame | null>(null);
  const [analysis, setAnalysis] = useState<GameAnalysis | null>(null);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState<AnalyzeProgress | null>(null);
  const [ply, setPly] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [lang, setLang] = useState<NotationLang>("fr");
  const [autoplay, setAutoplay] = useState(false);
  const [autoplaySpeed, setAutoplaySpeed] = useState(900);
  const [depth, setDepth] = useState(25);
  const [multiPV, setMultiPV] = useState(2);
  const [movetime, setMovetime] = useState<number | null>(null);
  const [abort, setAbort] = useState<AbortController | null>(null);
  const [variants, setVariants] = useState<VariantNode[]>([]);
  const [activeVariantId, setActiveVariantId] = useState<string>("main");
  const [variantPly, setVariantPly] = useState(0);
  const [liveLines, setLiveLines] = useState<LiveInfo[]>([]);
  const [liveBest, setLiveBest] = useState<string | null>(null);
  const [analyzingPos, setAnalyzingPos] = useState(false);
  const [autoAnalyze, setAutoAnalyze] = useState(true);
  const [engineBusy, setEngineBusy] = useState(false);
  const [showPgnModal, setShowPgnModal] = useState(false);
  const [pgnInput, setPgnInput] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [favorite, setFavorite] = useState(false);

  const liveRenderRef = useRef<Map<number, LiveInfo>>(new Map());
  const liveUnsub = useRef<(() => void) | null>(null);
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const replay = useMemo(() => {
    if (!game?.pgn) return null;
    try { return replayPgn(game.pgn); } catch { return null; }
  }, [game?.pgn]);
  const mainFens = replay?.fens ?? [];
  const mainMoves = replay?.history ?? [];

  const refreshGames = useCallback(async () => {
    try { setGames(await listGames()); } catch { setGames([]); }
  }, []);

  useEffect(() => {
    void refreshGames().then(async () => {
      const qp = new URLSearchParams(window.location.search).get("game");
      if (qp) {
        const id = Number(qp);
        if (Number.isFinite(id) && id > 0) await selectGame(id);
      }
    });
    const s = loadSettings();
    setDepth(s.depth);
    setMultiPV(s.multiPV);
    setMovetime(s.movetime);
    setLang(s.notation);
    return () => stopLive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function selectGame(id: number | null) {
    stopLive();
    setVariants([]);
    setActiveVariantId("main");
    setVariantPly(0);
    setPly(0);
    setAnalysis(null);
    setLiveLines([]);
    setLiveBest(null);
    if (!id) { setGame(null); return; }
    const g = await getGame(id);
    setGame(g ?? null);
    if (g?.analysis) setAnalysis(g.analysis);
    if (g?.id) {
      const fav = await db.favorites.where("gameId").equals(g.id).first().catch(() => undefined);
      setFavorite(!!fav);
    } else setFavorite(false);
  }

  // Variante active
  const activeVariant = variants.find((v) => v.id === activeVariantId) ?? null;
  const variantPath = useMemo(() => {
    const path: VariantNode[] = [];
    let cur: VariantNode | undefined = activeVariant ?? undefined;
    while (cur) {
      path.unshift(cur);
      cur = variants.find((v) => v.id === cur!.parentId);
    }
    return path;
  }, [activeVariant, variants]);
  const inVariant = variantPath.length > 0;
  const variantPlyClamped = Math.max(0, Math.min(variantPath.length, variantPly));

  const currentFen = inVariant
    ? (variantPlyClamped === 0 ? variantPath[0].parentFen : variantPath[variantPlyClamped - 1].fen)
    : (mainFens[ply] ?? null);

  const currentMove: MoveAnalysis | null = !inVariant && ply > 0 ? analysis?.moves[ply - 1] ?? null : null;
  const currentSan: string | null = inVariant
    ? (variantPlyClamped > 0 ? variantPath[variantPlyClamped - 1].san : null)
    : (ply > 0 ? mainMoves[ply - 1]?.san ?? null : null);
  const lastMove: [string, string] | null = !inVariant && ply > 0 && mainMoves[ply - 1]
    ? [mainMoves[ply - 1].from, mainMoves[ply - 1].to]
    : null;

  const scoreShown: Score | null = inVariant
    ? (variantPlyClamped > 0 ? parseDisplayScore(variantPath[variantPlyClamped - 1].scoreText) : null)
    : (currentMove?.evalAfter ?? null);

  const stopLive = useCallback(() => {
    liveUnsub.current?.();
    liveUnsub.current = null;
    getEngine().stop();
    setEngineBusy(false);
    setAnalyzingPos(false);
  }, []);

  const runLiveAnalysis = useCallback(async (fen: string) => {
    stopLive();
    const engine = getEngine();
    liveRenderRef.current = new Map();
    setLiveLines([]);
    setLiveBest(null);
    setAnalyzingPos(true);
    setEngineBusy(true);
    let lastRender = 0;
    liveUnsub.current = engine.onLine((line: EngineLine) => {
      liveRenderRef.current.set(line.multipv, {
        multipv: line.multipv, depth: line.depth, seldepth: line.seldepth, nodes: line.nodes,
        nps: line.nps, time: line.time, score: line.score, pv: line.pv,
      });
      const now = performance.now();
      if (now - lastRender > 120) {
        lastRender = now;
        setLiveLines([...liveRenderRef.current.values()].sort((a, b) => a.multipv - b.multipv));
      }
    });
    try {
      const turn = fen.split(" ")[1] === "b" ? "b" : "w";
      const res = await engine.analyze(fen, turn, { depth, multiPV, movetime: movetime ?? undefined });
      setLiveLines(res.finalLines.map((l) => ({
        multipv: l.multipv, depth: l.depth, seldepth: l.seldepth, nodes: l.nodes, nps: l.nps, time: l.time, score: l.score, pv: l.pv,
      })));
      setLiveBest(res.bestMove);
    } catch (e) {
      toast("error", `Erreur moteur : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      liveUnsub.current?.();
      liveUnsub.current = null;
      setAnalyzingPos(false);
      setEngineBusy(false);
    }
  }, [depth, multiPV, movetime, stopLive, toast]);

  useEffect(() => { autoDoneRef.current.clear(); }, [depth, multiPV]);
  // Analyse auto de la position courante (une seule fois par FEN, débounce)
  const autoDoneRef = useRef<Set<string>>(new Set());
  const autoGameRunRef = useRef(false);
  const busyRef = useRef(false);
  busyRef.current = engineBusy || analyzingPos;
  useEffect(() => {
    if (autoTimer.current) clearTimeout(autoTimer.current);
    if (!autoAnalyze || !currentFen || currentMove || abort) return;
    const key = `${currentFen}|${depth}|${multiPV}`;
    if (autoDoneRef.current.has(key)) return;
    autoTimer.current = setTimeout(() => {
      if (busyRef.current) return;
      autoDoneRef.current.add(key);
      void runLiveAnalysis(currentFen);
    }, 350);
    return () => { if (autoTimer.current) clearTimeout(autoTimer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentFen, currentMove, abort, autoAnalyze, depth, multiPV]);

  const [variantAutoplay, setVariantAutoplay] = useState(false);
  useEffect(() => {
    if (!variantAutoplay || !inVariant) return;
    if (variantPly >= variantPath.length) { setVariantAutoplay(false); return; }
    const t = setTimeout(() => setVariantPly((p) => Math.min(variantPath.length, p + 1)), 700);
    return () => clearTimeout(t);
  }, [variantAutoplay, inVariant, variantPly, variantPath.length]);

  // Lecture automatique
  useEffect(() => {
    if (!autoplay || !replay || inVariant) return;
    const total = replay.fens.length - 1;
    const t = setInterval(() => {
      setPly((p) => {
        if (p >= total) { setAutoplay(false); return p; }
        return p + 1;
      });
    }, autoplaySpeed);
    return () => clearInterval(t);
  }, [autoplay, autoplaySpeed, replay, inVariant]);

  const goToPly = useCallback((p: number) => {
    setActiveVariantId("main");
    setVariantPly(0);
    setPly(Math.max(0, Math.min(mainFens.length - 1, p)));
  }, [mainFens.length]);

  const exitVariant = useCallback(() => {
    setActiveVariantId("main");
    setVariantPly(0);
  }, []);

  const stepBack = () => (inVariant ? setVariantPly((p) => Math.max(0, p - 1)) : goToPly(ply - 1));
  const stepForward = () => (inVariant ? setVariantPly((p) => Math.min(variantPath.length, p + 1)) : goToPly(ply + 1));

  // Navigation clavier
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") stepBack();
      else if (e.key === "ArrowRight") stepForward();
      else if (e.key === "Home") (inVariant ? setVariantPly(0) : goToPly(0));
      else if (e.key === "End") (inVariant ? setVariantPly(variantPath.length) : goToPly(mainFens.length - 1));
      else if (e.key === "f") setFlipped((f) => !f);
      else if (e.key === " ") { e.preventDefault(); if (!inVariant) setAutoplay((a) => !a); }
      else if (e.key === "Escape") exitVariant();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ply, inVariant, variantPath.length, mainFens.length, goToPly, exitVariant]);

  // Reset live engine info when navigating (analyzed move shows stored engine data instead)
  useEffect(() => {
    if (currentMove) {
      stopLive();
      setLiveLines([]);
      setLiveBest(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ply, activeVariantId, variantPly]);

  async function runGameAnalysis(depthOverride?: number) {
    if (!game || !replay) return;
    const useDepth = depthOverride ?? depth;
    if (useDepth > 30 && !movetime) {
      const ok = typeof window !== "undefined" ? window.confirm(`Profondeur ${useDepth} sans limite de temps : l'analyse peut prendre longtemps. Continuer ?`) : true;
      if (!ok) return;
    }
    const ctrl = new AbortController();
    setAbort(ctrl);
    if (!depthOverride) setAnalysis(null);
    setStatus("Analyse en cours…");
    setAutoplay(false);
    stopLive();
    setProgress({ done: 0, total: mainMoves.length, fen: mainFens[0], ratio: 0, etaMs: null });
    try {
      const pool = getEnginePool();
      const perPos = movetime ?? budgetMovetime(mainMoves.length + 1, pool.size ?? 1);
      const res = await analyzeGame(game.pgn, pool, { depth: useDepth, multiPV, movetime: perPos }, {
        signal: ctrl.signal,
        onProgress: (p) => setProgress(p),
      });
      setAnalysis(res);
      await db.games.update(game.id!, { analysis: res });
      await db.analyses.add({
        gameId: game.id, label: `${game.white ?? "?"} vs ${game.black ?? "?"}`,
        params: res.params, createdAt: Date.now(),
        data: { accuracyWhite: res.whiteAccuracy, accuracyBlack: res.blackAccuracy },
      });
      setGame((g) => (g ? { ...g, analysis: res } : g));
      setStatus(`Analyse terminée (${res.moves.length} coups)`);
      toast("success", `Analyse terminée : ${res.moves.length} demi-coups`);
      await refreshGames();
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") setStatus("Analyse annulée");
      else { setStatus(`Erreur d'analyse : ${e instanceof Error ? e.message : String(e)}`); toast("error", "Échec de l'analyse"); }
    } finally {
      setProgress(null);
      setAbort(null);
    }
  }

  // Auto-start analysis when arriving from "Analyser" button (/analysis/?game=ID&analyze=1)
  useEffect(() => {
    if (autoGameRunRef.current) return;
    if (!game || !replay || analysis) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("analyze") !== "1") return;
    autoGameRunRef.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    void runGameAnalysis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, replay, analysis]);

  function cancelAnalysis() {
    abort?.abort();
    getEngine().stop();
    getEnginePool().stopAll();
  }

  async function analyzeBatch() {
    const all = await db.games.toArray().then(normalizeGames);
    const pending = all.filter((g) => !g.analysis);
    if (pending.length === 0) { toast("info", "Toutes les parties sont déjà analysées."); return; }
    const ctrl = new AbortController();
    setAbort(ctrl);
    setAutoplay(false);
    stopLive();
    let done = 0;
    try {
      for (const g of pending) {
        if (ctrl.signal.aborted) throw new DOMException("Abort", "AbortError");
        setStatus(`Analyse en lot (${done + 1}/${pending.length}) : ${g.white ?? "?"} vs ${g.black ?? "?"}`);
        let r;
        try { r = replayPgn(g.pgn); } catch { continue; }
        const pool = getEnginePool();
        const perPos = movetime ?? budgetMovetime((r?.history.length ?? 0) + 1, pool.size ?? 1);
        const res = await analyzeGame(g.pgn, pool, { depth, multiPV, movetime: perPos }, {
          signal: ctrl.signal,
          onProgress: (p) => setProgress({ ...p, ratio: (done + p.ratio) / pending.length }),
        });
        await db.games.update(g.id!, { analysis: res });
        done++;
      }
      setStatus(`Analyse en lot terminée (${done} partie(s))`);
      toast("success", `${done} partie(s) analysée(s)`);
      await refreshGames();
      if (game?.id) await selectGame(game.id);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") setStatus("Analyse en lot annulée");
      else setStatus(`Erreur : ${e instanceof Error ? e.message : String(e)}`);
      await refreshGames();
    } finally {
      setProgress(null);
      setAbort(null);
    }
  }

  async function toggleFavorite() {
    if (!game?.id) return;
    if (favorite) {
      const f = await db.favorites.where("gameId").equals(game.id).first();
      if (f?.id) await db.favorites.delete(f.id);
      setFavorite(false);
      toast("info", "Retiré des favorites");
    } else {
      await db.favorites.add({ gameId: game.id, createdAt: Date.now() });
      setFavorite(true);
      toast("success", "Partie ajoutée aux favorites");
    }
  }

  async function removeGame() {
    if (!game?.id) return;
    await db.games.delete(game.id);
    setConfirmDelete(false);
    setGame(null);
    setAnalysis(null);
    setStatus("");
    toast("info", "Partie supprimée");
    await refreshGames();
  }

  /** Explore a full line: creates a chain of variant nodes so clicking/playing replays it move by move. */
  function exploreLine(baseFen: string, pvUci: string[], scoreText: string, dep: number, parentId = "main") {
    if (!baseFen || pvUci.length === 0) return;
    let fen = baseFen;
    let parent = parentId;
    const created: VariantNode[] = [];
    const sanAll = pvToSan(baseFen, pvUci);
    for (let i = 0; i < pvUci.length; i++) {
      const uci = pvUci[i];
      if (!uci || uci.length < 4) break;
      try {
        const c = new Chess(fen);
        const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] as never });
        if (!m) break;
        const id = `v-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
        const node: VariantNode = {
          id, parentId: parent === "main" ? null : parent, uci, parentFen: fen, fen: c.fen(),
          san: m.san, scoreText, pvSan: sanAll.slice(i + 1), depth: dep,
        };
        created.push(node);
        fen = c.fen();
        parent = id;
      } catch { break; }
    }
    if (created.length === 0) return;
    setVariants((prev) => [...prev, ...created]);
    setActiveVariantId(created[created.length - 1].id);
    setVariantPly(0);
    setVariantAutoplay(true);
  }

  function exploreMove(uci: string, baseFen: string, parentId: string, scoreText: string, _pvSan: string[], dep: number) {
    if (!baseFen || !uci) return;
    exploreLine(baseFen, [uci], scoreText, dep, parentId);
  }

  function explorePv(fen: string, pv: string[], scoreText: string, dep: number) {
    if (pv.length === 0 || !fen) return;
    const parentId = inVariant
      ? (variantPlyClamped === variantPath.length ? activeVariantId : variantPath[Math.max(0, variantPlyClamped - 1)]?.id ?? "main")
      : "main";
    exploreLine(fen, pv.slice(0, 10), scoreText, dep, parentId);
  }

  function exploreBestAlternative() {
    if (!currentMove?.bestMove) return;
    exploreLine(currentMove.fenBefore, currentMove.pv.length ? currentMove.pv.slice(0, 10) : [currentMove.bestMove], formatScore(currentMove.evalBefore), currentMove.depth, "main");
  }

  const arrows: Arrow[] = useMemo(() => {
    const out: Arrow[] = [];
    if (liveLines[0]?.pv[0]) out.push(moveArrow(liveLines[0].pv[0], "green"));
    if (liveLines[1]?.pv[0]) out.push(moveArrow(liveLines[1].pv[0], "blue"));
    return out;
  }, [liveLines]);

  const chartData = useMemo(() => {
    if (!analysis) return [];
    const data: { ply: number; eval: number; label: string }[] = [{ ply: 0, eval: 0, label: "0" }];
    for (const m of analysis.moves) {
      data.push({ ply: m.ply, eval: Number((scoreToCp(m.evalAfter) / 100).toFixed(2)), label: `${m.moveNumber}${m.color === "w" ? "." : "..."} ${m.san}` });
    }
    return data;
  }, [analysis]);

  function downloadPgn() {
    if (!game || !analysis) return;
    const out = exportAnnotatedPgn(game.pgn, {
      headers: { Annotator: "Ultimate Chess Analyzer" },
      moves: analysis.moves.map((m) => ({
        san: m.san,
        nag: m.category === "blunder" ? "??" : m.category === "mistake" ? "?" : m.category === "inaccuracy" ? "?!" : m.category === "brilliant" ? "!!" : undefined,
        comment: `${categoryStyle(m.category).label}, perte ${(m.loss / 100).toFixed(2)}`,
      })),
    });
    const blob = new Blob([out], { type: "application/x-chess-pgn" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "partie-analysee.pgn";
    a.click();
    URL.revokeObjectURL(a.href);
    toast("success", "PGN annoté exporté");
  }

  async function importPgnModal() {
    const parsed = parsePgnText(pgnInput);
    if (parsed.games.length === 0) { toast("error", parsed.errors[0]?.message ?? "PGN invalide"); return; }
    const ids = await saveGames(parsed.games.map((g) => ({
      pgn: g.pgn, white: g.white, black: g.black, result: g.result, date: g.date,
      event: g.event, eco: g.eco, opening: g.opening, source: "pgn" as const,
    })));
    await refreshGames();
    setShowPgnModal(false);
    setPgnInput("");
    if (ids[0]) await selectGame(ids[0]);
    toast("success", `${ids.length} partie(s) importée(s)`);
  }

  const summaryCounts = (s: Record<MoveCategory, number>) =>
    (Object.keys(s) as MoveCategory[]).filter((k) => s[k] > 0);

  const engineTop = liveLines[0];

  return (
    <AppShell>
      <main className="mx-auto flex max-w-[1500px] flex-col gap-3 px-3 py-3 md:px-5">
        {/* Barre d'outils */}
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Partie" className="max-w-[230px] rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1.5 text-sm"
            value={game?.id ?? ""} onChange={(e) => void selectGame(e.target.value ? Number(e.target.value) : null)}>
            <option value="">— Choisir une partie —</option>
            {games.map((g) => <option key={g.id} value={g.id}>{g.white ?? "?"} vs {g.black ?? "?"} ({g.result ?? "*"}){g.analysis ? " ✓" : ""}</option>)}
          </select>
          <label className="flex items-center gap-1 text-xs">Prof.
            <NumberField ariaLabel="Profondeur" min={10} max={60} value={depth} onChange={(v) => v !== null && setDepth(v)} className="w-14 rounded border border-[var(--border)] bg-[var(--bg2)] px-1 py-0.5" />
          </label>
          <label className="flex items-center gap-1 text-xs">MultiPV
            <NumberField ariaLabel="MultiPV" min={1} max={10} value={multiPV} onChange={(v) => v !== null && setMultiPV(v)} className="w-12 rounded border border-[var(--border)] bg-[var(--bg2)] px-1 py-0.5" />
          </label>
          <label className="flex items-center gap-1 text-xs" title="Limite de temps par position (ms). Prioritaire sur la profondeur quand atteinte.">Temps max/pos (ms)
            <NumberField ariaLabel="Temps max par position" min={100} max={3600000} allowEmpty placeholder="—" value={movetime} onChange={(v) => setMovetime(v)} className="w-20 rounded border border-[var(--border)] bg-[var(--bg2)] px-1 py-0.5" />
          </label>
          <Button onClick={() => void runGameAnalysis()} disabled={!game || !!abort} data-testid="analyze-game">Analyser la partie</Button>
          {abort && <Button variant="destructive" onClick={cancelAnalysis}>Annuler</Button>}
          <Button variant="secondary" onClick={() => currentFen && void runLiveAnalysis(currentFen)} disabled={!currentFen || analyzingPos || !!abort} data-testid="analyze-position">Analyser la position</Button>
          <Button variant="secondary" onClick={analyzeBatch} disabled={!!abort || games.length === 0}>Analyse en lot</Button>
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={autoAnalyze} onChange={(e) => setAutoAnalyze(e.target.checked)} /> Auto</label>
          {depth > 18 && <span className="text-xs text-[var(--imprecision)]" title="Stockfish WASM mono-thread : une analyse complète à cette profondeur peut être très longue.">Profondeur élevée : analyse longue</span>}
          <Button variant="secondary" onClick={downloadPgn} disabled={!analysis}><Download size={14} /> PGN</Button>
          <Button variant="secondary" size="sm" onClick={() => setShowPgnModal(true)}><Upload size={14} /> Charger PGN</Button>
          <select aria-label="Notation" value={lang} onChange={(e) => setLang(e.target.value as NotationLang)} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-xs">
            <option value="fr">Français (R D T F C)</option>
            <option value="intl">International (K Q R B N)</option>
          </select>
          {game && (
            <ContextMenu label="Actions de la partie" trigger={<span className="px-1 font-bold">⋮</span>} items={[
              { label: favorite ? "Retirer des favorites" : "Ajouter aux favorites", onClick: () => void toggleFavorite() },
              { label: "Supprimer la partie", danger: true, onClick: () => setConfirmDelete(true) },
            ]} />
          )}
          {favorite && <Star size={14} className="fill-[var(--warning)] text-[var(--warning)]" aria-label="Favori" />}
        </div>
        {status && <p className="text-sm" data-testid="status">{status}</p>}
        {progress && (
          <div className="flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded bg-[var(--panel)]">
              <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${Math.round((progress.ratio || 0) * 100)}%` }} />
            </div>
            <span className="mono text-xs text-[var(--fg2)]">
              {progress.done}/{progress.total} · {Math.round((progress.ratio || 0) * 100)}%{progress.etaMs !== null ? ` · ~${Math.ceil(progress.etaMs / 1000)}s` : ""}
            </span>
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_370px]">
          {/* Zone centrale */}
          <section className="flex flex-col gap-2">
            <div className="flex gap-2">
              <div className="w-7 shrink-0"><EvalBar score={scoreShown} /></div>
              <div className="w-full max-w-[620px]">
                {currentFen ? (
                  <Chessboard
                    fen={currentFen}
                    orientation={flipped ? "black" : "white"}
                    arrows={arrows.length ? arrows : EMPTY_ARROWS}
                    playable={false}
                    interactiveTools
                    lastMove={lastMove}
                    annotations={currentMove ? Object.fromEntries((currentMove.explanation.motifs.flatMap((m) => m.squares ?? [])).map((sq) => [sq, "green"])) : {}}
                  />
                ) : (
                  <div className="flex aspect-square w-full max-w-[620px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border)] bg-[var(--panel)] p-6 text-center text-sm text-[var(--fg2)]">
                    <Info size={22} />
                    <p>Aucune partie sélectionnée. Choisissez une partie dans la liste ou importez un PGN.</p>
                    <Button size="sm" variant="secondary" onClick={() => setShowPgnModal(true)}><Upload size={14} /> Importer un PGN</Button>
                  </div>
                )}
              </div>
            </div>

            {/* Navigation */}
            <div className="flex flex-wrap items-center gap-1.5">
              <Button variant="secondary" size="icon" aria-label="Premier coup" onClick={() => (inVariant ? setVariantPly(0) : goToPly(0))}><ChevronFirst size={16} /></Button>
              <Button variant="secondary" size="icon" aria-label="Coup précédent" onClick={stepBack}><ChevronLeft size={16} /></Button>
              <Button variant="secondary" size="icon" aria-label="Coup suivant" onClick={stepForward}><ChevronRight size={16} /></Button>
              <Button variant="secondary" size="icon" aria-label="Dernier coup" onClick={() => (inVariant ? setVariantPly(variantPath.length) : goToPly(mainFens.length - 1))}><ChevronLast size={16} /></Button>
              <Button variant="secondary" size="icon" aria-label={autoplay ? "Pause" : "Lecture automatique"} onClick={() => setAutoplay((a) => !a)} disabled={inVariant}>{autoplay ? <Pause size={16} /> : <Play size={16} />}</Button>
              <Button variant="secondary" size="icon" aria-label="Inverser l'échiquier" onClick={() => setFlipped((f) => !f)}><FlipHorizontal size={16} /></Button>
              <select aria-label="Vitesse de lecture" value={autoplaySpeed} onChange={(e) => setAutoplaySpeed(Number(e.target.value))} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-1 py-1 text-xs">
                <option value={1400}>Lent</option>
                <option value={900}>Normal</option>
                <option value={450}>Rapide</option>
              </select>
              <span className="mono ml-1 text-sm text-[var(--fg2)]" data-testid="current-move">
                {inVariant
                  ? `Variante : ${variantPath.slice(0, variantPlyClamped).map((v) => formatSan(v.san, lang)).join(" ") || "(début)"}`
                  : ply === 0 ? "Position initiale" : `${Math.ceil(ply / 2)}${ply % 2 === 0 ? "..." : "."} ${currentSan ? formatSan(currentSan, lang) : ""}`}
              </span>
              {inVariant && <Button size="sm" variant="ghost" onClick={exitVariant}>Revenir à la partie</Button>}
            </div>

            {/* Moteur en direct */}
            <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-xs" data-testid="engine-info">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
                <span className="font-semibold">Moteur Stockfish {analyzingPos ? "(analyse en cours…)" : engineTop ? "(terminé)" : "(inactif)"}</span>
                {engineTop && (
                  <span className="mono text-[var(--fg2)]">
                    prof. {engineTop.depth}{engineTop.seldepth ? `/${engineTop.seldepth}` : ""} · {engineTop.nodes.toLocaleString("fr-FR")} nœuds · {engineTop.nps.toLocaleString("fr-FR")} nps · {engineTop.time} ms
                  </span>
                )}
              </div>
              {liveLines.length === 0 && <p className="text-[var(--fg2)]">Sélectionnez un coup ou lancez l&apos;analyse de la position.</p>}
              {liveLines.map((l) => (
                <div key={l.multipv} className="flex items-start justify-between gap-2 py-0.5">
                  <button className="mono shrink-0 rounded px-1 hover:bg-[var(--panel-hover)]" title="Explorer cette ligne en variante"
                    onClick={() => currentFen && explorePv(currentFen, l.pv, formatScore(l.score), l.depth)}>
                    {l.multipv}. {formatScore(l.score)}
                  </button>
                  <button className="mono min-w-0 flex-1 truncate text-left text-[var(--fg2)] hover:text-[var(--fg)]" title={l.pv.join(" ")}
                    onClick={() => currentFen && explorePv(currentFen, l.pv, formatScore(l.score), l.depth)}>
                    {currentFen ? pvToSan(currentFen, l.pv.slice(0, 12)).map((s) => formatSan(s, lang)).join(" ") : l.pv.join(" ")}
                  </button>
                </div>
              ))}
              {liveBest && <div className="mt-1 text-[var(--fg2)]">Meilleur coup : <span className="mono">{liveBest}</span></div>}
            </div>
          </section>

          {/* Panneau droit */}
          <aside className="flex flex-col gap-3">
            <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3 text-sm" data-testid="power-panel">
              <h2 className="text-sm font-semibold">Puissance d&apos;analyse</h2>
              <div className="mt-1 text-xs text-[var(--fg2)]">
                Profondeur actuelle : <span className="mono font-semibold text-[var(--fg)]">{analysis?.params.depth ?? depth}</span>
                {analysis ? " (dernière analyse enregistrée)" : ""}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button size="sm" variant="secondary" disabled={!game || !!abort} onClick={async () => {
                  const next = Math.min(60, Math.max(depth, analysis?.params.depth ?? depth) + 1);
                  setDepth(next);
                  await runGameAnalysis(next);
                }} data-testid="power-plus-1">
                  +1 profondeur
                </Button>
                <Button size="sm" disabled={!game || !!abort} onClick={() => void runGameAnalysis()} data-testid="power-analyze-25">
                  Analyser (prof. {depth})
                </Button>
              </div>
              <p className="mt-1 text-[10px] text-[var(--fg2)]">Analyse initiale rapide à 25 (plafonnée à ~40 s par partie), puis +1 à la demande pour renforcer les positions. Les résultats sont mis en cache.</p>
            </div>
            <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2">
              <div className="mb-1 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Coups</h2>
                {game && <span className="text-xs text-[var(--fg2)]">{game.white ?? "?"} vs {game.black ?? "?"}</span>}
              </div>
              <div className="max-h-[300px] overflow-y-auto text-sm" data-testid="move-list">
                {!replay && <p className="text-xs text-[var(--fg2)]">Sélectionnez une partie ou importez un PGN.</p>}
                {replay && mainMoves.length === 0 && <p className="text-xs text-[var(--fg2)]">Partie sans coups.</p>}
                {mainMoves.map((m, idx) => {
                  const ma = analysis?.moves[idx];
                  const isWhite = m.color === "w";
                  const isCurrent = !inVariant && ply === idx + 1;
                  return (
                    <div key={idx} className={`flex items-center gap-1 rounded px-1 py-0.5 ${isCurrent ? "bg-[var(--panel-hover)] ring-1 ring-[var(--accent)]" : ""}`}>
                      <span className="w-8 shrink-0 text-right text-xs text-[var(--fg2)] tabular">{isWhite ? `${Math.floor(idx / 2) + 1}.` : ""}</span>
                      <button className="min-w-0 flex-1 text-left font-mono hover:text-[var(--accent)]" onClick={() => goToPly(idx + 1)} data-testid={`move-${idx + 1}`}>
                        {formatSan(m.san, lang)}
                      </button>
                      {ma && <MoveIcon category={ma.category} />}
                      {ma && <span className="w-14 shrink-0 text-right text-xs text-[var(--fg2)] tabular">{formatScore(ma.evalAfter)}</span>}
                    </div>
                  );
                })}
              </div>
              {analysis && (
                <div className="mt-2 grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-2 text-xs">
                  {[{ label: "Blancs", name: game?.white, acc: analysis.whiteAccuracy, sum: analysis.whiteSummary },
                    { label: "Noirs", name: game?.black, acc: analysis.blackAccuracy, sum: analysis.blackSummary }].map((side) => (
                    <div key={side.label}>
                      <div className="font-semibold">{side.label} {side.name ? `(${side.name})` : ""}</div>
                      <div className="mono">Précision : {side.acc !== null ? `${side.acc.toFixed(1)} %` : "—"}</div>
                      <div className="mono">Elo estimé : {(side.label === "Blancs" ? analysis.whiteElo : analysis.blackElo) ?? "—"}</div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {summaryCounts(side.sum).map((k) => (
                          <span key={k} title={CATEGORY_LABELS[k]} className="rounded px-0.5 font-bold" style={{ color: categoryStyle(k).color }}>
                            {side.sum[k]}{categoryStyle(k).symbol}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Explication */}
            {currentMove ? (
              <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3 text-sm" data-testid="explanation">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="font-semibold">Coup joué : <span className="mono">{formatSan(currentMove.explanation.san, lang)}</span></div>
                  <span className="rounded px-1.5 py-0.5 text-xs font-semibold" style={{ background: `color-mix(in srgb, ${categoryStyle(currentMove.category).color} 20%, transparent)`, color: categoryStyle(currentMove.category).color }}>
                    {currentMove.explanation.categoryLabel}
                  </span>
                </div>
                <div className="mt-1 text-xs text-[var(--fg2)]">
                  Évaluation : <span className="mono">{formatScore(currentMove.evalAfter)}</span> (avant : <span className="mono">{formatScore(currentMove.evalBefore)}</span>) · Perte : <span className="mono">{(currentMove.loss / 100).toFixed(2)}</span>
                </div>
                <div className="mt-1 text-xs text-[var(--fg2)]">
                  Profondeur {currentMove.depth}{currentMove.seldepth ? `/${currentMove.seldepth}` : ""} · {currentMove.nodes.toLocaleString("fr-FR")} nœuds · {currentMove.nps.toLocaleString("fr-FR")} nps · {currentMove.timeMs} ms
                </div>
                {currentMove.bestMove && (
                  <div className="mt-2 text-xs">
                    Meilleur coup :{" "}
                    <button className="mono font-semibold hover:text-[var(--accent)]" title="Jouer cette variante" onClick={exploreBestAlternative}>
                      {currentMove.explanation.bestSan ?? currentMove.bestMove}
                    </button>
                  </div>
                )}
                <Section title="Pourquoi ce coup ?">
                  <ul className="list-disc space-y-0.5 pl-4 text-xs">{currentMove.explanation.why.map((w, i) => <li key={i}>{w}</li>)}</ul>
                </Section>
                <Section title="Points positifs">
                  <ul className="list-disc space-y-0.5 pl-4 text-xs">{currentMove.explanation.positives.map((w, i) => <li key={i}>{w}</li>)}</ul>
                </Section>
                <Section title="Points négatifs">
                  <ul className="list-disc space-y-0.5 pl-4 text-xs">{currentMove.explanation.negatives.map((w, i) => <li key={i}>{w}</li>)}</ul>
                </Section>
                <Section title="Meilleure alternative">
                  <div className="text-xs">
                    {currentMove.bestMove ? (
                      <button className="mono font-semibold hover:text-[var(--accent)]" title="Jouer cette variante" onClick={exploreBestAlternative}>
                        {currentMove.explanation.bestSan ?? currentMove.bestMove}
                      </button>
                    ) : "—"}
                  </div>
                </Section>
                <Section title="Variante principale">
                  <div className="mono text-xs text-[var(--fg2)]">
                    {currentMove.explanation.pvSan.length > 0
                      ? currentMove.explanation.pvSan.map((s) => formatSan(s, lang)).join(" ")
                      : currentMove.pv.join(" ")}
                  </div>
                </Section>
                {currentMove.alternatives.length > 0 && (
                  <Section title="Variantes alternatives">
                    {currentMove.alternatives.map((a) => (
                      <button key={a.multipv} className="mono block w-full text-left text-xs text-[var(--fg2)] hover:text-[var(--fg)]"
                        onClick={() => exploreLine(currentMove.fenBefore, a.pv.slice(0, 10), formatScore(a.score), currentMove.depth, "main")}>
                        {a.multipv}. {formatScore(a.score)} {pvToSan(currentMove.fenBefore, a.pv).map((s) => formatSan(s, lang)).join(" ")}
                      </button>
                    ))}
                  </Section>
                )}
                <Section title="Conséquence stratégique">
                  <ul className="list-disc space-y-0.5 pl-4 text-xs">{currentMove.explanation.strategicLines.map((s, i) => <li key={i}>{s}</li>)}</ul>
                </Section>
                {currentMove.explanation.motifs.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {currentMove.explanation.motifs.map((m, i) => (
                      <span key={`${m.id}-${i}`} title={m.detail} className="cursor-help rounded bg-[var(--bg2)] px-1.5 py-0.5 text-[10px] text-[var(--fg2)]">{m.label}</span>
                    ))}
                  </div>
                )}
              </div>
            ) : inVariant ? (
              <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3 text-sm">
                <div className="font-semibold">Variante explorée</div>
                <div className="mono mt-1 text-xs text-[var(--fg2)]">{variantPath.slice(0, variantPlyClamped).map((v) => formatSan(v.san, lang)).join(" ") || "(début)"}</div>
                {variantPlyClamped > 0 && variantPath[variantPlyClamped - 1].pvSan.length > 0 && (
                  <div className="mono mt-1 text-xs text-[var(--fg2)]">Suite : {variantPath[variantPlyClamped - 1].pvSan.map((s) => formatSan(s, lang)).join(" ")}</div>
                )}
              </div>
            ) : (
              replay && <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3 text-xs text-[var(--fg2)]">Sélectionnez un coup dans la liste pour voir son explication.</div>
            )}

            {/* Arbre de variantes */}
            {variants.length > 0 && (
              <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-xs" data-testid="variants">
                <div className="mb-1 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Variantes explorées</h2>
                  <Button size="sm" variant="ghost" onClick={() => { setVariants([]); exitVariant(); }}>Tout effacer</Button>
                </div>
                <VariantTree variants={variants} activeId={activeVariantId} lang={lang}
                  onSelect={(v) => {
                    // Play the whole branch leading to v, stopping at v
                    setActiveVariantId(v.id);
                    setVariantPly(0);
                    setVariantAutoplay(true);
                  }} />
              </div>
            )}
          </aside>
        </div>

        {/* Panneau inférieur */}
        {analysis && chartData.length > 1 && (
          <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2">
              <h2 className="mb-1 text-sm font-semibold">Graphique d&apos;évaluation</h2>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} onClick={(e) => {
                    const label = (e as { activeLabel?: string }).activeLabel;
                    if (!label) return;
                    const idx = chartData.findIndex((d) => d.label === label);
                    if (idx >= 0) goToPly(chartData[idx].ply);
                  }}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--fg2)" }} interval="preserveStartEnd" />
                    <YAxis domain={[-10, 10]} tick={{ fontSize: 10, fill: "var(--fg2)" }} width={30} />
                    <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                    <ReferenceLine y={0} stroke="var(--border)" />
                    <Line type="monotone" dataKey="eval" stroke="var(--accent)" dot={false} strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-3 text-sm">
              <h2 className="mb-2 text-sm font-semibold">Résumé de la partie</h2>
              <div className="flex flex-col gap-1 text-xs">
                <div className="flex justify-between"><span>Précision Blancs</span><strong>{analysis.whiteAccuracy?.toFixed(1) ?? "—"} %</strong></div>
                <div className="flex justify-between"><span>Elo estimé Blancs</span><strong>{analysis.whiteElo ?? "—"}</strong></div>
                <div className="flex justify-between"><span>Précision Noirs</span><strong>{analysis.blackAccuracy?.toFixed(1) ?? "—"} %</strong></div>
                <div className="flex justify-between"><span>Elo estimé Noirs</span><strong>{analysis.blackElo ?? "—"}</strong></div>
                {(["blunder", "mistake", "inaccuracy", "brilliant", "unique", "best"] as MoveCategory[]).map((k) => (
                  <div key={k} className="flex justify-between">
                    <span>{CATEGORY_LABELS[k]}</span>
                    <span className="mono" style={{ color: categoryStyle(k).color }}>{analysis.whiteSummary[k]} / {analysis.blackSummary[k]}</span>
                  </div>
                ))}
                <div className="mt-1 text-[10px] text-[var(--fg2)]">Blancs / Noirs · {analysis.moves.length} demi-coups · profondeur {analysis.params.depth}, MultiPV {analysis.params.multiPV}</div>
              </div>
            </div>
          </section>
        )}

        <Modal open={showPgnModal} title="Importer un PGN" onClose={() => setShowPgnModal(false)} footer={
          <>
            <Button variant="secondary" onClick={() => setShowPgnModal(false)}>Annuler</Button>
            <Button onClick={() => void importPgnModal()}>Importer</Button>
          </>
        }>
          <textarea value={pgnInput} onChange={(e) => setPgnInput(e.target.value)} rows={10} placeholder="Collez un PGN (une ou plusieurs parties)…" className="w-full rounded border border-[var(--border)] bg-[var(--bg2)] p-2 font-mono text-xs" />
        </Modal>

        <Modal open={confirmDelete} title="Supprimer la partie ?" onClose={() => setConfirmDelete(false)} footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>Annuler</Button>
            <Button variant="destructive" onClick={() => void removeGame()}>Supprimer</Button>
          </>
        }>
          <p className="text-sm">Cette action supprime la partie et son analyse du stockage local.</p>
        </Modal>
      </main>
    </AppShell>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-2">
      <div className="text-xs font-semibold">{title}</div>
      {children}
    </div>
  );
}

function VariantTree({ variants, activeId, onSelect, lang }: { variants: VariantNode[]; activeId: string; onSelect: (v: VariantNode) => void; lang: NotationLang }) {
  const childrenOf = (id: string | null) => variants.filter((v) => v.parentId === id);
  function render(id: string | null, depth: number): React.ReactNode {
    return childrenOf(id).map((v) => (
      <div key={v.id} style={{ marginLeft: depth * 12 }}>
        <div className={`flex items-center gap-1 ${v.id === activeId ? "text-[var(--accent)]" : "text-[var(--fg2)]"}`}>
          <button className="mono hover:underline" onClick={() => onSelect(v)}>
            {formatSan(v.san, lang)} {v.scoreText ? `(${v.scoreText})` : ""}
          </button>
        </div>
        {render(v.id, depth + 1)}
      </div>
    ));
  }
  return <div className="max-h-40 overflow-y-auto">{render(null, 0)}</div>;
}

