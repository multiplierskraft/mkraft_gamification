/**
 * What the screens say about each character and each level: roles, traits, how to support
 * them, and the level cards. Words only; the rules live in the level files.
 */
import type { CastId } from "./level1";

export type Profile = {
  role: string;
  /** One line for the Characters page. */
  about: string;
  traits: [string, string, string];
  /** What helps this one open up. */
  support: [string, string, string];
  /** What it brings to the grove once it trusts you. */
  outcome: string;
};

export const PROFILES: Record<CastId, Profile> = {
  morel: {
    role: "Quiet Noticer",
    about: "Sees what others miss, but rarely says it out loud.",
    traits: ["Observant", "Gentle", "Unsure"],
    support: [
      "Ask what they've noticed",
      "Keep louder voices waiting",
      "Don't judge the idea first",
    ],
    outcome: "Morel shares where the rot began — the clue that solves Level 4.",
  },
  inkcap: {
    role: "Shy Listener",
    about: "Counts and records everything. Worries the numbers won't be believed.",
    traits: ["Thoughtful", "Precise", "Quiet"],
    support: [
      "Listen without judgement",
      "Be curious about the information",
      "Give them time to open up",
    ],
    outcome: "Inkcap starts to feel safer and shares the spore count you'll need later.",
  },
  bracket: {
    role: "Proud Keeper",
    about: "Remembers the old ways of the grove, and an old mistake.",
    traits: ["Loyal", "Stubborn", "Ashamed"],
    support: ["Make it safe to admit mistakes", "Ask, don't accuse", "Thank them for honesty"],
    outcome: "Bracket admits the old spring was blocked — and stops guarding the west roots.",
  },
  puffball: {
    role: "Bold Starter",
    about: "Loves big, fast plans. Talks first, worries later.",
    traits: ["Energetic", "Loud", "Warm"],
    support: [
      "Ask what's behind the plan",
      "Slow the pace, not the person",
      "Let others finish first",
    ],
    outcome: "Puffball admits the cold nights scare it, and brings the warmth of the team.",
  },
  chanterelle: {
    role: "Confident Voice",
    about: "Speaks for the east roots. Sounds certain, feels afraid.",
    traits: ["Confident", "Protective", "Blunt"],
    support: [
      "Hear the need under the demand",
      "Stay calm when it pushes",
      "Ask what it's afraid of",
    ],
    outcome: "Chanterelle shares that the east roots are cracking — and starts to listen.",
  },
};

export type LevelInfo = {
  tagline: string;
  goal: string;
  steps: string[];
  minutes: string;
  region: string;
  /** Card art colours: the sky and the light of the place. */
  tint: [string, string];
};

export const LEVEL_INFO: Record<number, LevelInfo> = {
  1: {
    tagline: "Create a safe space so everyone feels heard and valued.",
    goal: "Bring every mushroom into the first council, and help each one share what it knows.",
    steps: [
      "Find the hidden mushrooms",
      "Listen to their ideas",
      "Make them feel safe",
      "Wake the first ring of light",
    ],
    minutes: "20 min",
    region: "Heartwood Glade",
    tint: ["#3a2a12", "#F2B84B"],
  },
  2: {
    tagline: "Carry one warning through the forest without losing its meaning.",
    goal: "Get Morel's warning to the Heartwood, mushroom to mushroom, meaning exactly what Morel said.",
    steps: [
      "Hear the warning from Morel",
      "Choose your words at each mushroom",
      "Check what they heard",
      "Deliver it to the Heartwood",
    ],
    minutes: "20 min",
    region: "Whispering Roots",
    tint: ["#24183a", "#8A6BBE"],
  },
  3: {
    tagline: "Untangle a fight over the pool by finding what each side needs.",
    goal: "Find what Chanterelle and Bracket really need, then propose an accord that works for both.",
    steps: [
      "Hear both sides of the conflict",
      "Ask what each side needs, and why",
      "Keep the rot away from the pool",
      "Propose an accord that works for both",
    ],
    minutes: "20 min",
    region: "The Old Pool",
    tint: ["#14232e", "#7fd1c7"],
  },
  4: {
    tagline: "Find the true cause of the rot by testing small and listening wide.",
    goal: "Gather clues and readings, then find the real cause of the rot in as few tests as you can.",
    steps: [
      "Collect evidence in the hollow",
      "Ask each mushroom what it saw",
      "Choose your hypotheses",
      "Test until you find the true cause",
    ],
    minutes: "20 min",
    region: "Spore Hollow",
    tint: ["#1d1f22", "#9aa3a0"],
  },
  5: {
    tagline: "Hold back the Long Dark with everything you've learned.",
    goal: "Get four things done at once while the dark closes in. Everyone who trusts you will help.",
    steps: [
      "Share the work out",
      "Keep your energy up",
      "Let the team hold the dark",
      "Wake the Heartwood",
    ],
    minutes: "20 min",
    region: "Heartwood Glade",
    tint: ["#2e1a0c", "#ff9a3c"],
  },
};

/** What the grove calls you, by levels won. */
export const RANKS = [
  "Novice Leader",
  "Trusted Listener",
  "Clear Voice",
  "Peacemaker",
  "Pathfinder",
  "Heartwood Guardian",
];
