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
  /** engine PV after the move (position after move, opponent to move) */
  pvAfter?: string[];
  /** engine PV before the move (mover to move) */
  pvBefore?: string[];
  /** eval after the move from White POV */
  evalAfter?: { type: "cp" | "mate"; value: number };
}

export const PIECE_NAMES_FR: Record<string, string> = {
  p: "pion", n: "cavalier", b: "fou", r: "tour", q: "dame", k: "roi",
};
