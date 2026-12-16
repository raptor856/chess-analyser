import { Chess, type Square } from "chess.js";
import type { MotifContext, MotifHit } from "./types";
import { PIECE_VALUES, attackedSquares, attacksFrom, piecesOf } from "./utils";

const CENTRAL = new Set(["c4", "d4", "e4", "f4", "c5", "d5", "e5", "f5", "d3", "e3", "d6", "e6"]);

export function detectActivity(ctx: MotifContext): MotifHit[] {
  const hits: MotifHit[] = [];
  const chess = new Chess(ctx.fenAfter);
  const before = new Chess(ctx.fenBefore);
  const mover = ctx.mover;
  const opp = mover === "w" ? "b" : mover;

  // Development: knight/bishop/rook/queen leaving the back rank (or any minor piece move)
  const backRank = mover === "w" ? "1" : "8";
  if (/^[NBRQ]/.test(ctx.san) && ctx.to[1] !== backRank) {
    if (/^[NB]/.test(ctx.san)) {
      hits.push({ id: "development", family: "activite", label: "Développement", detail: `${ctx.san} développe une pièce vers ${ctx.to}.`, squares: [ctx.to] });
    } else {
      hits.push({ id: "pieceActivity", family: "activite", label: "Activité des pièces", detail: `${ctx.san} active la pièce vers ${ctx.to}.`, squares: [ctx.to] });
    }
  }

  // Center control: move to central square, or pawn to central square
  if (CENTRAL.has(ctx.to)) {
    hits.push({ id: "centerControl", family: "activite", label: "Contrôle du centre", detail: `${ctx.san} occupe la case centrale ${ctx.to}.`, squares: [ctx.to] });
  }
  if (ctx.san === "O-O" || ctx.san === "O-O-O") {
    hits.push({ id: "castling", family: "activite", label: "Roque", detail: `${ctx.san} met le roi en sécurité et active la tour.` });
  }

  // Material balance after move
  let bal = 0;
  for (const p of piecesOf(chess, "w")) if (p.type !== "k") bal += PIECE_VALUES[p.type];
  for (const p of piecesOf(chess, "b")) if (p.type !== "k") bal -= PIECE_VALUES[p.type];
  const myBal = mover === "w" ? bal : -bal;
  if (myBal >= 300) {
    hits.push({ id: "materialAdvantage", family: "activite", label: "Avantage matériel", detail: `Avantage matériel d'environ ${(myBal / 100).toFixed(1)} pion(s) pour ${mover === "w" ? "les Blancs" : "les Noirs"}.` });
  }

  // Initiative: we attack more enemy pieces than the opponent attacks ours, and opponent is to move but has fewer active threats
  const myAttacks = new Set<Square>();
  for (const p of piecesOf(chess, mover)) {
    if (p.type === "p" || p.type === "k") continue;
    for (const sq of attacksFrom(chess, p.sq, mover)) {
      const t = chess.get(sq);
      if (t && t.color === opp) myAttacks.add(sq);
    }
  }
  const oppAttacks = new Set<Square>();
  for (const p of piecesOf(chess, opp)) {
    if (p.type === "p" || p.type === "k") continue;
    for (const sq of attacksFrom(chess, p.sq, opp)) {
      const t = chess.get(sq);
      if (t && t.color === mover) oppAttacks.add(sq);
    }
  }
  if (myAttacks.size >= 2 && myAttacks.size >= oppAttacks.size) {
    hits.push({ id: "initiative", family: "activite", label: "Initiative", detail: `${myAttacks.size} pièces adverses sont attaquées contre ${oppAttacks.size} des nôtres.`, squares: [...myAttacks].slice(0, 5) as Square[] });
  }

  // Positional advantage: eval-based (White POV)
  if (ctx.evalAfter && ctx.evalAfter.type === "cp") {
    const forMover = mover === "w" ? ctx.evalAfter.value : -ctx.evalAfter.value;
    if (forMover >= 80 && myBal < 300) {
      hits.push({ id: "positionalAdvantage", family: "activite", label: "Avantage positionnel", detail: `Évaluation favorable (+${(forMover / 100).toFixed(2)}) sans avantage matériel net : avantage positionnel.` });
    }
  }

  // Bad trade: the move lost material compared to before (material for mover decreased while opponent's did not)
  const matBefore = materialForMover(before, mover);
  const matAfter = materialForMover(chess, mover);
  const oppBefore = materialForMover(before, opp);
  const oppAfter = materialForMover(chess, opp);
  if (matAfter - oppAfter < matBefore - oppBefore && matBefore >= 0) {
    hits.push({ id: "badTrade", family: "activite", label: "Mauvais échange", detail: `Le coup ${ctx.san} dégrade le bilan matériel de ${(matBefore - oppBefore - (matAfter - oppAfter)) / 100} pion(s).` });
  }

  // Bad coordination / passive pieces: mover has >= 2 non-pawn pieces with few attacked/controlled squares in enemy camp
  const passive = piecesOf(chess, mover).filter((p) => {
    if (p.type === "k" || p.type === "p") return false;
    const squares = attacksFrom(chess, p.sq, mover).filter((sq) => {
      const rank = Number(sq[1]);
      return mover === "w" ? rank >= 5 : rank <= 4;
    });
    const central = attacksFrom(chess, p.sq, mover).filter((sq) => CENTRAL.has(sq));
    return squares.length === 0 && central.length === 0;
  });
  if (passive.length >= 3) {
    hits.push({ id: "passivePieces", family: "activite", label: "Pièces passives", detail: `${passive.length} pièces ont peu de portée active (${passive.slice(0, 4).map((p) => p.sq).join(", ")}).`, squares: passive.slice(0, 4).map((p) => p.sq) });
    hits.push({ id: "badCoordination", family: "activite", label: "Mauvaise coordination", detail: `${passive.length} pièces peu coordonnées entre elles.`, squares: passive.slice(0, 4).map((p) => p.sq) });
  }

  // Opposition in endgame: both sides have only kings + pawns and kings distance is odd with white to move
  const nonKingMaterial = piecesOf(chess, "w").concat(piecesOf(chess, "b") as never).filter((p) => p.type !== "k" && p.type !== "p").length;
  if (nonKingMaterial === 0) {
    const wk = kingSquare(chess, "w"), bk = kingSquare(chess, "b");
    if (wk && bk) {
      const d = Math.max(Math.abs(Number(wk[1]) - Number(bk[1])), Math.abs(wk.charCodeAt(0) - bk.charCodeAt(0)));
      if (d % 2 === 1) {
        hits.push({ id: "opposition", family: "activite", label: "Opposition en finale", detail: `Finale de pions/rois : distance des rois = ${d} (opposition possible).`, squares: [wk, bk] });
      }
    }
  }

  void attackedSquares;
  return hits;
}

function materialForMover(chess: Chess, side: "w" | "b"): number {
  let total = 0;
  for (const p of piecesOf(chess, side)) if (p.type !== "k") total += PIECE_VALUES[p.type];
  return total;
}

function kingSquare(chess: Chess, side: "w" | "b"): Square | null {
  for (const p of piecesOf(chess, side)) if (p.type === "k") return p.sq;
  return null;
}
