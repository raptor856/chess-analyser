import { Chess, type Square } from "chess.js";
import type { MotifContext, MotifHit } from "./types";

const FILES = "abcdefgh";

function kingSquare(chess: Chess, color: "w" | "b"): Square | null {
  for (const row of chess.board()) for (const cell of row) {
    if (cell && cell.type === "k" && cell.color === color) return cell.square as Square;
  }
  return null;
}

export function detectKingSafety(ctx: MotifContext): MotifHit[] {
  const hits: MotifHit[] = [];
  const chess = new Chess(ctx.fenAfter);
  const opp = ctx.mover === "w" ? "b" : "w";
  const king = kingSquare(chess, ctx.mover);
  if (king) {
    const f = FILES.indexOf(king[0]);
    const r = Number(king[1]);
    const dir = ctx.mover === "w" ? 1 : -1;
    // Pawn shield: friendly pawns one/two ranks ahead on same/adjacent files
    let shield = 0;
    for (const df of [-1, 0, 1]) {
      const sq = `${FILES[f + df] ?? ""}${r + dir}` as Square;
      if (f + df >= 0 && f + df < 8 && chess.get(sq)?.type === "p" && chess.get(sq)?.color === ctx.mover) shield++;
    }
    const castled = (ctx.mover === "w" && r === 1 && (f === 6 || f === 2)) || (ctx.mover === "b" && r === 8 && (f === 6 || f === 2));
    if (castled) {
      hits.push({ id: "castled", family: "roi", label: "Sécurité du roi", detail: `Le roi a roqué (${king}).`, squares: [king] });
    }
    if (shield === 0 && r !== 1 && r !== 8) {
      hits.push({ id: "exposedKing", family: "roi", label: "Roi exposé", detail: `Le roi en ${king} n'a plus de pions protecteurs devant lui.`, squares: [king] });
    }
    // Check if king is in danger: opponent has a piece attacking near king
    const c2 = new Chess(ctx.fenAfter);
    if (chess.turn() === opp) {
      const inCheck = c2.isCheck();
      if (inCheck && ctx.mover !== (chess.turn() as "w" | "b")) {
        // handled in tactical
      }
    }
  }
  return hits;
}
