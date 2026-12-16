export type Side = "w" | "b";

/** Score always normalized to White's point of view. mate value > 0 = White delivers mate in N. */
export type Score =
  | { type: "cp"; value: number }
  | { type: "mate"; value: number };

export interface EngineLine {
  multipv: number;
  depth: number;
  seldepth?: number;
  nodes: number;
  nps: number;
  time: number;
  score: Score;
  pv: string[];
}

/** Convert a UCI score (relative to side to move) to White's point of view. */
export function toWhitePov(score: Score, turn: Side): Score {
  if (turn === "w") return score;
  // Negating mate keeps meaning: Black mates in N (positive for stm) => -N for White.
  return { type: score.type, value: -score.value };
}

export function parseScore(tokens: string[], start: number): { score: Score; next: number } | null {
  if (tokens[start] !== "score") return null;
  const kind = tokens[start + 1];
  const value = Number(tokens[start + 2]);
  if (!Number.isFinite(value)) return null;
  let next = start + 3;
  // lowerbound/upperbound lines are partial results; skip them
  if (tokens[next] === "lowerbound" || tokens[next] === "upperbound") return null;
  if (kind === "cp") return { score: { type: "cp", value }, next };
  if (kind === "mate") return { score: { type: "mate", value }, next };
  return null;
}

export function parseInfoLine(line: string, turn: Side): EngineLine | null {
  if (!line.startsWith("info ")) return null;
  const tokens = line.trim().split(/\s+/);
  if (tokens[1] === "string") return null;
  let depth: number | undefined;
  let seldepth: number | undefined;
  let multipv = 1;
  let nodes = 0;
  let nps = 0;
  let time = 0;
  let score: Score | undefined;
  let pv: string[] = [];
  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    switch (t) {
      case "depth": depth = Number(tokens[++i]); break;
      case "seldepth": seldepth = Number(tokens[++i]); break;
      case "multipv": multipv = Number(tokens[++i]); break;
      case "nodes": nodes = Number(tokens[++i]); break;
      case "nps": nps = Number(tokens[++i]); break;
      case "time": time = Number(tokens[++i]); break;
      case "score": {
        const parsed = parseScore(tokens, i);
        if (!parsed) return null;
        score = parsed.score;
        i = parsed.next - 1;
        break;
      }
      case "pv": pv = tokens.slice(i + 1); i = tokens.length; break;
      case "hashfull": case "tbhits": case "currmove": case "currmovenumber":
      case "currmove": i++; break;
      case "lowerbound": case "upperbound": return null;
      default: break;
    }
  }
  if (!score || depth === undefined || pv.length === 0) return null;
  return { multipv, depth, seldepth, nodes, nps, time, score: toWhitePov(score, turn), pv };
}

export function parseBestMove(line: string): string | null {
  const m = /^bestmove\s+(\S+)/.exec(line.trim());
  return m ? m[1] : null;
}

export function formatScore(score: Score): string {
  if (score.type === "mate") {
    if (score.value === 0) return "#";
    return (score.value > 0 ? "M" : "-M") + Math.abs(score.value);
  }
  const pawns = score.value / 100;
  return (pawns > 0 ? "+" : "") + pawns.toFixed(2);
}

/** Convert score to a displayable centipawn-like number for eval bars (mate mapped to ±large). */
export function scoreToCp(score: Score, mateCp = 2000): number {
  if (score.type === "cp") return Math.max(-mateCp, Math.min(mateCp, score.value));
  const sign = score.value > 0 ? 1 : -1;
  return sign * (mateCp - Math.min(Math.abs(score.value), 20) * 50);
}
