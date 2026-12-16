import type { Square } from "chess.js";

export interface MotifHit {
  id: string;
  family: "tactique" | "structure" | "roi" | "activite";
  label: string;
  detail: string;
  squares?: Square[];
}

export interface MotifContext {
  /** FEN after the played move */
  fenAfter: string;
  /** FEN before the played move */
  fenBefore: string;
  mover: "w" | "b";
  /** SAN of the played move */
  san: string;
  /** from/to squares of the played move */
  from: Square;
  to: Square;
  /** engine PV after the move (or best before) to prove forced mates */
  pvAfter?: string[];
}

export const PIECE_NAMES_FR: Record<string, string> = {
  p: "pion", n: "cavalier", b: "fou", r: "tour", q: "dame", k: "roi",
};
