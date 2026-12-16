import { Chess, type Square } from "chess.js";

export const PIECE_VALUES: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

function attackersOf(chess: Chess, sq: Square, by: "w" | "b"): Square[] {
  const out: Square[] = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== by) continue;
      const moves = chess.moves({ square: cell.square as Square, verbose: true });
      if (moves.some((m) => m.to === sq)) out.push(cell.square as Square);
    }
  }
  return out;
}

/** Material gain (cp) for `side` if it captures on `sq` in `fen`, assuming both recapture optimally. */
export function seeGain(fen: string, sq: Square, side: "w" | "b"): number {
  const chess = new Chess(fen);
  const victim = chess.get(sq);
  if (!victim) return 0;
  const attackers = attackersOf(chess, sq, side);
  if (attackers.length === 0) return 0;
  let best = 0;
  for (const from of attackers) {
    const next = new Chess(fen);
    try {
      next.move({ from, to: sq, promotion: "q" });
    } catch {
      continue;
    }
    const oppGain = seeGain(next.fen(), sq, side === "w" ? "b" : "w");
    const score = PIECE_VALUES[victim.type] - oppGain;
    if (score > best) best = score;
  }
  return best;
}

/** SEE of a move: material gain for the mover if the exchange happens on destination square. */
export function seeMove(fen: string, from: Square, to: Square): number {
  const chess = new Chess(fen);
  const side = chess.turn();
  const target = chess.get(to);
  if (!target) return 0;
  return seeGain(fen, to, side);
}

/** Material balance in centipawns from White's point of view. */
export function materialBalance(chess: Chess): number {
  let total = 0;
  for (const row of chess.board()) for (const cell of row) {
    if (!cell) continue;
    total += cell.color === "w" ? PIECE_VALUES[cell.type] : -PIECE_VALUES[cell.type];
  }
  return total;
}
