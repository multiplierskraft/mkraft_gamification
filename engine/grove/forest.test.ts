/**
 * What one level leaves for the next: Gloom that follows you, rot in the forest, and unfinished
 * business that can be resolved later. The browser and the server must agree on all of it.
 */
import { describe, expect, it } from "vitest";

import { forestOf, openThreads, threadsFrom, withMends } from "./forest";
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

describe("moving on with objectives undone", () => {
  it("ends Level 1 early and leaves every unheard voice as unfinished business", () => {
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

  it("lets Level 3 and Level 5 end early too", () => {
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

describe("unfinished business", () => {
  const withThreads = () =>
    applyOutcome(run(), { ...level1Outcome(newCouncil()), carry: { ...level1Outcome(newCouncil()).carry, clues: ["puffball"] } });

  it("is open in the next level, and resolving it repairs what it cost", () => {
    const r0 = withThreads();
    expect(openThreads(r0, 2).map((t) => t.id)).toContain("voice:morel");
    const r = replayLevel(2, r0, [
      ev(1, "begin", 0),
      ev(2, "$mend", 1000, { thread: "voice:morel", option: "move-on" }),
      ev(3, "$mend", 2000, { thread: "voice:morel", option: "listen" }),
      ev(4, "$mend", 3000, { thread: "voice:morel", option: "listen" }),
      ev(5, "end", 4000),
    ]);
    // The second "listen" is refused: it's already resolved.
    expect(r.issues).toContain("#4 $mend: not allowed");
    expect(r.decisions.filter((d) => d.promptId === "mend.voice:morel").map((d) => d.chosen.quality)).toEqual([
      "bad",
      "good",
    ]);
    expect(r.outcome.carry.resolved).toEqual(["voice:morel"]);
    const next = applyOutcome(r0, r.outcome);
    expect(next.clues).toContain("morel");
    expect(next.trust.morel).toBeGreaterThanOrEqual(0.8);
    expect(forestOf(next).threads.map((t) => t.id)).not.toContain("voice:morel");
    // Level 2 ended early: its own business joins the list.
    expect(forestOf(next).threads.map((t) => t.id)).toContain("message");
  });

  it("can settle the accord in a later level", () => {
    const r0 = run({ forest: { gloom: 0, blight: 0, threads: [{ id: "accord", level: 3, owner: "bracket" }] }, level: 4 });
    const o = withMends(
      { level: 4, won: true, points: 0, kind: "insight", shadow: { command: 0, avoid: 0, collaborate: 0 }, summary: "", skills: {}, carry: { causeFound: true } },
      [{ thread: "accord", option: "listen" }],
      r0,
    );
    const next = applyOutcome(r0, o);
    expect(next.accord).toBe("full");
    expect(forestOf(next).threads).toEqual([]);
  });

  it("can't be answered for a thread the run doesn't have", () => {
    const r = replayLevel(2, run(), [ev(1, "begin", 0), ev(2, "$mend", 100, { thread: "cause", option: "listen" })]);
    expect(r.issues).toContain("#2 $mend: not allowed");
  });
});
