/**
 * The forest between levels: what one level leaves behind for the next.
 *
 * - **Gloom** that was still circling you when a level ended follows you into the next one
 *   (up to `T.gloomCarryMax` creatures), so a level never starts from a clean slate it didn't earn.
 * - **Blight**: rot in the forest, 0–100. Poor choices and disasters spread it; good choices and
 *   resolved business clear it. It is shown on the ground in every level that follows.
 * - **Left undone** (threads): objectives a level ended without. A voice never heard in the
 *   council, a warning that arrived garbled, a conflict left unsettled, a cause never found. They
 *   stay on the record for the rest of the run (and in the report); they can't be gone back to.
 *
 * Pure rules: the browser and the server's replay both use them.
 */
import type { CastId } from "./level1";
import type { LevelOutcome, Run } from "./run";
import { T } from "./tuning";

export type ThreadId =
  | "voice:morel"
  | "voice:inkcap"
  | "voice:bracket"
  | "voice:puffball"
  | "voice:chanterelle"
  | "message"
  | "accord"
  | "cause";

/** One thing a level left undone: which one, the level it's from, and whose it is. */
export type Thread = { id: ThreadId; level: number; owner: CastId };

export type Forest = {
  /** Gloom creatures following you into the next level. */
  gloom: number;
  /** Rot in the forest, 0–100. */
  blight: number;
  /** What earlier levels left undone, oldest first. */
  threads: Thread[];
};

export const emptyForest = (): Forest => ({ gloom: 0, blight: 0, threads: [] });
export const forestOf = (r: Pick<Run, "forest">): Forest => ({ ...emptyForest(), ...(r.forest ?? {}) });

/** What each thing left undone is called, whose it is, and what it means. */
export const MENDS: Record<ThreadId, { title: string; owner: CastId; summary: string }> = {
  "voice:morel": { title: "Morel was never heard", owner: "morel", summary: "Morel never got to share its idea in the council." },
  "voice:inkcap": { title: "Inkcap's numbers went unheard", owner: "inkcap", summary: "Inkcap never got to share its spore counts." },
  "voice:bracket": { title: "Bracket held something back", owner: "bracket", summary: "Bracket never got to say what it knows about the north spring." },
  "voice:puffball": { title: "Puffball felt brushed off", owner: "puffball", summary: "Puffball never felt heard in the council." },
  "voice:chanterelle": { title: "Chanterelle felt dismissed", owner: "chanterelle", summary: "Chanterelle never shared what the east roots are going through." },
  message: { title: "The warning arrived garbled", owner: "morel", summary: "The warning didn't reach the Heartwood as Morel meant it." },
  accord: { title: "The knot is still tied", owner: "bracket", summary: "Chanterelle and Bracket never reached an accord that works for both." },
  cause: { title: "The cause is still unknown", owner: "inkcap", summary: "The true cause of the rot was never found." },
};

export const THREAD_IDS = Object.keys(MENDS) as ThreadId[];
export const isThreadId = (v: unknown): v is ThreadId =>
  typeof v === "string" && (THREAD_IDS as string[]).includes(v);

/** What a level leaves unfinished, from how it ended. */
export function threadsFrom(o: LevelOutcome): Thread[] {
  const t = (id: ThreadId): Thread => ({ id, level: o.level, owner: MENDS[id].owner });
  switch (o.level) {
    case 1: {
      const heard = new Set(o.carry.clues ?? []);
      return (["morel", "inkcap", "bracket", "puffball", "chanterelle"] as CastId[])
        .filter((id) => !heard.has(id))
        .map((id) => t(`voice:${id}` as ThreadId));
    }
    case 2:
      return o.won ? [] : [t("message")];
    case 3:
      return o.carry.accord === "full" ? [] : [t("accord")];
    case 4:
      return o.carry.causeFound ? [] : [t("cause")];
    default:
      return [];
  }
}

/** How much rot a level adds to the forest (negative: it clears some). */
export function blightDelta(c: { bad: number; good: number; disasters: number }) {
  return c.bad * T.blightPerMistake + c.disasters * T.blightPerDisaster - c.good * T.blightHealGood;
}

/** The forest after a level: what it left undone added, Gloom and rot carried on. */
export function nextForest(f: Forest, o: LevelOutcome): Forest {
  // Replaying a level replaces what it left behind.
  const kept = f.threads.filter((t) => t.level !== o.level);
  const fresh = threadsFrom(o).filter((t) => !kept.some((k) => k.id === t.id));
  return {
    gloom: Math.max(0, Math.min(T.gloomCarryMax, o.carry.gloom ?? f.gloom)),
    blight: Math.max(0, Math.min(100, Math.round(f.blight + (o.carry.blight ?? 0)))),
    threads: [...kept, ...fresh],
  };
}
