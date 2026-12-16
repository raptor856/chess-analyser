import { detectOpening } from "@/lib/stats/openings";

/**
 * Vrai si la séquence de coups (SAN) est encore dans l'arbre d'ouvertures ECO
 * (données lichess-org/chess-openings, CC0) et qu'au moins un coup a été joué.
 */
export function isBookPosition(sanMoves: string[]): boolean {
  if (sanMoves.length === 0) return false;
  const det = detectOpening(sanMoves);
  return det.matchedPlies === sanMoves.length && det.matchedPlies > 0;
}

export function bookEntry(sanMoves: string[]) {
  return detectOpening(sanMoves);
}
