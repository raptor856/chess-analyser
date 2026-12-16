"use client";

import { useEffect, useState } from "react";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type AppSettings } from "@/lib/settings";
import { Button } from "@/components/ui/button";
import NumberField from "@/components/NumberField";
import { useTheme } from "@/components/ThemeToggle";
import AppShell from "@/components/AppShell";
import { useToast } from "@/components/Toast";

export default function SettingsPage() {
  const [s, setS] = useState<AppSettings>(DEFAULT_SETTINGS);
  const { setTheme } = useTheme();
  const toast = useToast();

  useEffect(() => { setS(loadSettings()); }, []);

  function save() {
    saveSettings(s);
    setTheme(s.theme);
    toast("success", "Paramètres enregistrés");
  }

  return (
    <AppShell>
      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-bold">Paramètres</h1>
        <div className="flex flex-col gap-3 rounded border border-[var(--border)] bg-[var(--panel)] p-4 text-sm">
          <label className="flex items-center justify-between gap-2">Profondeur d&apos;analyse
            <NumberField ariaLabel="Profondeur" min={10} max={60} value={s.depth} onChange={(v) => v !== null && setS({ ...s, depth: v })} className="w-20 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1" />
          </label>
          <label className="flex items-center justify-between gap-2">MultiPV (variantes principales)
            <NumberField ariaLabel="MultiPV" min={1} max={10} value={s.multiPV} onChange={(v) => v !== null && setS({ ...s, multiPV: v })} className="w-20 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1" />
          </label>
          <label className="flex items-center justify-between gap-2">Temps d&apos;analyse max (ms, vide = profondeur seule)
            <NumberField ariaLabel="Temps max" min={100} max={3600000} allowEmpty placeholder="—" value={s.movetime} onChange={(v) => setS({ ...s, movetime: v })} className="w-28 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1" />
          </label>
          <label className="flex items-center justify-between gap-2">Notation
            <select value={s.notation} onChange={(e) => setS({ ...s, notation: e.target.value as AppSettings["notation"] })} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1">
              <option value="fr">Française (R D T F C)</option>
              <option value="intl">Internationale (K Q R B N)</option>
            </select>
          </label>
          <label className="flex items-center justify-between gap-2">Thème
            <select value={s.theme} onChange={(e) => setS({ ...s, theme: e.target.value as AppSettings["theme"] })} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1">
              <option value="system">Système</option>
              <option value="dark">Sombre</option>
              <option value="light">Clair</option>
            </select>
          </label>
          <p className="text-xs text-[var(--fg2)]">Le moteur Stockfish WASM lite est mono-thread : les options Threads et Hash ne s&apos;appliquent pas dans ce mode (limite de la version mono-thread).</p>
        </div>
        <div className="flex items-center gap-3">
          <Button onClick={save}>Enregistrer</Button>
          <Button variant="secondary" onClick={() => { setS(DEFAULT_SETTINGS); saveSettings(DEFAULT_SETTINGS); setTheme(DEFAULT_SETTINGS.theme); toast("info", "Paramètres réinitialisés"); }}>Réinitialiser</Button>
        </div>
      </main>
    </AppShell>
  );
}
