import type { GameAnalysis } from "@/lib/analysis/analyzeGame";
import type { MoveCategory } from "@/lib/analysis/classify";
import { detectOpening } from "./openings";

export interface AnalyzedGameRecord {
  id?: number;
  pgn: string;
  white?: string;
  black?: string;
  result?: string;
  date?: string;
  player?: string;
  analysis: GameAnalysis;
}

export interface PlayerStats {
  games: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number | null;
  white: { wins: number; losses: number; draws: number; avgAccuracy: number | null };
  black: { wins: number; losses: number; draws: number; avgAccuracy: number | null };
  avgAccuracy: number | null;
  avgEval: number | null;
  categories: Record<MoveCategory, number>;
  errorsPerGame: { gameId: number; errors: number }[];
  accuracyOverTime: { date?: string; label: string; white: number | null; black: number | null }[];
}

const ALL_CATEGORIES: MoveCategory[] = [
  "best", "excellent", "veryGood", "good", "book",
  "inaccuracy", "mistake", "blunder", "unique", "brilliant", "forced",
];

export function computePlayerStats(games: AnalyzedGameRecord[], player: string): PlayerStats | null {
  const u = player.toLowerCase();
  const mine = games.filter(
    (g) => g.white?.toLowerCase() === u || g.black?.toLowerCase() === u
  );
  if (mine.length === 0) return null;

  let wins = 0, losses = 0, draws = 0;
  const white = { wins: 0, losses: 0, draws: 0, accs: [] as number[] };
  const black = { wins: 0, losses: 0, draws: 0, accs: [] as number[] };
  const categories = Object.fromEntries(ALL_CATEGORIES.map((c) => [c, 0])) as Record<MoveCategory, number>;
  const accs: number[] = [];
  let evalSum = 0, evalCount = 0;
  const errorsPerGame: { gameId: number; errors: number }[] = [];
  const accuracyOverTime: PlayerStats["accuracyOverTime"] = [];

  for (const g of mine) {
    const isWhite = g.white?.toLowerCase() === u;
    const color = isWhite ? "w" : "b";
    const res = g.result === "1/2-1/2" ? "draw" : isWhite ? (g.result === "1-0" ? "win" : "loss") : (g.result === "0-1" ? "win" : "loss");
    if (res === "win") wins++; else if (res === "loss") losses++; else draws++;
    const bucket = isWhite ? white : black;
    if (res === "win") bucket.wins++; else if (res === "loss") bucket.losses++; else bucket.draws++;
    const acc = isWhite ? g.analysis.whiteAccuracy : g.analysis.blackAccuracy;
    if (acc !== null) {
      bucket.accs.push(acc);
      accs.push(acc);
      accuracyOverTime.push({ date: g.date, label: g.date ?? `#${g.id ?? accuracyOverTime.length + 1}`, white: isWhite ? acc : null, black: isWhite ? null : acc });
    }
    let errors = 0;
    for (const m of g.analysis.moves) {
      if (m.color !== color) continue;
      categories[m.category]++;
      if (m.category === "inaccuracy" || m.category === "mistake" || m.category === "blunder") errors++;
      if (m.evalAfter?.type === "cp") { evalSum += (m.color === "w" ? m.evalAfter.value : -m.evalAfter.value); evalCount++; }
    }
    errorsPerGame.push({ gameId: g.id ?? errorsPerGame.length + 1, errors });
  }
  const avg = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  return {
    games: mine.length,
    wins, losses, draws,
    winRate: mine.length ? wins / mine.length : null,
    white: { wins: white.wins, losses: white.losses, draws: white.draws, avgAccuracy: avg(white.accs) },
    black: { wins: black.wins, losses: black.losses, draws: black.draws, avgAccuracy: avg(black.accs) },
    avgAccuracy: avg(accs),
    avgEval: evalCount ? evalSum / evalCount : null,
    categories,
    errorsPerGame,
    accuracyOverTime,
  };
}

export interface OpeningStats {
  eco: string | null;
  name: string | null;
  line: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  winRate: number;
  drawRate: number;
  lossRate: number;
  avgEval: number | null;
  errors: number;
  firstNonTheoryPly: number | null;
  inaccuracyCount: number;
  mistakeCount: number;
  blunderCount: number;
}

export function computeOpeningStats(games: AnalyzedGameRecord[], player: string): OpeningStats[] {
  const u = player.toLowerCase();
  const map = new Map<string, OpeningStats & { evalSum: number; evalCount: number }>();
  for (const g of games) {
    if (g.white?.toLowerCase() !== u && g.black?.toLowerCase() !== u) continue;
    const isWhite = g.white?.toLowerCase() === u;
    const sans = g.analysis.moves.map((m) => m.san);
    const det = detectOpening(sans);
    const key = `${det.eco ?? "?"}|${det.name ?? "?"}`;
    let row = map.get(key);
    if (!row) {
      row = {
        eco: det.eco, name: det.name, line: sans.slice(0, Math.max(det.matchedPlies, 1)).join(" "),
        games: 0, wins: 0, draws: 0, losses: 0, winRate: 0, drawRate: 0, lossRate: 0,
        avgEval: null, errors: 0, firstNonTheoryPly: det.firstNonTheoryPly, evalSum: 0, evalCount: 0, inaccuracyCount: 0, mistakeCount: 0, blunderCount: 0,
      };
      map.set(key, row);
    }
    row.games++;
    const res = g.result === "1/2-1/2" ? "draw" : isWhite ? (g.result === "1-0" ? "win" : "loss") : (g.result === "0-1" ? "win" : "loss");
    if (res === "win") row.wins++; else if (res === "loss") row.losses++; else row.draws++;
    const lastEval = g.analysis.moves[Math.min(det.matchedPlies, g.analysis.moves.length) - 1]?.evalAfter;
    if (lastEval?.type === "cp") { row.evalSum += isWhite ? lastEval.value : -lastEval.value; row.evalCount++; }
    for (const m of g.analysis.moves) {
      if (m.color !== (isWhite ? "w" : "b")) continue;
      if (m.category === "inaccuracy") { row.errors++; row.inaccuracyCount++; }
      else if (m.category === "mistake") { row.errors++; row.mistakeCount++; }
      else if (m.category === "blunder") { row.errors++; row.blunderCount++; }
    }
  }
  return [...map.values()].map((r) => ({
    ...r,
    winRate: r.games ? r.wins / r.games : 0,
    drawRate: r.games ? r.draws / r.games : 0,
    lossRate: r.games ? r.losses / r.games : 0,
    avgEval: r.evalCount ? r.evalSum / r.evalCount : null,
  }));
}
