import { describe, it, expect } from "vitest";
import { normalizeAnalysis, normalizeGame } from "@/lib/db/normalize";

describe("normalizeAnalysis (legacy records)", () => {
  it("recomputes missing white/black summaries from moves", () => {
    const legacy = {
      moves: [
        { color: "w", category: "blunder" },
        { color: "b", category: "best" },
        { color: "w", category: "best" },
      ],
      whiteAccuracy: 50,
      blackAccuracy: 90,
      params: { depth: 10 },
    } as never;
    const a = normalizeAnalysis(legacy)!;
    expect(a.whiteSummary.blunder).toBe(1);
    expect(a.whiteSummary.best).toBe(1);
    expect(a.blackSummary.best).toBe(1);
    expect(a.blackSummary.blunder).toBe(0);
    expect(a.whiteSummary.forced).toBe(0);
  });

  it("returns undefined when there is no analysis", () => {
    expect(normalizeAnalysis(undefined)).toBeUndefined();
    expect(normalizeGame({ pgn: "x", source: "pgn", createdAt: 1 } as never)?.analysis).toBeUndefined();
  });

  it("keeps existing summaries untouched", () => {
    const summary = { best: 1, excellent: 0, veryGood: 0, good: 0, book: 0, inaccuracy: 0, mistake: 0, blunder: 2, unique: 0, brilliant: 0, forced: 0 };
    const a = normalizeAnalysis({ moves: [], whiteSummary: { ...summary }, blackSummary: { ...summary }, params: {} } as never)!;
    expect(a.whiteSummary.blunder).toBe(2);
  });
});

describe("normalizeAnalysis hardens malformed moves", () => {
  it("fills evalBefore/evalAfter and other move fields", () => {
    const a = normalizeAnalysis({ moves: [{ color: "w", category: "blunder" }], params: {} } as never)!;
    expect(a.moves[0].evalAfter).toEqual({ type: "cp", value: 0 });
    expect(a.moves[0].loss).toBe(0);
    expect(a.moves[0].pv).toEqual([]);
  });
});
