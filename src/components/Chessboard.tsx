"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Chessground } from "chessground";
import type { Api } from "chessground/api";
import type { Key } from "chessground/types";
import type { DrawShape } from "chessground/draw";
import { Maximize2, Minimize2, ArrowUpRight, Circle, Trash2 } from "lucide-react";
import "chessground/assets/chessground.base.css";
import "chessground/assets/chessground.cburnett.css";
import "./board-theme.css";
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
  /** show fullscreen toggle + drawing/annotation controls */
  interactiveTools?: boolean;
  /** editable position mode: pieces can be removed/dragged freely; requires onFenChange */
  free?: boolean;
  onFenChange?: (fen: string) => void;
}

const PROMO_PIECES = ["q", "r", "b", "n"] as const;
const BRUSHES = ["green", "red", "blue", "yellow"] as const;
const PIECE_CHARS: Record<string, string> = { k: "k", q: "q", r: "r", b: "b", n: "n", p: "p" };

function fenFromSquares(squares: Map<Key, { role: string; color: "white" | "black" }>, baseFen: string): string {
  const rows: string[] = [];
  for (let r = 8; r >= 1; r--) {
    let row = "";
    let empty = 0;
    for (const f of "abcdefgh") {
      const p = squares.get(`${f}${r}` as Key);
      if (!p) { empty++; continue; }
      if (empty) { row += empty; empty = 0; }
      const ch = PIECE_CHARS[p.role] ?? "p";
      row += p.color === "white" ? ch.toUpperCase() : ch;
    }
    if (empty) row += empty;
    rows.push(row);
  }
  const parts = baseFen.split(" ");
  return `${rows.join("/")} ${parts[1] ?? "w"} ${parts[2] ?? "-"} ${parts[3] ?? "-"} 0 1`;
}

export default function Chessboard({
  fen, orientation = "white", arrows = [], lastMove = null, onMove, playable = true,
  check = false, coordinates = true, annotations = {}, interactiveTools = false, free = false, onFenChange,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  const apiRef = useRef<Api | null>(null);
  const [promotion, setPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [userArrows, setUserArrows] = useState<Arrow[]>([]);
  const [userAnnotations, setUserAnnotations] = useState<Record<string, string>>({});
  const [brush, setBrush] = useState<(typeof BRUSHES)[number]>("green");
  const [tool, setTool] = useState<"arrow" | "circle" | "erase">("arrow");
  const fenRef = useRef(fen);
  fenRef.current = fen;
  const annotateOriginRef = useRef<Key | null>(null);
  const freeRef = useRef(free);
  freeRef.current = free;

  const dests = useMemo(() => {
    const map = new Map<Key, Key[]>();
    if (!playable || free) return map;
    for (const m of legalMoves(fen)) {
      const from = m.from as Key;
      const arr = map.get(from) ?? [];
      if (!arr.includes(m.to as Key)) arr.push(m.to as Key);
      map.set(from, arr);
    }
    return map;
  }, [fen, playable, free]);

  const shapes = useMemo(() => [
    ...arrows,
    ...userArrows,
    ...Object.entries(annotations).map(([orig, br]) => ({ orig: orig as Key, brush: br })),
    ...Object.entries(userAnnotations).map(([orig, br]) => ({ orig: orig as Key, brush: br })),
  ] as DrawShape[], [arrows, userArrows, annotations, userAnnotations]);

  useEffect(() => {
    if (!ref.current) return;
    const api = Chessground(ref.current, {
      fen,
      orientation,
      turnColor: fen.split(" ")[1] === "b" ? "black" : "white",
      coordinates,
      lastMove: lastMove as [Key, Key] | undefined,
      check,
      movable: { free: free, color: free ? "both" : playable ? "both" : undefined, dests: free ? new Map() : dests },
      draggable: { showGhost: true },
      selectable: { enabled: !free },
      drawable: {
        enabled: interactiveTools,
        visible: true,
        brushes: {
          green: { key: "g", color: "#15781B", opacity: 0.85, lineWidth: 10 },
          red: { key: "r", color: "#882020", opacity: 0.85, lineWidth: 10 },
          blue: { key: "b", color: "#003088", opacity: 0.85, lineWidth: 10 },
          yellow: { key: "y", color: "#e68f00", opacity: 0.85, lineWidth: 10 },
        },
      },
      animation: { enabled: true, duration: 180 },
      events: {
        select: (key) => {
          if (!interactiveTools) return;
          const prev = annotateOriginRef.current;
          if (prev === null) { annotateOriginRef.current = key; return; }
          if (prev === key) {
            annotateOriginRef.current = null;
            if (tool === "arrow" || tool === "circle") {
              const map = tool === "arrow" ? userArrows : null;
              void map;
              if (tool === "circle") {
                setUserAnnotations((ua) => {
                  const next = { ...ua };
                  if (next[key] === brush) delete next[key]; else next[key] = brush;
                  return next;
                });
              }
            }
            return;
          }
          annotateOriginRef.current = null;
          if (tool === "erase") {
            setUserArrows((ua) => ua.filter((a) => !(a.orig === prev && a.dest === key) && !(a.orig === key && a.dest === prev)));
            return;
          }
          if (tool === "arrow") {
            setUserArrows((ua) => {
              const filtered = ua.filter((a) => !(a.orig === prev && a.dest === key));
              return [...filtered, { orig: prev, dest: key, brush }];
            });
          } else if (tool === "circle") {
            setUserAnnotations((ua) => ({ ...ua, [key]: brush }));
          }
        },
      },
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
      movable: { free, color: free ? "both" : playable ? "both" : undefined, dests: free ? new Map() : dests },
      drawable: { enabled: interactiveTools, shapes },
    });
  }, [fen, orientation, dests, lastMove, shapes, check, coordinates, playable, free, interactiveTools]);

  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    api.set({
      movable: {
        events: {
          after: (orig, dest) => {
            if (freeRef.current) {
              // free editor: swap/overwrite squares
              const next = new Map(api.state.pieces);
              const moving = next.get(orig);
              if (!moving) return;
              next.delete(orig);
              next.set(dest, moving);
              const newFen = fenFromSquares(next as Map<Key, { role: string; color: "white" | "black" }>, fenRef.current);
              api.set({ fen: newFen, movable: { free: true, dests: new Map() } });
              onFenChange?.(newFen);
              return;
            }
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
  }, [onMove, onFenChange]);

  // Free mode: right-click removes a piece; alt-click adds selected piece from toolbar
  useEffect(() => {
    if (!free) return;
    const el = ref.current;
    if (!el) return;
    const onContext = (e: MouseEvent) => {
      e.preventDefault();
      const target = (e.target as HTMLElement).closest("square");
      const key = (target as (HTMLElement & { cgKey?: Key }) | null)?.cgKey;
      const api = apiRef.current;
      if (!key || !api) return;
      const next = new Map(api.state.pieces);
      next.delete(key);
      const newFen = fenFromSquares(next as Map<Key, { role: string; color: "white" | "black" }>, fenRef.current);
      api.set({ fen: newFen, movable: { free: true, dests: new Map() } });
      onFenChange?.(newFen);
    };
    el.addEventListener("contextmenu", onContext);
    return () => el.removeEventListener("contextmenu", onContext);
  }, [free, onFenChange]);

  function choosePromotion(piece: PromotionPiece) {
    if (!promotion) return;
    const res = applyMove(fen, promotion.from, promotion.to, piece);
    setPromotion(null);
    if (res.ok && res.fen) onMove?.(res.fen);
  }

  function toggleFullscreen() {
    const el = wrapRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().then(() => setFullscreen(true)).catch(() => setFullscreen(true));
    } else {
      document.exitFullscreen?.().then(() => setFullscreen(false)).catch(() => setFullscreen(false));
    }
  }

  useEffect(() => {
    const handler = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  const board = (
    <div className="relative aspect-square w-full max-w-full">
      <div ref={ref} className="cg-wrap h-full w-full" style={{ width: "100%" }} />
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

  return (
    <div ref={wrapRef} className={fullscreen ? "chessboard-fullscreen flex h-full w-full items-center justify-center p-4" : "relative w-full"}>
      {board}
      {interactiveTools && (
        <div className="absolute right-2 top-2 z-20 flex flex-col gap-1">
          <button type="button" title="Plein écran" aria-label="Plein écran" onClick={toggleFullscreen} className="rounded bg-[var(--panel)]/90 p-1.5 text-[var(--fg)] hover:bg-[var(--panel-hover)]">
            {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
          <button type="button" title={`Outil : ${tool}`} aria-label="Changer d'outil" onClick={() => setTool(tool === "arrow" ? "circle" : tool === "circle" ? "erase" : "arrow")} className="rounded bg-[var(--panel)]/90 p-1.5 text-[var(--fg)] hover:bg-[var(--panel-hover)]">
            {tool === "arrow" ? <ArrowUpRight size={15} /> : tool === "circle" ? <Circle size={15} /> : <Trash2 size={15} />}
          </button>
          <button type="button" title={`Couleur : ${brush}`} aria-label="Changer de couleur" onClick={() => setBrush(BRUSHES[(BRUSHES.indexOf(brush) + 1) % BRUSHES.length])} className="rounded bg-[var(--panel)]/90 p-1.5 hover:bg-[var(--panel-hover)]">
            <span className="block h-3.5 w-3.5 rounded-full" style={{ background: brush === "green" ? "#15781B" : brush === "red" ? "#882020" : brush === "blue" ? "#003088" : "#e68f00" }} />
          </button>
          <button type="button" title="Effacer annotations" aria-label="Effacer annotations" onClick={() => { setUserArrows([]); setUserAnnotations({}); }} className="rounded bg-[var(--panel)]/90 p-1.5 text-[var(--fg)] hover:bg-[var(--panel-hover)]">
            <Trash2 size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

/** Helper to turn a UCI move into a single board arrow. */
export function moveArrow(uci: string, brush: Arrow["brush"] = "green"): Arrow {
  return { orig: uci.slice(0, 2) as Key, dest: uci.slice(2, 4) as Key, brush };
}

export function uciToArrow(uci: string, brush: Arrow["brush"] = "green"): Arrow {
  return moveArrow(uci, brush);
}

export { isCapture };
