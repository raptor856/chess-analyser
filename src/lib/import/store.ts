import { db, type StoredGame } from "@/lib/db";
import { normalizeGame, normalizeGames } from "@/lib/db/normalize";

export async function saveGames(games: Omit<StoredGame, "id" | "createdAt">[]): Promise<number[]> {
  const rows = games.map((g) => ({ ...g, createdAt: Date.now() }));
  return (await db.games.bulkAdd(rows, { allKeys: true })) as number[];
}

export async function listGames(): Promise<StoredGame[]> {
  const all = normalizeGames(await db.games.toArray());
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getGame(id: number): Promise<StoredGame | undefined> {
  return normalizeGame(await db.games.get(id));
}

export async function deleteGame(id: number): Promise<void> {
  await db.games.delete(id);
}
