import { afterEach, describe, expect, it } from "vitest";

import { BRIEFS } from "./briefs";
import { CAST_RULES, REPLIES } from "./level1";
import { TASKS } from "./level5";
import { replayLevel } from "./replay";
import { newRun } from "./run";
import { applyTexts, currentTexts, defaultTexts, withTexts } from "./text";

afterEach(() => applyTexts(null));

describe("content words", () => {
  it("has a key for every word, and none for ids or rules", () => {
    const t = defaultTexts();
    expect(t["REPLIES.risky.label"]).toBe("That's risky");
    expect(t["TASKS.water.alt.springUnsure.label"]).toContain("north spring");
    expect(t["BRIEFS.1.how.0.0"]).toBe("Move");
    expect(Object.keys(t).some((k) => k.endsWith(".quality") || k.endsWith(".id"))).toBe(false);
  });

  it("puts words in place and back", () => {
    const r = applyTexts({ "REPLIES.risky.label": "Hmm, risky.", "BRIEFS.2.goal": "New goal", nope: "x" });
    expect(r.unknown).toEqual(["nope"]);
    expect(REPLIES.find((x) => x.id === "risky")!.label).toBe("Hmm, risky.");
    expect(BRIEFS[2].goal).toBe("New goal");
    applyTexts(null);
    expect(currentTexts()).toEqual(defaultTexts());
  });

  it("changes Level 5's run-dependent answers too", () => {
    applyTexts({ "TASKS.water.alt.springUnsure.label": "Maybe the spring." });
    const water = TASKS.find((t) => t.id === "water")!;
    expect(water.choices(newRun())[0].label).toBe("Maybe the spring.");
    expect(water.choices({ ...newRun(), causeFound: true })[0].label).toContain("reopened");
  });

  it("writes the version's words into the decision log, then restores the code's", () => {
    const events = [
      { seq: 1, type: "start", payload: {}, clientTs: 0 },
      { seq: 2, type: "invite", payload: { id: "puffball" }, clientTs: 100 },
      { seq: 3, type: "reply", payload: { reply: "risky" }, clientTs: 200 },
    ];
    const r = withTexts({ "CAST_RULES.puffball.asks.risky": "Hmm, risky.", "CAST_RULES.puffball.name": "Puff" }, () =>
      replayLevel(1, newRun(), events),
    );
    expect(r.decisions[0].chosen.text).toBe("Hmm, risky.");
    expect(r.decisions[0].prompt.startsWith("Puff:")).toBe(true);
    expect(REPLIES.find((x) => x.id === "risky")!.label).toBe("That's risky");
    expect(CAST_RULES.find((c) => c.id === "puffball")!.asks.risky).toBe("That's reckless.");
  });
});
