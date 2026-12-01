/**
 * The forest between levels: what one level leaves behind for the next.
 *
 * - **Gloom** that was still circling you when a level ended follows you into the next one
 *   (up to `T.gloomCarryMax` creatures), so a level never starts from a clean slate it didn't earn.
 * - **Blight**: rot in the forest, 0–100. Poor choices and disasters spread it; good choices and
 *   resolved business clear it. It is shown on the ground in every level that follows.
 * - **Unfinished business** (threads): objectives a level ended without. A voice never heard in
 *   the council, a warning that arrived garbled, a conflict left unsettled, a cause never found.
 *   They carry forward, and the player can go back and resolve them in any later level, with the
 *   mushroom they belong to. Resolving one repairs what it cost (a clue, the accord, the cause).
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

/** One piece of unfinished business: which one, the level it's from, and whose it is. */
export type Thread = { id: ThreadId; level: number; owner: CastId };

export type Forest = {
  /** Gloom creatures following you into the next level. */
  gloom: number;
  /** Rot in the forest, 0–100. */
  blight: number;
  /** Unfinished business, oldest first. */
  threads: Thread[];
};

export const emptyForest = (): Forest => ({ gloom: 0, blight: 0, threads: [] });
export const forestOf = (r: Pick<Run, "forest">): Forest => ({ ...emptyForest(), ...(r.forest ?? {}) });

export type MendQuality = "good" | "ok" | "bad";
export type MendOption = { id: string; label: string; quality: MendQuality; line: string };

/**
 * What each piece of unfinished business says, and how you can answer. One answer resolves it;
 * one is kind but leaves it open; one makes it worse (and feeds the Gloom).
 */
export const MENDS: Record<
  ThreadId,
  { title: string; owner: CastId; summary: string; prompt: string; options: MendOption[]; resolved: string }
> = {
  "voice:morel": {
    title: "Morel was never heard",
    owner: "morel",
    summary: "Morel never got to share its idea in the council.",
    prompt: "Morel hangs back. “At the council… I had something to say. It doesn't matter now.”",
    options: [
      { id: "listen", label: "“It matters to me. What did you want to say?”", quality: "good", line: "“The rot started at the old west pool. I've been sure of it for weeks.”" },
      { id: "later", label: "“Let's talk once things are calmer.”", quality: "ok", line: "Morel nods, but keeps it to itself." },
      { id: "move-on", label: "“The council's over. Let's look ahead.”", quality: "bad", line: "Morel goes quiet again." },
    ],
    resolved: "Morel shared where the rot began. Its clue is yours now.",
  },
  "voice:inkcap": {
    title: "Inkcap's numbers went unheard",
    owner: "inkcap",
    summary: "Inkcap never got to share its spore counts.",
    prompt: "Inkcap clutches a page of tiny marks. “I wrote all the counts down. Nobody asked.”",
    options: [
      { id: "listen", label: "“I'm asking now. Show me what you counted.”", quality: "good", line: "“The counts are highest on the north roots. Not the east. The north.”" },
      { id: "later", label: "“Keep them safe. We may need them.”", quality: "ok", line: "Inkcap folds the page away, unsure." },
      { id: "move-on", label: "“Numbers won't fix this. We need action.”", quality: "bad", line: "Inkcap tucks the page away for good." },
    ],
    resolved: "Inkcap shared its spore counts. Its clue is yours now.",
  },
  "voice:bracket": {
    title: "Bracket held something back",
    owner: "bracket",
    summary: "Bracket never got to say what it knows about the north spring.",
    prompt: "Bracket won't meet your eye. “There's something about the old spring. I should have said.”",
    options: [
      { id: "listen", label: "“Nobody will blame you for telling me. What happened?”", quality: "good", line: "“Long ago we blocked the north spring. It once fed the whole grove.”" },
      { id: "later", label: "“When you're ready, I'm here.”", quality: "ok", line: "Bracket isn't ready yet." },
      { id: "move-on", label: "“Whatever it is, it's in the past.”", quality: "bad", line: "Bracket's secret stays buried." },
    ],
    resolved: "Bracket told you about the north spring. Its clue is yours now.",
  },
  "voice:puffball": {
    title: "Puffball felt brushed off",
    owner: "puffball",
    summary: "Puffball never felt heard in the council.",
    prompt: "Puffball bounces in place. “You never let me finish at the council! I had a point!”",
    options: [
      { id: "listen", label: "“You're right. What's underneath the rush?”", quality: "good", line: "“I'm scared, so I want to act fast. And the nights are colder, too.”" },
      { id: "later", label: "“Hold that thought. We'll get to it.”", quality: "ok", line: "Puffball deflates a little." },
      { id: "move-on", label: "“We don't have time for this, Puffball.”", quality: "bad", line: "“Fine. I'll do it my way.”" },
    ],
    resolved: "Puffball told you what was behind its hurry. Its clue is yours now.",
  },
  "voice:chanterelle": {
    title: "Chanterelle felt dismissed",
    owner: "chanterelle",
    summary: "Chanterelle never shared what the east roots are going through.",
    prompt: "Chanterelle folds its arms. “At the council you made up your mind before I'd finished.”",
    options: [
      { id: "listen", label: "“I'm sorry. Tell me what's happening to the east roots.”", quality: "good", line: "“They're cracking. We're afraid of drying out first.”" },
      { id: "later", label: "“Let's sort the east roots out later.”", quality: "ok", line: "Chanterelle shrugs. “Later. Sure.”" },
      { id: "move-on", label: "“Everyone has problems right now.”", quality: "bad", line: "“Then don't expect the east roots to help you.”" },
    ],
    resolved: "Chanterelle told you about the cracking east roots. Its clue is yours now.",
  },
  message: {
    title: "The warning arrived garbled",
    owner: "morel",
    summary: "The warning didn't reach the Heartwood as Morel meant it.",
    prompt: "Morel looks worried. “What reached the Heartwood wasn't what I said. Does anyone know the real warning?”",
    options: [
      { id: "listen", label: "“Say it to me again, and I'll say it back to you.”", quality: "good", line: "“The rot started at the old pool. Close its roots before dark.” You say it back, word for word." },
      { id: "later", label: "“It was close enough.”", quality: "ok", line: "Morel isn't so sure." },
      { id: "move-on", label: "“Everyone knows what we meant.”", quality: "bad", line: "Nobody does. The roots keep guessing." },
    ],
    resolved: "The real warning is clear again: everyone knows the rot began at the old pool.",
  },
  accord: {
    title: "The knot is still tied",
    owner: "bracket",
    summary: "Chanterelle and Bracket never reached an accord that works for both.",
    prompt: "Bracket and Chanterelle still stand on opposite banks. “Nothing has really changed, Elder.”",
    options: [
      { id: "listen", label: "“What if the north spring ran again for the west, and you shared the pool at night?”", quality: "good", line: "They look at each other. “That… would work for both of us.”" },
      { id: "later", label: "“Let's leave it until after the crisis.”", quality: "ok", line: "The two banks stay apart, for now." },
      { id: "move-on", label: "“Just split the pool and stop arguing.”", quality: "bad", line: "Both sides dig in deeper." },
    ],
    resolved: "Chanterelle and Bracket agreed: the north spring runs again, and the pool is shared.",
  },
  cause: {
    title: "The cause is still unknown",
    owner: "inkcap",
    summary: "The true cause of the rot was never found.",
    prompt: "Inkcap has been checking again. “Elder, I think we missed something about the old pool.”",
    options: [
      { id: "listen", label: "“Walk me through what you found. We'll test the smallest thing.”", quality: "good", line: "“The water's still. It's the blocked north spring.” A small test proves it." },
      { id: "later", label: "“We'll look into it after tonight.”", quality: "ok", line: "Inkcap's idea waits." },
      { id: "move-on", label: "“We already tested enough.”", quality: "bad", line: "The cause stays hidden." },
    ],
    resolved: "With Inkcap's help you found it: the blocked north spring.",
  },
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

/** What resolving one piece of business does to the run. */
export function mendCarry(id: ThreadId, run: Pick<Run, "trust" | "clues">): LevelOutcome["carry"] {
  const owner = MENDS[id].owner;
  const lift = (who: CastId, by: number) => Math.min(1, Math.max(run.trust[who] ?? 0, 0.5) + by);
  if (id.startsWith("voice:")) {
    const who = id.slice(6) as CastId;
    return { trust: { [who]: Math.max(0.8, run.trust[who] ?? 0) }, clues: [...new Set([...run.clues, who])] };
  }
  if (id === "accord")
    return { accord: "full", trust: { chanterelle: lift("chanterelle", 0.15), bracket: lift("bracket", 0.15) } };
  if (id === "cause") return { causeFound: true, trust: { [owner]: lift(owner, 0.1) } };
  return { trust: { [owner]: lift(owner, 0.1) } };
}

/** One answer given to unfinished business during a level. */
export type Mend = { thread: ThreadId; option: string };

/**
 * Folds the business resolved during a level into the level's outcome: what was resolved, and
 * the clues, trust, accord and cause it repaired. `mends` in the order they were answered.
 */
export function withMends(o: LevelOutcome, mends: Mend[], run: Run): LevelOutcome {
  const resolved: ThreadId[] = [];
  let carry = { ...o.carry };
  let view = { trust: { ...run.trust, ...(carry.trust ?? {}) }, clues: carry.clues ?? run.clues };
  for (const m of mends) {
    const opt = MENDS[m.thread]?.options.find((x) => x.id === m.option);
    if (!opt || opt.quality !== "good" || resolved.includes(m.thread)) continue;
    resolved.push(m.thread);
    const c = mendCarry(m.thread, view);
    carry = {
      ...carry,
      ...c,
      trust: { ...(carry.trust ?? {}), ...(c.trust ?? {}) },
      ...(c.clues ? { clues: c.clues } : {}),
    };
    view = { trust: { ...view.trust, ...(c.trust ?? {}) }, clues: carry.clues ?? view.clues };
  }
  return resolved.length ? { ...o, carry: { ...carry, resolved } } : o;
}

/** The threads still open for a level being played: older than it, and not yet resolved. */
export const openThreads = (run: Pick<Run, "forest">, level: number) =>
  forestOf(run).threads.filter((t) => t.level < level);

/** How much rot a level adds to the forest (negative: it clears some). */
export function blightDelta(c: { bad: number; good: number; disasters: number; mended: number }) {
  return (
    c.bad * T.blightPerMistake +
    c.disasters * T.blightPerDisaster -
    c.good * T.blightHealGood -
    c.mended * T.blightHealMend
  );
}

/** The forest after a level: threads resolved and new ones added, Gloom and rot carried on. */
export function nextForest(f: Forest, o: LevelOutcome): Forest {
  const resolved = new Set(o.carry.resolved ?? []);
  // Replaying a level replaces what it left behind.
  const kept = f.threads.filter((t) => !resolved.has(t.id) && t.level !== o.level);
  const fresh = threadsFrom(o).filter((t) => !kept.some((k) => k.id === t.id));
  return {
    gloom: Math.max(0, Math.min(T.gloomCarryMax, o.carry.gloom ?? f.gloom)),
    blight: Math.max(0, Math.min(100, Math.round(f.blight + (o.carry.blight ?? 0)))),
    threads: [...kept, ...fresh],
  };
}
