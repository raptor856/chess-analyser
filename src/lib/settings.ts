export interface AppSettings {
  depth: number;
  multiPV: number;
  movetime: number | null;
  notation: "fr" | "intl";
  theme: "dark" | "light" | "system";
}

export const DEFAULT_SETTINGS: AppSettings = { depth: 25, multiPV: 2, movetime: null, notation: "fr", theme: "system" };

const KEY = "uca-settings";

export function loadSettings(): AppSettings {
  if (typeof localStorage === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: AppSettings): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(s));
}
