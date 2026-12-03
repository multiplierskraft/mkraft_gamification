/**
 * Where the mission games (The Summit Window, Orbital Horizon) keep things in this browser: the run
 * in progress (one per world, so both games can be mid-run at once) and the medallions unlocked
 * across runs and worlds. The Summit keeps the original Aarohan key, so existing saves carry over;
 * the original app kept every world under that one key, so other worlds also adopt a save there
 * that is theirs. (Server-held runs replace these when the backend lands; see
 * docs/orbit-backend-plan.md.)
 */
import { MEDALLIONS } from "@/engine/summit/medallions";
import type { GameState, WorldId } from "@/engine/summit/types";

const LEGACY_SAVE_KEY = "aarohan.save.v1";
const saveKey = (world: WorldId) =>
  world === "expedition" ? LEGACY_SAVE_KEY : `aarohan.save.${world}.v1`;

export function saveGame(s: GameState) {
  try {
    localStorage.setItem(saveKey(s.world), JSON.stringify({ ...s, toasts: [], deltas: {} }));
  } catch {
    /* storage unavailable */
  }
}

function readSave(key: string, world: WorldId): GameState | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  const s = JSON.parse(raw) as GameState;
  return s.version === 2 && s.world === world ? s : null;
}

export function loadGame(world: WorldId): GameState | null {
  try {
    const s = readSave(saveKey(world), world) ?? readSave(LEGACY_SAVE_KEY, world);
    return s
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

export function clearSave(world: WorldId) {
  try {
    localStorage.removeItem(saveKey(world));
    if (readSave(LEGACY_SAVE_KEY, world)) localStorage.removeItem(LEGACY_SAVE_KEY);
  } catch {
    /* ignore */
  }
}


/**
 * The world this page plays. Each game keeps its own medallions and profile in this browser:
 * the games are separate (set once by useGame).
 */
let currentWorld: WorldId = "expedition";
export const setStorageWorld = (w: WorldId) => {
  currentWorld = w;
};
export const storageWorld = () => currentWorld;

const medallionKey = () =>
  currentWorld === "expedition" ? "aarohan.medallions.v1" : `aarohan.medallions.${currentWorld}.v1`;

export type MedallionStorage = {
  unlocked: string[];
  equipped: string | null;
};

export function loadMedallionStorage(): MedallionStorage {
  if (typeof window === "undefined") return { unlocked: [], equipped: null };
  try {
    const raw = localStorage.getItem(medallionKey());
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
    localStorage.setItem(medallionKey(), JSON.stringify(next));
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
    localStorage.removeItem(medallionKey());
  } catch {
    /* ignore */
  }
}
