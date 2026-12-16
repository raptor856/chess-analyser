/**
 * Estimation d'Elo à partir de la précision moyenne (modèle Lichess, moyenne harmonique
 * qui pénalise fortement les gaffes). Table interpolée indicative propre au projet :
 * un joueur ~600 Elo tourne typiquement autour de 55-70 % de précision, un ~1500 vers 80 %,
 * un ~2200 vers 90 %. Ce n'est pas la "Game Rating" propriétaire de Chess.com.
 */
const POINTS: [number, number][] = [
  [0, 100], [20, 150], [30, 250], [40, 400], [50, 550], [60, 750], [65, 900],
  [70, 1100], [75, 1300], [80, 1500], [85, 1750], [90, 2000], [95, 2300], [100, 2700],
];

/** Shrink toward 1000 when too few moves were analysed (small samples are unreliable). */
export function estimateElo(accuracy: number | null, moveCount = 40): number | null {
  if (accuracy === null || !Number.isFinite(accuracy)) return null;
  const raw = rawElo(accuracy);
  if (moveCount >= 20) return raw;
  const w = Math.max(0, moveCount) / 20;
  return Math.round((1000 + (raw - 1000) * w) / 10) * 10;
}

function rawElo(accuracy: number): number {
  const a = Math.max(0, Math.min(100, accuracy));
  if (a <= POINTS[0][0]) return POINTS[0][1];
  for (let i = 1; i < POINTS.length; i++) {
    const [a1, e1] = POINTS[i - 1];
    const [a2, e2] = POINTS[i];
    if (a <= a2) {
      const t = (a - a1) / (a2 - a1);
      return Math.round((e1 + t * (e2 - e1)) / 10) * 10;
    }
  }
  return POINTS[POINTS.length - 1][1];
}
