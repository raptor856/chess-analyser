import type { MoveCategory } from "@/lib/analysis/classify";

const STYLE: Record<MoveCategory, { color: string; symbol: string; label: string }> = {
  best: { color: "var(--best)", symbol: "★", label: "Meilleur" },
  excellent: { color: "var(--excellent)", symbol: "✓", label: "Excellent" },
  veryGood: { color: "var(--good)", symbol: "✓", label: "Très bon" },
  good: { color: "var(--good)", symbol: "·", label: "Bon" },
  book: { color: "var(--book)", symbol: "📖", label: "Théorie" },
  inaccuracy: { color: "var(--inaccuracy)", symbol: "?!", label: "Imprécision" },
  mistake: { color: "var(--mistake)", symbol: "?", label: "Erreur" },
  blunder: { color: "var(--blunder)", symbol: "??", label: "Grosse erreur" },
  unique: { color: "var(--unique)", symbol: "!", label: "Coup unique" },
  brilliant: { color: "var(--brilliant)", symbol: "!!", label: "Brillant" },
  forced: { color: "var(--forced)", symbol: "□", label: "Forcé" },
};

export function categoryStyle(cat: MoveCategory) {
  return STYLE[cat];
}

export default function MoveIcon({ category }: { category: MoveCategory }) {
  const s = STYLE[category];
  return (
    <span title={s.label} aria-label={s.label} className="mono inline-block min-w-5 text-center text-xs font-bold" style={{ color: s.color }}>
      {s.symbol}
    </span>
  );
}
