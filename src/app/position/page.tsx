"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Chess, type Square } from "chess.js";
import { START_FEN, isValidFen, applyMove, turnOf } from "@/lib/chess/rules";
import { getEngine } from "@/lib/engine/worker";
import { formatScore, type Score } from "@/lib/engine/uci";
import { formatSan, type NotationLang } from "@/lib/chess/notation";
import { loadSettings } from "@/lib/settings";
import { pvToSan } from "@/lib/analysis/motifs/utils";
import { classifyMove, CATEGORY_LABELS } from "@/lib/analysis/classify";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { moveArrow, type Arrow } from "@/components/Chessboard";
import AppShell from "@/components/AppShell";
import { useToast } from "@/components/Toast";

const Chessboard = dynamic(() => import("@/components/Chessboard"), { ssr: false });
const EvalBar = dynamic(() => import("@/components/EvalBar"), { ssr: false });

interface LineView {
  multipv: number;
  score: string;
  rawScore: Score;
  depth: number;
  nodes: number;
  pv: string;
  sanPv: string[];
}

interface CompareCandidate {
  uci: string;
  san: string;
  score: Score;
  depth: number;
}

const EDIT_PIECES = [
  { role: "k", color: "white", label: "♔" }, { role: "q", color: "white", label: "♕" },
  { role: "r", color: "white", label: "♖" }, { role: "b", color: "white", label: "♗" },
  { role: "n", color: "white", label: "♘" }, { role: "p", color: "white", label: "♙" },
  { role: "k", color: "black", label: "♚" }, { role: "q", color: "black", label: "♛" },
  { role: "r", color: "black", label: "♜" }, { role: "b", color: "black", label: "♝" },
  { role: "n", color: "black", label: "♞" }, { role: "p", color: "black", label: "♟" },
] as const;

export default function PositionPage() {
  const toast = useToast();
  const [fen, setFen] = useState(START_FEN);
  const [fenInput, setFenInput] = useState(START_FEN);
  const [flipped, setFlipped] = useState(false);
  const [lines, setLines] = useState<LineView[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [depth, setDepth] = useState(12);
  const [multiPV, setMultiPV] = useState(3);
  const [movetime, setMovetime] = useState<number | null>(null);
  const [playVsEngine, setPlayVsEngine] = useState(false);
  const [engineSide, setEngineSide] = useState<"white" | "black">("black");
  const [lang, setLang] = useState<NotationLang>("fr");
  const [history, setHistory] = useState<{ san: string; fen: string; uci: string }[]>([]);
  const [editMode, setEditMode] = useState(false);
  const [editPiece, setEditPiece] = useState<(typeof EDIT_PIECES)[number] | null>(null);
  const [compare, setCompare] = useState<CompareCandidate[]>([]);
  const [compareBusy, setCompareBusy] = useState(false);
  const [exploring, setExploring] = useState<{ fen: string; moves: string[]; startFen: string } | null>(null);
  const [exploreIdx, setExploreIdx] = useState(0);
  const engineTurnRef = useRef(false);

  useEffect(() => {
    const s = loadSettings();
    setDepth(s.depth); setMultiPV(s.multiPV); setMovetime(s.movetime); setLang(s.notation);
    const pending = sessionStorage.getItem("uca-load-fen");
    if (pending) {
      sessionStorage.removeItem("uca-load-fen");
      if (isValidFen(pending)) { const norm = new Chess(pending).fen(); setFen(norm); setFenInput(norm); }
    }
  }, []);

  const setPosition = (next: string, pushHistory?: { san: string; uci: string }) => {
    setFen(next);
    setFenInput(next);
    setLines([]);
    setCompare([]);
    if (pushHistory) setHistory((h) => [...h, { san: pushHistory.san, fen: next, uci: pushHistory.uci }]);
  };

  async function analyze(positionFen = fen) {
    if (!isValidFen(positionFen)) { setStatus("FEN invalide"); toast("error", "Position FEN invalide"); return; }
    setBusy(true); setStatus("Analyse…");
    try {
      const res = await getEngine().analyze(positionFen, turnOf(positionFen), { depth, multiPV, movetime: movetime ?? undefined });
      setLines(res.finalLines.map((l) => ({
        multipv: l.multipv, score: formatScore(l.score), rawScore: l.score, depth: l.depth, nodes: l.nodes,
        pv: l.pv.join(" "), sanPv: pvToSan(positionFen, l.pv),
      })));
      setStatus(`Analyse terminée (profondeur ${res.finalLines[0]?.depth ?? 0})`);
    } catch (e) {
      setStatus(`Erreur moteur : ${e instanceof Error ? e.message : String(e)}`);
    } finally { setBusy(false); }
  }

  async function playEngineMove(positionFen: string) {
    setBusy(true);
    try {
      const engine = getEngine();
      const turn = turnOf(positionFen);
      const legal = new Chess(positionFen).moves({ verbose: true });
      if (legal.length === 0) return;
      let uci: string | null = null;
      if (compare.length > 0) {
        // jouer un coup parmi les candidats comparés (défense) en évitant le meilleur si possible
        const candidates = compare.map((c) => c.uci);
        const res = await engine.analyze(positionFen, turn, { depth: Math.min(depth, 10), multiPV: 1, allowed: candidates });
        uci = res.bestMove;
      } else {
        const res = await engine.analyze(positionFen, turn, { depth: Math.min(depth, 10), multiPV: 1 });
        uci = res.bestMove;
      }
      if (uci && uci !== "(none)") {
        const from = uci.slice(0, 2) as Square, to = uci.slice(2, 4) as Square;
        const r = applyMove(positionFen, from, to, (uci[4] ?? undefined) as never);
        if (r.ok && r.fen) {
          setPosition(r.fen, { san: r.san ?? "", uci });
          setStatus(`Le moteur joue ${r.san}`);
        }
      }
    } catch (e) {
      toast("error", `Erreur moteur : ${e instanceof Error ? e.message : String(e)}`);
    } finally { setBusy(false); }
  }

  async function onUserMove(nextFen: string) {
    if (editMode) { setPosition(nextFen); return; }
    const tmp = new Chess(fen);
    const found = tmp.moves({ verbose: true }).find((m) => {
      const t = new Chess(fen);
      t.move({ from: m.from, to: m.to, promotion: m.promotion });
      return t.fen() === nextFen;
    });
    const san = found?.san ?? "?";
    const uci = found ? found.from + found.to + (found.promotion ?? "") : "";
    setPosition(nextFen, { san, uci });
    const engineColor = engineSide === "white" ? "w" : "b";
    if (playVsEngine && turnOf(nextFen) === engineColor && !engineTurnRef.current) {
      engineTurnRef.current = true;
      await playEngineMove(nextFen);
      engineTurnRef.current = false;
    }
  }

  async function compareMoves() {
    if (!isValidFen(fen)) return;
    setCompareBusy(true);
    try {
      const engine = getEngine();
      const res = await engine.analyze(fen, turnOf(fen), { depth: Math.max(depth, 10), multiPV });
      const legal = new Chess(fen);
      const out: CompareCandidate[] = [];
      for (const l of res.finalLines) {
        const first = l.pv[0];
        if (!first) continue;
        const c = new Chess(fen);
        try {
          const m = c.move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first[4] as never });
          if (m) out.push({ uci: first, san: m.san, score: l.score, depth: l.depth });
        } catch { /* ignore */ }
      }
      setCompare(out);
      void legal;
    } catch (e) {
      toast("error", `Comparaison impossible : ${e instanceof Error ? e.message : String(e)}`);
    } finally { setCompareBusy(false); }
  }

  function startExplore(line: LineView) {
    if (!line.pv) return;
    const sanMoves = pvToSan(fen, line.pv.split(" "));
    if (sanMoves.length === 0) return;
    // build FENs by replaying
    const c = new Chess(fen);
    const fens = [c.fen()];
    for (const uci of line.pv.split(" ")) {
      try {
        const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] as never });
        if (!m) break;
        fens.push(c.fen());
      } catch { break; }
    }
    setExploring({ fen, moves: sanMoves, startFen: fen });
    setExploreFens(fens);
    setExploreIdx(0);
    setExplorePath([]);
  }
  const [exploreFens, setExploreFens] = useState<string[]>([]);
  const [explorePath, setExplorePath] = useState<{ san: string; fen: string }[]>([]);

  const currentExploreFen = exploring
    ? (exploreIdx === 0 ? exploring.startFen : exploreFens[exploreIdx] ?? exploring.startFen)
    : null;

  async function onExploreMove(nextFen: string) {
    if (!currentExploreFen) return;
    const tmp = new Chess(currentExploreFen);
    const found = tmp.moves({ verbose: true }).find((m) => {
      const t = new Chess(currentExploreFen);
      t.move({ from: m.from, to: m.to, promotion: m.promotion });
      return t.fen() === nextFen;
    });
    const san = found?.san ?? "?";
    setExploreFens((prev) => [...prev.slice(0, exploreIdx + 1), nextFen]);
    setExploreIdx((i) => i + 1);
    setExplorePath((prev) => [...prev.slice(0, exploreIdx), { san, fen: nextFen }]);
  }

  const arrows: Arrow[] = (exploring && currentExploreFen ? [] : lines.slice(0, 2).map((l, i) => moveArrow(l.pv.split(" ")[0], i === 0 ? "green" : "blue")));
  const currentScore = lines[0]?.rawScore ?? null;

  function addPieceFromToolbar(square: Square) {
    if (!editPiece) return;
    const parts = fen.split(" ");
    const rows = parts[0].split("/");
    const rankIdx = 8 - Number(square[1]);
    const row = expandRow(rows[rankIdx]);
    if (square[0] === square[0].toLowerCase()) {
      row[square.charCodeAt(0) - 97] = editPiece.color === "white" ? editPiece.role.toUpperCase() : editPiece.role;
      rows[rankIdx] = compressRow(row);
      const next = `${rows.join("/")} ${parts[1] ?? "w"} - - 0 1`;
      try { new Chess(next); setPosition(next); } catch { toast("error", "Position invalide"); }
    }
  }

  return (
    <AppShell>
      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Analyser une position</h1>
          <Button variant="secondary" size="sm" onClick={() => { setEditMode((e) => !e); setLines([]); }}>{editMode ? "Terminer l'édition" : "Éditer la position"}</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="FEN" value={fenInput} onChange={(e) => setFenInput(e.target.value)} placeholder="FEN" className="min-w-[280px] flex-1 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 font-mono text-xs" />
          <Button variant="secondary" onClick={() => {
            if (!isValidFen(fenInput)) { setStatus("Position FEN invalide"); toast("error", "FEN invalide"); return; }
            const norm = new Chess(fenInput).fen();
            setPosition(norm); setHistory([]); setStatus("Position chargée");
          }}>Charger FEN</Button>
          <Button variant="secondary" onClick={() => { setPosition(START_FEN); setHistory([]); setStatus(""); }}>Position initiale</Button>
          <Button variant="secondary" onClick={() => {
            const parts = fen.split(" ");
            parts[1] = parts[1] === "w" ? "b" : "w";
            parts[3] = "-";
            setPosition(parts.join(" "));
          }}>Changer le trait</Button>
        </div>

        {editMode && (
          <div className="flex flex-wrap items-center gap-2 rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-xs">
            <span className="text-[var(--fg2)]">Clic sur une case vide après avoir choisi une pièce :</span>
            {EDIT_PIECES.map((p) => (
              <button key={`${p.color}-${p.role}`} onClick={() => setEditPiece(p)}
                className={`rounded border px-2 py-1 text-lg leading-none ${editPiece?.role === p.role && editPiece?.color === p.color ? "border-[var(--accent)] bg-[var(--panel-hover)]" : "border-[var(--border)]"}`}>
                {p.label}
              </button>
            ))}
            <span className="text-[var(--fg2)]">Clic droit sur une case : retirer la pièce. Glisser-déposer pour déplacer.</span>
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="flex gap-2">
            <div className="w-7 shrink-0"><EvalBar score={exploring ? null : currentScore} /></div>
            <div className="w-full max-w-[580px]">
              {exploring ? (
                <Chessboard fen={currentExploreFen!} orientation={flipped ? "black" : "white"} arrows={[]} onMove={onExploreMove} playable={!busy} />
              ) : (
                <Chessboard fen={fen} orientation={flipped ? "black" : "white"} arrows={arrows} onMove={onUserMove} playable={!busy && !editMode}
                  free={editMode} onFenChange={(next) => setPosition(next)} />
              )}
            </div>
          </section>
          <aside className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => analyze()} disabled={busy} data-testid="position-analyze">Analyser</Button>
              <Button variant="secondary" onClick={() => setFlipped((f) => !f)}>Inverser</Button>
              <Button variant="secondary" onClick={compareMoves} disabled={busy || compareBusy}>{compareBusy ? "Comparaison…" : "Comparer les coups"}</Button>
              <Button variant="secondary" onClick={() => setPlayVsEngine((p) => !p)}>{playVsEngine ? "Arrêter le jeu" : "Jouer contre le moteur"}</Button>
              <Button variant="secondary" onClick={() => { setHistory([]); setPosition(START_FEN); setStatus(""); }}>Nouvelle partie</Button>
            </div>
            {playVsEngine && (
              <label className="flex items-center gap-2 text-xs">Le moteur joue
                <select value={engineSide} onChange={(e) => setEngineSide(e.target.value as "white" | "black")} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1">
                  <option value="black">Noirs</option>
                  <option value="white">Blancs</option>
                </select>
              </label>
            )}
            <label className="flex flex-wrap items-center gap-2 text-xs">Profondeur
              <input type="number" min={1} max={60} value={depth} onChange={(e) => setDepth(clampDepth(Number(e.target.value)))} className="w-14 rounded border border-[var(--border)] bg-[var(--bg2)] px-1 py-0.5" />
              MultiPV
              <input type="number" min={1} max={10} value={multiPV} onChange={(e) => setMultiPV(Math.max(1, Math.min(10, Math.round(Number(e.target.value) || 1))))} className="w-12 rounded border border-[var(--border)] bg-[var(--bg2)] px-1 py-0.5" />
              Temps max (ms)
              <input type="number" min={100} placeholder="—" value={movetime ?? ""} onChange={(e) => setMovetime(e.target.value ? Number(e.target.value) : null)} className="w-20 rounded border border-[var(--border)] bg-[var(--bg2)] px-1 py-0.5" />
            </label>
            {status && <p className="text-sm" data-testid="status">{status}</p>}

            {compare.length > 0 && (
              <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-sm">
                <h2 className="mb-1 text-sm font-semibold">Comparaison des coups</h2>
                {compare.map((c) => (
                  <div key={c.uci} className="flex items-center justify-between text-xs">
                    <span className="mono">{c.san}</span>
                    <span className="mono">{formatScore(c.score)} (prof. {c.depth})</span>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-sm">
              <h2 className="mb-1 text-sm font-semibold">Meilleures lignes</h2>
              {lines.length === 0 && <p className="text-xs text-[var(--fg2)]">Lancez l&apos;analyse pour voir les variantes du moteur.</p>}
              {lines.map((l) => (
                <div key={l.multipv} className="mb-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="mono">{l.multipv}. {l.score}</span>
                    <span className="text-[var(--fg2)]">prof. {l.depth} · {l.nodes.toLocaleString("fr-FR")} nœuds</span>
                    <button className="text-[var(--accent)] hover:underline" onClick={() => startExplore(l)}>Explorer</button>
                  </div>
                  <button className="mono text-left text-[var(--fg2)] hover:text-[var(--fg)]" onClick={() => {
                    const first = l.pv.split(" ")[0];
                    const c = new Chess(fen);
                    try {
                      const m = c.move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first[4] as never });
                      if (m) setPosition(c.fen(), { san: m.san, uci: first });
                    } catch { /* ignore */ }
                  }}>
                    {l.sanPv.map((s) => formatSan(s, lang)).join(" ")}
                  </button>
                </div>
              ))}
            </div>

            {exploring && (
              <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-sm">
                <div className="mb-1 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Exploration de ligne</h2>
                  <Button size="sm" variant="ghost" onClick={() => { setExploring(null); setExplorePath([]); }}>Fermer</Button>
                </div>
                <div className="flex flex-wrap gap-1">
                  <Button size="sm" variant="secondary" onClick={() => setExploreIdx(0)}>Début</Button>
                  <Button size="sm" variant="secondary" onClick={() => setExploreIdx((i) => Math.max(0, i - 1))}>−</Button>
                  <Button size="sm" variant="secondary" onClick={() => setExploreIdx((i) => Math.min(exploreFens.length - 1, i + 1))}>+</Button>
                  <Button size="sm" variant="secondary" onClick={() => setExploreIdx(exploreFens.length - 1)}>Fin</Button>
                </div>
                <div className="mono mt-1 text-xs text-[var(--fg2)]">
                  {exploreIdx === 0 ? "(position de départ)" : exploring.moves.slice(0, exploreIdx).map((s) => formatSan(s, lang)).join(" ")}
                  {explorePath.length > 0 ? ` | perso: ${explorePath.map((p) => formatSan(p.san, lang)).join(" ")}` : ""}
                </div>
              </div>
            )}

            {history.length > 0 && (
              <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-sm">
                <h2 className="mb-1 text-sm font-semibold">Coups joués</h2>
                <div className="mono flex flex-wrap gap-1 text-xs">
                  {history.map((h, i) => (
                    <button key={i} className="hover:text-[var(--accent)]" onClick={() => { setPosition(h.fen); setHistory((prev) => prev.slice(0, i + 1)); }}>
                      {i % 2 === 0 ? `${Math.floor(i / 2) + 1}.` : ""} {formatSan(h.san, lang)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={async () => {
                await db.positions.add({ name: `Position ${new Date().toLocaleString("fr-FR")}`, fen, createdAt: Date.now() });
                toast("success", "Position sauvegardée");
              }}>Sauvegarder la position</Button>
            </div>
          </aside>
        </div>
      </main>
    </AppShell>
  );
}

function expandRow(row: string): string[] {
  const out: string[] = [];
  for (const ch of row) {
    if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) out.push("");
    else out.push(ch);
  }
  return out;
}
function compressRow(row: string[]): string {
  let out = "";
  let empty = 0;
  for (const ch of row) {
    if (!ch) { empty++; continue; }
    if (empty) { out += empty; empty = 0; }
    out += ch;
  }
  if (empty) out += empty;
  return out;
}

function clampDepth(v: number): number { return Number.isFinite(v) ? Math.max(1, Math.min(60, Math.round(v))) : 12; }
