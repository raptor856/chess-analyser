import { describe, it, expect } from "vitest";
import { analyzeGame, type Analyzer } from "@/lib/analysis/analyzeGame";
import type { EngineLine } from "@/lib/engine/uci";

const PGN = `[Event "T"]\n[White "A"]\n[Black "B"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0`;

function fakeAnalyzer(delayMs: number): Analyzer & { calls: number; maxActive: number } {
  let active = 0;
  const a = {
    calls: 0,
    maxActive: 0,
    size: 3,
    async analyze(fen: string, turn: "w" | "b") {
      a.calls++;
      active++;
      a.maxActive = Math.max(a.maxActive, active);
      await new Promise((r) => setTimeout(r, delayMs));
      active--;
      const line: EngineLine = { multipv: 1, depth: 5, nodes: 100, nps: 1, time: 1, score: { type: "cp", value: 20 }, pv: ["e2e4"] };
      return { bestMove: "e2e4", lines: [line], finalLines: [line] };
    },
  };
  return a;
}

describe("analyzeGame parallel pool", () => {
  it("uses the pool concurrency and returns a move per ply", async () => {
    const fake = fakeAnalyzer(10);
    const res = await analyzeGame(PGN, fake, { depth: 5, multiPV: 1 });
    expect(res.moves.length).toBe(6);
    expect(fake.calls).toBe(7);
    expect(fake.maxActive).toBeGreaterThan(1);
    expect(fake.maxActive).toBeLessThanOrEqual(3);
    expect(res.whiteSummary).toBeDefined();
    expect(res.blackSummary).toBeDefined();
  });
});
