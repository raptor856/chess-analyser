import { describe, it, expect } from "vitest";
import { parsePgnText, splitPgnGames, exportAnnotatedPgn } from "@/lib/import/pgn";

const SIMPLE = `[Event "Test"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 1-0`;

const PROMO = `[Event "Promo"]
[White "A"]
[Black "B"]
[Result "*"]

1. e4 d5 2. exd5 c6 3. dxc6 a6 4. cxb7 Nc6 5. bxa8=Q *`;

describe("PGN import", () => {
  it("imports a simple PGN", () => {
    const res = parsePgnText(SIMPLE);
    expect(res.errors).toHaveLength(0);
    expect(res.games).toHaveLength(1);
    expect(res.games[0].white).toBe("Alice");
    expect(res.games[0].moveCount).toBe(5);
    expect(res.games[0].complete).toBe(true);
  });

  it("imports a promotion game", () => {
    const res = parsePgnText(PROMO);
    expect(res.errors).toHaveLength(0);
    expect(res.games[0].moveCount).toBe(9);
  });

  it("splits multiple games in one file", () => {
    const res = parsePgnText(SIMPLE + "\n\n" + PROMO);
    expect(res.games).toHaveLength(2);
    expect(res.errors).toHaveLength(0);
  });

  it("reports illegal moves with a clear message", () => {
    const bad = `[White "A"]\n[Black "B"]\n\n1. e4 e5 2. Ke3 *`;
    const res = parsePgnText(bad);
    expect(res.games).toHaveLength(0);
    expect(res.errors[0].message).toMatch(/illégal|invalide/i);
  });

  it("rejects empty input", () => {
    const res = parsePgnText("   ");
    expect(res.games).toHaveLength(0);
    expect(res.errors.length).toBeGreaterThan(0);
  });

  it("warns about missing metadata and incomplete game", () => {
    const res = parsePgnText("1. e4 e5 2. Nf3 *");
    expect(res.games).toHaveLength(1);
    expect(res.games[0].warnings.join(" ")).toMatch(/White/);
    expect(res.games[0].warnings.join(" ")).toMatch(/incomplète/);
  });

  it("exports annotated PGN", () => {
    const out = exportAnnotatedPgn(SIMPLE, {
      headers: { Annotator: "Ultimate Chess Analyzer" },
      moves: [{ san: "e4", comment: "Bon coup", nag: "!" }],
    });
    expect(out).toContain("Annotator");
    expect(out).toContain("! Bon coup");
    expect(out).toContain("1. e4");
  });

  it("splitPgnGames keeps headers", () => {
    expect(splitPgnGames(SIMPLE)).toHaveLength(1);
    expect(splitPgnGames(SIMPLE + "\n" + PROMO)).toHaveLength(2);
  });
});
