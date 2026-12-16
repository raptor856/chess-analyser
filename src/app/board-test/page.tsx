"use client";

import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import Chessboard from "@/components/Chessboard";

const EMPTY_FEN = "8/8/8/8/8/8/8/8 w - - 0 1";

export default function PiecesPage() {
  const specs: { id: string; role: string; color: "white" | "black" }[] = [];
  const roles = ["K", "Q", "R", "B", "N", "P"];
  for (const color of ["white", "black"] as const) {
    for (const r of roles) {
      const fen = r === "K" ? (color === "white" ? "4K3/8/8/8/8/8/8/8 w - - 0 1" : "4k3/8/8/8/8/8/8/8 w - - 0 1")
        : color === "white" ? `4${r}3/8/8/8/8/8/8/8 w - - 0 1` : `4${r.toLowerCase()}3/8/8/8/8/8/8/8 w - - 0 1`;
      specs.push({ id: `${color}-${r}`, role: r, color });
    }
  }

  useEffect(() => {
    const roots: { root: ReturnType<typeof createRoot>; el: HTMLElement }[] = [];
    for (const s of specs) {
      const el = document.getElementById(`pc-${s.id}`);
      if (!el) continue;
      const fen = s.role === "K"
        ? (s.color === "white" ? "4K3/8/8/8/8/8/8/8 w - - 0 1" : "4k3/8/8/8/8/8/8/8 w - - 0 1")
        : s.color === "white" ? `4${s.role}3/8/8/8/8/8/8/8 w - - 0 1` : `4${s.role.toLowerCase()}3/8/8/8/8/8/8/8 w - - 0 1`;
      const root = createRoot(el);
      root.render(<Chessboard fen={fen} playable={false} coordinates />);
      roots.push({ root, el });
    }
    return () => { for (const r of roots) r.root.unmount(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="w-full p-4">
      <div className="grid w-full grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
        {specs.map((s) => (
          <div key={s.id} className="aspect-square w-full">
            <div id={`pc-${s.id}`} className="h-full w-full" />
          </div>
        ))}
      </div>
    </main>
  );
}
