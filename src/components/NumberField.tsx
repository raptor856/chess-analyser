"use client";

import { useEffect, useState } from "react";

interface Props {
  value: number | null;
  onChange: (v: number | null) => void;
  min: number;
  max: number;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  /** allow empty value (maps to null) */
  allowEmpty?: boolean;
}

/** Number input that lets the user type freely and clamps only on blur/Enter. */
export default function NumberField({ value, onChange, min, max, placeholder, ariaLabel, className, allowEmpty }: Props) {
  const [text, setText] = useState(value === null ? "" : String(value));

  // Sync from outside only when the committed numeric value differs from what the field currently represents.
  useEffect(() => {
    const parsed = text.trim() === "" ? null : Number(text);
    if (parsed !== value) setText(value === null ? "" : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  function commit() {
    const t = text.trim();
    if (t === "" && allowEmpty) { onChange(null); return; }
    const n = Number(t);
    if (!Number.isFinite(n) || t === "") {
      onChange(value === null ? (allowEmpty ? null : min) : value);
      setText(value === null ? "" : String(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, Math.round(n)));
    onChange(clamped);
    setText(String(clamped));
  }

  return (
    <input
      aria-label={ariaLabel}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      placeholder={placeholder}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") commit(); }}
      className={className}
    />
  );
}
