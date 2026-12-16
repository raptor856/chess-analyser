import type { Square } from "chess.js";

export type NotationLang = "fr" | "intl";

const FR_PIECES: Record<string, string> = { K: "R", Q: "D", R: "T", B: "F", N: "C" };
const PIECE_NAMES: Record<string, string> = { K: "Roi", Q: "Dame", R: "Tour", B: "Fou", N: "Cavalier", P: "Pion" };

export function pieceLetter(piece: string, lang: NotationLang): string {
  const upper = piece.toUpperCase();
  if (lang === "fr") return FR_PIECES[upper] ?? upper;
  return upper;
}

/** Translate a SAN string (Internal SAN uses K/Q/R/B/N) to French notation if requested. */
export function formatSan(san: string, lang: NotationLang): string {
  if (lang === "intl" || !san) return san;
  return san.replace(/^[KQRBN]/, (c) => FR_PIECES[c] ?? c);
}

export function pieceName(piece: string, lang: NotationLang): string {
  const upper = piece.toUpperCase();
  return PIECE_NAMES[upper] ?? piece;
}

export function squareName(sq: Square | string): string {
  return String(sq);
}
