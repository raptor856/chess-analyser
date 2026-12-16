"use client";

import { useState } from "react";
import Chessboard, { moveArrow } from "@/components/Chessboard";
import EvalBar from "@/components/EvalBar";
import { getEngine } from "@/lib/engine/worker";
import { START_FEN, isValidFen, turnOf } from "@/lib/chess/rules";
import { Button } from "@/components/ui/button";
import type { Score } from "@/lib/engine/uci";

export default function BoardTestPage() {
  const [fen, setFen] = useState(START_FEN);
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const [score, setScore] = useState<Score | null>(null);
  const [arrows, setArrows] = useState<{ orig: string; dest: string; brush: "green" }[]>([]);
  const [lastMove, setLastMove] = useState<[string, string] | null>(null);
  const [fenInput, setFenInput] = useState("");

  async function analyze() {
    const res = await getEngine().analyze(fen, turnOf(fen), { depth: 10, multiPV: 1 });
    const line = res.finalLines[0];
    if (!line) return;
    setScore(line.score);
    setArrows(line.pv[0] ? [moveArrow(line.pv[0], "green")] : []);
  }

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-8">
      <h1 className="text-2xl font-bold">Échiquier</h1>
      <div className="flex gap-3">
        <div className="w-6 self-stretch"><EvalBar score={score} /></div>
        <div className="flex-1">
          <Chessboard
            fen={fen}
            orientation={orientation}
            arrows={arrows as never}
            lastMove={lastMove}
            onMove={(next) => {
              // compute last move visually: store nothing fancy here
              setLastMove(null);
              setFen(next);
            }}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setOrientation((o) => (o === "white" ? "black" : "white"))}>Inverser</Button>
        <Button onClick={analyze}>Analyser</Button>
        <Button variant="secondary" onClick={() => { setFen(START_FEN); setScore(null); setArrows([]); }}>Position initiale</Button>
      </div>
      <div className="flex gap-2">
        <input value={fenInput} onChange={(e) => setFenInput(e.target.value)} placeholder="FEN" className="flex-1 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1 font-mono text-sm" />
        <Button variant="secondary" onClick={() => { if (isValidFen(fenInput)) setFen(fenInput); }}>Charger FEN</Button>
      </div>
    </main>
  );
}
