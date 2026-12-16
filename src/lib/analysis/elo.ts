/**
 * Estimation d'Elo à partir de la précision moyenne d'une partie/joueur.
 * C'est une estimation indicative propre au projet (table interpolée), pas la
 * "Game Rating" propriétaire de Chess.com.
 */
const POINTS: [number, number][] = [
  [0, 100], [20, 200], [30, 300], [40, 450], [50, 650], [55, 760], [60, 900],
  [65, 1050], [70, 1200], [75, 1350], [80, 1550], [85, 1800], [90, 2100],
  [95, 2500], [100, 2900],
];

export function estimateElo(accuracy: number | null): number | null {
  if (accuracy === null || !Number.isFinite(accuracy)) return null;
  const a = Math.max(0, Math.min(100, accuracy));
  if (a <= POINTS[0][0]) return POINTS[0][1];
  for (let i = 1; i < POINTS.length; i++) {
    const [a1, e1] = POINTS[i - 1];
    const [a2, e2] = POINTS[i];
    if (a <= a2) {
      const t = (a - a1) / (a2 - a1);
      const raw = e1 + t * (e2 - e1);
      return Math.round(raw / 10) * 10;
    }
  }
  return POINTS[POINTS.length - 1][1];
}
