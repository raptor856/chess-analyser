import { z } from "zod";
import { fetchJson, fetchWithRetry, type FetchOptions } from "./http";
import type { NormalizedGame } from "./chesscom";

const BASE = "https://lichess.org";

export const lichessUserSchema = z.object({
  id: z.string(),
  username: z.string(),
  title: z.string().optional(),
  online: z.boolean().optional(),
  perfs: z.record(z.string(), z.object({ rating: z.number().optional(), games: z.number().optional() })).optional(),
  createdAt: z.number().optional(),
  seenAt: z.number().optional(),
  playTime: z.union([z.number(), z.object({ total: z.number().optional(), tv: z.number().optional() })]).optional(),
  count: z.object({ all: z.number().optional(), rated: z.number().optional(), ai: z.number().optional() }).optional(),
}).passthrough();

export type LichessUser = z.infer<typeof lichessUserSchema>;

export async function getLichessUser(username: string, opts?: FetchOptions): Promise<LichessUser> {
  const data = await fetchJson<unknown>(`${BASE}/api/user/${encodeURIComponent(username)}`, opts);
  return lichessUserSchema.parse(data);
}

export interface LichessExportParams {
  max?: number;
  perfType?: string; // bullet, blitz, rapid, classical, correspondence
  rated?: boolean;
  color?: "white" | "black";
  since?: number; // ms
  until?: number;
  vs?: string;
  pgnInJson?: boolean;
}

export function lichessGamesUrl(username: string, p: LichessExportParams): string {
  const q = new URLSearchParams();
  if (p.max) q.set("max", String(p.max));
  if (p.perfType) q.set("perfType", p.perfType);
  if (p.rated !== undefined) q.set("rated", String(p.rated));
  if (p.color) q.set("color", p.color);
  if (p.since) q.set("since", String(p.since));
  if (p.until) q.set("until", String(p.until));
  if (p.vs) q.set("vs", p.vs);
  q.set("pgnInJson", "true");
  q.set("clocks", "false");
  q.set("evals", "false");
  q.set("opening", "true");
  return `${BASE}/api/games/user/${encodeURIComponent(username)}?${q.toString()}`;
}

/** Stream games as NDJSON (one JSON object per line), invoking onGame for each parsed game. */
export async function streamLichessGames(
  username: string,
  p: LichessExportParams,
  onGame: (g: NormalizedGame) => void | Promise<void>,
  opts?: FetchOptions
): Promise<number> {
  const res = await fetchWithRetry(lichessGamesUrl(username, p), {
    ...opts,
    headers: { Accept: "application/x-ndjson", ...(opts?.headers ?? {}) },
  });
  if (!res.body) throw new Error("Réponse Lichess vide");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let count = 0;
  const handleLine = async (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const raw = JSON.parse(trimmed) as Record<string, unknown>;
    const game = normalizeLichessGame(raw);
    if (game) {
      await onGame(game);
      count++;
    }
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 1);
      await handleLine(line);
    }
  }
  if (buffer.trim()) await handleLine(buffer);
  return count;
}

export function normalizeLichessGame(raw: Record<string, unknown>): NormalizedGame | null {
  if (typeof raw.pgn !== "string" || typeof raw.id !== "string") return null;
  const players = raw.players as { white?: { user?: { name?: string } }; black?: { user?: { name?: string } } } | undefined;
  const white = players?.white?.user?.name ?? "?";
  const black = players?.black?.user?.name ?? "?";
  const winner = raw.winner as string | undefined;
  const result = winner === "white" ? "1-0" : winner === "black" ? "0-1" : "1/2-1/2";
  const speed = raw.speed as string | undefined;
  const perf = raw.perf as string | undefined;
  const opening = raw.opening as { eco?: string } | undefined;
  return {
    source: "lichess",
    sourceId: raw.id,
    pgn: raw.pgn,
    white,
    black,
    result,
    date: typeof raw.createdAt === "number" ? new Date(raw.createdAt).toISOString().slice(0, 10) : undefined,
    url: `https://lichess.org/${raw.id}`,
    timeControl: raw.clock ? `${raw.clock}+${raw.increment ?? 0}` : undefined,
    timeClass: speed ?? perf,
    eco: opening?.eco,
  };
}

/** Parse a PGN export (multiple games) into PGN strings. */
export function splitLichessPgnExport(text: string): string[] {
  return text.split(/\n\s*\n(?=\[Event )/).map((s) => s.trim()).filter(Boolean);
}
