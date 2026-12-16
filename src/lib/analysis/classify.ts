import { THRESHOLDS } from "./thresholds";
import { seeGain, seeMove } from "./see";
import { isBookPosition } from "./book";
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
  // Mate: ±(10000 - ply) keeps ordering and makes any non-mate move a huge loss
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
  if (s.type === "cp") return Math.max(-1500, Math.min(1500, s.value));
  // Mated side -> -1500; side delivering mate -> +1500 (slightly less for longer mates)
  const sign = s.value > 0 ? 1 : -1;
  const drop = Math.min(Math.abs(s.value), 20) * 10;
  return sign * (1500 - drop);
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
  notes: string[];
}

export function classifyMove(input: ClassifyInput): Classification {
  const { fenBefore, mover, linesBefore, playedUci, scoreAfter, legalMoveCount } = input;
  const notes: string[] = [];
  const bestLine = linesBefore.find((l) => l.multipv === 1);
  if (!bestLine) return { category: "good", loss: 0, notes: ["Pas d'analyse disponible"] };

  const bestBefore = cpForMover(bestLine.score, mover);
  const after = cpForMover(scoreAfter, mover);
  // When the played move is better than the engine's first line (deeper/alternate analysis), clamp to 0
  const loss = Math.max(0, bestBefore - after);

  if (legalMoveCount === 1) {
    return { category: "forced", loss, notes: ["Seul coup légal"] };
  }

  if (isBookPosition([...input.sanHistoryBefore, input.playedSan]) && loss <= THRESHOLDS.good) {
    return { category: "book", loss, notes: ["Coup de la théorie"] };
  }

  // Brilliant: real sacrifice (SEE) + low loss + winning/non-losing eval, never only low loss
  if (loss <= THRESHOLDS.brilliantMaxLoss && bestBefore < 9000) {
    const afterFen = fenAfter(fenBefore, input.playedUci);
    if (afterFen) {
      const dest = input.playedUci.slice(2, 4) as Parameters<typeof seeGain>[1];
      const opp = mover === "w" ? "b" : "w";
      const sacrifice = seeGain(afterFen, dest, opp);
      if (sacrifice >= THRESHOLDS.brilliantMinSacrifice && after >= THRESHOLDS.brilliantMinEval) {
        notes.push(`Sacrifice réel de ${sacrifice} cp`);
        return { category: "brilliant", loss, notes };
      }
    }
  }

  // Unique: played the best move, only one move keeps the evaluation (gap >= uniqueGap)
  if (loss <= THRESHOLDS.best && linesBefore.length >= 2) {
    const second = linesBefore.find((l) => l.multipv === 2);
    if (second) {
      const secondCp = cpForMover(second.score, mover);
      const gap = bestBefore - secondCp;
      if (gap >= THRESHOLDS.uniqueGap && bestBefore >= -THRESHOLDS.uniqueMaxLoss) {
        notes.push(`Écart de ${gap} cp avec le 2e meilleur coup`);
        return { category: "unique", loss, notes };
      }
    }
  }

  if (bestLine.pv[0] === playedUci || loss <= THRESHOLDS.best) {
    return { category: "best", loss, notes: ["Meilleur coup du moteur"] };
  }
  if (loss <= THRESHOLDS.excellent) return { category: "excellent", loss, notes };
  if (loss <= THRESHOLDS.veryGood) return { category: "veryGood", loss, notes };
  if (loss <= THRESHOLDS.good) return { category: "good", loss, notes };
  if (loss <= THRESHOLDS.inaccuracy) return { category: "inaccuracy", loss, notes };
  if (loss <= THRESHOLDS.mistake) return { category: "mistake", loss, notes };
  return { category: "blunder", loss, notes };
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
