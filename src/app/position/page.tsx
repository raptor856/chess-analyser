"use client";

import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { Chess, type Square } from "chess.js";
import { START_FEN, isValidFen, applyMove, turnOf } from "@/lib/chess/rules";
import { getEngine } from "@/lib/engine/worker";
import { formatScore } from "@/lib/engine/uci";
import { formatSan, type NotationLang } from "@/lib/chess/notation";
import { loadSettings } from "@/lib/settings";
import { Button } from "@/components/ui/button";
import { moveArrow, type Arrow } from "@/components/Chessboard";
import AppShell from "@/components/AppShell";

const Chessboard = dynamic(() => import("@/components/Chessboard"), { ssr: false });
const EvalBar = dynamic(() => import("@/components/EvalBar"), { ssr: false });

interface LineView { multipv: number; score: string; rawScore: { type: "cp" | "mate"; value: number }; pv: string; sanPv: string[] }

export default function PositionPage() {
  const [fen, setFen] = useState(START_FEN);
  const [fenInput, setFenInput] = useState(START_FEN);
  const [flipped, setFlipped] = useState(false);
  const [lines, setLines] = useState<LineView[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [depth, setDepth] = useState(12);
  const [multiPV, setMultiPV] = useState(3);
  const [playVsEngine, setPlayVsEngine] = useState(false);
  const [lang, setLang] = useState<NotationLang>("fr");
  const [history, setHistory] = useState<{ san: string; fen: string }[]>([]);

  useEffect(() => {
    const s = loadSettings();
    setDepth(s.depth); setMultiPV(s.multiPV); setLang(s.notation);
  }, []);

  function sanPv(baseFen: string, uciPv: string): string[] {
    const c = new Chess(baseFen);
    const out: string[] = [];
    for (const uci of uciPv.split(" ")) {
      try {
        const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] as never });
        if (!m) break;
        out.push(m.san);
      } catch { break; }
    }
    return out;
  }

  async function analyze(positionFen = fen) {
    if (!isValidFen(positionFen)) { setStatus("FEN invalide"); return; }
    setBusy(true); setStatus("Analyse…");
    try {
      const res = await getEngine().analyze(positionFen, turnOf(positionFen), { depth, multiPV });
      setLines(res.finalLines.map((l) => ({
        multipv: l.multipv, score: formatScore(l.score), rawScore: l.score,
        pv: l.pv.join(" "), sanPv: sanPv(positionFen, l.pv.join(" ")),
      })));
      setStatus("Analyse terminée");
    } catch (e) {
      setStatus(`Erreur moteur : ${e instanceof Error ? e.message : String(e)}`);
    } finally { setBusy(false); }
  }

  async function playEngineMove(positionFen: string) {
    setBusy(true);
    try {
      const res = await getEngine().analyze(positionFen, turnOf(positionFen), { depth: Math.min(depth, 10), multiPV: 1 });
      const best = res.bestMove;
      if (best && best !== "(none)") {
        const r = applyMove(positionFen, best.slice(0, 2) as Square, best.slice(2, 4) as Square, (best[4] ?? undefined) as never);
        if (r.ok && r.fen) {
          setFen(r.fen); setFenInput(r.fen);
          setHistory((h) => [...h, { san: r.san ?? "", fen: r.fen! }]);
          setStatus(`Le moteur joue ${r.san}`);
        }
      }
    } finally { setBusy(false); }
  }

  async function onUserMove(nextFen: string) {
    // derive san from diff via replay
    const tmp = new Chess(fen);
    const moves = tmp.moves({ verbose: true });
    const found = moves.find((m) => {
      const t = new Chess(fen);
      t.move({ from: m.from, to: m.to, promotion: m.promotion });
      return t.fen() === nextFen;
    });
    const san = found?.san ?? "?";
    setFen(nextFen); setFenInput(nextFen);
    setHistory((h) => [...h, { san, fen: nextFen }]);
    setLines([]);
    if (playVsEngine && turnOf(nextFen) === (flipped ? "w" : "b")) {
      await playEngineMove(nextFen);
    }
  }

  const arrows: Arrow[] = lines.slice(0, 2).map((l, i) => moveArrow(l.pv.split(" ")[0], i === 0 ? "green" : "blue"));
  const currentScore = lines[0]?.rawScore ?? null;

  return (
    <AppShell>
      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-bold">Analyser une position</h1>
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="FEN" value={fenInput} onChange={(e) => setFenInput(e.target.value)} placeholder="FEN" className="min-w-[280px] flex-1 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 font-mono text-xs" />
          <Button variant="secondary" onClick={() => {
            if (!isValidFen(fenInput)) { setStatus("Position FEN invalide"); return; }
            const norm = new Chess(fenInput).fen();
            setFen(norm); setFenInput(norm); setLines([]); setHistory([]); setStatus("Position chargée");
          }}>Charger FEN</Button>
          <Button variant="secondary" onClick={() => { setFen(START_FEN); setFenInput(START_FEN); setLines([]); setHistory([]); setStatus(""); }}>Position initiale</Button>
          <Button variant="secondary" onClick={() => {
            const parts = fen.split(" ");
            parts[1] = parts[1] === "w" ? "b" : "w";
            parts[3] = "-";
            const next = parts.join(" ");
            setFen(next); setFenInput(next); setLines([]);
          }}>Changer le trait</Button>
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="flex gap-2">
            <div className="w-7 shrink-0"><EvalBar score={currentScore} /></div>
            <div className="aspect-square w-full max-w-[560px]">
              <Chessboard fen={fen} orientation={flipped ? "black" : "white"} arrows={arrows} onMove={onUserMove} playable={!busy} />
            </div>
          </section>
          <aside className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => analyze()} disabled={busy}>Analyser</Button>
              <Button variant="secondary" onClick={() => setFlipped((f) => !f)}>Inverser</Button>
              <Button variant="secondary" onClick={() => setPlayVsEngine((p) => !p)}>{playVsEngine ? "Arrêter le jeu" : "Jouer contre le moteur"}</Button>
              <Button variant="secondary" onClick={() => { setHistory([]); setFen(START_FEN); setFenInput(START_FEN); setLines([]); }}>Nouvelle partie</Button>
            </div>
            <label className="flex items-center gap-2 text-xs">Profondeur
              <input type="number" min={4} max={20} value={depth} onChange={(e) => setDepth(Number(e.target.value))} className="w-14 rounded border border-[var(--border)] bg-[var(--bg2)] px-1 py-0.5" />
              MultiPV
              <input type="number" min={1} max={5} value={multiPV} onChange={(e) => setMultiPV(Number(e.target.value))} className="w-12 rounded border border-[var(--border)] bg-[var(--bg2)] px-1 py-0.5" />
            </label>
            {status && <p className="text-sm" data-testid="status">{status}</p>}
            <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-sm">
              <h2 className="mb-1 text-sm font-semibold">Meilleures lignes</h2>
              {lines.length === 0 && <p className="text-xs text-[var(--fg2)]">Lancez l&apos;analyse pour voir les variantes du moteur.</p>}
              {lines.map((l) => (
                <div key={l.multipv} className="mb-1 text-xs">
                  <span className="mono">{l.multipv}. {l.score}</span>{" "}
                  <button className="mono text-left text-[var(--fg2)] hover:text-[var(--fg)]" onClick={() => {
                    const first = l.pv.split(" ")[0];
                    const c = new Chess(fen);
                    try {
                      const m = c.move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first[4] as never });
                      if (m) { setFen(c.fen()); setFenInput(c.fen()); setLines([]); setHistory((h) => [...h, { san: m.san, fen: c.fen() }]); }
                    } catch { /* noop */ }
                  }}>
                    {l.sanPv.map((s) => formatSan(s, lang)).join(" ")}
                  </button>
                </div>
              ))}
            </div>
            {history.length > 0 && (
              <div className="rounded border border-[var(--border)] bg-[var(--panel)] p-2 text-sm">
                <h2 className="mb-1 text-sm font-semibold">Coups joués</h2>
                <div className="mono flex flex-wrap gap-1 text-xs">
                  {history.map((h, i) => (
                    <button key={i} className="hover:text-[var(--accent)]" onClick={() => { setFen(h.fen); setFenInput(h.fen); setLines([]); setHistory((prev) => prev.slice(0, i + 1)); }}>
                      {i % 2 === 0 ? `${Math.floor(i / 2) + 1}.` : ""} {formatSan(h.san, lang)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </main>
    </AppShell>
  );
}
