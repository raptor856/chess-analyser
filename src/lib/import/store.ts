import { db, type StoredGame } from "@/lib/db";

export async function saveGames(games: Omit<StoredGame, "id" | "createdAt">[]): Promise<number[]> {
  const rows = games.map((g) => ({ ...g, createdAt: Date.now() }));
  return (await db.games.bulkAdd(rows, { allKeys: true })) as number[];
}

export async function listGames(): Promise<StoredGame[]> {
  return db.games.orderBy("createdAt").reverse().toArray();
}

export async function getGame(id: number): Promise<StoredGame | undefined> {
  return db.games.get(id);
}

export async function deleteGame(id: number): Promise<void> {
  await db.games.delete(id);
}
