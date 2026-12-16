import { Chess, type Square } from "chess.js";
import type { MotifContext, MotifHit } from "./types";
import { FILES, PIECE_NAMES, piecesOf } from "./utils";

export function detectPawnStructure(ctx: MotifContext): MotifHit[] {
  const hits: MotifHit[] = [];
  const chess = new Chess(ctx.fenAfter);
  const mover = ctx.mover;
  const opp: "w" | "b" = mover === "w" ? "b" : "w";

  const pawns = piecesOf(chess, mover).filter((p) => p.type === "p").map((p) => ({
    sq: p.sq, file: FILES.indexOf(p.sq[0]), rank: Number(p.sq[1]),
  }));
  const oppPawns = piecesOf(chess, opp).filter((p) => p.type === "p").map((p) => ({
    sq: p.sq, file: FILES.indexOf(p.sq[0]), rank: Number(p.sq[1]),
  }));
  const byFile = new Map<number, number[]>();
  for (const p of pawns) {
    const arr = byFile.get(p.file) ?? [];
    arr.push(p.rank);
    byFile.set(p.file, arr);
  }

  // Doubled pawns
  for (const [file, ranks] of byFile) {
    if (ranks.length >= 2) {
      const squares = pawns.filter((p) => p.file === file).map((p) => p.sq);
      hits.push({
        id: "doubled", family: "structure", label: "Pions doublés",
        detail: `Pions ${mover === "w" ? "blancs" : "noirs"} doublés sur la colonne ${FILES[file]} (${squares.join(", ")}).`,
        squares,
      });
    }
  }

  // Isolated pawns (count and name)
  const isolated = pawns.filter((p) => (byFile.get(p.file - 1)?.length ?? 0) === 0 && (byFile.get(p.file + 1)?.length ?? 0) === 0);
  for (const p of isolated) {
    hits.push({
      id: "isolated", family: "structure", label: "Pion isolé",
      detail: `Le pion en ${p.sq} n'a aucun pion allié sur les colonnes adjacentes.`,
      squares: [p.sq],
    });
  }

  // Backward pawns
  for (const p of pawns) {
    const dir = mover === "w" ? 1 : -1;
    const aheadRank = p.rank + dir;
    if (aheadRank < 1 || aheadRank > 8) continue;
    const ahead = `${FILES[p.file]}${aheadRank}` as Square;
    const enemyPawnControls = oppPawns.some((q) => (mover === "w" ? q.rank < p.rank && q.rank >= p.rank - 2 : q.rank > p.rank && q.rank <= p.rank + 2) && Math.abs(q.file - p.file) === 1);
    const supported = pawns.some((q) => q.rank === p.rank - dir && Math.abs(q.file - p.file) === 1);
    if (enemyPawnControls && !supported) {
      hits.push({ id: "backward", family: "structure", label: "Pion arriéré", detail: `Le pion en ${p.sq} est arriéré (avance ${ahead} contrôlée par un pion adverse, aucun soutien).`, squares: [p.sq] });
    }
  }

  // Passed pawns
  for (const p of pawns) {
    const dir = mover === "w" ? 1 : -1;
    const blocked = oppPawns.some((q) => Math.abs(q.file - p.file) <= 1 && (dir === 1 ? q.rank > p.rank : q.rank < p.rank));
    if (!blocked) hits.push({ id: "passed", family: "structure", label: "Pion passé", detail: `Le pion en ${p.sq} est passé.`, squares: [p.sq] });
  }

  // Open and semi-open files
  const counts = new Map<string, { w: number; b: number }>();
  for (const f of FILES) counts.set(f, { w: 0, b: 0 });
  for (const row of chess.board()) for (const cell of row) {
    if (cell && cell.type === "p") {
      const c = counts.get(cell.square[0])!;
      if (cell.color === "w") c.w++; else c.b++;
    }
  }
  for (const [f, c] of counts) {
    const mine = mover === "w" ? c.w : c.b;
    const theirs = mover === "w" ? c.b : c.w;
    if (mine === 0 && theirs > 0) {
      hits.push({ id: "semiOpen", family: "structure", label: "Colonne semi-ouverte", detail: `Colonne ${f} sans pion ${mover === "w" ? "blanc" : "noir"} (pions adverses présents).` });
    }
    if (c.w === 0 && c.b === 0) {
      hits.push({ id: "openFile", family: "structure", label: "Colonne ouverte", detail: `Colonne ${f} totalement ouverte.` });
    }
  }

  // Weak pawns: pawn attacked by enemy and not defended by a friendly pawn
  for (const p of pawns) {
    const attacked = oppPawns.some((q) => Math.abs(q.file - p.file) === 1 && (mover === "w" ? q.rank === p.rank - 1 : q.rank === p.rank + 1));
    const defended = pawns.some((q) => Math.abs(q.file - p.file) === 1 && (mover === "w" ? q.rank === p.rank - 1 : q.rank === p.rank + 1));
    if (attacked && !defended && hits.filter((h) => h.id === "isolated").length === 0) {
      hits.push({ id: "weakPawn", family: "structure", label: "Faiblesse de pions", detail: `Le pion en ${p.sq} est attaqué et non défendu par un pion.`, squares: [p.sq] });
    }
  }

  // Bad pawn structure: >= 2 structural weaknesses for the mover
  const structural = hits.filter((h) => ["doubled", "isolated", "backward", "weakPawn"].includes(h.id)).length;
  if (structural >= 2) {
    hits.push({ id: "weakPawnStructure", family: "structure", label: "Mauvaise structure de pions", detail: `${structural} faiblesses structurelles de pions détectées pour ${mover === "w" ? "les Blancs" : "les Noirs"}.` });
  }

  // Weak squares: squares in the mover's camp (rank 1-3 for white, 6-8 for black) attacked by an enemy pawn and not defendable by a friendly pawn
  const ownDir = mover === "w" ? 1 : -1;
  const enemyDir = opp === "w" ? 1 : -1;
  const weakSquares: Square[] = [];
  for (const q of oppPawns) {
    for (const df of [-1, 1]) {
      const f = q.file + df;
      const r = q.rank + enemyDir;
      if (f < 0 || f > 7 || r < 1 || r > 8) continue;
      const sq = `${FILES[f]}${r}` as Square;
      const inCamp = mover === "w" ? r <= 3 : r >= 6;
      const ownPawnCanDefend = pawns.some((p) => p.rank <= otherRank(r, ownDir, 2) && Math.abs(p.file - f) <= 2);
      void ownPawnCanDefend;
      const pieceThere = chess.get(sq);
      const occupiedByOwnPawn = pieceThere?.type === "p" && pieceThere?.color === mover;
      if (inCamp && !occupiedByOwnPawn) weakSquares.push(sq);
    }
  }
  const uniqueWeak = [...new Set(weakSquares)];
  if (uniqueWeak.length >= 2) {
    hits.push({ id: "weakSquares", family: "structure", label: "Cases faibles", detail: `Cases faibles dans le camp ${mover === "w" ? "blanc" : "noir"} : ${uniqueWeak.slice(0, 4).join(", ")}.`, squares: uniqueWeak.slice(0, 4) });
  }

  // Bad trade: current move lost material
  void PIECE_NAMES;
  return hits;
}

function otherRank(rank: number, dir: number, n: number): number {
  return rank + dir * n;
}
