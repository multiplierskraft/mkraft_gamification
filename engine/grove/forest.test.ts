/**
 * What one level leaves for the next: Gloom that follows you, rot in the forest, and unfinished
 * business that can be resolved later. The browser and the server must agree on all of it.
 */
import { describe, expect, it } from "vitest";

import { forestOf, threadsFrom } from "./forest";
import { level1Outcome, newCouncil } from "./level1";
import type { Relay } from "./level2";
import { replayLevel, type LevelEvent } from "./replay";
import { applyOutcome, newRun, type Run } from "./run";
import { T } from "./tuning";

const run = (patch: Partial<Run> = {}): Run => ({ ...newRun(false), seed: null, ...patch });
const ev = (seq: number, type: string, clientTs: number, payload: Record<string, unknown> = {}): LevelEvent => ({
  seq,
  type,
  payload,
  clientTs,
});

describe("ending a level with objectives undone", () => {
  it("ends Level 1 where it stands (after a blast) and records every unheard voice", () => {
    const r = replayLevel(1, run(), [
      ev(1, "start", 0),
      ev(2, "invite", 1000, { id: "puffball" }),
      ev(3, "reply", 2000, { reply: "more" }),
      ev(4, "leave", 2500),
      ev(5, "end", 3000),
    ]);
    expect(r.ended).toBe(true);
    expect(r.outcome.won).toBe(false);
    const next = applyOutcome(run(), r.outcome);
    expect(next.level).toBe(2);
    expect(forestOf(next).threads.map((t) => t.id).sort()).toEqual(
      ["voice:bracket", "voice:chanterelle", "voice:inkcap", "voice:morel"].sort(),
    );
  });

  it("ends Level 2 when its clock runs out, before the warning arrives", () => {
    const r = replayLevel(2, run(), [ev(1, "begin", 0), ev(2, "heard", 500)], {
      endTs: T.levelSeconds * 1000 + 500,
    });
    expect(r.ended).toBe(true);
    expect((r.state as Relay).delivered).toBe(false);
    expect(r.outcome.won).toBe(false);
    expect(threadsFrom(r.outcome).map((t) => t.id)).toEqual(["message"]);
  });

  it("lets Level 3 and Level 5 end where they stand too", () => {
    expect(replayLevel(3, run(), [ev(1, "begin", 0), ev(2, "end", 1000)]).ended).toBe(true);
    expect(replayLevel(5, run(), [ev(1, "begin", 0), ev(2, "end", 1000)]).ended).toBe(true);
  });
});

describe("Gloom and rot", () => {
  it("carry the creatures still circling, and the rot, into the next level", () => {
    const r = replayLevel(1, run(), [
      ev(1, "start", 0),
      ev(2, "invite", 100, { id: "puffball" }),
      ev(3, "reply", 200, { reply: "risky" }),
      ev(4, "end", 300),
    ]);
    expect(r.outcome.carry.gloom).toBe(1);
    expect(r.outcome.carry.blight).toBe(T.blightPerMistake);
    const next = applyOutcome(run(), r.outcome);
    expect(forestOf(next)).toMatchObject({ gloom: 1, blight: T.blightPerMistake });
  });

  it("start the next level with the Gloom that followed you", () => {
    // One creature carried in: one more poor choice reaches the disaster threshold.
    const r = replayLevel(1, run({ forest: { gloom: 1, blight: 10, threads: [] } }), [
      ev(1, "start", 0),
      ev(2, "invite", 100, { id: "puffball" }),
      ev(3, "reply", 200, { reply: "risky" }),
    ]);
    expect(r.gloom.disasters).toBe(1);
  });
});

describe("what a level leaves undone", () => {
  it("stays on the record and can't be gone back to", () => {
    const r0 = applyOutcome(run(), {
      ...level1Outcome(newCouncil()),
      carry: { ...level1Outcome(newCouncil()).carry, clues: ["puffball"] },
    });
    expect(forestOf(r0).threads.map((t) => t.id)).toContain("voice:morel");
    const r = replayLevel(2, r0, [
      ev(1, "begin", 0),
      ev(2, "$mend", 1000, { thread: "voice:morel", option: "listen" }),
    ]);
    expect(r.issues).toContain("#2 $mend: not allowed here");
    const next = applyOutcome(r0, { ...r.outcome, won: true });
    expect(next.clues).not.toContain("morel");
    expect(forestOf(next).threads.map((t) => t.id)).toContain("voice:morel");
  });
});
