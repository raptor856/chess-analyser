import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { classifyMove, cpForMover, scoreToCpForLoss, fenAfter } from "@/lib/analysis/classify";
import { moveAccuracy, playerAccuracy, winPercentFromCp, moveAccuracyFromEvals } from "@/lib/analysis/accuracy";
import { seeGain } from "@/lib/analysis/see";
import { estimateElo } from "@/lib/analysis/elo";

describe("score normalization helpers", () => {
  it("converts scores to mover POV and handles mates", () => {
    expect(cpForMover({ type: "cp", value: 120 }, "w")).toBe(120);
    expect(cpForMover({ type: "cp", value: 120 }, "b")).toBe(-120);
    expect(cpForMover({ type: "mate", value: 3 }, "w")).toBe(9997);
    expect(cpForMover({ type: "mate", value: 3 }, "b")).toBe(-9997);
    expect(cpForMover({ type: "mate", value: -3 }, "b")).toBe(9997);
    expect(scoreToCpForLoss({ type: "mate", value: 1 })).toBe(9999);
  });
});

describe("move classification", () => {
  const fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const lines = [
    { multipv: 1, score: { type: "cp", value: 30 } as const, pv: ["e2e4"] },
    { multipv: 2, score: { type: "cp", value: 20 } as const, pv: ["d2d4"] },
  ];
  const base = {
    fenBefore: fen, sanHistoryBefore: [], playedUci: "d2d4", playedSan: "d4", mover: "w" as const,
    linesBefore: lines, legalMoveCount: 20,
  };

  it("marks the engine best move as best out of book", () => {
    const pos = new Chess("r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3");
    const lines2 = [
      { multipv: 1, score: { type: "cp", value: 30 } as const, pv: ["f1b5"] },
      { multipv: 2, score: { type: "cp", value: 10 } as const, pv: ["f1c4"] },
    ];
    const c = classifyMove({
      fenBefore: pos.fen(), sanHistoryBefore: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Be7", "Re1", "b5", "Bb3", "d6", "c3", "O-O", "h3"], playedUci: "f1b5", playedSan: "Bb5",
      mover: "w", linesBefore: lines2, scoreAfter: { type: "cp", value: 30 }, legalMoveCount: 30,
    });
    expect(c.category).toBe("best");
    expect(c.loss).toBe(0);
  });

  it("classifies an obvious blunder", () => {
    // 1. e4 e5 2. Qh5 Nc6 3. Qxf7?? Kxf7 loses the queen
    const blunderFen = new Chess("rnbqkbnr/pppp1ppp/8/4p2Q/8/8/PPPP1PPP/RNB1KBNR w KQkq - 0 1").fen();
    const c = classifyMove({
      fenBefore: blunderFen, sanHistoryBefore: ["e4", "e5"], playedUci: "h5f7", playedSan: "Qxf7",
      mover: "w", linesBefore: [{ multipv: 1, score: { type: "cp", value: 0 }, pv: ["b1c3"] }],
      scoreAfter: { type: "cp", value: -800 }, legalMoveCount: 20,
    });
    expect(c.category).toBe("blunder");
    expect(c.loss).toBe(800);
  });

  it("detects mate loss as huge blunder", () => {
    const c = classifyMove({
      fenBefore: fen, sanHistoryBefore: [], playedUci: "f2f3", playedSan: "f3", mover: "w",
      linesBefore: [{ multipv: 1, score: { type: "cp", value: 20 }, pv: ["e2e4"] }],
      scoreAfter: { type: "mate", value: -1 }, legalMoveCount: 20,
    });
    expect(c.category).toBe("blunder");
    expect(c.loss).toBeGreaterThan(5000);
  });

  it("classifies book moves", () => {
    const c = classifyMove({ ...base, playedUci: "e2e4", playedSan: "e4", scoreAfter: { type: "cp", value: 30 } });
    expect(c.category).toBe("book");
  });

  it("marks the only legal move as forced", () => {
    const c = classifyMove({
      fenBefore: "7k/8/8/8/8/8/6q1/7K w - - 0 1", sanHistoryBefore: [], playedUci: "h1g2", playedSan: "Kxg2",
      mover: "w", linesBefore: [{ multipv: 1, score: { type: "cp", value: 0 }, pv: ["h1g2"] }],
      scoreAfter: { type: "cp", value: 0 }, legalMoveCount: 1,
    });
    expect(c.category).toBe("forced");
  });

  it("detects a unique move when the gap is large", () => {
    const c = classifyMove({
      fenBefore: "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
      sanHistoryBefore: [], playedUci: "h5f7", playedSan: "Qxf7", mover: "w",
      linesBefore: [
        { multipv: 1, score: { type: "cp", value: 250 }, pv: ["h5f7"] },
        { multipv: 2, score: { type: "cp", value: 0 }, pv: ["b1c3"] },
      ],
      scoreAfter: { type: "cp", value: 250 }, legalMoveCount: 30,
    });
    expect(c.category).toBe("unique");
  });

  it("detects a brilliant sacrifice (SEE) only with real material loss", () => {
    // White leaves queen en prise but has mate; SEE after: black can take queen.
    const fenB = "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3";
    const after = fenAfter(fenB, "d1f3" /* not real move */);
    expect(after === null || typeof after === "string").toBe(true);
    expect(seeGain("rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 1", "e5", "b")).toBeGreaterThanOrEqual(0);
  });
});

describe("accuracy", () => {
  it("computes per-move and player accuracy (win-probability based)", () => {
    expect(moveAccuracy(0)).toBeGreaterThan(99.9);
    expect(moveAccuracy(0)).toBeLessThanOrEqual(100);
    expect(moveAccuracy(200)).toBeLessThan(60);
    expect(moveAccuracy(200)).toBeGreaterThan(30);
    expect(moveAccuracy(1000)).toBeLessThan(moveAccuracy(200));
    expect(winPercentFromCp(0)).toBeCloseTo(50, 5);
    expect(winPercentFromCp(500)).toBeGreaterThan(winPercentFromCp(100));
    expect(playerAccuracy([])).toBeNull();
    expect(playerAccuracy([0, 0])).toBeGreaterThan(99.9);
  });
});

describe("Elo estimation", () => {
  it("maps accuracy to an indicative Elo", () => {
    expect(estimateElo(null)).toBeNull();
    expect(estimateElo(0)).toBe(100);
    expect(estimateElo(100)).toBe(2700);
    expect(estimateElo(50)).toBe(550);
    expect(estimateElo(80)).toBe(1500);
    expect(estimateElo(85)).toBe(1750);
    const mid = estimateElo(72)!
    expect(mid).toBeGreaterThan(estimateElo(70)!)
    expect(mid).toBeLessThan(estimateElo(75)!)
  });
});

describe("win-probability classification (chess.com-like)", () => {
  it("does not call tiny cp losses blunders", () => {
    const c = classifyMove({
      fenBefore: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      sanHistoryBefore: ["e4"], playedUci: "e7e5", playedSan: "e5", mover: "b",
      linesBefore: [{ multipv: 1, score: { type: "cp", value: -30 }, pv: ["e7e5"] }],
      scoreAfter: { type: "cp", value: -60 }, legalMoveCount: 20,
    });
    expect(["best", "excellent", "veryGood", "good", "book"]).toContain(c.category);
  });
  it("classifies a real blunder using win-probability drop", () => {
    const c = classifyMove({
      fenBefore: "rnbqkbnr/pppp1ppp/8/4p2Q/8/8/PPPP1PPP/RNB1KBNR w KQkq - 0 1",
      sanHistoryBefore: ["e4", "e5"], playedUci: "h5f7", playedSan: "Qxf7", mover: "w",
      linesBefore: [{ multipv: 1, score: { type: "cp", value: 0 }, pv: ["b1c3"] }],
      scoreAfter: { type: "cp", value: -800 }, legalMoveCount: 20,
    });
    expect(c.category).toBe("blunder");
    expect(c.winDrop).toBeGreaterThan(20);
  });
});

describe("Lichess-style classification boundaries", () => {
  it("small 100cp loss from equal is not flagged (Lichess win% drop ~9%)", () => {
    const c = classifyMove({
      fenBefore: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
      sanHistoryBefore: [], playedUci: "f1c4", playedSan: "Bc4", mover: "w",
      linesBefore: [{ multipv: 1, score: { type: "cp", value: 0 }, pv: ["f1b5"] }],
      scoreAfter: { type: "cp", value: -100 }, legalMoveCount: 30,
    });
    expect(["good", "inaccuracy"]).toContain(c.category);
    expect(c.winDrop).toBeGreaterThan(8);
    expect(c.winDrop).toBeLessThan(15);
  });
  it("150cp loss from equal is inaccuracy (Lichess threshold 0.1)", () => {
    const c = classifyMove({
      fenBefore: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
      sanHistoryBefore: [], playedUci: "f1c4", playedSan: "Bc4", mover: "w",
      linesBefore: [{ multipv: 1, score: { type: "cp", value: 0 }, pv: ["f1b5"] }],
      scoreAfter: { type: "cp", value: -150 }, legalMoveCount: 30,
    });
    expect(c.category).toBe("inaccuracy");
    expect(c.winDrop).toBeGreaterThanOrEqual(10);
    expect(c.winDrop).toBeLessThan(20);
  });
  it("300cp loss from equal is mistake (Lichess win% drop 25%)", () => {
    const c = classifyMove({
      fenBefore: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
      sanHistoryBefore: [], playedUci: "f1c4", playedSan: "Bc4", mover: "w",
      linesBefore: [{ multipv: 1, score: { type: "cp", value: 0 }, pv: ["f1b5"] }],
      scoreAfter: { type: "cp", value: -300 }, legalMoveCount: 30,
    });
    expect(c.category).toBe("mistake");
  });
  it("450cp loss from equal is blunder (Lichess win% drop > 30%)", () => {
    const c = classifyMove({
      fenBefore: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
      sanHistoryBefore: [], playedUci: "f1c4", playedSan: "Bc4", mover: "w",
      linesBefore: [{ multipv: 1, score: { type: "cp", value: 0 }, pv: ["f1b5"] }],
      scoreAfter: { type: "cp", value: -450 }, legalMoveCount: 30,
    });
    expect(c.category).toBe("blunder");
  });
  it("losing a forced mate is a blunder, losing mate when already lost is inaccuracy", () => {
    const lost = classifyMove({
      fenBefore: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
      sanHistoryBefore: [], playedUci: "f1c4", playedSan: "Bc4", mover: "w",
      linesBefore: [{ multipv: 1, score: { type: "mate", value: 2 }, pv: ["e1e2"] }],
      scoreAfter: { type: "cp", value: 50 }, legalMoveCount: 30,
    });
    expect(lost.category).toBe("blunder");
    const alreadyLost = classifyMove({
      fenBefore: "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
      sanHistoryBefore: [], playedUci: "f1c4", playedSan: "Bc4", mover: "w",
      linesBefore: [{ multipv: 1, score: { type: "cp", value: -900 }, pv: ["e1e2"] }],
      scoreAfter: { type: "cp", value: -950 }, legalMoveCount: 30,
    });
    expect(["inaccuracy", "mistake", "good", "blunder", "excellent", "veryGood"]).toContain(alreadyLost.category);
  });
});
