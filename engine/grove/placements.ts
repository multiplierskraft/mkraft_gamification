/**
 * Where each level happens on the map: where you start, where every mushroom stands, and
 * the things you can find there. Pure data, plus the functions that deal a run's layout from
 * its seed (variation.ts): `level1Layout`, `level2Layout`, `cluesFor`. Without a seed they
 * give the original layout.
 */
import { castRules, type CastId } from "./level1";
import type { CauseId } from "./level4";
import { shuffled, type Seed } from "./variation";

export type Spot = { x: number; z: number };
type Start = { x: number; z: number; facing: number };

// facing: 0 looks toward +z (south), Math.PI toward -z (north), ±PI/2 east/west.
const NORTH = Math.PI;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;

export const LEVEL1 = {
  start: { x: 0, z: 11, facing: NORTH } as Start,
  /** The loud ones stand out in the open; the quiet ones are hiding (original layout). */
  spots: {
    puffball: { x: 5.5, z: 5 },
    chanterelle: { x: -5.5, z: 4 },
    morel: { x: -25, z: 14.5 },
    inkcap: { x: 20, z: -16.5 },
    bracket: { x: -14.5, z: -25 },
  } as Record<CastId, Spot>,
  hidden: ["morel", "inkcap", "bracket"] as CastId[],
  /** Why the loud ones are where they are. */
  posts: {
    puffball: "At the council circle, ready to talk first.",
    chanterelle: "At the council circle, speaking for the east roots.",
  } as Partial<Record<CastId, string>>,
  /**
   * Where the quiet ones can hide: out in the forest around the glade, off the paths, among the
   * trees. Each run deals three of the six; in the original layout Morel has the first, Inkcap
   * the second, Bracket the third. `{name}` is the one hiding there. `kind` is the cover.
   */
  hideSpots: [
    {
      id: "log",
      kind: "log",
      x: -25,
      z: 14.5,
      post: "Behind a fallen log deep in the trees, south-west of the glade.",
      line: "You find {name} tucked behind a fallen log, far from the council.",
    },
    {
      id: "rocks",
      kind: "rocks",
      x: 20,
      z: -16.5,
      post: "Among mossy rocks in the trees, north-east of the glade.",
      line: "You find {name} half hidden among the rocks, counting something under its breath.",
    },
    {
      id: "hollow-tree",
      kind: "stump",
      x: -14.5,
      z: -25,
      post: "Inside a hollow stump, north-west of the glade.",
      line: "You find {name} curled up inside a hollow stump, out of everyone's sight.",
    },
    {
      id: "ferns",
      kind: "rocks",
      x: 22.5,
      z: 13,
      post: "Behind a boulder among the ferns, south-east of the glade.",
      line: "You find {name} pressed behind a boulder in the ferns.",
    },
    {
      id: "stump",
      kind: "stump",
      x: -13,
      z: 22.5,
      post: "Behind an old stump, south-west of the glade.",
      line: "You find {name} behind an old stump, hoping nobody would look this far.",
    },
    {
      id: "thicket",
      kind: "log",
      x: 10,
      z: 27.5,
      post: "In a thicket off the path to the forest edge.",
      line: "You find {name} deep in a thicket, well off the path.",
    },
  ],
};

/** This run's Level 1: where each quiet one hides, what's said about it, and when it's found. */
export function level1Layout(seed: Seed) {
  const spots = { ...LEVEL1.spots };
  const posts = { ...LEVEL1.posts } as Record<CastId, string>;
  const hideLine: Partial<Record<CastId, string>> = {};
  const dealt = shuffled(seed, "L1.hide", LEVEL1.hideSpots);
  LEVEL1.hidden.forEach((id, i) => {
    const h = dealt[i];
    spots[id] = { x: h.x, z: h.z };
    posts[id] = h.post;
    hideLine[id] = h.line.replaceAll("{name}", castRules(id).name);
  });
  return { spots, posts, hideLine, hidden: LEVEL1.hidden };
}

export const LEVEL2 = {
  start: { x: 34, z: -5, facing: EAST } as Start,
  /** Morel, where the rot began. */
  posts: {
    morel: "Where the rot began. Morel saw it first, and waits to tell you.",
  } as Partial<Record<CastId, string>>,
  /** The relay roots along the Whispering Roots, in the order the warning travels. */
  relay: [
    { x: 45, z: 4, post: "First relay root: the warning starts here." },
    { x: 52, z: -17, post: "Second relay root, deep in the valley." },
    { x: 61, z: -7, post: "Third relay root, out on the far side." },
    { x: 56, z: 4, post: "Last relay root, nearest the way home to the Heartwood." },
  ],
  /** The original layout. */
  spots: {
    morel: { x: 41, z: -2 },
    inkcap: { x: 45, z: 4 },
    bracket: { x: 52, z: -17 },
    puffball: { x: 61, z: -7 },
    chanterelle: { x: 56, z: 4 },
  } as Record<CastId, Spot>,
};

/** This run's Level 2: each mushroom at its relay root, in the order of `chain`. */
export function level2Layout(chain: CastId[]) {
  const spots = { ...LEVEL2.spots };
  const posts = { ...LEVEL2.posts } as Record<CastId, string>;
  chain.forEach((id, i) => {
    const r = LEVEL2.relay[i];
    spots[id] = { x: r.x, z: r.z };
    posts[id] = r.post;
  });
  return { spots, posts };
}

export const LEVEL3 = {
  start: { x: -4, z: -38, facing: NORTH } as Start,
  pool: { x: -4, z: -55 },
  /** The two sides of the pool, and the three who came to watch. */
  posts: {
    chanterelle: "On the east roots, guarding their side of the pool.",
    bracket: "On the west roots, guarding their side of the pool.",
    morel: "On the path, hoping someone listens to both sides.",
    inkcap: "On the path, quietly measuring how fast the rot spreads.",
    puffball: "On the path, impatient for it all to be over.",
  } as Record<CastId, string>,
  spots: {
    chanterelle: { x: 5, z: -55 },
    bracket: { x: -13, z: -55 },
    morel: { x: -8, z: -45 },
    inkcap: { x: -1, z: -44 },
    puffball: { x: 3, z: -47 },
  } as Record<CastId, Spot>,
};

export type FieldClue = {
  id: string;
  x: number;
  z: number;
  title: string;
  text: string;
  points: CauseId[];
};

export const LEVEL4 = {
  start: { x: -34, z: 4, facing: WEST } as Start,
  /** Spread across Spore Hollow, each studying its own corner of the rot. */
  posts: {
    morel: "At the hollow's east edge, retracing where the rot began.",
    inkcap: "On the north side, counting spores.",
    bracket: "In the south-west, near the old roots it knows best.",
    puffball: "Near the sour puddle, wanting answers fast.",
    chanterelle: "At the far west edge, checking the dry roots.",
  } as Record<CastId, string>,
  spots: {
    morel: { x: -44, z: 13 },
    inkcap: { x: -58, z: -4 },
    bracket: { x: -55, z: 13 },
    puffball: { x: -45, z: -6 },
    chanterelle: { x: -61, z: 6 },
  } as Record<CastId, Spot>,
  /**
   * Things in and around the hollow you can walk up to and look at, spread out to its edges, at
   * their original spots. Each run
   * deals the five spots out among them (`cluesFor`).
   */
  clues: [
    {
      id: "puddle",
      x: -50,
      z: -13,
      title: "A sour puddle",
      text: "The water here smells sour and doesn't move at all.",
      points: ["spring"],
    },
    {
      id: "drift",
      x: -66.5,
      z: -0.5,
      title: "A spore drift",
      text: "Spores are piled thick on the north side of this stump, and nowhere else.",
      points: ["spring"],
    },
    {
      id: "channel",
      x: -58.5,
      z: 18.5,
      title: "A blocked channel",
      text: "An old water channel, filled in with stones. It runs north, toward the spring.",
      points: ["spring"],
    },
    {
      id: "stump",
      x: -38,
      z: 16,
      title: "A frost-split stump",
      text: "Split by frost. But the rot around it is old — older than the cold nights.",
      points: ["cold"],
    },
    {
      id: "roots",
      x: -40.5,
      z: -1.5,
      title: "Dry, cracked roots",
      text: "Cracked and dry, but not rotten. Dry weather hurts them; it isn't what rots them.",
      points: ["dry"],
    },
  ] as FieldClue[],
  /** How close you must come to examine something. */
  lookRadius: 2.6,
  /** Where the three causes picked for testing are tried. */
  patches: [
    { x: -47, z: 6 },
    { x: -51, z: 9 },
    { x: -54, z: 4 },
  ],
};

export const LEVEL5 = {
  start: { x: 0, z: 12, facing: NORTH } as Start,
  /** Back in the glade, each at the post of the task that waits there. */
  posts: {
    bracket: "At the north spring, ready to route the water.",
    puffball: "On the east side, where the last flare-up will come.",
    chanterelle: "On the west side, holding the final message.",
    morel: "Close to the Heartwood, waiting to be asked.",
    inkcap: "At the glade's edge, watching for the Long Dark.",
  } as Record<CastId, string>,
  spots: {
    bracket: { x: -3, z: -12 },
    // Close enough to the path from the start that the side panels never hide them.
    puffball: { x: 7.5, z: 2.5 },
    chanterelle: { x: -7.5, z: 2.5 },
    morel: { x: 2.5, z: -4.5 },
    inkcap: { x: 7, z: -9 },
  } as Record<CastId, Spot>,
};

/** This run's Spore Hollow: the same five things, each dealt to one of the five spots. */
export function cluesFor(seed: Seed): FieldClue[] {
  const spots = shuffled(
    seed,
    "L4.clues",
    LEVEL4.clues.map((c) => ({ x: c.x, z: c.z })),
  );
  return LEVEL4.clues.map((c, i) => ({ ...c, ...spots[i] }));
}
