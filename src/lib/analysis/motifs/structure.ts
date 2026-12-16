import { Chess, type Square } from "chess.js";
import type { MotifContext, MotifHit } from "./types";

const FILES = "abcdefgh";

export function detectPawnStructure(ctx: MotifContext): MotifHit[] {
  const hits: MotifHit[] = [];
  const chess = new Chess(ctx.fenAfter);
  const mover = ctx.mover;
  const opp = mover === "w" ? "b" : "w";

  const pawns: { sq: Square; file: number; rank: number }[] = [];
  for (const row of chess.board()) for (const cell of row) {
    if (cell && cell.type === "p" && cell.color === mover) {
      pawns.push({ sq: cell.square as Square, file: FILES.indexOf(cell.square[0]), rank: Number(cell.square[1]) });
    }
  }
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
        detail: `Deux pions ${mover === "w" ? "blancs" : "noirs"} sont doublés sur la colonne ${FILES[file]} (${squares.join(", ")}).`,
        squares,
      });
    }
  }

  // Isolated pawn
  for (const p of pawns) {
    const left = byFile.get(p.file - 1)?.length ?? 0;
    const right = byFile.get(p.file + 1)?.length ?? 0;
    if (left === 0 && right === 0) {
      hits.push({
        id: "isolated", family: "structure", label: "Pion isolé",
        detail: `Le pion en ${p.sq} n'a aucun pion allié sur les colonnes adjacentes.`,
        squares: [p.sq],
      });
    }
  }

  // Open / semi-open files for mover rooks or generally: file with no pawns of mover
  const allFiles = new Map<string, { w: number; b: number }>();
  for (const f of FILES) allFiles.set(f, { w: 0, b: 0 });
  for (const row of chess.board()) for (const cell of row) {
    if (cell && cell.type === "p") {
      const cur = allFiles.get(cell.square[0])!;
      if (cell.color === "w") cur.w++; else cur.b++;
    }
  }
  for (const [f, counts] of allFiles) {
    if ((mover === "w" ? counts.w : counts.b) === 0 && (mover === "w" ? counts.b : counts.w) > 0) {
      hits.push({ id: "semiOpen", family: "structure", label: "Colonne semi-ouverte", detail: `Colonne ${f} sans pion ${mover === "w" ? "blanc" : "noir"}.` });
    }
    if (counts.w === 0 && counts.b === 0) {
      hits.push({ id: "openFile", family: "structure", label: "Colonne ouverte", detail: `Colonne ${f} totalement ouverte.` });
    }
  }

  // Backward pawn: pawn whose advance square is controlled by enemy pawn and no friendly pawn supports it
  for (const p of pawns) {
    const dir = mover === "w" ? 1 : -1;
    const ahead = `${FILES[p.file]}${p.rank + dir}` as Square;
    if (p.rank + dir < 1 || p.rank + dir > 8) continue;
    const enemyPawnControls = enemyPawnAttacks(chess, opp).has(ahead);
    const supported = pawns.some((q) => q.rank === p.rank - dir && Math.abs(q.file - p.file) === 1);
    if (enemyPawnControls && !supported) {
      hits.push({ id: "backward", family: "structure", label: "Pion arriéré", detail: `Le pion en ${p.sq} est arriéré (case ${ahead} contrôlée par un pion adverse).`, squares: [p.sq] });
    }
  }

  // Passed pawn: no enemy pawn on same or adjacent files ahead
  for (const p of pawns) {
    const dir = mover === "w" ? 1 : -1;
    let blocked = false;
    for (const row of chess.board()) for (const cell of row) {
      if (cell && cell.type === "p" && cell.color === opp) {
        const f = FILES.indexOf(cell.square[0]);
        const r = Number(cell.square[1]);
        if (Math.abs(f - p.file) <= 1 && (dir === 1 ? r > p.rank : r < p.rank)) blocked = true;
      }
    }
    if (!blocked) hits.push({ id: "passed", family: "structure", label: "Pion passé", detail: `Le pion en ${p.sq} est passé.`, squares: [p.sq] });
  }

  return hits;
}

function enemyPawnAttacks(chess: Chess, side: "w" | "b"): Set<Square> {
  const out = new Set<Square>();
  const dir = side === "w" ? 1 : -1;
  for (const row of chess.board()) for (const cell of row) {
    if (cell && cell.type === "p" && cell.color === side) {
      const f = FILES.indexOf(cell.square[0]);
      const r = Number(cell.square[1]) + dir;
      for (const df of [-1, 1]) {
        if (f + df >= 0 && f + df < 8 && r >= 1 && r <= 8) out.add(`${FILES[f + df]}${r}` as Square);
      }
    }
  }
  return out;
}
