import { THRESHOLDS } from "./thresholds";

/**
 * Win-percentage and accuracy model, aligned with Lichess' open-source analysis
 * (lila AccuracyPercent.scala / scalachess eval.scala):
 * - win% = 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1), cp clamped to [-1000, 1000],
 *   mates mapped to ±1000.
 * - per-move accuracy = 100 if the move improved (or kept) the player's win%;
 *   otherwise clamp(103.1668100711649 * exp(-0.04354415386753951 * drop) - 3.166924740191411 + 1, 0, 100).
 * - game accuracy = average of volatility-weighted mean and harmonic mean of per-move accuracies.
 *
 * This reproduces the public Lichess formula; it is NOT Chess.com's proprietary accuracy.
 */
export function winPercentFromCp(cp: number): number {
  const c = Math.max(-1000, Math.min(1000, cp));
  const wc = 2 / (1 + Math.exp(-0.00368208 * c)) - 1;
  return 50 + 50 * Math.max(-1, Math.min(1, wc));
}

export function accuracyFromWinDrop(drop: number): number {
  const d = Math.max(0, drop);
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * d) - 3.166924740191411 + 1;
  return Math.max(0, Math.min(100, raw));
}

/** Accuracy of one move given mover-POV win% before (best eval) and after (played eval). */
export function moveAccuracyFromWin(beforeWin: number, afterWin: number): number {
  if (afterWin >= beforeWin) return 100;
  return accuracyFromWinDrop(beforeWin - afterWin);
}

/** Accuracy from mover-POV centipawn evaluations. */
export function moveAccuracyFromEvals(bestBeforeCp: number, afterCp: number): number {
  return moveAccuracyFromWin(winPercentFromCp(bestBeforeCp), winPercentFromCp(afterCp));
}

/** Kept for compatibility: accuracy from a centipawn loss alone. */
export function moveAccuracy(loss: number): number {
  return accuracyFromWinDrop(winPercentFromCp(loss) - 50);
}

/** Simple arithmetic mean (used by legacy tests / simple displays). */
export function playerAccuracy(losses: number[]): number | null {
  if (losses.length === 0) return null;
  return losses.reduce((sum, l) => sum + moveAccuracy(l), 0) / losses.length;
}

function stdDev(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

/**
 * Lichess-style game accuracy.
 * @param winPercents White-POV win% for every position, length = moves + 1
 * @param startWhite true if White made the first move (standard games)
 */
export function gameAccuracyFromWinPercents(winPercents: number[], startWhite = true): { white: number | null; black: number | null } {
  const n = winPercents.length;
  if (n < 2) return { white: null, black: null };
  const moves = n - 1;
  const windowSize = Math.max(2, Math.min(8, Math.max(2, Math.floor((n - 1) / 10))));

  const perMove: { color: "w" | "b"; accuracy: number; weight: number }[] = [];
  for (let i = 0; i < moves; i++) {
    const color: "w" | "b" = ((i % 2 === 0) === startWhite) ? "w" : "b";
    // White POV -> mover POV
    const before = color === "w" ? winPercents[i] : 100 - winPercents[i];
    const after = color === "w" ? winPercents[i + 1] : 100 - winPercents[i + 1];
    const acc = moveAccuracyFromWin(before, after);
    // Volatility weight: std dev of white-POV win% in a window around the position, clamped [0.5, 12]
    const from = Math.max(0, i - windowSize + 1);
    const to = Math.min(n, i + 1 + windowSize);
    const slice = winPercents.slice(from, to);
    const weight = Math.max(0.5, Math.min(12, stdDev(slice)));
    perMove.push({ color, accuracy: acc, weight });
  }

  function aggregate(color: "w" | "b"): number | null {
    const arr = perMove.filter((m) => m.color === color);
    if (arr.length === 0) return null;
    const wSum = arr.reduce((s, m) => s + m.weight, 0);
    const weightedMean = wSum > 0 ? arr.reduce((s, m) => s + m.accuracy * m.weight, 0) / wSum : arr.reduce((s, m) => s + m.accuracy, 0) / arr.length;
    const harmonic = arr.length / arr.reduce((s, m) => s + 1 / Math.max(0.01, m.accuracy), 0);
    return Math.max(0, Math.min(100, (weightedMean + harmonic) / 2));
  }

  return { white: aggregate("w"), black: aggregate("b") };
}

export type AccuracyMoveInput = { color: "w" | "b"; loss: number; evalBeforeCp: number; evalAfterCp: number };

void THRESHOLDS;
