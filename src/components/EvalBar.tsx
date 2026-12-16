"use client";

import { formatScore, scoreToCp, type Score } from "@/lib/engine/uci";

interface Props {
  score: Score | null;
}

export default function EvalBar({ score }: Props) {
  const cp = score ? scoreToCp(score) : 0;
  // White portion from 5% to 95%
  const winPct = 50 + 50 * Math.tanh(cp / 400);
  const whitePct = Math.max(5, Math.min(95, winPct));
  return (
    <div className="flex flex-col items-center gap-1" data-testid="eval-bar">
      <div className="relative h-full w-5 overflow-hidden rounded bg-[#333]">
        <div
          className="absolute bottom-0 left-0 w-full bg-[#e8f0d8] transition-[height] duration-200 ease-out"
          style={{ height: `${whitePct}%` }}
        />
      </div>
      <span className="mono text-xs tabular text-[var(--fg2)]">{score ? formatScore(score) : "—"}</span>
    </div>
  );
}
