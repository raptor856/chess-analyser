import { THRESHOLDS } from "./thresholds";

/**
 * Accuracy formula (documented in docs/classification.md):
 * per-move accuracy = 100 * exp(-loss / accuracyK), loss in centipawns.
 * Player accuracy = arithmetic mean of their moves' accuracies.
 */
export function moveAccuracy(loss: number): number {
  return 100 * Math.exp(-Math.max(0, loss) / THRESHOLDS.accuracyK);
}

export function playerAccuracy(losses: number[]): number | null {
  if (losses.length === 0) return null;
  return losses.reduce((sum, l) => sum + moveAccuracy(l), 0) / losses.length;
}
