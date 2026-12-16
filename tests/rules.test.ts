import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { applyMove, isValidFen, needsPromotion, START_FEN } from "@/lib/chess/rules";
import { formatSan } from "@/lib/chess/notation";

describe("chess rules wrapper", () => {
  it("validates FEN", () => {
    expect(isValidFen(START_FEN)).toBe(true);
    expect(isValidFen("not a fen")).toBe(false);
    expect(isValidFen("8/8/8/8/8/8/8/8 w - - 0 1")).toBe(false);
  });

  it("detects promotion and applies it", () => {
    const fen = new Chess("8/P7/8/8/8/8/8/K6k w - - 0 1").fen();
    expect(needsPromotion(fen, "a7", "a8")).toBe(true);
    const res = applyMove(fen, "a7", "a8", "q");
    expect(res.ok).toBe(true);
    expect(res.san).toBe("a8=Q+");
    expect(res.fen).toContain("Q7");
  });

  it("requires promotion piece for a pawn reaching last rank", () => {
    const fen = new Chess("8/P7/8/8/8/8/8/K6k w - - 0 1").fen();
    const res = applyMove(fen, "a7", "a8");
    expect(res.ok).toBe(false);
    expect(res.promotion).toBe(true);
  });

  it("handles castling", () => {
    const fen = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";
    const res = applyMove(fen, "e1", "g1");
    expect(res.ok).toBe(true);
    expect(res.san).toBe("O-O");
    const next = new Chess(res.fen!);
    expect(next.get("f1")?.type).toBe("r");
    expect(next.get("g1")?.type).toBe("k");
  });

  it("handles en passant", () => {
    const c = new Chess();
    c.move("e4"); c.move("a6"); c.move("e5"); c.move("d5");
    const fen = c.fen();
    const res = applyMove(fen, "e5", "d6");
    expect(res.ok).toBe(true);
    expect(res.san).toBe("exd6");
    const next = new Chess(res.fen!);
    expect(next.get("d5")).toBeUndefined();
  });

  it("rejects illegal moves", () => {
    expect(applyMove(START_FEN, "e2", "e5").ok).toBe(false);
  });

  it("formats French notation", () => {
    expect(formatSan("Nf3", "fr")).toBe("Cf3");
    expect(formatSan("Qxd5+", "fr")).toBe("Dxd5+");
    expect(formatSan("Kxe7", "fr")).toBe("Rxe7");
    expect(formatSan("O-O", "fr")).toBe("O-O");
    expect(formatSan("Nf3", "intl")).toBe("Nf3");
  });
});
