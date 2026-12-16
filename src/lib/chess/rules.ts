import { Chess, type Square, type Move } from "chess.js";

export type PromotionPiece = "q" | "r" | "b" | "n";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export function isValidFen(fen: string): boolean {
  try {
    new Chess(fen);
    return true;
  } catch {
    return false;
  }
}

export function normalizeFen(fen: string): string {
  return new Chess(fen).fen();
}

export function legalMoves(fen: string, from?: Square): Move[] {
  const chess = new Chess(fen);
  return from ? (chess.moves({ square: from, verbose: true }) as Move[]) : (chess.moves({ verbose: true }) as Move[]);
}

export function turnOf(fen: string): "w" | "b" {
  return fen.split(" ")[1] === "b" ? "b" : "w";
}

export function sideToMove(fen: string): "white" | "black" {
  return turnOf(fen) === "w" ? "white" : "black";
}

export interface MoveResult {
  ok: boolean;
  fen?: string;
  san?: string;
  promotion?: boolean;
  error?: string;
}

/** Apply a move given as {from,to,promotion}. Returns new FEN and SAN or error. */
export function applyMove(fen: string, from: Square, to: Square, promotion?: PromotionPiece): MoveResult {
  const chess = new Chess(fen);
  const candidates = chess.moves({ square: from, verbose: true }) as Move[];
  const target = candidates.find((m) => m.to === to);
  if (!target) return { ok: false, error: "Coup illégal" };
  const needsPromotion = target.flags.includes("p") || !target.promotion;
  if (target.flags.includes("p") && !promotion) return { ok: false, promotion: true, error: "Promotion requise" };
  const move = chess.move({ from, to, promotion: promotion ?? (needsPromotion ? undefined : target.promotion) });
  if (!move) return { ok: false, error: "Coup illégal" };
  return { ok: true, fen: chess.fen(), san: move.san };
}

/** Check whether a move from→to is a capture (for highlighting). */
export function isCapture(fen: string, from: Square, to: Square): boolean {
  const candidates = legalMoves(fen, from);
  return candidates.some((m) => m.to === to && (m.flags.includes("c") || m.flags.includes("e")));
}

/** Convert chess.js verbose move to a promotion piece if required, else null. */
export function needsPromotion(fen: string, from: Square, to: Square): boolean {
  return legalMoves(fen, from).some((m) => m.to === to && m.flags.includes("p"));
}

export function gameFromPgn(pgn: string): { chess: Chess; fens: string[]; moves: Move[] } {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const moves = chess.history({ verbose: true }) as Move[];
  const replay = new Chess();
  const fens = [replay.fen()];
  for (const m of moves) {
    replay.move({ from: m.from, to: m.to, promotion: m.promotion });
    fens.push(replay.fen());
  }
  return { chess, fens, moves };
}
