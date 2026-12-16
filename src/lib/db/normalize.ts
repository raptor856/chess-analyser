import type { StoredGame } from "./index";
import type { GameAnalysis, MoveAnalysis } from "@/lib/analysis/analyzeGame";
import { estimateElo } from "@/lib/analysis/elo";
import type { MoveCategory } from "@/lib/analysis/classify";

const CATEGORY_KEYS: MoveCategory[] = [
  "best", "excellent", "veryGood", "good", "book", "inaccuracy", "mistake", "blunder", "unique", "brilliant", "forced",
];

function emptySummary(): Record<MoveCategory, number> {
  return Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0])) as Record<MoveCategory, number>;
}

/** Make sure an analysis loaded from old IndexedDB data has every field current UI code expects. */
export function normalizeAnalysis(a: Partial<GameAnalysis> | undefined | null): GameAnalysis | undefined {
  if (!a || !Array.isArray(a.moves)) return undefined;
  const moves = (a.moves as Partial<MoveAnalysis>[]).map((m) => ({
    ...m,
    color: m.color === "b" ? "b" : "w",
    category: (m.category ?? "good") as MoveCategory,
    evalBefore: m.evalBefore ?? { type: "cp", value: 0 },
    evalAfter: m.evalAfter ?? { type: "cp", value: 0 },
    pv: Array.isArray(m.pv) ? m.pv : [],
    alternatives: Array.isArray(m.alternatives) ? m.alternatives : [],
    loss: typeof m.loss === "number" ? m.loss : 0,
    depth: m.depth ?? 0,
    nodes: m.nodes ?? 0,
    nps: m.nps ?? 0,
    timeMs: m.timeMs ?? 0,
    accuracy: m.accuracy ?? 0,
    notes: m.notes ?? [],
    explanation: m.explanation ?? ({} as MoveAnalysis["explanation"]),
  })) as MoveAnalysis[];
  let whiteSummary = a.whiteSummary;
  let blackSummary = a.blackSummary;
  if (!whiteSummary || typeof whiteSummary !== "object" || !("blunder" in whiteSummary)) {
    whiteSummary = emptySummary();
    for (const m of moves) if (m.color === "w" && m.category in whiteSummary) whiteSummary[m.category]++;
  }
  if (!blackSummary || typeof blackSummary !== "object" || !("blunder" in blackSummary)) {
    blackSummary = emptySummary();
    for (const m of moves) if (m.color === "b" && m.category in blackSummary) blackSummary[m.category]++;
  }
  // Fill any missing category keys
  for (const k of CATEGORY_KEYS) {
    if (typeof whiteSummary[k] !== "number") whiteSummary = { ...whiteSummary, [k]: 0 };
    if (typeof blackSummary[k] !== "number") blackSummary = { ...blackSummary, [k]: 0 };
  }
  return {
    ...(a as GameAnalysis),
    moves,
    whiteSummary,
    blackSummary,
    whiteAccuracy: a.whiteAccuracy ?? null,
    blackAccuracy: a.blackAccuracy ?? null,
    whiteElo: a.whiteElo ?? estimateElo(a.whiteAccuracy ?? null, moves.filter((m) => m.color === "w").length),
    blackElo: a.blackElo ?? estimateElo(a.blackAccuracy ?? null, moves.filter((m) => m.color === "b").length),
    params: a.params ?? {},
  };
}

export function normalizeGame(g: StoredGame | undefined): StoredGame | undefined {
  if (!g) return g;
  const analysis = normalizeAnalysis(g.analysis);
  return analysis === g.analysis ? g : { ...g, analysis };
}

export function normalizeGames(games: StoredGame[]): StoredGame[] {
  return games.map((g) => normalizeGame(g)!);
}
