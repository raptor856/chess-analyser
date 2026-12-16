import { Chess } from "chess.js";
import type { Engine } from "@/lib/engine/worker";
import { getCached, setCached } from "@/lib/engine/cache";
import type { Score } from "@/lib/engine/uci";
import { classifyMove, type MoveCategory } from "./classify";
import { moveAccuracy } from "./accuracy";
import { explainMove, type Explanation } from "./explain";

export interface MoveAnalysis {
  ply: number;
  color: "w" | "b";
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  evalBefore: Score;
  evalAfter: Score;
  bestMove: string | null;
  pv: string[];
  alternatives: { multipv: number; score: Score; pv: string[] }[];
  loss: number;
  category: MoveCategory;
  depth: number;
  nodes: number;
  accuracy: number;
  notes: string[];
  explanation: Explanation;
}

export interface GameAnalysis {
  moves: MoveAnalysis[];
  whiteAccuracy: number | null;
  blackAccuracy: number | null;
  params: AnalyzeParams;
}

export interface AnalyzeParams {
  depth?: number;
  movetime?: number;
  multiPV?: number;
}

export interface AnalyzeProgress {
  done: number;
  total: number;
  fen: string;
}

async function analyzePosition(engine: Engine, fen: string, opts: AnalyzeParams) {
  const hit = await getCached(fen, opts);
  if (hit) return { bestMove: hit.bestMove, lines: hit.lines, cached: true };
  const turn = fen.split(" ")[1] === "b" ? "b" : "w";
  const res = await engine.analyze(fen, turn, opts);
  await setCached(fen, opts, res.bestMove, res.finalLines);
  return { bestMove: res.bestMove, lines: res.finalLines, cached: false };
}

export async function analyzeGame(
  pgn: string,
  engine: Engine,
  opts: AnalyzeParams = { depth: 12, multiPV: 3 },
  hooks?: { onProgress?: (p: AnalyzeProgress) => void; signal?: AbortSignal }
): Promise<GameAnalysis> {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const history = chess.history({ verbose: true });
  const replay = new Chess();
  const fens: string[] = [replay.fen()];
  for (const m of history) {
    replay.move({ from: m.from, to: m.to, promotion: m.promotion });
    fens.push(replay.fen());
  }
  const sanHistory: string[] = [];
  const moves: MoveAnalysis[] = [];
  const total = history.length;
  const onProgress = hooks?.onProgress;

  const first = await analyzePosition(engine, fens[0], opts);
  onProgress?.({ done: 0, total, fen: fens[0] });

  for (let i = 0; i < history.length; i++) {
    if (hooks?.signal?.aborted) throw new DOMException("Analyse annulée", "AbortError");
    const m = history[i];
    const fenBefore = fens[i];
    const fenAfterMove = fens[i + 1];
    const color = m.color as "w" | "b";
    const mover = color;
    const checker = new Chess(fenBefore);
    const legalCount = checker.moves().length;
    const playedUci = m.from + m.to + (m.promotion ?? "");

    // Analysis BEFORE the move is the cached result of position i; get lines from cache/engine.
    const before = await analyzePosition(engine, fenBefore, opts);
    // Analysis after move (position i+1), from opponent's turn.
    const after = await analyzePosition(engine, fenAfterMove, opts);
    if (i + 1 < history.length) {
      // The after-position will be the before-position of the next move; cached, so cheap.
    }
    // Determine best line before move from before.lines
    const linesBefore = before.lines.map((l) => ({ multipv: l.multipv, score: l.score, pv: l.pv }));
    const bestLine = linesBefore.find((l) => l.multipv === 1) ?? linesBefore[0];
    const evalBefore: Score = bestLine?.score ?? { type: "cp", value: 0 };
    const evalAfter: Score = after.lines.find((l) => l.multipv === 1)?.score ?? { type: "cp", value: 0 };

    const cls = classifyMove({
      fenBefore,
      sanHistoryBefore: sanHistory,
      playedUci,
      playedSan: m.san,
      mover,
      linesBefore,
      scoreAfter: evalAfter,
      legalMoveCount: legalCount,
    });

    const explanation = explainMove({
      ctx: { fenBefore, fenAfter: fenAfterMove, mover, san: m.san, from: m.from, to: m.to, pvAfter: after.lines.find((l) => l.multipv === 1)?.pv },
      category: cls.category, loss: cls.loss, evalAfter, bestMove: before.bestMove ?? null, bestSan: m.san === (bestLine?.pv[0] ?? "") ? m.san : null,
      pv: bestLine?.pv ?? [], alternatives: linesBefore.filter((l) => l.multipv > 1),
    });
    moves.push({
      ply: i + 1,
      color,
      san: m.san,
      uci: playedUci,
      fenBefore,
      fenAfter: fenAfterMove,
      evalBefore,
      evalAfter,
      bestMove: before.bestMove ?? bestLine?.pv[0] ?? null,
      pv: bestLine?.pv ?? [],
      alternatives: linesBefore.filter((l) => l.multipv > 1),
      loss: cls.loss,
      category: cls.category,
      depth: before.lines.find((l) => l.multipv === 1)?.depth ?? 0,
      nodes: before.lines.find((l) => l.multipv === 1)?.nodes ?? 0,
      accuracy: moveAccuracy(cls.loss),
      notes: cls.notes,
      explanation,
    });
    // sign of loss is from mover POV (computed in classify)
    sanHistory.push(m.san);
    onProgress?.({ done: i + 1, total, fen: fenBefore });
    void first;
  }

  const white = moves.filter((m) => m.color === "w").map((m) => m.loss);
  const black = moves.filter((m) => m.color === "b").map((m) => m.loss);
  const avg = (arr: number[]) => (arr.length ? arr.reduce((s, l) => s + moveAccuracy(l), 0) / arr.length : null);
  return {
    moves,
    whiteAccuracy: avg(white),
    blackAccuracy: avg(black),
    params: opts,
  };
}
