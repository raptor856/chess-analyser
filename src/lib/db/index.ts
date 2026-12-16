import Dexie, { type EntityTable } from "dexie";

export interface StoredGame {
  id?: number;
  pgn: string;
  white?: string;
  black?: string;
  result?: string;
  date?: string;
  event?: string;
  eco?: string;
  opening?: string;
  source: "pgn" | "chesscom" | "lichess" | "manual";
  sourceId?: string;
  analysis?: import("@/lib/analysis/analyzeGame").GameAnalysis;
  createdAt: number;
}

export interface CachedEval { key: string; fen: string; bestMove: string | null; lines: import("@/lib/engine/uci").EngineLine[]; createdAt: number; }

export const db = new Dexie("ultimate-chess-analyzer") as Dexie & {
  games: EntityTable<StoredGame, "id">;
  evalCache: EntityTable<CachedEval, "key">;
};

db.version(1).stores({ games: "++id, source, sourceId, white, black, date" });
db.version(2).stores({ evalCache: "key" });
