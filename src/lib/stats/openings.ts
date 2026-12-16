import ecoData from "./eco-data.json";

export interface EcoEntry {
  eco: string;
  name: string;
  pgn: string;
  /** SAN moves list */
  moves: string[];
}

const ENTRIES: EcoEntry[] = (ecoData as { eco: string; name: string; pgn: string }[]).map((e) => ({
  ...e,
  moves: e.pgn.replace(/\d+\./g, " ").replace(/\s+/g, " ").trim().split(" ").filter(Boolean),
}));

const BY_PREFIX = new Map<string, EcoEntry>();
for (const e of ENTRIES) {
  const key = e.moves.join(" ");
  if (!BY_PREFIX.has(key)) BY_PREFIX.set(key, e);
}

/**
 * Detect the opening for a SAN move sequence.
 * Returns the deepest matching ECO entry, the number of opening moves that are
 * still theory, and the first move (ply index, 1-based) leaving the ECO tree if any.
 */
export function detectOpening(sanMoves: string[]): {
  eco: string | null;
  name: string | null;
  matchedPlies: number;
  firstNonTheoryPly: number | null;
} {
  let best: EcoEntry | null = null;
  let matched = 0;
  for (let i = 1; i <= sanMoves.length; i++) {
    const key = sanMoves.slice(0, i).join(" ");
    const hit = BY_PREFIX.get(key);
    if (hit) {
      best = hit;
      matched = i;
    } else {
      return {
        eco: best?.eco ?? null,
        name: best?.name ?? null,
        matchedPlies: matched,
        firstNonTheoryPly: matched > 0 ? i : 1,
      };
    }
  }
  return { eco: best?.eco ?? null, name: best?.name ?? null, matchedPlies: matched, firstNonTheoryPly: null };
}

export function searchOpenings(query: string, limit = 50): EcoEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return ENTRIES.slice(0, limit);
  return ENTRIES.filter((e) => e.name.toLowerCase().includes(q) || e.eco.toLowerCase() === q).slice(0, limit);
}

export const OPENING_COUNT = ENTRIES.length;
