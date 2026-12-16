import { Chess } from "chess.js";
import type { Engine } from "@/lib/engine/worker";
import { getCached, setCached } from "@/lib/engine/cache";
import type { EngineLine, Score } from "@/lib/engine/uci";
import { classifyMove, cpForWinProb, type MoveCategory } from "./classify";
import { gameAccuracyFromWinPercents, moveAccuracyFromEvals, winPercentFromCp } from "./accuracy";
import { explainMove, type Explanation } from "./explain";
import { estimateElo } from "./elo";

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
  whiteElo: number | null;
  blackElo: number | null;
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
  ratio: number;
  etaMs: number | null;
}

/** Minimal analyzer contract implemented by both Engine and EnginePool. */
export interface Analyzer {
  analyze(fen: string, turn: "w" | "b", opts: { depth?: number; movetime?: number; multiPV?: number; allowed?: string[] }): Promise<{
    bestMove: string | null;
    lines: EngineLine[];
    finalLines: EngineLine[];
  }>;
  size?: number;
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
    const whiteWon = c.turn() === "b";
    return [{ multipv: 1, depth: 0, nodes: 0, nps: 0, time: 0, score: { type: "mate", value: whiteWon ? 1 : -1 }, pv: [] }];
  }
  return [{ multipv: 1, depth: 0, nodes: 0, nps: 0, time: 0, score: { type: "cp", value: 0 }, pv: [] }];
}

async function analyzePosition(engine: Analyzer, fen: string, opts: AnalyzeParams): Promise<PositionAnalysis> {
  const terminal = terminalEvaluation(fen);
  if (terminal) return { bestMove: null, lines: terminal };
  const hit = await getCached(fen, opts);
  if (hit) return { bestMove: hit.bestMove, lines: hit.lines };
  const turn = fen.split(" ")[1] === "b" ? "b" : "w";
  const res = await engine.analyze(fen, turn, opts);
  if (!res.finalLines || res.finalLines.length === 0) return { bestMove: res.bestMove, lines: [] };
  await setCached(fen, opts, res.bestMove, res.finalLines);
  return { bestMove: res.bestMove, lines: res.finalLines };
}

/**
 * Per-position movetime so a full-game analysis fits in a wall-clock budget with parallel engines.
 */
export function budgetMovetime(totalPositions: number, workers: number, budgetMs = 40000): number {
  const w = Math.max(1, workers);
  const perPosition = Math.floor((budgetMs * 0.9 * w) / Math.max(1, totalPositions));
  return Math.max(200, Math.min(8000, perPosition));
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

function bestSanFor(fenBefore: string, uci: string | null | undefined): string | null {
  if (!uci) return null;
  const c = new Chess(fenBefore);
  try {
    const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] as never });
    return mv ? mv.san : null;
  } catch {
    return null;
  }
}

function buildAnalysis(pgn: string, positions: PositionAnalysis[], opts: AnalyzeParams): GameAnalysis {
  const { history, fens } = replayPgn(pgn);
  const total = history.length;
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
      bestSan: bestSanFor(fenBefore, before.bestMove ?? bestLine?.pv[0]),
      pv: bestLine?.pv ?? [],
      alternatives: linesBefore.filter((l) => l.multipv > 1),
    });

    const accuracy = moveAccuracyFromEvals(cpForWinProb(evalBefore, mover), cpForWinProb(evalAfter, mover));

    moves.push({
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
    });
    (mover === "w" ? whiteSummary : blackSummary)[cls.category]++;
    sanHistory.push(m.san);
  }

  // Lichess-style game accuracy from the White-POV win% series (one value per position).
  const winPercents: number[] = positions.map((pos) => {
    const line = pos.lines.find((l) => l.multipv === 1) ?? pos.lines[0];
    const sc: Score = line?.score ?? { type: "cp", value: 0 };
    const cp = sc.type === "cp" ? Math.max(-1000, Math.min(1000, sc.value)) : sc.value > 0 ? 1000 : -1000;
    return winPercentFromCp(cp);
  });
  const firstMoveColor = history[0]?.color ?? "w";
  const { white: whiteAccuracy, black: blackAccuracy } = gameAccuracyFromWinPercents(winPercents, firstMoveColor === "w");
  return {
    moves,
    whiteAccuracy,
    blackAccuracy,
    whiteElo: estimateElo(whiteAccuracy, moves.filter((m) => m.color === "w").length),
    blackElo: estimateElo(blackAccuracy, moves.filter((m) => m.color === "b").length),
    whiteSummary,
    blackSummary,
    params: opts,
    analyzedAt: Date.now(),
  };
}

export async function analyzeGame(
  pgn: string,
  engine: Analyzer,
  opts: AnalyzeParams = { depth: 25, multiPV: 2 },
  hooks?: { onProgress?: (p: AnalyzeProgress) => void; signal?: AbortSignal }
): Promise<GameAnalysis> {
  const { fens } = replayPgn(pgn);
  const total = fens.length - 1;
  const onProgress = hooks?.onProgress;
  const started = Date.now();
  const positions: PositionAnalysis[] = new Array(total + 1);
  let cursor = 0;
  let done = 0;
  const concurrency = Math.max(1, Math.min(engine.size ?? 1, total + 1));

  async function worker() {
    for (;;) {
      const i = cursor++;
      if (i > total) return;
      if (hooks?.signal?.aborted) throw new DOMException("Analyse annulée", "AbortError");
      positions[i] = await analyzePosition(engine, fens[i], opts);
      if (hooks?.signal?.aborted) throw new DOMException("Analyse annulée", "AbortError");
      done++;
      const elapsed = Date.now() - started;
      onProgress?.({
        done,
        total: total + 1,
        fen: fens[i],
        ratio: done / Math.max(1, total + 1),
        etaMs: done > 0 ? Math.round((elapsed / done) * (total + 1 - done)) : null,
      });
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return buildAnalysis(pgn, positions, opts);
}

/** Reconstruct PositionAnalysis entries from a stored analysis so a shallow refine can reuse them. */
export function positionsFromAnalysis(analysis: GameAnalysis, fens: string[]): PositionAnalysis[] {
  const total = analysis.moves.length;
  const out: PositionAnalysis[] = [];
  for (let i = 0; i <= total; i++) {
    if (i === total) {
      const last = analysis.moves[i - 1];
      out.push({
        bestMove: null,
        lines: last ? [{ multipv: 1, depth: last.depth, seldepth: last.seldepth, nodes: last.nodes, nps: last.nps, time: last.timeMs, score: last.evalAfter, pv: [] }] : [],
      });
    } else {
      const m = analysis.moves[i];
      out.push({
        bestMove: m.bestMove,
        lines: [
          { multipv: 1, depth: m.depth, seldepth: m.seldepth, nodes: m.nodes, nps: m.nps, time: m.timeMs, score: m.evalBefore, pv: m.pv },
          ...m.alternatives.map((a) => ({ multipv: a.multipv, depth: m.depth, nodes: 0, nps: 0, time: 0, score: a.score, pv: a.pv })),
        ],
      });
    }
  }
  void fens;
  return out;
}

export { analyzePosition };
