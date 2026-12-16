"use client";

import { useEffect, useState } from "react";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type AppSettings } from "@/lib/settings";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/ThemeToggle";
import AppShell from "@/components/AppShell";

export default function SettingsPage() {
  const [s, setS] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState("");
  const { setTheme } = useTheme();

  useEffect(() => { setS(loadSettings()); }, []);

  function save() {
    saveSettings(s);
    setTheme(s.theme);
    setSaved("Paramètres enregistrés");
  }

  return (
    <AppShell>
      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-bold">Paramètres</h1>
        <label className="flex items-center justify-between text-sm">Profondeur d&apos;analyse
          <input type="number" min={4} max={20} value={s.depth} onChange={(e) => setS({ ...s, depth: Number(e.target.value) })} className="w-20 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1" />
        </label>
        <label className="flex items-center justify-between text-sm">MultiPV
          <input type="number" min={1} max={5} value={s.multiPV} onChange={(e) => setS({ ...s, multiPV: Number(e.target.value) })} className="w-20 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1" />
        </label>
        <label className="flex items-center justify-between text-sm">Temps d&apos;analyse max (ms, vide = profondeur seule)
          <input type="number" min={100} value={s.movetime ?? ""} onChange={(e) => setS({ ...s, movetime: e.target.value ? Number(e.target.value) : null })} className="w-28 rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1" />
        </label>
        <label className="flex items-center justify-between text-sm">Notation
          <select value={s.notation} onChange={(e) => setS({ ...s, notation: e.target.value as AppSettings["notation"] })} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1">
            <option value="fr">Française (R D T F C)</option>
            <option value="intl">Internationale (K Q R B N)</option>
          </select>
        </label>
        <label className="flex items-center justify-between text-sm">Thème
          <select value={s.theme} onChange={(e) => setS({ ...s, theme: e.target.value as AppSettings["theme"] })} className="rounded border border-[var(--border)] bg-[var(--bg2)] px-2 py-1">
            <option value="system">Système</option>
            <option value="dark">Sombre</option>
            <option value="light">Clair</option>
          </select>
        </label>
        <div className="flex items-center gap-3">
          <Button onClick={save}>Enregistrer</Button>
          <Button variant="secondary" onClick={() => { setS(DEFAULT_SETTINGS); setSaved(""); }}>Réinitialiser</Button>
          {saved && <span className="text-sm" data-testid="saved">{saved}</span>}
        </div>
      </main>
    </AppShell>
  );
}
