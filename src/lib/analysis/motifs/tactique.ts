import { Chess, type PieceSymbol, type Square } from "chess.js";
import { seeGain } from "../see";
import type { MotifContext, MotifHit } from "./types";
import {
  PIECE_VALUES, PIECE_NAMES, FILES, attackedSquares, attacksFrom, piecesOf, kingOf, isCheckFor, uciToSan, pvToSan,
} from "./utils";

const LINE_PIECES = new Set<PieceSymbol>(["b", "r", "q"]);
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function ray(chess: Chess, from: Square, df: number, dr: number): { sq: Square; piece: { type: PieceSymbol; color: "w" | "b" } | null }[] {
  const out: { sq: Square; piece: { type: PieceSymbol; color: "w" | "b" } | null }[] = [];
  let f = FILES.indexOf(from[0]) + df;
  let r = Number(from[1]) + dr;
  while (f >= 0 && f < 8 && r >= 1 && r <= 8) {
    const sq = `${FILES[f]}${r}` as Square;
    const p = chess.get(sq);
    out.push({ sq, piece: p ? { type: p.type, color: p.color as "w" | "b" } : null });
    f += df; r += dr;
  }
  return out;
}

function findLineTarget(chess: Chess, from: Square, attackerSide: "w" | "b", opp: "w" | "b"): { front?: { sq: Square; type: PieceSymbol }; back?: { sq: Square; type: PieceSymbol }; dir?: [number, number] } | null {
  for (const [df, dr] of DIRS) {
    const squares = ray(chess, from, df, dr);
    const occupied = squares.filter((s) => s.piece).slice(0, 2);
    if (occupied.length === 0) continue;
    if (occupied[0].piece!.color === opp) {
      // handle piece in front, check back piece on same line (only if front doesn't block ray beyond? it's the next piece)
      if (occupied[1] && occupied[1].piece!.color === opp) {
        return { front: { sq: occupied[0].sq, type: occupied[0].piece!.type }, back: { sq: occupied[1].sq, type: occupied[1].piece!.type }, dir: [df, dr] };
      }
    }
  }
  return null;
}

export function detectTactical(ctx: MotifContext): MotifHit[] {
  const hits: MotifHit[] = [];
  const chess = new Chess(ctx.fenAfter);
  const mover = ctx.mover;
  const opp = mover === "w" ? "b" : mover;
  const moved = chess.get(ctx.to);
  if (!moved) return hits;
  // dest square can be empty if the test passes fenAfter not matching; still allow structural detectors elsewhere
  const targets = attacksFrom(chess, ctx.to, mover) ?? attackedSquares(chess, mover);
  const targetPieces = [...new Set(targets)]
    .map((sq) => ({ sq, p: chess.get(sq) }))
    .filter((x) => x.p && x.p.color === opp);

  // 1. Check / mate
  const givesCheck = isCheckFor(ctx.fenAfter, opp);
  if (chess.isCheckmate()) {
    hits.push({ id: "mate", family: "tactique", label: "Mat", detail: `${ctx.san} est échec et mat.`, squares: [ctx.to] });
  } else if (givesCheck) {
    hits.push({ id: "check", family: "tactique", label: "Échec", detail: `${ctx.san} met le roi adverse en échec.`, squares: [ctx.to] });
  }

  // 2. Fork: moved piece attacks 2+ valuable enemy units, or king + another unit
  const valuable = targetPieces.filter((t) => t.p!.type === "k" || (t.p!.type !== "p" && PIECE_VALUES[t.p!.type] >= PIECE_VALUES[moved.type] - 40));
  const valuableNames = valuable.map((t) => `${PIECE_NAMES[t.p!.type]} en ${t.sq}`);
  if (valuable.length >= 2) {
    hits.push({
      id: "fork", family: "tactique", label: "Fourchette",
      detail: `Le ${PIECE_NAMES[moved.type]} en ${ctx.to} attaque simultanément ${valuableNames.join(" et ")}.`,
      squares: [ctx.to, ...valuable.map((t) => t.sq)],
    });
  }

  // 3. Pin: from the moved piece's line, an enemy piece is in front of a more valuable enemy piece (or king)
  if (LINE_PIECES.has(moved.type)) {
    for (const [df, dr] of DIRS) {
      const squares = ray(chess, ctx.to, df, dr).filter((s) => s.piece);
      if (squares.length >= 2) {
        const front = squares[0], back = squares[1];
        if (front.piece!.color === opp && back.piece!.color === opp && (back.piece!.type === "k" || PIECE_VALUES[back.piece!.type] > PIECE_VALUES[front.piece!.type])) {
          const label = back.piece!.type === "k" ? "clouage absolu" : "clouage relatif";
          hits.push({
            id: "pin", family: "tactique", label: "Clouage",
            detail: `${ctx.san} cloue le ${PIECE_NAMES[front.piece!.type]} en ${front.sq} devant le ${PIECE_NAMES[back.piece!.type]} en ${back.sq} (${label}).`,
            squares: [ctx.to, front.sq, back.sq],
          });
          break;
        }
      }
    }
  }

  // 4. Skewer: attack on king/queen with a less valuable piece behind
  if (LINE_PIECES.has(moved.type)) {
    for (const [df, dr] of DIRS) {
      const squares = ray(chess, ctx.to, df, dr).filter((s) => s.piece);
      if (squares.length >= 2 && squares[0].piece!.color === opp && squares[1].piece!.color === opp) {
        const front = squares[0], back = squares[1];
        const frontVal = PIECE_VALUES[front.piece!.type];
        const backVal = PIECE_VALUES[back.piece!.type];
        if ((front.piece!.type === "k" || front.piece!.type === "q") && backVal < frontVal) {
          hits.push({
            id: "skewer", family: "tactique", label: "Enfilade",
            detail: `${ctx.san} crée une enfilade sur le ${PIECE_NAMES[front.piece!.type]} en ${front.sq} qui masque le ${PIECE_NAMES[back.piece!.type]} en ${back.sq}.`,
            squares: [ctx.to, front.sq, back.sq],
          });
          break;
        }
      }
    }
  }

  // 5. Double attack: two different undefended enemy pieces attacked after the move (by any mover piece)
  const oppAttackedBy = new Map<Square, Square[]>();
  for (const p of piecesOf(chess, mover)) {
    if (p.type === "k") continue;
    for (const sq of attacksFrom(chess, p.sq, mover)) {
      const t = chess.get(sq);
      if (!t || t.color !== opp || t.type === "p") continue;
      if (seeGain(ctx.fenAfter, sq, mover) > 0) {
        const arr = oppAttackedBy.get(sq) ?? [];
        arr.push(p.sq);
        oppAttackedBy.set(sq, arr);
      }
    }
  }
  const undefendedTargets = [...oppAttackedBy.keys()];
  if (undefendedTargets.length >= 2 && !hits.some((h) => h.id === "fork")) {
    hits.push({
      id: "doubleAttack", family: "tactique", label: "Attaque double",
      detail: `Après ${ctx.san}, plusieurs pièces adverses sont attaquées sans défense suffisante (${undefendedTargets.join(", ")}).`,
      squares: [ctx.to, ...undefendedTargets],
    });
  }

  // 6. Discovered attack: another friendly slider already attacked along a line opened by the moved piece
  const before = new Chess(ctx.fenBefore);
  const beforeAttacks = new Set(attackedSquares(before, mover));
  for (const p of piecesOf(chess, mover)) {
    if (p.sq === ctx.to || !LINE_PIECES.has(p.type)) continue;
    for (const sq of attacksFrom(chess, p.sq, mover)) {
      const t = chess.get(sq);
      if (!t || t.color !== opp) continue;
      if (!beforeAttacks.has(sq)) {
        // check alignment: p.sq, ctx.from, sq collinear and ctx.from between
        const f1 = FILES.indexOf(p.sq[0]), r1 = Number(p.sq[1]);
        const f2 = FILES.indexOf(ctx.from[0]), r2 = Number(ctx.from[1]);
        const f3 = FILES.indexOf(sq[0]), r3 = Number(sq[1]);
        const collinear = (f1 === f2 && f2 === f3) || (r1 === r2 && r2 === r3) || (Math.abs(f1 - f2) === Math.abs(r1 - r2) && Math.abs(f2 - f3) === Math.abs(r2 - r3) && Math.sign(f2 - f1) === Math.sign(f3 - f2) && Math.sign(r2 - r1) === Math.sign(r3 - r2));
        if (collinear) {
          hits.push({
            id: "discoveredAttack", family: "tactique", label: "Attaque à la découverte",
            detail: `${ctx.san} libère la ligne du ${PIECE_NAMES[p.type]} en ${p.sq} vers ${sq}.`,
            squares: [p.sq, ctx.from, sq],
          });
          break;
        }
      }
    }
    if (hits.some((h) => h.id === "discoveredAttack")) break;
  }

  // 7. Sacrifice: moved piece can be captured with net material gain by the opponent
  const oppGain = seeGain(ctx.fenAfter, ctx.to, opp);
  if (oppGain >= 150) {
    hits.push({
      id: "sacrifice", family: "tactique", label: "Sacrifice",
      detail: `La pièce en ${ctx.to} peut être prise avec un gain matériel de ${(oppGain / 100).toFixed(1)} pour l'adversaire : sacrifice réel.`,
      squares: [ctx.to],
    });
  }

  // 8. Hanging enemy piece / our piece en prise
  const afterOppTurn = new Chess(ctx.fenAfter);
  if (afterOppTurn.turn() === opp) {
    let bestOpp: { sq: Square; gain: number } | null = null;
    for (const m of afterOppTurn.moves({ verbose: true })) {
      if (!m.captured) continue;
      const gain = seeGain(ctx.fenAfter, m.to as Square, opp);
      if (gain >= 150 && (!bestOpp || gain > bestOpp.gain)) bestOpp = { sq: m.to as Square, gain };
    }
    if (bestOpp) {
      const victim = chess.get(bestOpp.sq);
      hits.push({
        id: "hanging", family: "tactique", label: "Pièce en prise",
        detail: `En ${bestOpp.sq}, le ${PIECE_NAMES[victim?.type ?? "p"]} peut être capturé avec un gain de ${(bestOpp.gain / 100).toFixed(1)}.`,
        squares: [bestOpp.sq],
      });
    }
  }

  // 9. Mate threat / forced mate from PV
  if (ctx.pvBefore && ctx.pvBefore.length > 0) {
    const pvSan = pvToSan(ctx.fenBefore, ctx.pvBefore);
    const mates = pvSan.some((s) => s.endsWith("#"));
    if (mates && ctx.pvBefore[0] === ctx.from + ctx.to + (ctx.san.includes("=") ? "" : "") || mates) {
      const moverMate = evalIsMateFor(ctx.evalAfter, mover);
      if (moverMate) {
        hits.push({
          id: "forcedMate", family: "tactique", label: "Mat forcé",
          detail: `Stockfish annonce un mat forcé (${ctx.evalAfter?.type === "mate" ? `M${Math.abs(ctx.evalAfter.value)}` : "séquence gagnante"}).`,
          squares: [ctx.to],
        });
      } else if (mates && pvSan.length <= 7) {
        hits.push({
          id: "mateThreat", family: "tactique", label: "Menace de mat",
          detail: `${ctx.san} menace un mat en quelques coups (${pvSan.join(" ")}).`,
          squares: [ctx.to],
        });
      }
    }
  }

  // 10. Deflection / attraction / overload — proven via specific patterns
  // a) Overload: an enemy piece defends two attacked enemy pieces
  const defenders = new Map<Square, Square[]>();
  for (const p of piecesOf(chess, opp)) {
    if (p.type === "k") continue;
    for (const sq of attacksFrom(chess, p.sq, opp)) {
      const t = chess.get(sq);
      if (t && t.color === opp && attacksFrom(chess, ctx.to, mover).includes(sq)) {
        const arr = defenders.get(p.sq) ?? [];
        arr.push(sq);
        defenders.set(p.sq, arr);
      }
    }
  }
  for (const [defSq, protectedSqs] of defenders) {
    if (protectedSqs.length >= 2 && attacksFrom(chess, ctx.to, mover).includes(defSq)) {
      hits.push({
        id: "overload", family: "tactique", label: "Surcharge",
        detail: `Le ${PIECE_NAMES[chess.get(defSq)!.type]} en ${defSq} défend ${protectedSqs.length} pièces attaquées simultanément.`,
        squares: [defSq, ...protectedSqs],
      });
      break;
    }
  }
  // b) Attraction: moved piece gives itself to the enemy king or a defender adjacent to it
  if (moved.type !== "k") {
    for (const t of targetPieces) {
      if (t.p!.type === "k" || (t.p!.type !== "p" && seeGain(ctx.fenAfter, t.sq, opp) > 0 && PIECE_VALUES[t.p!.type] > PIECE_VALUES[moved.type])) {
        const attackerSq = t.sq;
        // can the defender capture on ctx.to?
        const canCapture = attacksFrom(chess, attackerSq, opp).includes(ctx.to);
        if (canCapture && seeGain(ctx.fenAfter, ctx.to, opp) >= 150) {
          hits.push({
            id: "attraction", family: "tactique", label: "Attraction",
            detail: `Le ${PIECE_NAMES[moved.type]} en ${ctx.to} attire le ${PIECE_NAMES[t.p!.type]} de ${attackerSq}.`,
            squares: [ctx.to, attackerSq],
          });
          break;
        }
      }
    }
  }
  // c) Deflection: mover attacks a defender that guards another enemy piece, and that piece is now undefended/attacked
  for (const t of targetPieces) {
    if (t.p!.type === "p" || t.p!.type === "k") continue;
    if (t.sq === ctx.to) continue;
    const defSquares = piecesOf(chess, opp).filter((p) => p.sq !== t.sq && attacksFrom(chess, p.sq, opp).includes(t.sq)).map((p) => p.sq);
    const attackerIsDefender = defSquares.includes(ctx.to);
    if (!attackerIsDefender) continue;
    const realDefenders = defSquares.filter((sq) => sq !== ctx.to);
    if (realDefenders.length <= 1 && seeGain(ctx.fenAfter, t.sq, mover) > 0) {
      hits.push({
        id: "deflection", family: "tactique", label: "Déviation",
        detail: `${ctx.san} attaque/dévie le défenseur ${ctx.to} et laisse ${t.sq} insuffisamment défendu.`,
        squares: [ctx.to, t.sq],
      });
      break;
    }
  }

  // 11. Intermediate check (zwischenzug): in the opponent PV, opponent plays a check while a recapture was available
  if (ctx.pvAfter && ctx.pvAfter.length >= 2) {
    const firstOpp = ctx.pvAfter[0];
    const oppSan = uciToSan(ctx.fenAfter, firstOpp);
    const afterOpp = new Chess(ctx.fenAfter);
    if (oppSan && (oppSan.includes("+") || oppSan.includes("#"))) {
      try {
        afterOpp.move(firstOpp);
        if (isCheckFor(afterOpp.fen(), mover) && !afterOpp.isCheckmate()) {
          const hadCapture = (new Chess(ctx.fenAfter)).moves({ verbose: true }).some((m) => m.captured && m.to === ctx.to);
          if (hadCapture) {
            hits.push({
              id: "intermediateCheck", family: "tactique", label: "Échec intermédiaire",
              detail: `L'adversaire peut intercaler l'échec ${oppSan} avant de reprendre.`,
              squares: [firstOpp.slice(0, 2) as Square, firstOpp.slice(2, 4) as Square],
            });
          }
        }
      } catch { /* ignore */ }
    }
  }

  // 12. Tactical combination: several tactical motifs or sacrifice + threat
  const tacticalIds = new Set(hits.map((h) => h.id));
  const comboCount = ["fork", "pin", "skewer", "doubleAttack", "discoveredAttack", "overload", "deflection", "attraction", "intermediateCheck", "sacrifice"].filter((id) => tacticalIds.has(id)).length;
  if (comboCount >= 2 || (tacticalIds.has("sacrifice") && (tacticalIds.has("mateThreat") || tacticalIds.has("forcedMate") || tacticalIds.has("fork") || tacticalIds.has("pin")))) {
    hits.push({
      id: "combination", family: "tactique", label: "Combinaison tactique",
      detail: `Plusieurs motifs tactiques combinés (${[...tacticalIds].filter((id) => id !== "combination").join(", ")}).`,
    });
  }

  return hits;
}

function evalIsMateFor(evalAfter: MotifContext["evalAfter"], mover: "w" | "b"): boolean {
  if (!evalAfter || evalAfter.type !== "mate") return false;
  return mover === "w" ? evalAfter.value > 0 : evalAfter.value < 0;
}

export { PIECE_VALUES };
