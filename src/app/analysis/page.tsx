"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { ChevronFirst, ChevronLeft, ChevronRight, ChevronLast, Play, Pause, FlipHorizontal, Download } from "lucide-react";
import { Chess } from "chess.js";
import { listGames, getGame } from "@/lib/import/store";
import { db } from "@/lib/db";
import type { StoredGame } from "@/lib/db";
import { analyzeGame, type GameAnalysis, type AnalyzeParams } from "@/lib/analysis/analyzeGame";
import { getEngine } from "@/lib/engine/worker";
import { formatScore, scoreToCp } from "@/lib/engine/uci";
import { formatSan, type NotationLang } from "@/lib/chess/notation";
import { exportAnnotatedPgn } from "@/lib/import/pgn";
import { Button } from "@/components/ui/button";
import MoveIcon, { categoryStyle } from "@/components/MoveIcon";
import { moveArrow, type Arrow } from "@/components/Chessboard";
import AppShell from "@/components/AppShell";

const Chessboard = dynamic(() => import("@/components/Chessboard"), { ssr: false });
const EvalBar = dynamic(() => import("@/components/EvalBar"), { ssr: false });

interface VariantNode {
  id: string;
  parentId: string | null;
  uci: string;
  fen: string;
  san: string;
  label: string;
  score?: string;
}

export default function AnalysisPage() {
  const [games, setGames] = useState<StoredGame[]>([]);
  const [game, setGame] = useState<StoredGame | null>(null);
  const [analysis, setAnalysis] = useState<GameAnalysis | null>(null);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [ply, setPly] = useState(0); // 0 = starting position, k = after k half-moves
  const [flipped, setFlipped] = useState(false);
  const [lang, setLang] = useState<NotationLang>("fr");
  const [autoplay, setAutoplay] = useState(false);
  const [depth, setDepth] = useState(11);
  const [multiPV, setMultiPV] = useState(3);
  const [abort, setAbort] = useState<AbortController | null>(null);
  const [variants, setVariants] = useState<VariantNode[]>([{ id: "root", parentId: null, uci: "", fen: "", san: "", label: "Variante" }]);
  const [activeVariantId, setActiveVariantId] = useState("root");
  const [liveLines, setLiveLines] = useState<{ multipv: number; score: string; pv: string }[]>([]);
  const [analyzingPos, setAnalyzingPos] = useState(false);

  const pgn = game?.pgn ?? "";
  const replay = useMemo(() => {
    if (!pgn) return null;
    try {
      const chess = new Chess();
      chess.loadPgn(pgn);
      const history = chess.history({ verbose: true });
      const r = new Chess();
      const fens = [r.fen()];
      const sans: string[] = [];
      for (const m of history) {
        r.move({ from: m.from, to: m.to, promotion: m.promotion });
        fens.push(r.fen());
        sans.push(m.san);
      }
      return { fens, sans, moves: history };
    } catch {
      return null;
    }
  }, [pgn]);

  useEffect(() => {
    listGames().then((g) => setGames(g)).catch(() => setGames([]));
  }, []);

  // Navigation clavier
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowLeft") setPly((p) => Math.max(0, p - 1));
      else if (e.key === "ArrowRight") setPly((p) => Math.min(replay?.fens.length ? replay.fens.length - 1 : 0, p + 1));
      else if (e.key === "Home") setPly(0);
      else if (e.key === "End" && replay) setPly(replay.fens.length - 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [replay]);

  useEffect(() => {
    if (!autoplay || !replay) return;
    const t = setInterval(() => {
      setPly((p) => {
        if (p >= replay.fens.length - 1) { setAutoplay(false); return p; }
        return p + 1;
      });
    }, 900);
    return () => clearInterval(t);
  }, [autoplay, replay]);

  async function runAnalysis() {
    if (!game || !replay) return;
    const ctrl = new AbortController();
    setAbort(ctrl);
    setAnalysis(null);
    setStatus("Analyse en cours…");
    setProgress({ done: 0, total: replay.moves.length });
    try {
      const opts: AnalyzeParams = { depth, multiPV };
      const res = await analyzeGame(game.pgn, getEngine(), opts, {
        signal: ctrl.signal,
        onProgress: (p) => setProgress({ done: p.done, total: p.total }),
      });
      setAnalysis(res);
      await db.games.update(game.id!, { analysis: res });
      setStatus(`Analyse terminée (${res.moves.length} coups)`);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") setStatus("Analyse annulée");
      else setStatus(`Erreur d'analyse : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setProgress(null);
      setAbort(null);
    }
  }

  function cancelAnalysis() {
    abort?.abort();
    getEngine().stop();
  }

  // Variante active
  const activeVariant = variants.find((v) => v.id === activeVariantId) ?? variants[0];
  const variantPath = useMemo(() => {
    const path: VariantNode[] = [];
    let cur: VariantNode | undefined = activeVariant;
    while (cur && cur.parentId) {
      path.unshift(cur);
      cur = variants.find((v) => v.id === cur!.parentId);
    }
    return path;
  }, [activeVariant, variants]);

  const baseFen = ply === 0 ? replay?.fens[0] : replay?.fens[ply];
  const currentFen = activeVariant.fen && variantPath.length > 0 ? activeVariant.fen : baseFen;

  async function analyzeCurrentPosition() {
    if (!currentFen) return;
    setAnalyzingPos(true);
    setLiveLines([]);
    const engine = getEngine();
    const unsub = engine.onLine((l) => {
      setLiveLines((prev) => {
        const m = new Map(prev.map((x) => [x.multipv, x]));
        if (!m.has(l.multipv) || l.depth >= (Number(m.get(l.multipv)?.pv.split(" ")[0]?.length ?? 0) * 0) || true) {
          m.set(l.multipv, { multipv: l.multipv, score: formatScore(l.score), pv: l.pv.join(" ") });
        }
        return [...m.values()].sort((a, b) => a.multipv - b.multipv);
      });
    });
    try {
      const turn = currentFen.split(" ")[1] === "b" ? "b" : "w";
      const res = await engine.analyze(currentFen, turn, { depth: Math.max(depth, 12), multiPV });
      setLiveLines(res.finalLines.map((l) => ({ multipv: l.multipv, score: formatScore(l.score), pv: l.pv.join(" ") })));
    } finally {
      unsub();
      setAnalyzingPos(false);
    }
  }

  function exploreVariant(uci: string, parentFen: string, parentId: string, scoreText: string) {
    try {
      const c = new Chess(parentFen);
      const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] as never });
      if (!m) return;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setVariants((prev) => [...prev, { id, parentId, uci, fen: c.fen(), san: m.san, label: scoreText }]);
      setActiveVariantId(id);
    } catch { /* ignore */ }
  }

  const currentMove = ply > 0 ? analysis?.moves[ply - 1] : null;
  const scoreNow = currentMove?.evalAfter ?? null;
  const arrows: Arrow[] = [];
  if (liveLines[0]) arrows.push(moveArrow(liveLines[0].pv.split(" ")[0], "green"));
  if (liveLines[1]) arrows.push(moveArrow(liveLines[1].pv.split(" ")[0], "blue"));

  const chartData = useMemo(() => {
    if (!analysis) return [];
    return [
      { ply: 0, eval: 0 },
      ...analysis.moves.map((m) => ({ ply: m.ply, eval: Number((scoreToCp(m.evalAfter) / 100).toFixed(2)) })),
    ];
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
  }

  return (
    <AppShell>
      <main className="mx-auto flex max-w-7xl flex-col gap-4 px-3 py-4 md:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Partie"
            className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-sm"
            value={game?.id ?? ""}
            onChange={async (e) => {
              const id = Number(e.target.value);
              const g = id ? await getGame(id) : null;
              setGame(g ?? null); setAnalysis(g?.analysis ?? null); setPly(0); setVariants([{ id: "root", parentId: null, uci: "", fen: "", san: "", label: "Variante" }]); setActiveVariantId("root"); setLiveLines([]);
            }}
          >
            <option value="">— Choisir une partie —</option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>{g.white ?? "?"} vs {g.black ?? "?"} ({g.result ?? "*"})</option>
            ))}
          </select>
          <label className="flex items-center gap-1 text-xs">Profondeur
            <input type="number" min={4} max={20} value={depth} onChange={(e) => setDepth(Number(e.target.value))} className="w-14 rounded border border-[var(--border)] bg-[var(--bg2)] px-1 py-0.5" />
          </label>
          <label className="flex items-center gap-1 text-xs">MultiPV
            <input type="number" min={1} max={5} value={multiPV} onChange={(e) => setMultiPV(Number(e.target.value))} className="w-12 rounded border border-[var(--border)] bg-[var(--bg2)] px-1 py-0.5" />
          </label>
          <Button onClick={runAnalysis} disabled={!game || !!abort}>Analyser la partie</Button>
          {abort && <Button variant="destructive" onClick={cancelAnalysis}>Annuler</Button>}
          <Button variant="secondary" onClick={analyzeCurrentPosition} disabled={!currentFen || analyzingPos}>Analyser la position</Button>
          <Button variant="secondary" onClick={downloadPgn} disabled={!analysis}><Download size={14} /> PGN</Button>
          <select aria-label="Notation" value={lang} onChange={(e) => setLang(e.target.value as NotationLang)} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 text-xs">
            <option value="fr">Français</option>
            <option value="intl">International</option>
          </select>
        </div>
        {status && <p className="text-sm" data-testid="status">{status}</p>}
        {progress && (
          <div className="h-2 w-full overflow-hidden rounded bg-[var(--panel)]">
            <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }} />
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* Zone centrale */}
          <section className="flex flex-col gap-2">
            <div className="flex gap-2">
              <div className="w-7 shrink-0"><EvalBar score={scoreNow} /></div>
              <div className="aspect-square w-full max-w-[600px]">
                {currentFen && (
                  <Chessboard
                    fen={currentFen}
                    orientation={flipped ? "black" : "white"}
                    arrows={arrows}
                    playable={false}
                    lastMove={ply > 0 && replay && variantPath.length === 0 ? [replay.moves[ply - 1].from, replay.moves[ply - 1].to] : null}
                    annotations={currentMove ? Object.fromEntries((currentMove.explanation.motifs.flatMap((m) => m.squares ?? [])).map((sq) => [sq, "green"])) : {}}
                  />
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="icon" aria-label="Premier coup" onClick={() => setPly(0)}><ChevronFirst size={16} /></Button>
              <Button variant="secondary" size="icon" aria-label="Coup précédent" onClick={() => setPly((p) => Math.max(0, p - 1))}><ChevronLeft size={16} /></Button>
              <Button variant="secondary" size="icon" aria-label="Coup suivant" onClick={() => setPly((p) => Math.min(replay ? replay.fens.length - 1 : 0, p + 1))}><ChevronRight size={16} /></Button>
              <Button variant="secondary" size="icon" aria-label="Dernier coup" onClick={() => replay && setPly(replay.fens.length - 1)}><ChevronLast size={16} /></Button>
              <Button variant="secondary" size="icon" aria-label={autoplay ? "Pause" : "Lecture"} onClick={() => setAutoplay((a) => !a)}>{autoplay ? <Pause size={16} /> : <Play size={16} />}</Button>
              <Button variant="secondary" size="icon" aria-label="Inverser" onClick={() => setFlipped((f) => !f)}><FlipHorizontal size={16} /></Button>
              <span className="mono text-sm text-[var(--fg2)]">{ply === 0 ? "Position initiale" : `${Math.ceil(ply / 2)}${ply % 2 === 0 ? "..." : "."} ${replay ? formatSan(replay.sans[ply - 1], lang) : ""}`}</span>
            </div>
            {liveLines.length > 0 && (
              <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-xs">
                <div className="mb-1 font-medium">Moteur ({analyzingPos ? "analyse…" : "terminé"})</div>
                {liveLines.map((l) => (
                  <div key={l.multipv} className="mono flex items-center justify-between gap-2">
                    <span>{l.multipv}. {l.score}</span>
                    <button className="truncate text-left text-[var(--fg2)] hover:text-[var(--fg)]" onClick={() => currentFen && exploreVariant(l.pv.split(" ")[0], currentFen, activeVariantId, l.score)} title="Explorer cette ligne">
                      {l.pv}
                    </button>
                  </div>
                ))}
              </div>
            )}
            {chartData.length > 1 && (
              <div className="h-40 w-full rounded border border-[var(--border)] bg-[var(--panel)] p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} onClick={(e) => { const idx = (e as { activeLabel?: string }).activeLabel; if (idx !== undefined) setPly(Number(idx)); }}>
                    <XAxis dataKey="ply" tick={{ fontSize: 10, fill: "var(--fg2)" }} />
                    <YAxis domain={[-10, 10]} tick={{ fontSize: 10, fill: "var(--fg2)" }} width={30} />
                    <Tooltip contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)", fontSize: 12 }} />
                    <ReferenceLine y={0} stroke="var(--border)" />
                    <Line type="monotone" dataKey="eval" stroke="var(--accent)" dot={false} strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
            {analysis && (
              <div className="flex flex-wrap gap-4 text-sm">
                <span>Précision Blancs : <strong>{analysis.whiteAccuracy?.toFixed(1) ?? "—"} %</strong></span>
                <span>Précision Noirs : <strong>{analysis.blackAccuracy?.toFixed(1) ?? "—"} %</strong></span>
              </div>
            )}
          </section>

          {/* Panneau droit */}
          <aside className="flex flex-col gap-3">
            <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2">
              <h2 className="mb-1 text-sm font-semibold">Coups</h2>
              <div className="max-h-72 overflow-y-auto text-sm">
                {(replay?.sans ?? []).length === 0 && <p className="text-xs text-[var(--fg2)]">Importez puis sélectionnez une partie.</p>}
                {replay && replay.sans.map((san, idx) => {
                  const m = analysis?.moves[idx];
                  const isWhite = idx % 2 === 0;
                  return (
                    <div key={idx} className={`flex items-center gap-1 rounded px-1 py-0.5 ${ply === idx + 1 ? "bg-[var(--panel-hover)]" : ""}`}>
                      {isWhite && <span className="w-8 text-right text-xs text-[var(--fg2)] tabular">{Math.floor(idx / 2) + 1}.</span>}
                      {!isWhite && <span className="w-8 text-right text-xs text-[var(--fg2)] tabular">{Math.floor(idx / 2) + 1}…</span>}
                      <button className="flex-1 text-left font-mono hover:text-[var(--accent)]" onClick={() => { setPly(idx + 1); setActiveVariantId("root"); }}>
                        {formatSan(san, lang)}
                      </button>
                      {m && <MoveIcon category={m.category} />}
                      {m && <span className="w-14 text-right text-xs text-[var(--fg2)] tabular">{formatScore(m.evalAfter)}</span>}
                    </div>
                  );
                })}
              </div>
            </div>

            {currentMove && (() => {
              const ex = currentMove.explanation;
              return (
                <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-sm">
                  <div className="font-semibold">
                    Coup joué : {formatSan(ex.san, lang)} — <span style={{ color: categoryStyle(ex.category).color }}>{ex.categoryLabel}</span>
                  </div>
                  <div className="text-xs text-[var(--fg2)]">Évaluation : {formatScore(ex.evalAfter)} · Perte : {(currentMove.loss / 100).toFixed(2)} · Profondeur {currentMove.depth} · {currentMove.nodes.toLocaleString("fr-FR")} nœuds</div>
                  {ex.bestAlternative && <div className="mt-1 text-xs">Meilleur coup : <span className="mono">{ex.bestAlternative}</span></div>}
                  <div className="mt-2 text-xs font-semibold">Pourquoi ce coup ?</div>
                  <ul className="list-disc pl-4 text-xs">
                    {ex.why.map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                  <div className="mt-2 text-xs font-semibold">Points positifs</div>
                  <ul className="list-disc pl-4 text-xs">
                    {(ex.positives.length ? ex.positives : ["Aucun point positif saillant détecté."]).map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                  <div className="mt-2 text-xs font-semibold">Points négatifs</div>
                  <ul className="list-disc pl-4 text-xs">
                    {(ex.negatives.length ? ex.negatives : ["Aucun point négatif détecté."]).map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                  {ex.pv.length > 0 && (
                    <>
                      <div className="mt-2 text-xs font-semibold">Variante principale</div>
                      <div className="mono text-xs text-[var(--fg2)]">{ex.pv.join(" ")}</div>
                    </>
                  )}
                  {currentMove.alternatives.length > 0 && (
                    <>
                      <div className="mt-2 text-xs font-semibold">Variantes alternatives</div>
                      {currentMove.alternatives.map((a) => (
                        <div key={a.multipv} className="mono text-xs text-[var(--fg2)]">{a.multipv}. {formatScore(a.score)} {a.pv.join(" ")}</div>
                      ))}
                    </>
                  )}
                  <div className="mt-2 text-xs font-semibold">Conséquence stratégique</div>
                  <p className="text-xs">{ex.strategic}</p>
                  {ex.motifs.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {ex.motifs.map((m) => (
                        <span key={m.id} title={m.detail} className="rounded bg-[var(--bg2)] px-1.5 py-0.5 text-[10px] text-[var(--fg2)]">{m.label}</span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-xs">
              <h2 className="mb-1 text-sm font-semibold">Variantes explorées</h2>
              <p className="text-[var(--fg2)]">Cliquez un coup de ligne moteur pour ouvrir une variante séparée.</p>
              <ul className="mt-1 space-y-1">
                {variants.filter((v) => v.parentId).map((v) => (
                  <li key={v.id}>
                    <button className={`mono ${activeVariantId === v.id ? "text-[var(--accent)]" : "text-[var(--fg2)]"} hover:underline`} onClick={() => setActiveVariantId(v.id)}>
                      {formatSan(v.san, lang)} · {v.label}
                    </button>
                  </li>
                ))}
              </ul>
              {variantPath.length > 0 && (
                <Button size="sm" variant="ghost" onClick={() => { setActiveVariantId("root"); }}>Revenir à la partie</Button>
              )}
              {variantPath.length > 0 && (
                <div className="mono mt-1 text-[var(--fg2)]">{variantPath.map((v) => formatSan(v.san, lang)).join(" ")}</div>
              )}
            </div>
          </aside>
        </div>
      </main>
    </AppShell>
  );
}
