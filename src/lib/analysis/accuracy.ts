import { THRESHOLDS } from "./thresholds";

/**
 * Accuracy metric (own formula, documented in docs/classification.md):
 * 1. Convert a centipawn evaluation (mover POV) to a win probability:
 *    winP(cp) = 1 / (1 + exp(-0.00368208 * cp))  (logistic, as used by open-source analyzers)
 * 2. Per-move accuracy = 100 * exp(-expectedPointsLoss / k), k = 1
 *    Where expectedPointsLoss on a position with win probability p:
 *      - if p >= 0.5: loss = 2 * (p - p_after) weighted in [0,1]
 * We compute accuracy from the centipawn loss instead using the standard Lichess formula:
 *    accuracy = 103.1668100711649 * exp(-0.043544153754487161 * winPctDrop) - 3.166924740191411
 * where winPctDrop = 100 * (winP(0 before... ) - winP(after)), clamped >= 0.
 *
 * This is our own metric, close in spirit to published open-source formulas; it does NOT
 * claim to reproduce Chess.com's proprietary accuracy.
 */
export function winPercentFromCp(cp: number): number {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export function accuracyFromWinDrop(drop: number): number {
  const d = Math.max(0, drop);
  const raw = 103.1668100711649 * Math.exp(-0.043544153754487161 * d) - 3.166924740191411;
  return Math.max(0, Math.min(100, raw));
}

/** Accuracy of a single move from mover-POV best evaluation before and after the played move (centipawns). */
export function moveAccuracyFromEvals(bestBeforeCp: number, afterCp: number): number {
  const drop = Math.max(0, winPercentFromCp(bestBeforeCp) - winPercentFromCp(afterCp));
  return accuracyFromWinDrop(drop);
}

/** Kept for compatibility: accuracy from a centipawn loss alone. */
export function moveAccuracy(loss: number): number {
  return accuracyFromWinDrop(winPercentFromCp(loss) - 50);
}

export function playerAccuracy(losses: number[]): number | null {
  if (losses.length === 0) return null;
  return losses.reduce((sum, l) => sum + moveAccuracy(l), 0) / losses.length;
}

export type AccuracyMoveInput = { color: "w" | "b"; loss: number; evalBeforeCp: number; evalAfterCp: number };
