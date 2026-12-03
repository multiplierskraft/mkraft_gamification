import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore } from "react";

import { loadGame, loadMedallionStorage, mergeUnlockedMedallions, saveGame } from "@/components/summit/storage";
import {
  newGame,
  reducer,
  weatherOf,
  type GameAction,
} from "@/engine/summit/engine";

import { recordProfileRun } from "@/components/summit/profile";
import { sfx, sound } from "@/components/summit/sound";
import type { GameState, WorldId } from "@/engine/summit/types";

/** One mission world's game: its state, its browser save and the medallions shared by all worlds. */
export function useGame(world: WorldId) {
  const [state, rawDispatch] = useReducer(reducer, undefined, () => newGame(1, world));
  const [hasSave, setHasSave] = useReducer((_: boolean, v: boolean) => v, false);
  const [unlockedMedallions, setUnlockedMedallions] = useState<string[]>([]);
  const [recentMedallions, setRecentMedallions] = useState<string[]>([]);
  const prev = useRef<GameState>(state);
  const hydratedMedallions = useRef(false);
  const seenRunMedallions = useRef<Set<string>>(new Set());

  // Load save and persisted cosmetic medallions on the client only (SSR renders the title screen).
  useEffect(() => {
    setHasSave(Boolean(loadGame(world)));
    const stored = loadMedallionStorage();
    setUnlockedMedallions(stored.unlocked);
    hydratedMedallions.current = true;
    if (stored.equipped && state.equippedMedallion == null) {
      rawDispatch({ type: "EQUIP_MEDALLION", id: stored.equipped });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep cross-run medallion unlocks and equipped crest synced to localStorage.
  useEffect(() => {
    if (!hydratedMedallions.current) return;
    const runIds = state.medallions ?? [];
    const merged = mergeUnlockedMedallions(runIds, state.equippedMedallion);
    setUnlockedMedallions((cur) =>
      cur.length === merged.unlocked.length && cur.every((id, i) => id === merged.unlocked[i])
        ? cur
        : merged.unlocked,
    );
  }, [state.medallions, state.equippedMedallion]);

  // Detect newly unlocked milestone medallions to trigger the HUD shimmer/glow pulse.
  useEffect(() => {
    const runIds = state.medallions ?? [];
    const newlyUnlocked = runIds.filter((id) => !seenRunMedallions.current.has(id));
    if (newlyUnlocked.length === 0) return;
    for (const id of newlyUnlocked) seenRunMedallions.current.add(id);
    setRecentMedallions((cur) => Array.from(new Set([...cur, ...newlyUnlocked])));
    const t = setTimeout(() => {
      setRecentMedallions((cur) => cur.filter((id) => !newlyUnlocked.includes(id)));
    }, 12000);
    return () => clearTimeout(t);
  }, [state.medallions]);

  const dispatch = useCallback((a: GameAction) => {
    if (a.type === "NEW_GAME") {
      seenRunMedallions.current.clear();
      setRecentMedallions([]);
    }
    rawDispatch(a);
  }, []);

  const clearRecentMedallions = useCallback(() => {
    setRecentMedallions([]);
  }, []);

  const resume = useCallback(() => {
    const s = loadGame(world);
    if (s) {
      seenRunMedallions.current = new Set(s.medallions ?? []);
      setRecentMedallions([]);
      const stored = loadMedallionStorage();
      rawDispatch({
        type: "LOAD",
        state:
          s.equippedMedallion == null && stored.equipped
            ? { ...s, equippedMedallion: stored.equipped }
            : s,
      });
    }
  }, [world]);

  // Autosave, at most every 1.5s. Throttled rather than debounced: the play timer changes
  // state every second, which would keep resetting a debounce so it never fired.
  const latest = useRef(state);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    latest.current = state;
    if (state.phase === "title" || saveTimer.current) return;
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      if (latest.current.phase !== "title") saveGame(latest.current);
    }, 1500);
  }, [state]);
  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (state.phase === "debrief") recordProfileRun(state);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase]);

  // Active-play timer (pauses when the tab is hidden).
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") rawDispatch({ type: "TICK", ms: 1000 });
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Sound reacts to state transitions rather than being sprinkled through the UI.
  useEffect(() => {
    const p = prev.current;
    prev.current = state;
    if (p === state) return;
    const d = state.deltas;
    const sum = (d.trust ?? 0) + (d.momentum ?? 0) + (d.delivery ?? 0) + (d.self ?? 0);
    if ((state.medallions?.length ?? 0) > (p.medallions?.length ?? 0)) sfx("summit");
    else if (state.activeEvent && state.activeEvent !== p.activeEvent) sfx("critical");
    else if (state.phase === "camp_reached" && p.phase !== "camp_reached")
      sfx(state.outcome === "summit" ? "summit" : "camp");
    else if (state.phase === "crisis" && p.phase !== "crisis") sfx("alert");
    else if (state.toasts.length > p.toasts.length) {
      const t = state.toasts[state.toasts.length - 1];
      if (t.kind === "consequence") sfx("echo");
      else if (sum > 0) sfx("rise");
      else if (sum < 0) sfx("fall");
    }
    if (state.hand.join() !== p.hand.join() && state.hand.length)
      setTimeout(() => sfx("draw"), 250);
  }, [state]);

  // Each world has its own soundscape; the mission library is silent.
  const weather = weatherOf(state);
  useEffect(() => {
    sound().setScene(state.phase === "title" ? null : state.world, weather);
  }, [state.phase, state.world, weather]);

  // Deltas are only for the floating +/− animation.
  useEffect(() => {
    if (!Object.keys(state.deltas).length) return;
    const t = setTimeout(() => rawDispatch({ type: "CLEAR_DELTAS" }), 2200);
    return () => clearTimeout(t);
  }, [state.deltas]);

  return {
    state,
    dispatch,
    hasSave,
    resume,
    unlockedMedallions,
    recentMedallions,
    clearRecentMedallions,
  };
}

export function useSoundSettings() {
  const snap = useSyncExternalStore(
    (fn) => sound().subscribe(fn),
    () => `${sound().muted}|${sound().ambientOn}`,
    () => "false|true",
  );
  const [muted, ambient] = snap.split("|").map((v) => v === "true");
  return {
    muted,
    ambient,
    toggleMute: () => sound().setMuted(!muted),
    toggleAmbient: () => sound().setAmbient(!ambient),
  };
}
