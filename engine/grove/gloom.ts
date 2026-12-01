/**
 * The Gloom: the team's bad habits, made visible. Every poor choice in a level feeds it and
 * every good one shrinks it. Let it grow and it brings a disaster (a landslide, a flood or a
 * fire) that blocks your way and drains the Heartwood until good leadership clears it.
 * Nobody fights the Gloom; you lead it away. Pure rules and content; the live store the
 * level, the 3D world and the top bar read is in components/mycelia/gloom.ts.
 */
import { blightDelta } from "./forest";
import type { LevelOutcome } from "./run";
import { T } from "./tuning";

export type DisasterKind = "landslide" | "flood" | "fire";

export const GLOOM: Record<
  number,
  {
    creature: string;
    disaster: DisasterKind;
    /** For the level's briefing: who they are, what they do, and what feeds them. */
    brief: string;
    grows: string;
    cleared: string;
  }
> = {
  1: {
    creature: "Mud ghouls",
    disaster: "landslide",
    brief:
      "Mud ghouls feed on people being ignored or judged. Each time a mushroom is shut down, one joins you. Two in a row bring a landslide that blocks your path and hurts the Heartwood.",
    grows:
      "A mud ghoul joins you: a mushroom was just shut down. Make room for someone to drive it off.",
    cleared: "The ghouls slink off and the mud settles. Making room cleared the way.",
  },
  2: {
    creature: "Whisperers",
    disaster: "flood",
    brief:
      "Whisperers twist messages. They feed on jargon, vague words and replies nobody checked. Each slip lets one in; two in a row flood the roots and hurt the Heartwood.",
    grows:
      "A Whisperer joins you: it feeds on unclear words and unchecked replies, and twists the warning as it travels. Speak plainly and check what was heard to drive it off.",
    cleared: "The Whisperers fade and the water drains. Clear words cleared the way.",
  },
  3: {
    creature: "Bog wraiths",
    disaster: "flood",
    brief:
      "Bog wraiths rise from the pool when someone takes sides, attacks or pushes their own plan. Two in a row flood the path and hurt the Heartwood.",
    grows:
      "A bog wraith rises: taking sides or pushing a plan feeds it. Ask what each side needs to drive it off.",
    cleared: "The wraiths sink back and the water falls. Asking about needs cleared the way.",
  },
  4: {
    creature: "The Hollow Witch",
    disaster: "fire",
    brief:
      "The Hollow Witch feeds on rash guesses. Each big test without enough information makes her stronger; twice in a row and she sets the hollow on fire, which hurts the Heartwood.",
    grows:
      "The Hollow Witch grows bolder: a big guess was made without enough information. Ask more mushrooms and test small to drive her off.",
    cleared: "The witch retreats and the fire dies down. Careful testing cleared the way.",
  },
  5: {
    creature: "Mud ghouls",
    disaster: "landslide",
    brief:
      "Mud ghouls return when the grove is rushed, ignored or given orders without a reason. Two in a row bring a landslide and hurt the Heartwood.",
    grows: "A mud ghoul joins you: the grove was rushed or ignored. Lead together to drive it off.",
    cleared: "The ghouls slink off and the path opens. Leading together cleared the way.",
  },
};

export const DISASTER_NAME: Record<DisasterKind, string> = {
  landslide: "A landslide",
  flood: "A flash flood",
  fire: "A forest fire",
};

// The numbers (poor choices before a disaster, its cost, health per level, starting health)
// are in tuning.ts: T.disasterAt, T.disasterCost, T.levelHeal, T.startHealth.

export type Disaster = { kind: DisasterKind; x: number; z: number; r: number; born: number };

export type GloomState = {
  /** The level being played, or 0 between levels. */
  level: number;
  /** How strong the Gloom is now: creatures circling you. */
  gloom: number;
  /** A disaster is due: the world places it in your path. */
  pending: boolean;
  disaster: Disaster | null;
  /** Disasters this level, cleared or not. */
  disasters: number;
  message: { key: number; text: string; tone: "bad" | "good" } | null;
  /** Poor and good choices this level, and unfinished business resolved (for the forest's rot). */
  bad?: number;
  good?: number;
  mended?: number;
};

/** Health this level has cost the Heartwood so far. */
export const healthLost = (s: GloomState) =>
  s.disasters * T.disasterCost + (s.disaster ? T.disasterCost : 0);

/** Health a finished level gives back: how well the level's skill was shown. */
export function healthGain(o: LevelOutcome) {
  const v = Object.values(o.skills).filter((x): x is number => x !== undefined);
  const avg = v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
  return Math.round((T.levelHeal * avg) / 100);
}

/** The level's outcome, with what it did to the Heartwood (given the level's Gloom state). */
export function heartOf(o: LevelOutcome, s: GloomState | null): LevelOutcome {
  const mine = s && s.level === o.level ? s : null;
  return {
    ...o,
    carry: mine
      ? {
          ...o.carry,
          // What follows you out: the creatures still circling, and the rot this level spread.
          gloom: Math.min(T.gloomCarryMax, mine.gloom),
          blight: blightDelta({
            bad: mine.bad ?? 0,
            good: mine.good ?? 0,
            disasters: mine.disasters + (mine.disaster ? 1 : 0),
            mended: mine.mended ?? 0,
          }),
        }
      : o.carry,
    heart: {
      gain: healthGain(o),
      lost: mine ? healthLost(mine) : 0,
      disasters: mine?.disasters ?? 0,
    },
  };
}
