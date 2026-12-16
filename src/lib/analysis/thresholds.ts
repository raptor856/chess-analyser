/** Configuration unique des seuils de classification et d'accuracy (voir docs/classification.md). */
export const THRESHOLDS = {
  /** Perte maximale (cp) pour "meilleur coup" si le coup joué est le coup du moteur */
  best: 0,
  /** Perte max (cp) pour "excellent" */
  excellent: 25,
  /** Perte max (cp) pour "très bon" */
  veryGood: 50,
  /** Perte max (cp) pour "bon" */
  good: 100,
  /** Perte min (cp) pour "imprécision" */
  inaccuracy: 100,
  /** Perte min (cp) pour "erreur" */
  mistake: 200,
  /** Perte min (cp) pour "grosse erreur" */
  blunder: 400,
  /** Perte max (cp) d'un coup brillant */
  brilliantMaxLoss: 20,
  /** Matériel sacrifié minimal (centipions) pour un coup brillant */
  brilliantMinSacrifice: 150,
  /** Évaluation minimale du camp qui joue après un coup brillant (cp) */
  brilliantMinEval: 50,
  /** Écart minimal (cp) entre meilleur et 2e meilleur coup pour "coup unique" */
  uniqueGap: 100,
  /** Perte maximale (cp) pour que le meilleur coup soit considéré comme "seul coup qui ne perd pas" */
  uniqueMaxLoss: 50,
  /** Constante de la formule d'accuracy : accuracy = 100 * exp(-perte / k) */
  accuracyK: 200,
} as const;

export type Thresholds = typeof THRESHOLDS;
