/**
 * Every word the game shows, addressable by a stable key, so the words can come from the
 * database instead of the code.
 *
 * The words still live in the engine's own objects (CAST_RULES, REPLIES, TASKS, BRIEFS…), which
 * the rules and the screens read as before. `applyTexts` writes a content version's words into
 * those objects in place; anything it doesn't mention goes back to the words in the code. Keys
 * look like `REPLIES.risky.label` or `TASKS.water.options.flood.line`: arrays of things with an
 * `id` use the id, other arrays use the position.
 *
 * Only words change this way. Ids, qualities, styles, numbers and colours are rules, and stay
 * in the code, so the server's replay always scores a level the same way the browser did.
 */
import { BRIEFS } from "./briefs";
import { LESSON, SPORE_LOG } from "./content";
import { MENDS } from "./forest";
import { DISASTER_NAME, GLOOM } from "./gloom";
import { CAST_RULES, REPLIES } from "./level1";
import { ECHOES, PHRASES } from "./level2";
import { ACCORDS, ASKS, CHECK, SIDES, TRUST_COACH } from "./level3";
import { CAUSES, READINGS } from "./level4";
import { MEMORY, TASKS } from "./level5";
import { LEVEL_NAMES } from "./levelNames";
import { PERK_KIND, PERK_LIST } from "./perks";
import { LEVEL1, LEVEL2, LEVEL3, LEVEL4, LEVEL5 } from "./placements";
import { LEVEL_INFO, PROFILES, RANKS } from "./profiles";
import { BADGES, ENDINGS, LEVELS } from "./run";
import { applyTuning } from "./tuning";

/** Where the words are. */
const ROOTS: Record<string, unknown> = {
  CAST_RULES,
  PROFILES,
  RANKS,
  LEVELS,
  LEVEL_NAMES,
  LEVEL_INFO,
  BRIEFS,
  REPLIES,
  PHRASES,
  ECHOES,
  ASKS,
  SIDES,
  TRUST_COACH,
  CHECK,
  ACCORDS,
  CAUSES,
  READINGS,
  TASKS,
  MEMORY,
  MENDS,
  GLOOM,
  DISASTER_NAME,
  ENDINGS,
  BADGES,
  SPORE_LOG,
  LESSON,
  PERK_LIST,
  PERK_KIND,
  LEVEL1,
  LEVEL2,
  LEVEL3,
  LEVEL4,
  LEVEL5,
};

/** Strings under these keys are rules or identifiers, not words. */
const NOT_WORDS = new Set([
  "id",
  "at",
  "by",
  "voice",
  "quality",
  "shadow",
  "kind",
  "disaster",
  "color",
  "tint",
  "side",
  "points",
  "hidden",
  "chain",
  "node",
  "shape",
  "cause",
  "size",
  "phase",
  "tone",
  "type",
  "facing",
  "owner",
]);

type Slot = { parent: Record<string | number, unknown>; key: string | number };

function walk(node: unknown, path: string, out: Map<string, Slot>) {
  if (Array.isArray(node)) {
    node.forEach((child, i) => {
      const seg =
        child && typeof child === "object" && typeof (child as { id?: unknown }).id === "string"
          ? (child as { id: string }).id
          : String(i);
      if (typeof child === "string")
        out.set(`${path}.${seg}`, { parent: node as unknown as Slot["parent"], key: i });
      else walk(child, `${path}.${seg}`, out);
    });
    return;
  }
  if (!node || typeof node !== "object") return;
  for (const [k, v] of Object.entries(node)) {
    if (NOT_WORDS.has(k)) continue;
    if (typeof v === "string") out.set(`${path}.${k}`, { parent: node as Slot["parent"], key: k });
    else if (typeof v === "object") walk(v, `${path}.${k}`, out);
  }
}

const SLOTS = new Map<string, Slot>();
for (const [name, root] of Object.entries(ROOTS)) walk(root, name, SLOTS);

/** The words as written in the code, captured before anything replaces them. */
const DEFAULTS: Record<string, string> = Object.fromEntries(
  [...SLOTS].map(([k, s]) => [k, s.parent[s.key] as string]),
);

/** Every word in the code, by key: what content version 1 is made from. */
export const defaultTexts = (): Record<string, string> => ({ ...DEFAULTS });

/** The words in use right now. */
export const currentTexts = (): Record<string, string> =>
  Object.fromEntries([...SLOTS].map(([k, s]) => [k, s.parent[s.key] as string]));

/**
 * Puts a content version's words in place. Keys it doesn't give go back to the code's words;
 * keys the game doesn't know, and values that aren't strings, are ignored and reported.
 */
export function applyTexts(texts: Record<string, unknown> | null | undefined) {
  const unknown: string[] = [];
  for (const [k, s] of SLOTS) s.parent[s.key] = DEFAULTS[k];
  for (const [k, v] of Object.entries(texts ?? {})) {
    const s = SLOTS.get(k);
    if (!s || typeof v !== "string") unknown.push(k);
    else s.parent[s.key] = v;
  }
  return { applied: Object.keys(texts ?? {}).length - unknown.length, unknown };
}

/**
 * Runs `fn` with a content version's words in place, then puts the code's words back. For the
 * server, which replays runs from different content versions: `fn` must be synchronous, so no
 * other request can see the words in between.
 */
export function withTexts<T>(texts: Record<string, unknown> | null | undefined, fn: () => T): T {
  applyTexts(texts);
  try {
    const out = fn();
    if (out instanceof Promise) throw new Error("withTexts needs a synchronous function.");
    return out;
  } finally {
    applyTexts(null);
  }
}

/** A content version as the game uses it: its words and its numbers. */
export type ContentData = {
  texts?: Record<string, unknown> | null;
  tuning?: Record<string, unknown> | null;
};

/** Puts a content version's words and numbers in place (null: the code's own). */
export function applyContent(c: ContentData | null | undefined) {
  applyTuning(c?.tuning);
  return applyTexts(c?.texts);
}

/**
 * Runs `fn` with a content version's words and numbers in place, then puts the code's back.
 * For the server: `fn` must be synchronous, so no other request sees them in between.
 */
export function withContent<T>(c: ContentData | null | undefined, fn: () => T): T {
  applyContent(c);
  try {
    const out = fn();
    if (out instanceof Promise) throw new Error("withContent needs a synchronous function.");
    return out;
  } finally {
    applyContent(null);
  }
}
