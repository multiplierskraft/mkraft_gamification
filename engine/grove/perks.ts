/**
 * Hidden finds at the forest's edge: what they are and what they give. Pure data; their
 * positions and the React context live in components/mycelia/perks.ts.
 */
export type PerkKind = "moonwater" | "starmoss" | "memory";

export type Perk = {
  id: string;
  kind: PerkKind;
  name: string;
  /** What you're told when you find it. */
  found: string;
  x: number;
  z: number;
};

export const PERK_KIND: Record<
  PerkKind,
  { energy: number; growth: number; color: string; effect: string }
> = {
  moonwater: { energy: 10, growth: 0, color: "#8fd8ff", effect: "+10 energy" },
  starmoss: { energy: 0, growth: 15, color: "#ffd27a", effect: "+15 Growth to your Grove Score" },
  memory: {
    energy: 0,
    growth: 5,
    color: "#c7a6ff",
    effect: "a memory of the old grove, +5 Growth",
  },
};

/** Every hidden find. Where each one sits is worked out by the 3D world. */
export const PERK_LIST: Omit<Perk, "x" | "z">[] = [
  {
    id: "moonwater-n",
    kind: "moonwater",
    name: "Moonwater spring",
    found: "Cold, clear water pooled in a hollow stone. You drink, and feel steadier.",
  },
  {
    id: "starmoss-ne",
    kind: "starmoss",
    name: "Star moss",
    found: "A patch of moss that glows like a night sky. You carry a little back for the grove.",
  },
  {
    id: "memory-e",
    kind: "memory",
    name: "Heartwood memory",
    found:
      "A seed of the Heartwood, long fallen. Holding it, you hear the grove as it once was: every voice at once, and none afraid.",
  },
  {
    id: "moonwater-se",
    kind: "moonwater",
    name: "Moonwater spring",
    found: "A trickle of moonwater between the roots. You rest a moment beside it.",
  },
  {
    id: "starmoss-s",
    kind: "starmoss",
    name: "Star moss",
    found: "Star moss, growing where no one walks. The grove will glow a little brighter for it.",
  },
  {
    id: "memory-sw",
    kind: "memory",
    name: "Heartwood memory",
    found:
      "An old carving on a stone: five mushrooms in a ring, roots joined. Someone led like this before you.",
  },
  {
    id: "moonwater-w",
    kind: "moonwater",
    name: "Moonwater spring",
    found: "Moonwater, still and silver. You feel your strength come back.",
  },
  {
    id: "starmoss-nw",
    kind: "starmoss",
    name: "Star moss",
    found: "Star moss on a fallen trunk, the last of the old light. You take a sprig.",
  },
];

/** Growth points from everything found this run. */
export const perkGrowth = (found: string[] = []) =>
  found.reduce((sum, id) => {
    const p = PERK_LIST.find((x) => x.id === id);
    return sum + (p ? PERK_KIND[p.kind].growth : 0);
  }, 0);
