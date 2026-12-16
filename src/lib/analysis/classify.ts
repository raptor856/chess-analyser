import { THRESHOLDS } from "./thresholds";
import { seeGain, seeMove } from "./see";
import { isBookPosition } from "./book";
import { winPercentFromCp } from "./accuracy";
import { Chess } from "chess.js";
import type { Score } from "@/lib/engine/uci";

export type MoveCategory =
  | "best" | "excellent" | "veryGood" | "good" | "book"
  | "inaccuracy" | "mistake" | "blunder"
  | "unique" | "brilliant" | "forced";

export const CATEGORY_LABELS: Record<MoveCategory, string> = {
  best: "Meilleur coup",
  excellent: "Excellent coup",
  veryGood: "Très bon coup",
  good: "Bon coup",
  book: "Théorie",
  inaccuracy: "Imprécision",
  mistake: "Erreur",
  blunder: "Grosse erreur",
  unique: "Coup unique",
  brilliant: "Coup brillant",
  forced: "Coup forcé",
};

/** Convert a White-POV score to a centipawn number for loss computations. */
export function scoreToCpForLoss(score: Score): number {
  if (score.type === "cp") return score.value;
  const sign = score.value > 0 ? 1 : -1;
  return sign * (10000 - Math.min(Math.abs(score.value), 50));
}

/** Convert White-POV score to the point of view of `mover` ("w" or "b"). */
export function scoreForMover(score: Score, mover: "w" | "b"): Score {
  return mover === "w" ? score : { type: score.type, value: -score.value };
}

export function cpForMover(score: Score, mover: "w" | "b"): number {
  return scoreToCpForLoss(scoreForMover(score, mover));
}

/** Clamp a White-POV score to a reasonable centipawn range for win-probability math. */
export function cpForWinProb(score: Score, mover: "w" | "b"): number {
  const s = scoreForMover(score, mover);
  if (s.type === "cp") return Math.max(-1000, Math.min(1000, s.value));
  const sign = s.value > 0 ? 1 : -1;
  const drop = Math.min(Math.abs(s.value), 20) * 10;
  return sign * (1000 - drop);
}

export interface ClassifyInput {
  fenBefore: string;
  sanHistoryBefore: string[];
  playedUci: string;
  playedSan: string;
  mover: "w" | "b";
  linesBefore: { multipv: number; score: Score; pv: string[] }[];
  scoreAfter: Score;
  legalMoveCount: number;
  evalBefore?: Score;
}

export interface Classification {
  category: MoveCategory;
  /** Evaluation loss in centipawns from mover's POV, >= 0 */
  loss: number;
  /** Expected-points (win probability) loss in percentage points, >= 0 */
  winDrop: number;
  notes: string[];
}

export function classifyMove(input: ClassifyInput): Classification {
  const { fenBefore, mover, linesBefore, playedUci, scoreAfter, legalMoveCount } = input;
  const notes: string[] = [];
  const bestLine = linesBefore.find((l) => l.multipv === 1);
  if (!bestLine) return { category: "good", loss: 0, winDrop: 0, notes: ["Pas d'analyse disponible"] };

  const bestBefore = cpForMover(bestLine.score, mover);
  const after = cpForMover(scoreAfter, mover);
  const loss = Math.max(0, bestBefore - after);

  // Win-probability drop (percentage points, 0..100), like modern game-analysis UIs
  const bestBeforeWin = winPercentFromCp(cpForWinProb(bestLine.score, mover));
  const afterWin = winPercentFromCp(cpForWinProb(scoreAfter, mover));
  const winDrop = Math.max(0, bestBeforeWin - afterWin);

  if (legalMoveCount === 1) {
    return { category: "forced", loss, winDrop, notes: ["Seul coup légal"] };
  }

  if (isBookPosition([...input.sanHistoryBefore, input.playedSan]) && winDrop <= THRESHOLDS.goodWinDrop) {
    return { category: "book", loss, winDrop, notes: ["Coup de la théorie"] };
  }

  // Brilliant: real sacrifice (SEE) + minimal win-probability loss + winning/non-losing eval
  if (winDrop <= THRESHOLDS.brilliantMaxWinDrop && bestBefore < 9000) {
    const afterFen = fenAfter(fenBefore, input.playedUci);
    if (afterFen) {
      const dest = input.playedUci.slice(2, 4) as Parameters<typeof seeGain>[1];
      const opp = mover === "w" ? "b" : "w";
      const sacrifice = seeGain(afterFen, dest, opp);
      if (sacrifice >= THRESHOLDS.brilliantMinSacrifice && after >= THRESHOLDS.brilliantMinEval) {
        notes.push(`Sacrifice réel de ${sacrifice} cp`);
        return { category: "brilliant", loss, winDrop, notes };
      }
    }
  }

  // Great / unique: played the best move, only one move keeps the evaluation (gap >= uniqueGap)
  if (winDrop <= THRESHOLDS.bestWinDrop && linesBefore.length >= 2) {
    const second = linesBefore.find((l) => l.multipv === 2);
    if (second) {
      const secondCp = cpForMover(second.score, mover);
      const gap = bestBefore - secondCp;
      if (gap >= THRESHOLDS.uniqueGap && bestBefore >= THRESHOLDS.uniqueMinEval) {
        notes.push(`Écart de ${gap} cp avec le 2e meilleur coup`);
        return { category: "unique", loss, winDrop, notes };
      }
    }
  }

  if (bestLine.pv[0] === playedUci || winDrop <= THRESHOLDS.bestWinDrop) {
    return { category: "best", loss, winDrop, notes: ["Meilleur coup du moteur"] };
  }
  if (winDrop <= THRESHOLDS.excellentWinDrop) return { category: "excellent", loss, winDrop, notes };
  if (winDrop <= THRESHOLDS.veryGoodWinDrop) return { category: "veryGood", loss, winDrop, notes };
  if (winDrop <= THRESHOLDS.goodWinDrop) return { category: "good", loss, winDrop, notes };
  // Lichess Advice.scala: delta of winning chances (0..1), with mate handling
  const lichessDelta = winDrop / 100;
  const mateJudgment = mateAdvice(bestLine.score, scoreAfter, mover, bestBefore, after);
  if (mateJudgment) return { category: mateJudgment, loss, winDrop, notes };
  if (lichessDelta >= THRESHOLDS.blunderWinChance) return { category: "blunder", loss, winDrop, notes };
  if (lichessDelta >= THRESHOLDS.mistakeWinChance) return { category: "mistake", loss, winDrop, notes };
  if (lichessDelta >= THRESHOLDS.inaccuracyWinChance) return { category: "inaccuracy", loss, winDrop, notes };
  return { category: "good", loss, winDrop, notes };
}

/** Lichess MateAdvice.scala logic: mate lost / mate created classifications. */
function mateAdvice(prevScore: Score, nextScore: Score, mover: "w" | "b", prevPovCp: number, nextPovCp: number): MoveCategory | null {
  const prev = scoreForMover(prevScore, mover);
  const next = scoreForMover(nextScore, mover);
  if (prev.type === "cp" && ((next.type === "mate" && next.value < 0) || (next.type === "cp" && nextPovCp <= -1500))) {
    if (prevPovCp < -999) return "inaccuracy";
    if (prevPovCp < -700) return "mistake";
    return "blunder";
  }
  if (prev.type === "mate" && prev.value > 0) {
    const lostToCp = next.type === "cp";
    const lostToMate = next.type === "mate" && next.value < 0;
    if (lostToCp || lostToMate) {
      if (nextPovCp > 999) return "inaccuracy";
      if (nextPovCp > 700) return "mistake";
      return "blunder";
    }
  }
  void prevScore; void nextScore;
  return null;
}

/** Compute the FEN after a UCI move from fenBefore (returns null if illegal). */
export function fenAfter(fenBefore: string, uci: string): string | null {
  const c = new Chess(fenBefore);
  try {
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] as never });
    return m ? c.fen() : null;
  } catch {
    return null;
  }
}

export { seeMove };
