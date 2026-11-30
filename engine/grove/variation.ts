/**
 * Seeded variation: each run carries a seed, and everything that differs between runs is dealt
 * out from it — where the quiet mushrooms hide, the order the warning travels in, where the
 * clues lie in Spore Hollow, which loud mushroom cuts in first, and the order answers are shown
 * in. The same seed always deals the same way, so the server's replay sees exactly what the
 * player saw. A run without a seed (made before seeds existed) gets the original layout.
 *
 * What a good answer is doesn't vary: the game teaches the same habits every time. What varies
 * is where things are and in what order, so knowing last run's layout or button order
 * doesn't help.
 */

export type Seed = number | null | undefined;

/** A new seed for a run: a whole number from 1 to 2^31 − 1. */
export const newSeed = () => 1 + Math.floor(Math.random() * 0x7ffffffe);

/** FNV-1a: a string to 32 bits. */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: a small, fast generator with good spread. */
function mulberry(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A generator for one thing in one run: the same seed and key always give the same numbers. */
export const rngFor = (seed: number, key: string) => mulberry(hash(`${seed}:${key}`));

/**
 * The list in this run's order for `key`. Without a seed: the list as written, turned by
 * `rotate` places (the old way of moving the best answer around).
 */
export function shuffled<T>(seed: Seed, key: string, list: readonly T[], rotate = 0): T[] {
  if (!seed) return list.map((_, i) => list[(i + rotate) % list.length]);
  const out = [...list];
  const r = rngFor(seed, key);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
