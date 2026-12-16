import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  filterChessComGames,
  getChessComArchives, getChessComMonthlyGames, getChessComProfile, normalizeChessComGame,
} from "@/lib/import/chesscom";
import { getLichessUser, lichessGamesUrl, normalizeLichessGame, streamLichessGames } from "@/lib/import/lichess";
import { fetchWithRetry, HttpError } from "@/lib/import/http";

const fix = (name: string) => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");

function mockFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => handler(String(input), init)) as typeof fetch;
}

describe("Chess.com API", () => {
  it("parses profile fixture", async () => {
    const f = mockFetch(() => new Response(fix("chesscom-profile.json"), { status: 200 }));
    const p = await getChessComProfile("Hikaru", { fetchImpl: f });
    expect(p.username).toBe("Hikaru");
    expect(p.title).toBe("GM");
  });

  it("parses archives fixture", async () => {
    const f = mockFetch(() => new Response(fix("chesscom-archives.json"), { status: 200 }));
    const a = await getChessComArchives("hikaru", { fetchImpl: f });
    expect(a).toHaveLength(2);
  });

  it("normalizes games and filters by cadence/result/color/date", async () => {
    const f = mockFetch(() => new Response(fix("chesscom-games-2024-11.json"), { status: 200 }));
    const games = await getChessComMonthlyGames("https://api.chess.com/pub/player/hikaru/games/2024/11", { fetchImpl: f });
    expect(games).toHaveLength(3);
    expect(filterChessComGames(games, "Hikaru", { timeClass: "blitz" })).toHaveLength(2);
    expect(filterChessComGames(games, "Hikaru", { result: "win" })).toHaveLength(2);
    expect(filterChessComGames(games, "Hikaru", { color: "black" })).toHaveLength(1);
    expect(filterChessComGames(games, "Hikaru", { from: "2024-11-03", to: "2024-11-03" })).toHaveLength(1);
    const n = normalizeChessComGame(games[1], "Hikaru");
    expect(n.white).toBe("Opponent2");
    expect(n.userColor).toBe("black");
    expect(n.result).toBe("0-1");
  });

  it("handles retry on 429 then success", async () => {
    let calls = 0;
    const f = mockFetch(() => {
      calls++;
      if (calls === 1) return new Response("slow down", { status: 429, headers: { "Retry-After": "0" } });
      return new Response(fix("chesscom-profile.json"), { status: 200 });
    });
    const p = await getChessComProfile("hikaru", { fetchImpl: f, retryDelayMs: 1 });
    expect(p.username).toBe("Hikaru");
    expect(calls).toBe(2);
  });

  it("throws clear 404 error", async () => {
    const f = mockFetch(() => new Response("not found", { status: 404 }));
    await expect(getChessComProfile("unknown", { fetchImpl: f, attempts: 1 })).rejects.toBeInstanceOf(HttpError);
    await expect(getChessComProfile("unknown", { fetchImpl: f, attempts: 1 })).rejects.toThrow(/404/);
  });

  it("gives up after max attempts on persistent 429", async () => {
    const f = mockFetch(() => new Response("slow", { status: 429 }));
    await expect(fetchWithRetry("https://x", { fetchImpl: f, attempts: 2, retryDelayMs: 1 })).rejects.toThrow(/429/);
  });
});

describe("Lichess API", () => {
  it("parses user fixture", async () => {
    const f = mockFetch(() => new Response(fix("lichess-user.json"), { status: 200 }));
    const u = await getLichessUser("LichessUser", { fetchImpl: f });
    expect(u.username).toBe("LichessUser");
    expect(u.perfs?.blitz?.rating).toBe(2500);
  });

  it("builds export URL with filters", () => {
    const url = lichessGamesUrl("foo", { max: 10, perfType: "blitz", color: "white", since: 1000 });
    expect(url).toContain("max=10");
    expect(url).toContain("perfType=blitz");
    expect(url).toContain("color=white");
    expect(url).toContain("since=1000");
  });

  it("streams NDJSON games", async () => {
    const body = new Response(fix("lichess-games.ndjson"), { status: 200 }).body!;
    const f = mockFetch(() => new Response(body, { status: 200 }));
    const got: ReturnType<typeof normalizeLichessGame>[] = [];
    const count = await streamLichessGames("LichessUser", { max: 2 }, (g) => { got.push(g); }, { fetchImpl: f });
    expect(count).toBe(2);
    expect(got[0]?.white).toBe("LichessUser");
    expect(got[0]?.result).toBe("1-0");
    expect(got[1]?.result).toBe("1/2-1/2");
  });
});
