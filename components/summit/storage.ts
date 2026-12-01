/**
 * Where the Summit Window keeps things in this browser: the run in progress and the medallions
 * unlocked across runs. Keys are the original Aarohan app's, so existing saves carry over.
 * (Server-held runs replace the save when the backend lands; see docs/summit-backend-plan.md.)
 */
import { MEDALLIONS } from "@/engine/summit/medallions";
import type { GameState } from "@/engine/summit/types";

const SAVE_KEY = "aarohan.save.v1";
export function saveGame(s: GameState) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...s, toasts: [], deltas: {} }));
  } catch {
    /* storage unavailable */
  }
}

export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as GameState;
    return s.version === 2 && s.world
      ? {
          ...s,
          medallions: s.medallions ?? [],
          equippedMedallion: s.equippedMedallion ?? null,
        }
      : null;
  } catch {
    return null;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}


const MEDALLION_STORAGE_KEY = "aarohan.medallions.v1";

export type MedallionStorage = {
  unlocked: string[];
  equipped: string | null;
};

export function loadMedallionStorage(): MedallionStorage {
  if (typeof window === "undefined") return { unlocked: [], equipped: null };
  try {
    const raw = localStorage.getItem(MEDALLION_STORAGE_KEY);
    if (!raw) return { unlocked: [], equipped: null };
    const parsed = JSON.parse(raw) as Partial<MedallionStorage>;
    const validIds = new Set(MEDALLIONS.map((m) => m.id));
    const unlocked = Array.isArray(parsed.unlocked)
      ? parsed.unlocked.filter((id): id is string => typeof id === "string" && validIds.has(id))
      : [];
    const equipped =
      typeof parsed.equipped === "string" && validIds.has(parsed.equipped) ? parsed.equipped : null;
    return { unlocked: Array.from(new Set(unlocked)), equipped };
  } catch {
    return { unlocked: [], equipped: null };
  }
}

export function saveMedallionStorage(next: MedallionStorage): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(MEDALLION_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage errors */
  }
}

export function mergeUnlockedMedallions(ids: string[], equipped?: string | null): MedallionStorage {
  const cur = loadMedallionStorage();
  const unlocked = Array.from(new Set([...cur.unlocked, ...ids]));
  const nextEquipped = equipped !== undefined ? equipped : cur.equipped;
  const next = { unlocked, equipped: nextEquipped };
  saveMedallionStorage(next);
  return next;
}

export function clearMedallionStorage(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(MEDALLION_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
