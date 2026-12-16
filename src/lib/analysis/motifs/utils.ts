import { Chess, type PieceSymbol, type Square } from "chess.js";

export const PIECE_VALUES: Record<PieceSymbol, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
export const PIECE_NAMES: Record<string, string> = {
  p: "pion", n: "cavalier", b: "fou", r: "tour", q: "dame", k: "roi",
};
export const FILES = "abcdefgh";

/** Squares attacked by `side` (pseudo-legal, ignoring whose turn it is). */
export function attackedSquares(chess: Chess, side: "w" | "b"): Set<Square> {
  const parts = chess.fen().split(" ");
  parts[1] = side;
  parts[3] = "-";
  const copy = new Chess(parts.join(" "));
  const out = new Set<Square>();
  for (const m of copy.moves({ verbose: true })) {
    out.add(m.to as Square);
    if (m.captured && m.flags.includes("p") === false) {/* noop */}
  }
  // En passant is not relevant here; castling moves include the rook square already via moves list.
  return out;
}

/** Squares attacked by a single piece standing on `from` for `side`. */
export function attacksFrom(chess: Chess, from: Square, side: "w" | "b"): Square[] {
  const parts = chess.fen().split(" ");
  parts[1] = side;
  parts[3] = "-";
  const copy = new Chess(parts.join(" "));
  const piece = copy.get(from);
  if (!piece || piece.color !== side) return [];
  return copy.moves({ square: from, verbose: true }).map((m) => m.to as Square);
}

/** All pieces of `side` with their squares. */
export function piecesOf(chess: Chess, side: "w" | "b"): { sq: Square; type: PieceSymbol }[] {
  const out: { sq: Square; type: PieceSymbol }[] = [];
  for (const row of chess.board()) for (const cell of row) {
    if (cell && cell.color === side) out.push({ sq: cell.square as Square, type: cell.type });
  }
  return out;
}

export function kingOf(chess: Chess, side: "w" | "b"): Square | null {
  const k = piecesOf(chess, side).find((p) => p.type === "k");
  return k?.sq ?? null;
}

export function materialFor(chess: Chess, side: "w" | "b"): number {
  let total = 0;
  for (const p of piecesOf(chess, side)) {
    if (p.type === "k") continue;
    total += PIECE_VALUES[p.type];
  }
  return total;
}

export function isCheckFor(fen: string, side: "w" | "b"): boolean {
  try {
    const c = new Chess(fen);
    if (c.turn() !== side) {
      const parts = c.fen().split(" ");
      parts[1] = side;
      return new Chess(parts.join(" ")).isCheck();
    }
    return c.isCheck();
  } catch {
    return false;
  }
}

export function isMateFor(fen: string, side: "w" | "b"): boolean {
  const c = new Chess(fen);
  if (c.turn() !== side) return false;
  return c.isCheckmate();
}

/** SAN of a UCI move in a given FEN, or null. */
export function uciToSan(fen: string, uci: string): string | null {
  if (!uci || uci.length < 4) return null;
  const c = new Chess(fen);
  try {
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] as never });
    return m ? m.san : null;
  } catch {
    return null;
  }
}

/** Convert a PV (UCI list) to SAN list from a starting FEN. Stops at first illegal move. */
export function pvToSan(fen: string, pv: string[]): string[] {
  const c = new Chess(fen);
  const out: string[] = [];
  for (const uci of pv) {
    try {
      const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] as never });
      if (!m) break;
      out.push(m.san);
    } catch { break; }
  }
  return out;
}
