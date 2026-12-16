import { z } from "zod";
import { Chess } from "chess.js";
import { isValidFen } from "@/lib/chess/rules";

export interface ParsedGame {
  pgn: string;
  white?: string;
  black?: string;
  result?: string;
  date?: string;
  event?: string;
  eco?: string;
  opening?: string;
  moveCount: number;
  complete: boolean;
  warnings: string[];
}

export interface ImportIssue {
  index: number;
  message: string;
}

export interface ParsePgnResult {
  games: ParsedGame[];
  errors: ImportIssue[];
}

const pgnSchema = z.object({
  pgn: z.string().trim().min(1, "PGN vide"),
});

/** Split a multi-game PGN text into individual game blocks. */
export function splitPgnGames(text: string): string[] {
  const cleaned = text.replace(/\r\n/g, "\n").trim();
  if (!cleaned) return [];
  const lines = cleaned.split("\n");
  const chunks: string[][] = [];
  let current: string[] = [];
  let seenMoves = false;
  for (const line of lines) {
    const isHeader = /^\[[A-Za-z0-9_]+\s+".*"\]\s*$/.test(line.trim());
    if (isHeader && seenMoves) {
      chunks.push(current);
      current = [];
      seenMoves = false;
    }
    if (!isHeader && line.trim() && !line.trim().startsWith("[")) seenMoves = true;
    current.push(line);
  }
  if (current.some((l) => l.trim())) chunks.push(current);
  return chunks.map((c) => c.join("\n").trim()).filter(Boolean);
}

function validateOne(raw: string): { game?: ParsedGame; error?: string } {
  const parsed = pgnSchema.safeParse({ pgn: raw });
  if (!parsed.success) return { error: "PGN vide ou invalide" };
  const chess = new Chess();
  try {
    chess.loadPgn(raw);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { error: `PGN invalide ou coup illégal : ${msg}` };
  }
  const fenHeader = chess.header().FEN;
  if (fenHeader && !isValidFen(fenHeader)) return { error: "Position FEN invalide dans l'en-tête" };
  const moves = chess.history({ verbose: true });
  if (moves.length === 0) return { error: "Partie sans coups" };
  const h = chess.header();
  const warnings: string[] = [];
  if (!h.White || h.White === "?") warnings.push("Métadonnée White manquante");
  if (!h.Black || h.Black === "?") warnings.push("Métadonnée Black manquante");
  const result = h.Result ?? "*";
  if (result === "*") warnings.push("Partie incomplète (résultat inconnu)");
  const pgn = chess.pgn({ maxWidth: 80, newline: "\n" });
  return {
    game: {
      pgn,
      white: h.White || undefined,
      black: h.Black || undefined,
      result,
      date: h.Date && h.Date !== "????.??.??" ? h.Date : undefined,
      event: h.Event && h.Event !== "?" ? h.Event : undefined,
      eco: h.ECO || undefined,
      opening: h.Opening || undefined,
      moveCount: moves.length,
      complete: result !== "*",
      warnings,
    },
  };
}

export function parsePgnText(text: string): ParsePgnResult {
  const blocks = splitPgnGames(text);
  const games: ParsedGame[] = [];
  const errors: ImportIssue[] = [];
  if (blocks.length === 0) {
    errors.push({ index: 0, message: "Aucune partie trouvée dans le texte" });
    return { games, errors };
  }
  blocks.forEach((block, index) => {
    const res = validateOne(block);
    if (res.error) errors.push({ index, message: res.error });
    else if (res.game) games.push(res.game);
  });
  return { games, errors };
}

export interface ExportAnnotation {
  san: string;
  comment?: string;
  nag?: string;
}

/** Export a game to PGN, optionally with annotations (NAG and comments). */
export function exportAnnotatedPgn(
  pgn: string,
  annotations?: { headers?: Record<string, string>; moves?: ExportAnnotation[] }
): string {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const history = chess.history({ verbose: true });
  const out = new Chess(chess.header().FEN ?? undefined);
  for (const [k, v] of Object.entries({ ...chess.header(), ...(annotations?.headers ?? {}) })) {
    if (v) out.setHeader(k, v);
  }
  for (let i = 0; i < history.length; i++) {
    const m = history[i];
    out.move({ from: m.from, to: m.to, promotion: m.promotion });
    const ann = annotations?.moves?.[i];
    if (ann?.comment || ann?.nag) out.setComment([ann.nag, ann.comment].filter(Boolean).join(" "));
  }
  return out.pgn({ maxWidth: 80, newline: "\n" });
}
