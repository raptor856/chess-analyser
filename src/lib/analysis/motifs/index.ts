import type { MotifContext, MotifHit } from "./types";
import { detectTactical } from "./tactique";
import { detectPawnStructure } from "./structure";
import { detectKingSafety } from "./roi";
import { detectActivity } from "./activite";

export type { MotifContext, MotifHit } from "./types";

export function detectMotifs(ctx: MotifContext): MotifHit[] {
  return [
    ...detectTactical(ctx),
    ...detectKingSafety(ctx),
    ...detectPawnStructure(ctx),
    ...detectActivity(ctx),
  ];
}
