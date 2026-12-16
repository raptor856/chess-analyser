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

export interface SavedLine { fen: string; moves: string[] }
export interface SavedPosition { id?: number; name: string; fen: string; createdAt: number; tags?: string[] }
export interface AnalysisRecord { id?: number; gameId?: number; label: string; params: unknown; createdAt: number; data: unknown }
export interface TrainingRecord { id?: number; gameId?: number; ply: number; fen: string; bestUci: string | null; playedSan: string; category: string; correct: boolean; createdAt: number }
export interface RepertoireEntry { id?: number; name: string; line: string[]; color: "w" | "b"; createdAt: number }

export const db = new Dexie("ultimate-chess-analyzer") as Dexie & {
  games: EntityTable<StoredGame, "id">;
  evalCache: EntityTable<CachedEval, "key">;
  lines: EntityTable<SavedLine, "fen">;
  positions: EntityTable<SavedPosition, "id">;
  analyses: EntityTable<AnalysisRecord, "id">;
  training: EntityTable<TrainingRecord, "id">;
  repertoire: EntityTable<RepertoireEntry, "id">;
  favorites: EntityTable<{ id?: number; gameId: number; comment?: string; createdAt: number }, "id">;
};

db.version(1).stores({ games: "++id, source, sourceId, white, black, date" });
db.version(2).stores({ evalCache: "key" });
db.version(3).stores({
  lines: "fen",
  positions: "++id, createdAt",
  analyses: "++id, gameId, createdAt",
  training: "++id, gameId, createdAt",
  repertoire: "++id, createdAt",
});
db.version(4).stores({ favorites: "++id, gameId, createdAt" });
