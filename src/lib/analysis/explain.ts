import type { MotifContext, MotifHit } from "./motifs";
import { detectMotifs } from "./motifs";
import { CATEGORY_LABELS, type MoveCategory } from "./classify";
import type { Score } from "@/lib/engine/uci";
import { formatScore } from "@/lib/engine/uci";
import type { Square } from "chess.js";

export interface Explanation {
  san: string;
  bestMove: string | null;
  evalAfter: Score;
  category: MoveCategory;
  categoryLabel: string;
  why: string[];
  positives: string[];
  negatives: string[];
  bestAlternative: string | null;
  pv: string[];
  strategic: string;
  motifs: MotifHit[];
  nod: string;
}

export interface ExplainInput {
  ctx: MotifContext;
  category: MoveCategory;
  loss: number;
  evalAfter: Score;
  bestMove: string | null;
  bestSan: string | null;
  pv: string[];
  alternatives: { multipv: number; score: Score; pv: string[] }[];
  /** MultiPV lines for the side to move before the move, used to decide unique/brilliant wording */
  bestBefore?: Score;
}

export function explainMove(input: ExplainInput): Explanation {
  const { ctx, category, loss, evalAfter, bestMove, bestSan, pv, alternatives } = input;
  const motifs = detectMotifs(ctx);
  const why: string[] = [];
  const positives: string[] = [];
  const negatives: string[] = [];

  const motifLabels = new Set(motifs.map((m) => m.id));

  // "Pourquoi ce coup ?" from proven motifs
  if (motifLabels.has("check")) why.push("Met le roi adverse en échec.");
  if (motifLabels.has("fork")) why.push("Crée une fourchette sur deux pièces adverses.");
  if (motifLabels.has("pin")) why.push("Cloue une pièce adverse.");
  if (motifLabels.has("skewer")) why.push("Crée une enfilade contre le roi et une pièce.");
  if (motifLabels.has("doubleAttack")) why.push("Attaque deux pièces adverses simultanément.");
  if (motifLabels.has("development")) why.push("Développe une pièce.");
  if (motifLabels.has("centerControl")) why.push("Contrôle le centre.");
  if (motifLabels.has("castling")) why.push("Met le roi en sécurité et active la tour.");
  if (motifLabels.has("mate")) why.push("Termine la partie par échec et mat.");
  if (motifLabels.has("sacrifice")) why.push("Sacrifie du matériel de façon vérifiable (la pièce peut être prise).");

  // Positives
  if (loss <= 25) positives.push("Coup très précis selon Stockfish.");
  if (motifLabels.has("development")) positives.push("Développement naturel.");
  if (motifLabels.has("centerControl")) positives.push("Contribution au contrôle du centre.");
  if (motifLabels.has("castled")) positives.push("Roi en sécurité.");
  if (evalAfter.type === "cp" && evalAfter.value > 0) positives.push("Améliore l'évaluation de la position.");

  // Negatives
  if (loss > 25) negatives.push(`Perte d'évaluation de ${(loss / 100).toFixed(2)} par rapport au meilleur coup.`);
  if (motifLabels.has("hanging")) {
    const h = motifs.find((m) => m.id === "hanging")!;
    negatives.push(h.detail);
  }
  if (motifLabels.has("exposedKing")) negatives.push("Le roi est exposé, sans pions protecteurs.");
  if (motifLabels.has("doubled")) negatives.push("Pions doublés : structure de pions affaiblie.");
  if (motifLabels.has("isolated")) negatives.push("Pion isolé : difficile à défendre.");
  if (bestSan && bestSan !== ctx.san && loss > 25) negatives.push(`Le meilleur coup était ${bestSan}.`);
  if (motifLabels.has("pin") === false && loss <= 25) negatives.push("Aucune faiblesse tactique détectée avec certitude.");

  // Prudent factual fallback
  if (why.length === 0) why.push(`Coup légal ${ctx.san} analysé par Stockfish ; aucun motif tactique ou structurel n'a pu être prouvé avec certitude.`);

  let strategic: string;
  if (evalAfter.type === "mate") {
    strategic = evalAfter.value > 0 ? `Mat forcé en ${Math.abs(evalAfter.value)} pour les Blancs.` : `Mat forcé en ${Math.abs(evalAfter.value)} pour les Noirs.`;
  } else {
    const cp = evalAfter.value;
    const side = cp > 50 ? "les Blancs" : cp < -50 ? "les Noirs" : "position équilibrée";
    strategic = cp > 50 ? `Les Blancs ont l'avantage (${formatScore(evalAfter)}).` : cp < -50 ? `Les Noirs ont l'avantage (${formatScore(evalAfter)}).` : `Position à peu près équilibrée (${formatScore(evalAfter)}).`;
    void side;
  }

  return {
    san: ctx.san,
    bestMove: bestSan ?? bestMove,
    evalAfter,
    category,
    categoryLabel: CATEGORY_LABELS[category],
    why,
    positives,
    negatives,
    bestAlternative: bestSan ?? bestMove,
    pv,
    strategic,
    motifs,
    nod: "",
  };
}

export function explanationSquares(explanation: Explanation): Square[] {
  return [...new Set(explanation.motifs.flatMap((m) => m.squares ?? []))];
}
