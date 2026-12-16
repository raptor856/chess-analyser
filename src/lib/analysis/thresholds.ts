/** Configuration unique des seuils de classification et d'accuracy (voir docs/classification.md). */
export const THRESHOLDS = {
  /**
   * Seuils Lichess (Advice.scala) : delta de "winning chances" (0..1, = win% / 100)
   * entre l'éval avant et après le coup, pour le joueur qui a joué.
   */
  inaccuracyWinChance: 0.1,
  mistakeWinChance: 0.2,
  blunderWinChance: 0.3,
  /** Perte maximale (points de %) pour "meilleur coup" */
  bestWinDrop: 0.2,
  /** Perte max (%) pour "excellent" */
  excellentWinDrop: 2,
  /** Perte max (%) pour "très bon" */
  veryGoodWinDrop: 4.5,
  /** Perte max (%) pour "bon" (au-delà : imprécision) */
  goodWinDrop: 8,
  /** Perte max (%) d'un coup brillant (en plus d'un sacrifice réel prouvé) */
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
