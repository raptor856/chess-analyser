"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Chessground } from "chessground";
import type { Api } from "chessground/api";
import type { Key } from "chessground/types";
import type { DrawShape } from "chessground/draw";
import "chessground/assets/chessground.base.css";
import "chessground/assets/chessground.brown.css";
import { applyMove, isCapture, legalMoves, needsPromotion, type PromotionPiece } from "@/lib/chess/rules";
import type { Square } from "chess.js";

export interface Arrow extends DrawShape {
  brush?: "green" | "red" | "blue" | "yellow";
}

interface Props {
  fen: string;
  orientation?: "white" | "black";
  arrows?: Arrow[];
  lastMove?: [string, string] | null;
  onMove?: (fen: string) => void;
  playable?: boolean;
  check?: boolean;
  coordinates?: boolean;
  /** Square annotations (e.g. {e4: "green"}) shown as circles */
  annotations?: Record<string, string>;
}

const PROMO_PIECES = ["q", "r", "b", "n"] as const;

export default function Chessboard({
  fen, orientation = "white", arrows = [], lastMove = null, onMove, playable = true,
  check = false, coordinates = true, annotations = {},
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const apiRef = useRef<Api | null>(null);
  const [promotion, setPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const fenRef = useRef(fen);
  fenRef.current = fen;

  const dests = useMemo(() => {
    const map = new Map<Key, Key[]>();
    if (!playable) return map;
    for (const m of legalMoves(fen)) {
      const from = m.from as Key;
      const arr = map.get(from) ?? [];
      if (!arr.includes(m.to as Key)) arr.push(m.to as Key);
      map.set(from, arr);
    }
    return map;
  }, [fen, playable]);

  useEffect(() => {
    if (!ref.current) return;
    const api = Chessground(ref.current, {
      fen,
      orientation,
      turnColor: fen.split(" ")[1] === "b" ? "black" : "white",
      coordinates,
      lastMove: lastMove as [Key, Key] | undefined,
      check,
      movable: { free: false, color: playable ? "both" : undefined, dests },
      drawable: { enabled: false },
      animation: { enabled: true, duration: 180 },
    });
    apiRef.current = api;
    return () => {
      api.destroy();
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    api.set({
      fen,
      orientation,
      turnColor: fen.split(" ")[1] === "b" ? "black" : "white",
      coordinates,
      lastMove: lastMove as [Key, Key] | undefined,
      check,
      movable: { free: false, color: playable ? "both" : undefined, dests },
      drawable: { shapes: [...arrows, ...Object.entries(annotations).map(([orig, brush]) => ({ orig: orig as Key, brush }))] as DrawShape[] },
    });
  }, [fen, orientation, dests, lastMove, arrows, check, coordinates, playable, annotations]);

  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    api.set({
      movable: {
        events: {
          after: (orig, dest) => {
            const from = orig as Square;
            const to = dest as Square;
            if (needsPromotion(fenRef.current, from, to)) {
              setPromotion({ from, to });
              return;
            }
            const res = applyMove(fenRef.current, from, to);
            if (res.ok && res.fen) onMove?.(res.fen);
            else api.set({ fen: fenRef.current });
          },
        },
      },
    });
  }, [onMove]);

  function choosePromotion(piece: PromotionPiece) {
    if (!promotion) return;
    const res = applyMove(fen, promotion.from, promotion.to, piece);
    setPromotion(null);
    if (res.ok && res.fen) onMove?.(res.fen);
  }

  return (
    <div className="relative w-full">
      <div ref={ref} className="cg-wrap aspect-square w-full" style={{ width: "100%" }} />
      {promotion && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/50" onClick={() => setPromotion(null)}>
          <div className="flex gap-2 rounded-lg bg-[var(--panel)] p-3" onClick={(e) => e.stopPropagation()}>
            {PROMO_PIECES.map((p) => (
              <button key={p} onClick={() => choosePromotion(p)} className="h-12 w-12 rounded border border-[var(--border)] bg-[var(--bg2)] text-2xl hover:bg-[var(--panel-hover)]">
                {p === "q" ? "♕" : p === "r" ? "♖" : p === "b" ? "♗" : "♘"}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Helper to turn a UCI move into a single board arrow. */
export function moveArrow(uci: string, brush: Arrow["brush"] = "green"): Arrow {
  return { orig: uci.slice(0, 2) as Key, dest: uci.slice(2, 4) as Key, brush };
}

export { isCapture };
