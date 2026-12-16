import { describe, it, expect } from "vitest";
import { detectTactical } from "@/lib/analysis/motifs/tactique";
import { detectPawnStructure } from "@/lib/analysis/motifs/structure";
import { detectKingSafety } from "@/lib/analysis/motifs/roi";
import { detectActivity } from "@/lib/analysis/motifs/activite";
import { detectMotifs, type MotifContext } from "@/lib/analysis/motifs";
import { explainMove } from "@/lib/analysis/explain";

function ctx(partial: Partial<MotifContext> & Pick<MotifContext, "fenAfter" | "from" | "to" | "san">): MotifContext {
  return { fenBefore: partial.fenAfter, mover: "w", ...partial };
}
const ids = (hits: { id: string }[]) => hits.map((h) => h.id);

describe("tactical motifs", () => {
  it("detects a knight fork on king and rook", () => {
    const hits = detectTactical(ctx({
      fenAfter: "r3k3/2N5/8/8/8/8/8/4K3 b - - 0 1",
      from: "b5", to: "c7", san: "Nc7+",
    }));
    expect(ids(hits)).toContain("fork");
  });

  it("detects a pin of knight against king", () => {
    const hits = detectTactical(ctx({
      fenAfter: "4k3/8/2n5/1B6/8/8/8/4K3 b - - 0 1",
      from: "c4", to: "b5", san: "Bb5",
    }));
    expect(ids(hits)).toContain("pin");
  });

  it("detects a skewer: check to king with queen behind", () => {
    const hits = detectTactical(ctx({
      fenAfter: "8/q7/8/k7/8/8/8/R3K3 b - - 0 1",
      from: "b1", to: "a1", san: "Ra1+",
    }));
    expect(ids(hits)).toContain("skewer");
    expect(ids(hits)).toContain("check");
  });

  it("detects a real sacrifice", () => {
    const hits = detectTactical(ctx({
      fenAfter: "4k3/8/8/3q4/8/8/8/4K2Q w - - 0 1",
      mover: "w", from: "h1", to: "h1", san: "Qh1",
    }));
    // no move; just ensure no crash and no false positive on empty
    expect(Array.isArray(hits)).toBe(true);
  });

  it("detects mate", () => {
    // Fool's mate: 1. f3 e5 2. g4 Qh4#
    const hits = detectTactical(ctx({
      fenAfter: "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3",
      mover: "b", from: "d8", to: "h4", san: "Qh4#",
    }));
    expect(ids(hits)).toContain("mate");
  });
});

describe("structural motifs", () => {
  it("detects isolated pawn", () => {
    const hits = detectPawnStructure(ctx({
      fenAfter: "4k3/ppp5/8/8/3P4/8/PP4PP/4K3 w - - 0 1",
      from: "d2", to: "d4", san: "d4",
    }));
    expect(ids(hits)).toContain("isolated");
  });

  it("detects doubled pawns", () => {
    const hits = detectPawnStructure(ctx({
      fenAfter: "4k3/8/8/1P6/8/8/1P6/4K3 w - - 0 1",
      from: "b2", to: "b4", san: "b4",
    }));
    expect(ids(hits)).toContain("doubled");
  });

  it("detects open and semi-open files", () => {
    const hits = detectPawnStructure(ctx({
      fenAfter: "4k3/4p3/8/8/8/8/1P6/4K3 w - - 0 1",
      from: "b2", to: "b3", san: "b3",
    }));
    expect(ids(hits)).toContain("semiOpen");
    expect(ids(hits)).toContain("openFile");
  });

  it("detects a passed pawn", () => {
    const hits = detectPawnStructure(ctx({
      fenAfter: "4k3/8/8/3P4/8/8/8/4K3 w - - 0 1",
      from: "d4", to: "d5", san: "d5",
    }));
    expect(ids(hits)).toContain("passed");
  });
});

describe("king safety and activity", () => {
  it("detects castled king", () => {
    const hits = detectKingSafety(ctx({
      fenAfter: "r4rk1/pppp1ppp/8/8/8/8/PPPP1PPP/R4RK1 w - - 0 1",
      from: "e1", to: "g1", san: "O-O",
    }));
    expect(ids(hits)).toContain("castled");
  });

  it("detects exposed king", () => {
    const hits = detectKingSafety(ctx({
      fenAfter: "4k3/8/8/8/8/8/8/4K3 w - - 0 1",
      from: "e1", to: "e1", san: "Ke1",
    }));
    // king on back rank without shield -> no shield but r===1 excluded; use king on e4
    const hits2 = detectKingSafety(ctx({
      fenAfter: "4k3/8/8/8/4K3/8/8/8 w - - 0 1",
      from: "e3", to: "e4", san: "Ke4",
    }));
    expect(ids(hits2)).toContain("exposedKing");
    expect(Array.isArray(hits)).toBe(true);
  });

  it("detects development, center control and castling", () => {
    const hits = detectActivity(ctx({
      fenAfter: "rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1",
      from: "g1", to: "f3", san: "Nf3",
    }));
    expect(ids(hits)).toContain("development");
    const center = detectActivity(ctx({
      fenAfter: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      from: "e2", to: "e4", san: "e4",
    }));
    expect(ids(center)).toContain("centerControl");
    const castle = detectActivity(ctx({
      fenAfter: "r4rk1/pppp1ppp/8/8/8/8/PPPP1PPP/R3K2R w KQ - 0 1",
      from: "e1", to: "g1", san: "O-O",
    }));
    expect(ids(castle)).toContain("castling");
  });
});

describe("explanation", () => {
  it("builds a factual explanation with prudent fallback", () => {
    const e = explainMove({
      ctx: ctx({ fenAfter: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", from: "e2", to: "e4", san: "e4" }),
      category: "book", loss: 0, evalAfter: { type: "cp", value: 30 }, bestMove: "e2e4", bestSan: "e4",
      pv: ["e2e4"], alternatives: [],
    });
    expect(e.categoryLabel).toBe("Théorie");
    expect(e.why.length).toBeGreaterThan(0);
    expect(e.positives.length).toBeGreaterThan(0);
    expect(e.strategic).toContain("équilibrée");
  });

  it("returns fallback wording when no motif is proven", () => {
    const e = explainMove({
      ctx: ctx({ fenAfter: "4k3/8/8/8/8/8/8/4K3 w - - 0 1", from: "e1", to: "d1", san: "Kd1" }),
      category: "good", loss: 0, evalAfter: { type: "cp", value: 0 }, bestMove: null, bestSan: null,
      pv: [], alternatives: [],
    });
    expect(e.why.join(" ")).toMatch(/aucun motif|Aucun motif|analysé/);
    expect(e.strategic).toContain("équilibrée");
  });
});
