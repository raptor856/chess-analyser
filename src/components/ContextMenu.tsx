"use client";

import { useEffect, useRef, useState } from "react";

export interface MenuItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}

interface Props {
  items: MenuItem[];
  trigger: React.ReactNode;
  label?: string;
}

export default function ContextMenu({ items, trigger, label = "Menu" }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onClick); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block">
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="rounded p-1 text-[var(--fg2)] hover:bg-[var(--panel-hover)] hover:text-[var(--fg)]">
        {trigger}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-1 min-w-40 rounded-md border border-[var(--border)] bg-[var(--panel)] py-1 text-sm shadow-lg">
          {items.map((it) => (
            <button key={it.label} role="menuitem" disabled={it.disabled} onClick={() => { setOpen(false); it.onClick(); }}
              className={`block w-full px-3 py-1.5 text-left hover:bg-[var(--panel-hover)] disabled:opacity-40 ${it.danger ? "text-[var(--error)]" : "text-[var(--fg)]"}`}>
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
