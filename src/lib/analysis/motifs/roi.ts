import { Chess, type Square } from "chess.js";
import type { MotifContext, MotifHit } from "./types";
import { FILES, attacksFrom, isCheckFor, kingOf, piecesOf, pvToSan } from "./utils";

export function detectKingSafety(ctx: MotifContext): MotifHit[] {
  const hits: MotifHit[] = [];
  const chess = new Chess(ctx.fenAfter);
  const mover = ctx.mover;
  const opp = mover === "w" ? "b" : mover;
  const king = kingOf(chess, mover);
  const oppKing = kingOf(chess, opp);

  if (king) {
    const f = FILES.indexOf(king[0]);
    const r = Number(king[1]);
    const dir = mover === "w" ? 1 : -1;
    let shield = 0;
    const shieldSquares: Square[] = [];
    for (const df of [-1, 0, 1]) {
      const ff = f + df;
      const rr = r + dir;
      if (ff < 0 || ff > 7 || rr < 1 || rr > 8) continue;
      const sq = `${FILES[ff]}${rr}` as Square;
      const p = chess.get(sq);
      if (p?.type === "p" && p.color === mover) { shield++; shieldSquares.push(sq); }
    }
    const castled = (mover === "w" && r === 1 && (f === 6 || f === 2)) || (mover === "b" && r === 8 && (f === 6 || f === 2));
    if (castled) {
      hits.push({ id: "castled", family: "roi", label: "Sécurité du roi", detail: `Le roi a roqué (${king}) et se trouve à l'abri.`, squares: [king] });
    } else if (shield === 0 && r !== 1 && r !== 8) {
      hits.push({ id: "exposedKing", family: "roi", label: "Roi exposé", detail: `Le roi en ${king} n'a aucun pion protecteur devant lui.`, squares: [king] });
    }
    // king attacked by enemy pieces (not necessarily check)
    const attackedBy = piecesOf(chess, opp).filter((p) => p.type !== "k" && p.type !== "p" && attacksFrom(chess, p.sq, opp).includes(king));
    if (attackedBy.length >= 2) {
      hits.push({ id: "kingUnderAttack", family: "roi", label: "Roi exposé", detail: `${attackedBy.length} pièces adverses attaquent les abords du roi en ${king}.`, squares: [king, ...attackedBy.map((p) => p.sq)] });
    }
    if (isCheckFor(ctx.fenAfter, mover)) {
      hits.push({ id: "inCheck", family: "roi", label: "Roi exposé", detail: `Le roi en ${king} est en échec.`, squares: [king] });
    }
  }

  // Opponent king safety after our move (checkmate threats via PV)
  if (oppKing && ctx.pvAfter && ctx.pvAfter.length > 0) {
    const pvSan = pvToSan(ctx.fenAfter, ctx.pvAfter);
    if (pvSan.length > 0 && (pvSan[0].includes("+") || pvSan[0].includes("#")) && pvSan.length <= 5) {
      hits.push({ id: "kingHunt", family: "roi", label: "Menace de mat", detail: `La ligne du moteur commence par un échec ${pvSan[0]} (${pvSan.join(" ")}).`, squares: [oppKing] });
    }
  }
  return hits;
}
