import { describe, it, expect } from "vitest";
import { detectOpening, searchOpenings, OPENING_COUNT } from "@/lib/stats/openings";
import { computePlayerStats, computeOpeningStats, type AnalyzedGameRecord } from "@/lib/stats/analyzeStats";
import type { GameAnalysis, MoveAnalysis } from "@/lib/analysis/analyzeGame";

function mkMove(ply: number, color: "w" | "b", san: string, category: MoveAnalysis["category"], evalCp: number): MoveAnalysis {
  return {
    ply, moveNumber: Math.ceil(ply / 2), color, san, uci: "e2e4", fenBefore: "", fenAfter: "", evalBefore: { type: "cp", value: 0 },
    evalAfter: { type: "cp", value: evalCp }, bestMove: null, pv: [], alternatives: [], loss: 0,
    category, depth: 10, nodes: 100, nps: 1000, timeMs: 10, accuracy: 100, notes: [], explanation: {} as never,
  };
}

function rec(id: number, white: string, black: string, result: string, moves: MoveAnalysis[], wa: number, ba: number): AnalyzedGameRecord {
  const analysis: GameAnalysis = { moves, whiteAccuracy: wa, blackAccuracy: ba, whiteSummary: {} as never, blackSummary: {} as never, whiteElo: null, blackElo: null, params: {} };
  return { id, pgn: "", white, black, result, date: "2024-11-01", analysis };
}

describe("openings (ECO)", () => {
  it("loads the lichess ECO base", () => {
    expect(OPENING_COUNT).toBeGreaterThan(3000);
  });
  it("detects Italian game and first non-theory move", () => {
    const det = detectOpening(["e4", "e5", "Nf3", "Nc6", "Bc4"]);
    expect(det.eco).toBe("C50");
    expect(det.name).toBe("Italian Game");
    expect(det.firstNonTheoryPly).toBeNull();
    const off = detectOpening(["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "d3", "Be7", "Qe2", "Qq9"].slice(0, 9));
    expect(off.firstNonTheoryPly).toBe(9);
  });
  it("detects Sicilian", () => {
    const det = detectOpening(["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6"]);
    expect(det.eco).toMatch(/^B/);
    expect(det.name).toContain("Sicilian");
  });
  it("reports the first non-theory move", () => {
    const det = detectOpening(["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "d3", "Be7", "Qe2", "Ke7", "Kd1"]);
    expect(det.firstNonTheoryPly).not.toBeNull();
    const unknown = detectOpening(["e4", "e5", "Qh5", "Qe7", "Qxe5"]);
    expect(unknown.firstNonTheoryPly).not.toBeNull();
  });
  it("searches openings", () => {
    expect(searchOpenings("Sicilian").length).toBeGreaterThan(10);
    expect(searchOpenings("B90").some((e) => e.eco === "B90")).toBe(true);
  });
});

describe("player statistics", () => {
  const g1 = rec(1, "Alice", "Bob", "1-0", [
    mkMove(1, "w", "e4", "book", 30), mkMove(2, "b", "c5", "book", 20),
    mkMove(3, "w", "Nf3", "best", 40), mkMove(4, "b", "d6", "good", 30),
    mkMove(5, "w", "d4", "best", 50), mkMove(6, "b", "cxd4", "blunder", 100),
  ], 100, 80);
  const g2 = rec(2, "Bob", "Alice", "1/2-1/2", [
    mkMove(1, "w", "d4", "book", 25), mkMove(2, "b", "d5", "book", 20),
    mkMove(3, "w", "c4", "good", 25), mkMove(4, "b", "e6", "inaccuracy", 20),
  ], 90, 75);

  it("computes results, accuracies, colors and categories", () => {
    const s = computePlayerStats([g1, g2], "Alice")!;
    expect(s.games).toBe(2);
    expect(s.wins).toBe(1);
    expect(s.draws).toBe(1);
    expect(s.losses).toBe(0);
    expect(s.white.wins).toBe(1);
    expect(s.black.draws).toBe(1);
    expect(s.white.avgAccuracy).toBe(100);
    expect(s.black.avgAccuracy).toBe(75);
    expect(s.avgAccuracy).toBe(87.5);
    expect(s.categories.book).toBeGreaterThan(0);
    expect(s.categories.blunder).toBe(0); // blunder was by Bob
    expect(s.errorsPerGame[0].errors).toBe(0);
    expect(s.errorsPerGame[1].errors).toBe(1);
  });

  it("returns null for unknown player", () => {
    expect(computePlayerStats([g1], "Nobody")).toBeNull();
  });

  it("aggregates openings with win/draw/loss rates", () => {
    const ops = computeOpeningStats([g1, g2], "Alice");
    expect(ops.length).toBeGreaterThan(0);
    const total = ops.reduce((n, o) => n + o.games, 0);
    expect(total).toBe(2);
    const sic = ops.find((o) => o.name?.includes("Sicilian"));
    expect(sic).toBeDefined();
    expect(sic!.games).toBe(1);
  });
});
