import { Chess, type PieceSymbol, type Square } from "chess.js";
import { seeGain, PIECE_VALUES } from "../see";
import type { MotifContext, MotifHit } from "./types";
import { PIECE_NAMES_FR } from "./types";

const ORDER: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

function attackedSquares(chess: Chess, from: Square, by: "w" | "b"): Square[] {
  const copy = new Chess(chess.fen());
  // chess.js only generates moves for side to move; flip turn if needed via FEN
  const parts = copy.fen().split(" ");
  if (parts[1] !== by) { parts[1] = by; parts[3] = "-"; }
  const c = new Chess(parts.join(" "));
  const piece = c.get(from);
  if (!piece || piece.color !== by) return [];
  return c.moves({ square: from, verbose: true }).map((m) => m.to as Square);
}

export function detectTactical(ctx: MotifContext): MotifHit[] {
  const hits: MotifHit[] = [];
  const chess = new Chess(ctx.fenAfter);
  const opp = ctx.mover === "w" ? "b" : "w";
  const moved = chess.get(ctx.to);
  if (!moved) return hits;
  const targets = attackedSquares(chess, ctx.to, ctx.mover);

  // Fork: moved piece attacks >=2 enemy units of equal/higher value, or king + valuable piece
  const highTargets = targets.filter((sq) => {
    const t = chess.get(sq);
    return t && t.color === opp && (t.type === "k" || ORDER[t.type] >= ORDER[moved.type] - 1) && t.type !== "p";
  });
  const kingAttacked = targets.some((sq) => chess.get(sq)?.type === "k");
  if (highTargets.length >= 2 && (kingAttacked || highTargets.length >= 2)) {
    const names = highTargets.map((sq) => `${PIECE_NAMES_FR[chess.get(sq)!.type]} en ${sq}`);
    hits.push({
      id: "fork", family: "tactique", label: "Fourchette",
      detail: `Le ${PIECE_NAMES_FR[moved.type]} en ${ctx.to} attaque simultanément ${names.join(" et ")}.`,
      squares: [ctx.to, ...highTargets],
    });
  }

  // Pin / skewer on lines through the destination square
  const dirs: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const files = "abcdefgh";
  for (const [df, dr] of dirs) {
    const line: Square[] = [];
    let f = files.indexOf(ctx.to[0]) + df;
    let r = Number(ctx.to[1]) + dr;
    while (f >= 0 && f < 8 && r >= 1 && r <= 8) {
      line.push(`${files[f]}${r}` as Square);
      f += df; r += dr;
    }
    const pieces = line.map((sq) => ({ sq, p: chess.get(sq) })).filter((x) => x.p);
    if (pieces.length === 2 && pieces[0].p!.color === opp && pieces[1].p!.color === opp) {
      const front = pieces[0], back = pieces[1];
      if (ORDER[back.p!.type] > ORDER[front.p!.type]) {
        hits.push({
          id: "pin", family: "tactique", label: "Clouage",
          detail: `Le ${PIECE_NAMES_FR[moved.type]} en ${ctx.to} cloue le ${PIECE_NAMES_FR[front.p!.type]} en ${front.sq} devant le ${PIECE_NAMES_FR[back.p!.type]} en ${back.sq}.`,
          squares: [ctx.to, front.sq, back.sq],
        });
      }
    } else if (pieces.length === 2 && pieces[0].p!.color === opp && pieces[1].p!.color === ctx.mover && ORDER[pieces[0].p!.type] < ORDER[pieces[1].p!.type] && ["b", "r", "q"].includes(moved.type)) {
      const front = pieces[0], back = pieces[1];
      // x-ray order: front is enemy, behind it our piece => attacked enemy piece in front? Actually skewer: enemy in front, more valuable behind? Here enemy front, ours behind isn't skewer. Skip.
      void front; void back;
    }
  }

  // Skewer with a bishop/rook/queen giving check along a line: king in front, piece behind
  const check = chess.isCheck() && chess.turn() === opp;
  if (check && ["b", "r", "q"].includes(moved.type)) {
    for (const [df, dr] of dirs) {
      let f = files.indexOf(ctx.to[0]) + df;
      let r = Number(ctx.to[1]) + dr;
      let kingSq: Square | null = null;
      while (f >= 0 && f < 8 && r >= 1 && r <= 8) {
        const sq = `${files[f]}${r}` as Square;
        const p = chess.get(sq);
        if (p) {
          if (!kingSq) {
            if (p.color === opp && p.type === "k") kingSq = sq;
            else break;
          } else {
            if (p.color === opp && ORDER[p.type] < ORDER.k) {
              hits.push({
                id: "skewer", family: "tactique", label: "Enfilade",
                detail: `Échec du ${PIECE_NAMES_FR[moved.type]} en ${ctx.to} : le roi en ${kingSq} masque le ${PIECE_NAMES_FR[p.type]} en ${sq}.`,
                squares: [ctx.to, kingSq, sq],
              });
            }
            break;
          }
        }
        f += df; r += dr;
      }
    }
  }

  // Double attack: a piece other than moved already attacked, after move two threats -> approximate: moved piece attacks two different undefended pieces (non-pawn)
  const undefended = highTargets.filter((sq) => {
    const t = chess.get(sq);
    return t && t.type !== "k" && seeGain(ctx.fenAfter, sq, ctx.mover) > 0 && sq !== ctx.to;
  });
  if (undefended.length >= 2 && !hits.some((h) => h.id === "fork")) {
    hits.push({
      id: "doubleAttack", family: "tactique", label: "Attaque double",
      detail: `Après ${ctx.san}, deux pièces adverses sont attaquées sans être défendues.`,
      squares: [ctx.to, ...undefended],
    });
  }

  // Hanging piece: after move, opponent can win material on a square (not by our move)
  if (ctx.mover === "w" || ctx.mover === "b") {
    const oppCanWin = findBestCaptureFor(chess, opp);
    if (oppCanWin && oppCanWin.gain >= 150) {
      hits.push({
        id: "hanging", family: "tactique", label: "Pièce en prise",
        detail: `Après ${ctx.san}, ${oppCanWin.square} peut être capturé avec un gain matériel de ${(oppCanWin.gain / 100).toFixed(1)}.`,
        squares: [oppCanWin.square],
      });
    }
  }

  if (check) {
    hits.push({ id: "check", family: "tactique", label: "Échec", detail: `${ctx.san} met le roi adverse en échec.`, squares: [ctx.to] });
  }

  // Sacrifice: our moved piece can be captured at a net material gain by opponent
  const oppGain = seeGain(ctx.fenAfter, ctx.to, opp);
  if (oppGain >= 150) {
    hits.push({
      id: "sacrifice", family: "tactique", label: "Sacrifice",
      detail: `La pièce en ${ctx.to} peut être prise avec un gain de ${(oppGain / 100).toFixed(1)} pour l'adversaire : sacrifice material réel.`,
      squares: [ctx.to],
    });
  }

  // Mate in 1 threat: mover has a mate-in-1 available after move? Detect opponent to move under mate? (coarse)
  if (chess.isCheckmate()) {
    hits.push({ id: "mate", family: "tactique", label: "Mat", detail: `${ctx.san} est échec et mat.`, squares: [ctx.to] });
  }

  // Mate threat via engine PV (starts with mate score handled at explanation level)
  return hits;
}

function findBestCaptureFor(chess: Chess, side: "w" | "b"): { square: Square; gain: number } | null {
  if (chess.turn() !== side) return null;
  let best: { square: Square; gain: number } | null = null;
  for (const row of chess.board()) for (const cell of row) {
    if (!cell || cell.color !== side) continue;
    for (const m of chess.moves({ square: cell.square as Square, verbose: true })) {
      if (!m.captured) continue;
      const gain = seeGain(chess.fen(), m.to as Square, side);
      if (!best || gain > best.gain) best = { square: m.to as Square, gain };
    }
  }
  return best;
}

export { PIECE_VALUES };
