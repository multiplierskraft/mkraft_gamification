import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore } from "react";

import { clearSave, loadGame, loadMedallionStorage, mergeUnlockedMedallions, saveGame, setStorageWorld } from "@/components/summit/storage";
import {
  newGame,
  reducer,
  weatherOf,
  type GameAction,
} from "@/engine/summit/engine";

import { recordProfileRun } from "@/components/summit/profile";
import { missionSync, type ServerRun } from "@/components/summit/sync";
import { gameOfWorld } from "@/engine/summit/sync";
import { sfx, sound } from "@/components/summit/sound";
import type { GameState, WorldId } from "@/engine/summit/types";

/** One mission world's game: its state, its browser save and its medallions. */
export function useGame(world: WorldId) {
  setStorageWorld(world);
  const [state, rawDispatch] = useReducer(reducer, undefined, () => newGame(1, world));
  const [saved, setSaved] = useState<GameState | null>(null);
  const hasSave = Boolean(saved);
  const serverRun = useRef<ServerRun | null>(null);
  const game = gameOfWorld(world);
  const [unlockedMedallions, setUnlockedMedallions] = useState<string[]>([]);
  const [recentMedallions, setRecentMedallions] = useState<string[]>([]);
  const prev = useRef<GameState>(state);
  const hydratedMedallions = useRef(false);
  const seenRunMedallions = useRef<Set<string>>(new Set());

  // Load save and persisted cosmetic medallions on the client only (SSR renders the title screen).
  useEffect(() => {
    setSaved(loadGame(world));
    // The server's run, when there is one, wins over this browser's copy.
    missionSync.adopt = (s) => rawDispatch({ type: "LOAD", state: s });
    missionSync.ended = () => {
      serverRun.current = null;
      lastPlayed.current = null;
      clearSave(world);
      setSaved(null);
      rawDispatch({ type: "LOAD", state: { ...newGame(1, world), phase: "title" } });
      window.alert("This run was ended by your facilitator. You can start a new one.");
    };
    if (game)
      void missionSync.current(game).then((r) => {
        serverRun.current = r;
        if (r && r.state.phase !== "debrief") setSaved(r.state);
      });
    // This game's medallions earned on the server (another browser, another session).
    if (game) void missionSync.medallions(game).then((ids) => {
      if (ids.length) setUnlockedMedallions(mergeUnlockedMedallions(ids).unlocked);
    });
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

  const dispatch = useCallback(
    (a: GameAction) => {
      rawDispatch(a);
      if (a.type === "NEW_GAME") {
        seenRunMedallions.current.clear();
        setRecentMedallions([]);
        serverRun.current = null;
        if (game) missionSync.start(game, Boolean(a.crewMode));
      } else missionSync.push(a);
    },
    [game],
  );

  const clearRecentMedallions = useCallback(() => {
    setRecentMedallions([]);
  }, []);

  const resume = useCallback(() => {
    // Once this tab has a server run attached, the browser copy is the up-to-date one.
    const r = missionSync.runId ? null : serverRun.current;
    if (r) missionSync.resume(r);
    const s = r?.state ?? loadGame(world);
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

  // Back on the title screen mid-run: offer to continue where the player left off.
  const lastPlayed = useRef<GameState | null>(null);
  useEffect(() => {
    if (state.phase !== "title") lastPlayed.current = state;
    else if (lastPlayed.current && lastPlayed.current.phase !== "debrief") setSaved(lastPlayed.current);
  }, [state]);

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

  // A facilitator's pause (admin Live tab), asked every 4 s while a mission is on screen.
  const [paused, setPaused] = useState<"all" | "org" | "you" | null>(null);
  const pausedRef = useRef(false);
  const inMission = state.phase !== "title" && state.phase !== "debrief";
  useEffect(() => {
    if (!game || !inMission) {
      pausedRef.current = false;
      setPaused(null);
      return;
    }
    let live = true;
    const ask = async () => {
      const r = await missionSync.control(game);
      if (!live || !r) return;
      pausedRef.current = r.paused;
      setPaused(r.paused ? (r.by ?? "you") : null);
    };
    void ask();
    const id = setInterval(ask, 4000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [game, inMission]);

  // Active-play timer (stops when the tab is hidden or play is paused).
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState !== "visible" || pausedRef.current) return;
      rawDispatch({ type: "TICK", ms: 1000 });
      missionSync.push({ type: "TICK", ms: 1000 });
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
    paused,
    hasSave,
    saved,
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
