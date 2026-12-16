import { describe, it, expect } from "vitest";
import { formatScore, parseBestMove, parseInfoLine, scoreToCp, toWhitePov } from "@/lib/engine/uci";

describe("UCI parsing", () => {
  it("parses a cp info line from White's pov", () => {
    const line = parseInfoLine(
      "info depth 12 seldepth 18 multipv 1 score cp 35 nodes 12345 nps 50000 time 247 pv e2e4 e7e5 g1f3",
      "w"
    );
    expect(line).toEqual({
      multipv: 1, depth: 12, seldepth: 18, nodes: 12345, nps: 50000, time: 247,
      score: { type: "cp", value: 35 }, pv: ["e2e4", "e7e5", "g1f3"],
    });
  });

  it("flips cp score when Black is to move", () => {
    const line = parseInfoLine("info depth 5 score cp 60 nodes 10 nps 1 time 1 pv d2d4", "b");
    expect(line?.score).toEqual({ type: "cp", value: -60 });
  });

  it("flips mate score: Black mates in 3 => -3 for White", () => {
    const line = parseInfoLine("info depth 5 score mate 3 nodes 10 nps 1 time 1 pv a7a8q", "b");
    expect(line?.score).toEqual({ type: "mate", value: -3 });
  });

  it("keeps White mate positive", () => {
    expect(parseInfoLine("info depth 3 score mate 2 pv e1e8", "w")?.score).toEqual({ type: "mate", value: 2 });
  });

  it("ignores info string and lowerbound lines", () => {
    expect(parseInfoLine("info string NNUE evaluation using net", "w")).toBeNull();
    expect(parseInfoLine("info depth 10 score cp 20 lowerbound nodes 1 pv e2e4", "w")).toBeNull();
  });

  it("parses multipv and bestmove", () => {
    expect(parseInfoLine("info depth 4 multipv 2 score cp -15 nodes 5 pv c7c5", "w")?.multipv).toBe(2);
    expect(parseBestMove("bestmove e2e4 ponder e7e5")).toBe("e2e4");
    expect(parseBestMove("bestmove (none)")).toBe("(none)");
  });

  it("formats scores", () => {
    expect(formatScore({ type: "cp", value: 125 })).toBe("+1.25");
    expect(formatScore({ type: "cp", value: -85 })).toBe("-0.85");
    expect(formatScore({ type: "cp", value: 0 })).toBe("0.00");
    expect(formatScore({ type: "mate", value: 3 })).toBe("M3");
    expect(formatScore({ type: "mate", value: -5 })).toBe("-M5");
  });

  it("toWhitePov and scoreToCp clamp", () => {
    expect(toWhitePov({ type: "cp", value: 10 }, "w")).toEqual({ type: "cp", value: 10 });
    expect(toWhitePov({ type: "cp", value: 10 }, "b")).toEqual({ type: "cp", value: -10 });
    expect(scoreToCp({ type: "cp", value: 9999 })).toBe(2000);
    expect(scoreToCp({ type: "mate", value: 1 })).toBeGreaterThan(1500);
    expect(scoreToCp({ type: "mate", value: -1 })).toBeLessThan(-1500);
  });
});
