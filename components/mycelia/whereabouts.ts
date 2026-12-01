/**
 * Where the player is, for messages that stay on screen "until you walk away from them": the
 * 3D world registers a reader, and a message notes where you were when it appeared.
 */
import { useEffect, useState } from "react";

type Pos = { x: number; z: number };
let reader: (() => Pos | null) | null = null;

/** The world tells us how to read the player's position (and stops when it goes). */
export function registerPlayer(read: (() => Pos | null) | null) {
  reader = read;
}

export const playerPos = (): Pos | null => reader?.() ?? null;

/** How far you walk before a message you've left behind goes away. */
export const WALK_AWAY = 7;

/**
 * Keeps `item` on screen until it's closed, replaced, withdrawn by the game (null), or the player
 * walks `WALK_AWAY` from where they were when it appeared. Returns the item to show (or null) and a close function.
 */
export function useStickyMessage<T extends { key: number | string } | null>(item: T) {
  const [shown, setShown] = useState<T | null>(item);
  const [seen, setSeen] = useState<number | string | null>(item?.key ?? null);
  // A new message replaces the old one at once; when the game takes it back (null), it goes.
  const key = item?.key ?? null;
  if (key !== seen) {
    setSeen(key);
    setShown(item);
  }
  useEffect(() => {
    if (!shown) return;
    const from = playerPos();
    if (!from) return;
    const id = setInterval(() => {
      const p = playerPos();
      if (p && Math.hypot(p.x - from.x, p.z - from.z) > WALK_AWAY) setShown(null);
    }, 300);
    return () => clearInterval(id);
  }, [shown]);
  return [shown, () => setShown(null)] as const;
}
