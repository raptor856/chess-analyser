import { db } from "@/lib/db";
import type { EngineLine } from "./uci";
import type { AnalyzeOptions } from "./worker";

export interface CachedAnalysis {
  key: string;
  fen: string;
  bestMove: string | null;
  lines: EngineLine[];
  createdAt: number;
}

const memory = new Map<string, CachedAnalysis>();

export function cacheKey(fen: string, opts: AnalyzeOptions): string {
  return `${fen}|depth=${opts.depth ?? 0}|movetime=${opts.movetime ?? 0}|multipv=${opts.multiPV ?? 1}|allow=${opts.allowed?.join(",") ?? ""}`;
}

export async function getCached(fen: string, opts: AnalyzeOptions): Promise<CachedAnalysis | null> {
  const key = cacheKey(fen, opts);
  const mem = memory.get(key);
  if (mem) return mem;
  try {
    const row = await db.evalCache.get(key);
    if (row) {
      const entry = row as unknown as CachedAnalysis;
      memory.set(key, entry);
      return entry;
    }
  } catch {
    // IndexedDB unavailable (tests, private mode)
  }
  return null;
}

export async function setCached(fen: string, opts: AnalyzeOptions, bestMove: string | null, lines: EngineLine[]): Promise<void> {
  const entry: CachedAnalysis = { key: cacheKey(fen, opts), fen, bestMove, lines, createdAt: Date.now() };
  memory.set(entry.key, entry);
  try {
    await db.evalCache.put(entry);
    const best = lines.find((l) => l.multipv === 1);
    if (best?.pv?.length) await db.lines.put({ fen, moves: best.pv.slice(0, 16) });
  } catch {
    // IndexedDB unavailable
  }
}

export function clearCache(): void {
  memory.clear();
}
