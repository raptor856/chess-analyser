import type { MotifContext, MotifHit } from "./motifs";
import { detectMotifs } from "./motifs";
import { CATEGORY_LABELS, type MoveCategory } from "./classify";
import type { Score } from "@/lib/engine/uci";
import { formatScore } from "@/lib/engine/uci";
import { pvToSan } from "./motifs/utils";
import type { Square } from "chess.js";

export interface Explanation {
  san: string;
  bestMove: string | null;
  /** SAN of the best alternative (best move of the position before the move) */
  bestSan: string | null;
  evalAfter: Score;
  category: MoveCategory;
  categoryLabel: string;
  why: string[];
  positives: string[];
  negatives: string[];
  bestAlternative: string | null;
  pv: string[];
  pvSan: string[];
  strategic: string;
  strategicLines: string[];
  motifs: MotifHit[];
  /** factual, careful wording when nothing certain was proven */
  fallback: boolean;
}

export interface ExplainInput {
  ctx: MotifContext;
  category: MoveCategory;
  loss: number;
  evalAfter: Score;
  bestMove: string | null;
  bestSan: string | null;
  /** engine PV before the move (UCI) */
  pv: string[];
  alternatives: { multipv: number; score: Score; pv: string[] }[];
}

const WHY_BY_MOTIF: Record<string, string> = {
  check: "Met le roi adverse en échec.",
  mate: "Termine la partie par échec et mat.",
  fork: "Crée une fourchette : deux pièces adverses sont attaquées en même temps.",
  pin: "Cloue une pièce adverse : elle ne peut pas bouger sans exposer une pièce plus précieuse.",
  skewer: "Crée une enfilade : une pièce précieuse doit bouger et laisse une autre pièce derrière elle.",
  doubleAttack: "Attaque simultanément deux pièces adverses mal défendues.",
  discoveredAttack: "Ouvre une ligne pour une autre de ses pièces (attaque à la découverte).",
  sacrifice: "Sacrifie réellement du matériel (la pièce peut être prise avec gain).",
  forcedMate: "Force le mat selon Stockfish.",
  mateThreat: "Crée une menace de mat.",
  combination: "Combine plusieurs motifs tactiques dans une même séquence.",
  overload: "Met une pièce adverse en surcharge : elle doit défendre plusieurs cibles.",
  deflection: "Dévie un défenseur clé adverse.",
  attraction: "Attire une pièce adverse sur une case défavorable.",
  intermediateCheck: "Un échec intermédiaire est disponible dans la séquence.",
  development: "Développe une pièce.",
  castling: "Met le roi en sécurité et active la tour.",
  pieceActivity: "Active une pièce vers une meilleure case.",
  centerControl: "Contrôle ou occupe une case centrale.",
  initiative: "Prend l'initiative en attaquant plusieurs pièces.",
  exposedKing: "Expose le roi adverse (ou le nôtre) sans protection de pions.",
  kingUnderAttack: "Plusieurs pièces attaquent les abords du roi.",
  kingHunt: "La ligne du moteur vise le roi adverse.",
  materialAdvantage: "Consolide un avantage matériel.",
  positionalAdvantage: "Améliore la position sans gain matériel immédiat.",
  passed: "Crée ou avance un pion passé.",
  openFile: "Profite d'une colonne ouverte.",
  semiOpen: "Profite d'une colonne semi-ouverte.",
  castled: "Roi en sécurité après le roque.",
};

const NEGATIVE_BY_MOTIF: Record<string, string> = {
  hanging: "",
  exposedKing: "Roi exposé : aucun pion protecteur devant lui.",
  doubled: "Pions doublés : structure de pions dégradée.",
  isolated: "Pion isolé : difficile à défendre.",
  backward: "Pion arriéré : cible facile sur une colonne ouverte.",
  weakPawn: "Pion attaqué et non défendu : faiblesse de pions.",
  weakPawnStructure: "Mauvaise structure de pions : plusieurs faiblesses cumulées.",
  weakSquares: "Cases faibles dans notre camp, contrôlables par les pions adverses.",
  badTrade: "Mauvais échange : le bilan matériel se dégrade.",
  badCoordination: "Pièces peu coordonnées / passives.",
  passivePieces: "Plusieurs pièces ont peu d'activité.",
  inCheck: "Le roi est en échec.",
};

export function explainMove(input: ExplainInput): Explanation {
  const { ctx, category, loss, evalAfter, bestMove, bestSan, pv } = input;
  const motifs = detectMotifs(ctx);
  const why: string[] = [];
  const positives: string[] = [];
  const negatives: string[] = [];
  const seenWhy = new Set<string>();
  const pushWhy = (s: string) => { if (!seenWhy.has(s)) { seenWhy.add(s); why.push(s); } };

  // Only check-driven "why" lines count for the fallback when nothing tactical applies; positional/static
  // observations (open file, passed pawn...) are facts about the position, not reasons for the move.
  const TACTICAL_WHY = new Set(["check", "mate", "fork", "pin", "skewer", "doubleAttack", "discoveredAttack", "sacrifice", "forcedMate", "mateThreat", "combination", "overload", "deflection", "attraction", "intermediateCheck"]);
  for (const m of motifs) {
    const line = WHY_BY_MOTIF[m.id];
    if (line && TACTICAL_WHY.has(m.id)) pushWhy(line);
  }

  // Category-specific wording (always factual)
  if (category === "brilliant") pushWhy("Coup brillant : sacrifice vérifiable avec une évaluation favorable.");
  if (category === "unique") pushWhy("Coup unique : seul coup qui maintient l'évaluation.");
  if (category === "book") pushWhy("Coup de théorie : présent dans la base d'ouvertures ECO.");
  if (category === "forced") pushWhy("Coup forcé : c'était le seul coup légal.");
  if (category === "best") pushWhy("Meilleur coup selon Stockfish.");
  if (category === "blunder") negatives.push(`Grosse erreur : perte de ${(loss / 100).toFixed(2)} par rapport au meilleur coup.`);
  else if (category === "mistake") negatives.push(`Erreur : perte de ${(loss / 100).toFixed(2)} par rapport au meilleur coup.`);
  else if (category === "inaccuracy") negatives.push(`Imprécision : perte de ${(loss / 100).toFixed(2)} par rapport au meilleur coup.`);

  // Positives (proven only)
  const isMate = motifs.some((m) => m.id === "mate");
  const mateEval = evalAfter.type === "mate" && (evalAfter.value > 0) === (ctx.mover === "w");
  if (isMate) positives.push("Échec et mat : la partie se termine immédiatement.");
  if (mateEval && !isMate) positives.push("Force le mat selon Stockfish.");
  if (loss <= 15) positives.push("Coup très précis selon Stockfish.");
  if (motifs.some((m) => m.id === "development")) positives.push("Développement naturel.");
  if (motifs.some((m) => m.id === "centerControl")) positives.push("Contribution au contrôle du centre.");
  if (motifs.some((m) => m.id === "castled" || m.id === "castling")) positives.push("Roi mis en sécurité.");
  if (motifs.some((m) => m.id === "materialAdvantage")) positives.push("Avantage matériel consolidé.");
  const forMoverCp = evalAfter.type === "cp" ? (ctx.mover === "w" ? evalAfter.value : -evalAfter.value) : evalAfter.value > 0 === (ctx.mover === "w") ? 1000 : -1000;
  if (forMoverCp > 0 && loss <= 50) positives.push("Améliore l'évaluation du joueur au trait.");
  if (motifs.some((m) => m.id === "fork" || m.id === "pin" || m.id === "skewer" || m.id === "doubleAttack")) positives.push("Gagne du matériel ou crée une menace tactique directe.");

  // Negatives (proven only); a mating / winning forced line has no negative side effects
  const quietNegatives = !(isMate || mateEval);
  for (const m of motifs) {
    if (m.id === "hanging") negatives.push(m.detail);
    else if (NEGATIVE_BY_MOTIF[m.id] && (quietNegatives || ["inCheck", "exposedKing"].includes(m.id))) negatives.push(NEGATIVE_BY_MOTIF[m.id]);
  }
  if (bestSan && bestSan !== ctx.san && loss > 25) negatives.push(`Le meilleur coup selon Stockfish était ${bestSan}.`);

  // Non-tactical positional facts get their own paragraph (still factual)
  const positionalWhy: string[] = [];
  for (const m of motifs) {
    const line = WHY_BY_MOTIF[m.id];
    if (line && !TACTICAL_WHY.has(m.id)) positionalWhy.push(line);
  }
  why.push(...positionalWhy.filter((l) => !seenWhy.has(l)));

  // If nothing was proven: prudent factual fallback
  const fallback = ![...TACTICAL_WHY].some((id) => motifs.some((m) => m.id === id));
  if (fallback) {
    why.unshift(`Coup légal ${ctx.san} analysé par Stockfish ; aucun motif tactique certain n'a pu être prouvé.`);
  }
  if (positives.length === 0) positives.push("Aucun point positif saillant détecté avec certitude.");
  if (negatives.length === 0) negatives.push("Aucun point négatif détecté avec suffisamment de certitude.");

  // Strategic summary + evolution of the position
  const strategicLines: string[] = [];
  let strategic: string;
  if (evalAfter.type === "mate") {
    const mates = Math.abs(evalAfter.value);
    const white = evalAfter.value > 0;
    strategic = `Mat forcé en ${mates} pour les ${white ? "Blancs" : "Noirs"}.`;
    strategicLines.push(strategic);
  } else {
    const cp = evalAfter.value;
    if (cp > 50) strategic = `Les Blancs ont l'avantage (${formatScore(evalAfter)}).`;
    else if (cp < -50) strategic = `Les Noirs ont l'avantage (${formatScore(evalAfter)}).`;
    else strategic = `Position à peu près équilibrée (${formatScore(evalAfter)}).`;
    strategicLines.push(strategic);
    strategicLines.push(`Évaluation après le coup : ${formatScore(evalAfter)}.`);
  }
  const pvSan = pvToSan(ctx.fenBefore, pv);
  if (pvSan.length > 0) {
    strategicLines.push(`Suite principale envisagée par le moteur : ${pvSan.join(" ")}.`);
  }
  if (ctx.pvAfter && ctx.pvAfter.length > 0) {
    const replySan = pvToSan(ctx.fenAfter, ctx.pvAfter.slice(0, 4));
    if (replySan.length > 0) strategicLines.push(`Meilleure défense adverse : ${replySan.join(" ")}.`);
  }
  if (motifs.length > 0) {
    strategicLines.push(`Motifs identifiés : ${[...new Set(motifs.map((m) => m.label))].join(", ")}.`);
  }
  if (loss > 100) {
    strategicLines.push(`La position se dégrade nettement pour ${ctx.mover === "w" ? "les Blancs" : "les Noirs"} après ce coup.`);
  } else if (loss <= 25) {
    strategicLines.push("La position reste conforme à l'évaluation optimale du moteur.");
  }

  return {
    san: ctx.san,
    bestMove: bestSan ?? bestMove,
    bestSan: bestSan ?? bestMove,
    evalAfter,
    category,
    categoryLabel: CATEGORY_LABELS[category],
    why,
    positives,
    negatives,
    bestAlternative: bestSan ?? bestMove,
    pv,
    pvSan,
    strategic,
    strategicLines,
    motifs,
    fallback,
  };
}

export function explanationSquares(explanation: Explanation): Square[] {
  return [...new Set(explanation.motifs.flatMap((m) => m.squares ?? []))];
}
