import { Chess, type Square } from "chess.js";
import type { MotifContext, MotifHit } from "./types";
import { PIECE_VALUES } from "../see";

function isDevelopment(san: string, mover: "w" | "b", to: Square): boolean {
  if (!/^[NBRQ]/.test(san)) return false;
  const backRank = mover === "w" ? "1" : "8";
  return true; // piece move counted as development if not on back rank after
}

export function detectActivity(ctx: MotifContext): MotifHit[] {
  const hits: MotifHit[] = [];
  const chess = new Chess(ctx.fenAfter);
  const mover = ctx.mover;

  // Development: knight/bishop moved off back rank
  if (/^[NB]/.test(ctx.san)) {
    const backRank = mover === "w" ? "1" : "8";
    if (ctx.to[1] !== backRank && ctx.from[1] === backRank) {
      hits.push({ id: "development", family: "activite", label: "Développement", detail: `${ctx.san} développe une pièce vers ${ctx.to}.`, squares: [ctx.to] });
    }
  }

  // Central control: pawn to d4/d5/e4/e5/c4/c5 or piece moving to a central square
  const central = new Set(["c4", "d4", "e4", "f4", "c5", "d5", "e5", "f5", "d3", "e3", "d6", "e6"]);
  if (central.has(ctx.to)) {
    hits.push({ id: "centerControl", family: "activite", label: "Contrôle du centre", detail: `${ctx.san} occupe ou contrôle une case centrale (${ctx.to}).`, squares: [ctx.to] });
  }

  // Castling
  if (ctx.san === "O-O" || ctx.san === "O-O-O") {
    hits.push({ id: "castling", family: "activite", label: "Roque", detail: `${ctx.san} met le roi à l'abri et active la tour.` });
  }

  // Material advantage after move
  let bal = 0;
  for (const row of chess.board()) for (const cell of row) {
    if (cell && cell.type !== "k") bal += cell.color === mover ? PIECE_VALUES[cell.type] : -PIECE_VALUES[cell.type];
  }
  if (bal >= 300) {
    hits.push({ id: "materialAdvantage", family: "activite", label: "Avantage matériel", detail: `Avantage matériel d'environ ${(bal / 100).toFixed(1)} pion(s) pour ${mover === "w" ? "les Blancs" : "les Noirs"}.` });
  }
  return hits;
}
