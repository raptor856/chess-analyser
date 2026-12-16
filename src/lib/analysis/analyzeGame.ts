import { Chess } from "chess.js";
import type { Engine } from "@/lib/engine/worker";
import { getCached, setCached } from "@/lib/engine/cache";
import type { EngineLine, Score } from "@/lib/engine/uci";
import { classifyMove, cpForWinProb, type MoveCategory } from "./classify";
import { moveAccuracyFromEvals } from "./accuracy";
import { explainMove, type Explanation } from "./explain";

export interface MoveAnalysis {
  ply: number;
  moveNumber: number;
  color: "w" | "b";
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  evalBefore: Score;
  evalAfter: Score;
  /** best move suggested by the engine before the move (UCI) */
  bestMove: string | null;
  pv: string[];
  alternatives: { multipv: number; score: Score; pv: string[] }[];
  loss: number;
  category: MoveCategory;
  depth: number;
  seldepth?: number;
  nodes: number;
  nps: number;
  timeMs: number;
  accuracy: number;
  notes: string[];
  explanation: Explanation;
}

export interface GameAnalysis {
  moves: MoveAnalysis[];
  whiteAccuracy: number | null;
  blackAccuracy: number | null;
  whiteSummary: Record<MoveCategory, number>;
  blackSummary: Record<MoveCategory, number>;
  params: AnalyzeParams;
  analyzedAt?: number;
  engine?: string;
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
  /** 0..1 */
  ratio: number;
  /** null when the total time is unknown */
  etaMs: number | null;
}

export const CATEGORY_KEYS: MoveCategory[] = [
  "best", "excellent", "veryGood", "good", "book", "inaccuracy", "mistake", "blunder", "unique", "brilliant", "forced",
];

function emptySummary(): Record<MoveCategory, number> {
  return Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0])) as Record<MoveCategory, number>;
}

export interface PositionAnalysis {
  bestMove: string | null;
  lines: EngineLine[];
}

function terminalEvaluation(fen: string): EngineLine[] | null {
  const c = new Chess(fen);
  if (!c.isGameOver()) return null;
  if (c.isCheckmate()) {
    // Side to move is mated. Score is White-POV: mate value sign follows the winner.
    const whiteWon = c.turn() === "b";
    return [{ multipv: 1, depth: 0, nodes: 0, nps: 0, time: 0, score: { type: "mate", value: whiteWon ? 1 : -1 }, pv: [] }];
  }
  return [{ multipv: 1, depth: 0, nodes: 0, nps: 0, time: 0, score: { type: "cp", value: 0 }, pv: [] }];
}

async function analyzePosition(engine: Engine, fen: string, opts: AnalyzeParams): Promise<PositionAnalysis> {
  const terminal = terminalEvaluation(fen);
  if (terminal) return { bestMove: null, lines: terminal };
  const hit = await getCached(fen, opts);
  if (hit) return { bestMove: hit.bestMove, lines: hit.lines };
  const turn = fen.split(" ")[1] === "b" ? "b" : "w";
  const res = await engine.analyze(fen, turn, opts);
  await setCached(fen, opts, res.bestMove, res.finalLines);
  return { bestMove: res.bestMove, lines: res.finalLines };
}

export function replayPgn(pgn: string) {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const history = chess.history({ verbose: true });
  const replay = new Chess();
  const fens: string[] = [replay.fen()];
  for (const m of history) {
    replay.move({ from: m.from, to: m.to, promotion: m.promotion });
    fens.push(replay.fen());
  }
  return { history, fens };
}

export async function analyzeGame(
  pgn: string,
  engine: Engine,
  opts: AnalyzeParams = { depth: 12, multiPV: 3 },
  hooks?: { onProgress?: (p: AnalyzeProgress) => void; signal?: AbortSignal }
): Promise<GameAnalysis> {
  const { history, fens } = replayPgn(pgn);
  const total = history.length;
  const onProgress = hooks?.onProgress;
  const started = Date.now();
  const positions: PositionAnalysis[] = [];

  // Analyze every position once: position i is "before move i+1" and "after move i".
  for (let i = 0; i <= total; i++) {
    if (hooks?.signal?.aborted) throw new DOMException("Analyse annulée", "AbortError");
    const pos = await analyzePosition(engine, fens[i], opts);
    positions.push(pos);
    const elapsed = Date.now() - started;
    const ratio = i / Math.max(1, total);
    onProgress?.({
      done: i,
      total,
      fen: fens[i],
      ratio,
      etaMs: i > 0 ? Math.round((elapsed / i) * (total - i)) : null,
    });
  }
  if (hooks?.signal?.aborted) throw new DOMException("Analyse annulée", "AbortError");

  const sanHistory: string[] = [];
  const moves: MoveAnalysis[] = [];
  const whiteSummary = emptySummary();
  const blackSummary = emptySummary();

  for (let i = 0; i < total; i++) {
    const m = history[i];
    const fenBefore = fens[i];
    const fenAfterMove = fens[i + 1];
    const mover = m.color as "w" | "b";
    const legalCount = new Chess(fenBefore).moves().length;
    const playedUci = m.from + m.to + (m.promotion ?? "");
    const before = positions[i];
    const after = positions[i + 1];

    const linesBefore = before.lines.map((l) => ({ multipv: l.multipv, score: l.score, pv: l.pv }));
    const bestLine = before.lines.find((l) => l.multipv === 1) ?? before.lines[0];
    const evalBefore: Score = bestLine?.score ?? { type: "cp", value: 0 };
    const afterLines = after.lines.map((l) => ({ multipv: l.multipv, score: l.score, pv: l.pv }));
    const afterBest = afterLines.find((l) => l.multipv === 1) ?? afterLines[0];
    const evalAfter: Score = afterBest?.score ?? { type: "cp", value: 0 };

    const cls = classifyMove({
      fenBefore,
      sanHistoryBefore: sanHistory,
      playedUci,
      playedSan: m.san,
      mover,
      linesBefore,
      scoreAfter: evalAfter,
      legalMoveCount: legalCount,
      evalBefore,
    });

    const explanation = explainMove({
      ctx: {
        fenBefore,
        fenAfter: fenAfterMove,
        mover,
        san: m.san,
        from: m.from,
        to: m.to,
        pvAfter: afterBest?.pv,
        pvBefore: bestLine?.pv,
        evalAfter,
      },
      category: cls.category,
      loss: cls.loss,
      evalAfter,
      bestMove: before.bestMove ?? null,
      bestSan: (() => { const uci = before.bestMove ?? bestLine?.pv[0]; if (!uci) return null; const c = new Chess(fenBefore); try { const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] as never }); return mv ? mv.san : null; } catch { return null; } })(),
      pv: bestLine?.pv ?? [],
      alternatives: linesBefore.filter((l) => l.multipv > 1),
    });

    const accuracy = moveAccuracyFromEvals(cpForWinProb(evalBefore, mover), cpForWinProb(evalAfter, mover));

    const move: MoveAnalysis = {
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color: mover,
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
      depth: bestLine?.depth ?? 0,
      seldepth: bestLine?.seldepth,
      nodes: bestLine?.nodes ?? 0,
      nps: bestLine?.nps ?? 0,
      timeMs: bestLine?.time ?? 0,
      accuracy,
      notes: cls.notes,
      explanation,
    };
    moves.push(move);
    (mover === "w" ? whiteSummary : blackSummary)[cls.category]++;
    sanHistory.push(m.san);
  }

  const avgAcc = (color: "w" | "b") => {
    const arr = moves.filter((m) => m.color === color).map((m) => m.accuracy);
    return arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : null;
  };
  return {
    moves,
    whiteAccuracy: avgAcc("w"),
    blackAccuracy: avgAcc("b"),
    whiteSummary,
    blackSummary,
    params: opts,
    analyzedAt: Date.now(),
  };
}
