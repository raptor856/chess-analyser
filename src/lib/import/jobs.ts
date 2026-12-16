import { db, type StoredGame } from "@/lib/db";

/** Save games by sourceId, skipping duplicates already present (resumable imports). */
export async function saveImportedGames(
  games: Omit<StoredGame, "id" | "createdAt">[],
  onProgress?: (saved: number, skipped: number) => void
): Promise<{ saved: number; skipped: number }> {
  const existing = new Set(
    (await db.games.filter((g) => !!g.sourceId).toArray()).map((g) => `${g.source}:${g.sourceId}`)
  );
  const rows: Omit<StoredGame, "id" | "createdAt">[] = [];
  let skipped = 0;
  for (const g of games) {
    const key = g.sourceId ? `${g.source}:${g.sourceId}` : null;
    if (key && existing.has(key)) { skipped++; continue; }
    if (key) existing.add(key);
    rows.push(g);
  }
  if (rows.length) await db.games.bulkAdd(rows.map((r) => ({ ...r, createdAt: Date.now() })));
  onProgress?.(rows.length, skipped);
  return { saved: rows.length, skipped };
}
