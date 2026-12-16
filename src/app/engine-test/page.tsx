"use client";

import { useEffect, useRef, useState } from "react";
import { getEngine, type Engine } from "@/lib/engine/worker";
import { getCached, setCached } from "@/lib/engine/cache";
import { formatScore, type EngineLine } from "@/lib/engine/uci";
import { Button } from "@/components/ui/button";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export default function EngineTestPage() {
  const [fen, setFen] = useState(START_FEN);
  const [depth, setDepth] = useState(12);
  const [multiPV, setMultiPV] = useState(3);
  const [lines, setLines] = useState<EngineLine[]>([]);
  const [status, setStatus] = useState("Prêt");
  const [cached, setCachedFlag] = useState(false);
  const engineRef = useRef<Engine | null>(null);

  useEffect(() => () => { engineRef.current?.stop(); }, []);

  async function analyze() {
    const turn = fen.split(" ")[1] === "b" ? "b" : "w";
    const opts = { depth, multiPV };
    setLines([]);
    setCachedFlag(false);
    const hit = await getCached(fen, opts);
    if (hit) {
      setLines(hit.lines);
      setCachedFlag(true);
      setStatus(`Cache : meilleur coup ${hit.bestMove}`);
      return;
    }
    setStatus("Analyse…");
    const engine = getEngine();
    engineRef.current = engine;
    const unsub = engine.onLine((l) => {
      setLines((prev) => {
        const next = new Map(prev.map((x) => [x.multipv, x]));
        if (!next.has(l.multipv) || l.depth >= next.get(l.multipv)!.depth) next.set(l.multipv, l);
        return [...next.values()].sort((a, b) => a.multipv - b.multipv);
      });
    });
    const res = await engine.analyze(fen, turn, opts);
    unsub();
    setLines(res.finalLines);
    await setCached(fen, opts, res.bestMove, res.finalLines);
    setStatus(`Terminé : meilleur coup ${res.bestMove}`);
  }

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-10">
      <h1 className="text-2xl font-bold">Test moteur Stockfish</h1>
      <p className="text-sm text-[var(--fg2)]">Stockfish.js 19.0.2 (WASM lite, mono-thread)</p>
      <textarea className="w-full rounded-md border border-[var(--border)] bg-[var(--bg2)] p-2 font-mono text-sm" rows={2} value={fen} onChange={(e) => setFen(e.target.value)} />
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          Profondeur
          <input type="number" min={1} max={30} value={depth} onChange={(e) => setDepth(Number(e.target.value))} className="w-16 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          MultiPV
          <input type="number" min={1} max={5} value={multiPV} onChange={(e) => setMultiPV(Number(e.target.value))} className="w-16 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1" />
        </label>
        <Button onClick={analyze}>Analyser</Button>
        <Button variant="secondary" onClick={() => { engineRef.current?.stop(); setStatus("Annulé"); }}>Stop</Button>
      </div>
      <p className="text-sm" data-testid="status">{status}{cached ? " (cache)" : ""}</p>
      <div className="flex flex-col gap-2">
        {lines.map((l) => (
          <div key={l.multipv} className="rounded-md border border-[var(--border)] bg-[var(--panel)] p-2 font-mono text-sm tabular">
            <div className="flex justify-between">
              <span>#{l.multipv} {formatScore(l.score)}</span>
              <span className="text-[var(--fg2)]">prof. {l.depth}{l.seldepth ? `/${l.seldepth}` : ""} · {l.nodes.toLocaleString("fr-FR")} nœuds · {l.nps.toLocaleString("fr-FR")} nps · {l.time} ms</span>
            </div>
            <div className="text-[var(--fg2)]">{l.pv.join(" ")}</div>
          </div>
        ))}
      </div>
    </main>
  );
}
