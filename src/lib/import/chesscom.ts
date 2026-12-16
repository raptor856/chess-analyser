import { z } from "zod";
import { fetchJson, fetchWithRetry, type FetchOptions } from "./http";

const BASE = "https://api.chess.com/pub";

export const chessComProfileSchema = z.object({
  username: z.string(),
  player_id: z.number().optional(),
  title: z.string().optional(),
  name: z.string().optional(),
  country: z.string().optional(),
  followers: z.number().optional(),
  avatar: z.string().optional(),
  joined: z.number().optional(),
  last_online: z.number().optional(),
  url: z.string().optional(),
});

export const chessComGameSchema = z.object({
  url: z.string().optional(),
  pgn: z.string(),
  time_control: z.string().optional(),
  end_time: z.number().optional(),
  rated: z.boolean().optional(),
  time_class: z.string().optional(),
  rules: z.string().optional(),
  white: z.object({ rating: z.number().optional(), result: z.string(), username: z.string() }),
  black: z.object({ rating: z.number().optional(), result: z.string(), username: z.string() }),
  eco: z.string().optional(),
});

export const chessComGamesSchema = z.object({ games: z.array(chessComGameSchema) });
const archivesSchema = z.object({ archives: z.array(z.string()) });

export type ChessComProfile = z.infer<typeof chessComProfileSchema>;
export type ChessComGame = z.infer<typeof chessComGameSchema>;

const HEADERS = { Accept: "application/json" };

export async function getChessComProfile(username: string, opts?: FetchOptions): Promise<ChessComProfile> {
  const data = await fetchJson<unknown>(`${BASE}/player/${encodeURIComponent(username.toLowerCase())}`, { headers: HEADERS, ...opts });
  return chessComProfileSchema.parse(data);
}

export async function getChessComStats(username: string, opts?: FetchOptions): Promise<Record<string, unknown>> {
  return fetchJson<Record<string, unknown>>(`${BASE}/player/${encodeURIComponent(username.toLowerCase())}/stats`, opts);
}

export async function getChessComArchives(username: string, opts?: FetchOptions): Promise<string[]> {
  const data = await fetchJson<unknown>(`${BASE}/player/${encodeURIComponent(username.toLowerCase())}/games/archives`, { headers: HEADERS, ...opts });
  return archivesSchema.parse(data).archives;
}

export interface ChessComFilters {
  timeClass?: string; // bullet, blitz, rapid, daily
  result?: "win" | "loss" | "draw";
  color?: "white" | "black";
  from?: string; // YYYY-MM-DD
  to?: string; // YYYY-MM-DD
}

export interface NormalizedGame {
  source: "chesscom" | "lichess";
  sourceId: string;
  pgn: string;
  white: string;
  black: string;
  result: string;
  date?: string;
  url?: string;
  timeControl?: string;
  timeClass?: string;
  eco?: string;
  userColor?: "white" | "black";
}

function resultForUser(g: z.infer<typeof chessComGameSchema>, username: string): "win" | "loss" | "draw" {
  const u = username.toLowerCase();
  const white = g.white.username.toLowerCase() === u;
  const mine = white ? g.white.result : g.black.result;
  if (mine === "win") return "win";
  if (["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"].includes(mine)) return "draw";
  // chess.com encodes win for winner, other codes are losses/timeout etc.
  return "loss";
}

export function normalizeChessComGame(g: ChessComGame, username: string): NormalizedGame {
  const u = username.toLowerCase();
  const white = g.white.username.toLowerCase() === u;
  const result = g.white.result === "win" ? "1-0" : g.black.result === "win" ? "0-1" : "1/2-1/2";
  return {
    source: "chesscom",
    sourceId: g.url ?? `${g.end_time ?? 0}-${g.white.username}-${g.black.username}`,
    pgn: g.pgn,
    white: g.white.username,
    black: g.black.username,
    result,
    date: g.end_time ? new Date(g.end_time * 1000).toISOString().slice(0, 10) : undefined,
    url: g.url,
    timeControl: g.time_control,
    timeClass: g.time_class,
    eco: g.eco,
    userColor: white ? "white" : "black",
  };
}

export function filterChessComGames(games: ChessComGame[], username: string, f: ChessComFilters): ChessComGame[] {
  return games.filter((g) => {
    if (f.timeClass && g.time_class !== f.timeClass) return false;
    if (f.result && resultForUser(g, username) !== f.result) return false;
    if (f.color) {
      const isWhite = g.white.username.toLowerCase() === username.toLowerCase();
      if ((f.color === "white") !== isWhite) return false;
    }
    if (g.end_time) {
      const d = new Date(g.end_time * 1000).toISOString().slice(0, 10);
      if (f.from && d < f.from) return false;
      if (f.to && d > f.to) return false;
    }
    return true;
  });
}

/** Fetch games of a given archive month URL (or derive from YYYY/MM). */
export async function getChessComMonthlyGames(archiveUrl: string, opts?: FetchOptions): Promise<ChessComGame[]> {
  const data = await fetchJson<unknown>(archiveUrl, opts);
  return chessComGamesSchema.parse(data).games;
}

export async function fetchChessComGamesByMonth(username: string, year: number, month: number, opts?: FetchOptions): Promise<ChessComGame[]> {
  const mm = String(month).padStart(2, "0");
  const url = `${BASE}/player/${encodeURIComponent(username.toLowerCase())}/games/${year}/${mm}`;
  const res = await fetchWithRetry(url, { ...opts, headers: { ...HEADERS, ...(opts?.headers ?? {}) } });
  return chessComGamesSchema.parse(await res.json()).games;
}
