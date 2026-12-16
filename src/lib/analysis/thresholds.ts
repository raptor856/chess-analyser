/** Configuration unique des seuils de classification et d'accuracy (voir docs/classification.md). */
export const THRESHOLDS = {
  /** Perte maximale (points de pourcentage de probabilité de victoire) pour "meilleur coup" */
  bestWinDrop: 0.2,
  /** Perte max (%) pour "excellent" */
  excellentWinDrop: 2,
  /** Perte max (%) pour "très bon" */
  veryGoodWinDrop: 4.5,
  /** Perte max (%) pour "bon" (au-delà : imprécision) */
  goodWinDrop: 8,
  /** Perte max (%) pour "imprécision" (au-delà : erreur) */
  inaccuracyWinDrop: 14,
  /** Perte max (%) pour "erreur" (au-delà : grosse erreur) */
  mistakeWinDrop: 22,
  /** Perte min (%) pour "grosse erreur" */
  blunderWinDrop: 22,
  /** Perte max (cp) d'un coup brillant (en plus d'un sacrifice réel prouvé) */
  brilliantMaxWinDrop: 2,
  /** Matériel sacrifié minimal (centipions) pour un coup brillant */
  brilliantMinSacrifice: 150,
  /** Évaluation minimale du camp qui joue après un coup brillant (cp) */
  brilliantMinEval: 50,
  /** Écart minimal (cp) entre meilleur et 2e meilleur coup pour "coup unique" (Great) */
  uniqueGap: 100,
  /** Évaluation minimale (cp) du camp qui joue pour qualifier un coup unique */
  uniqueMinEval: 0,
  /** Anciens seuils cp conservés pour compatibilité (non utilisés par classify.ts) */
  best: 0,
  excellent: 15,
  veryGood: 40,
  good: 80,
  inaccuracy: 150,
  mistake: 300,
  blunder: 300,
  brilliantMaxLoss: 20,
  uniqueMaxLoss: 50,
  accuracyK: 200,
} as const;

export type Thresholds = typeof THRESHOLDS;
