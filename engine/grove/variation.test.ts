/**
 * Seeded variation and per-version numbers: the same seed always deals the same run, different
 * seeds deal different ones, and the server's replay scores with the run's numbers exactly as
 * the browser did.
 */
import { afterEach, describe, expect, it } from "vitest";

import { CAST_RULES, council, newCouncil, type Council } from "./level1";
import { CHAIN, chainFor, level2Outcome, newRelay, phrasesFor, relay, type Relay } from "./level2";
import { lab, level4Outcome, newLab, type Lab } from "./level4";
import { LEVEL1, LEVEL4, cluesFor, level1Layout, level2Layout } from "./placements";
import { replayLevel, TICK_MS, type LevelEvent } from "./replay";
import { newRun, type Run } from "./run";
import { applyContent, withContent } from "./text";
import { T, cleanTuning, defaultTuning } from "./tuning";
import { shuffled } from "./variation";

afterEach(() => applyContent(null));

const SEEDS = Array.from({ length: 40 }, (_, i) => 1000 + i * 7919);
const run = (patch: Partial<Run> = {}): Run => ({ ...newRun(false), ...patch });

describe("seeded variation", () => {
  it("deals the same way for the same seed, and keeps every item", () => {
    const list = ["a", "b", "c", "d", "e"];
    expect(shuffled(42, "k", list)).toEqual(shuffled(42, "k", list));
    expect([...shuffled(42, "k", list)].sort()).toEqual(list);
    expect(shuffled(null, "k", list)).toEqual(list);
    expect(shuffled(null, "k", list, 2)).toEqual(["c", "d", "e", "a", "b"]);
  });

  it("varies between runs", () => {
    const chains = new Set(SEEDS.map((s) => chainFor(s).join()));
    const hides = new Set(SEEDS.map((s) => LEVEL1.hidden.map((id) => level1Layout(s).spots[id].x).join()));
    const clues = new Set(SEEDS.map((s) => cluesFor(s).map((c) => c.x).join()));
    expect(chains.size).toBeGreaterThan(10);
    expect(hides.size).toBeGreaterThan(20); // three of six spots, dealt to three mushrooms (120 ways)
    expect(clues.size).toBeGreaterThan(10);
  });

  it("gives the original layout without a seed", () => {
    expect(chainFor(null)).toEqual(CHAIN);
    expect(level1Layout(null).spots.morel).toEqual(LEVEL1.spots.morel);
    expect(level1Layout(null).hideLine.morel).toContain("Morel tucked behind a fallen log");
    expect(cluesFor(null)).toEqual(LEVEL4.clues);
  });

  it("puts each relay mushroom at the relay root for its place in the chain", () => {
    const chain = chainFor(SEEDS[3]);
    const l = level2Layout(chain);
    expect(l.posts[chain[0]]).toContain("First relay root");
    expect(l.posts[chain[3]]).toContain("Last relay root");
    // Only positions move: the same set of spots is used.
    const xs = (o: Record<string, { x: number }>) => Object.values(o).map((p) => p.x).sort();
    expect(xs(l.spots)).toEqual(xs(level2Layout(CHAIN).spots));
  });

  it("replays a seeded relay exactly, and logs options in the order shown", () => {
    const seed = SEEDS.find((s) => chainFor(s)[0] !== CHAIN[0])!;
    const r0 = run({ seed, trust: { morel: 1, inkcap: 1, bracket: 0.3, puffball: 1, chanterelle: 1 } });
    let s: Relay = newRelay(r0);
    const events: LevelEvent[] = [];
    let seq = 0;
    const act = (type: string, payload: Record<string, unknown> = {}) => {
      s = relay(s, { type, ...payload } as never, r0);
      events.push({ seq: ++seq, type, payload, clientTs: 1_000 * seq });
    };
    act("begin");
    act("heard");
    for (let i = 0; i < 4; i++) {
      act("heard");
      act("phrase", { phrase: "plain" });
      act("arrived");
      act("check", { check: "confirm" });
    }
    act("delivered");
    const r = replayLevel(2, r0, events);
    expect(r.outcome).toMatchObject({ points: level2Outcome(s).points, won: level2Outcome(s).won });
    expect((r.state as Relay).chain).toEqual(chainFor(seed));
    const phrases = r.decisions.filter((d) => d.promptId === "L2.phrase");
    phrases.forEach((d, hop) =>
      expect(d.optionsShown.map((o) => o.id)).toEqual(phrasesFor(seed, hop).map((p) => p.id)),
    );
    // Bracket (trust 0.3) mishears wherever it stands in this run's chain.
    const at = chainFor(seed).indexOf("bracket");
    expect(phrases[at].context.misheard).toBe(true);
  });

  it("uses the server's seed for who cuts in, not the browser's", () => {
    // A seed where Chanterelle, not Puffball (the original), cuts in first.
    const firstLoud = (seed: number) =>
      shuffled(seed, "L1.loud", CAST_RULES).find((c) => c.voice === "loud")!.id;
    const seed = SEEDS.find((x) => firstLoud(x) === "chanterelle")!;
    expect(seed).toBeDefined();
    const r0 = run({ seed });
    let s: Council = newCouncil();
    s = council(s, { type: "start", relaxed: false, at: 0, seed });
    s = council(s, { type: "invite", id: "morel" });
    const events: LevelEvent[] = [
      { seq: 1, type: "start", payload: { seed: 1 }, clientTs: 0 },
      { seq: 2, type: "$found", payload: { id: "morel" }, clientTs: 50 },
      { seq: 3, type: "invite", payload: { id: "morel" }, clientTs: 100 },
    ];
    const r = replayLevel(1, r0, events);
    expect(s.talk?.by).toBe("chanterelle");
    expect((r.state as Council).talk?.by).toBe("chanterelle");
  });
});

describe("numbers per content version", () => {
  it("checks numbers against their limits", () => {
    expect(cleanTuning({ testBudget: 3 }).errors).toEqual([]);
    expect(cleanTuning({ testBudget: 30 }).errors[0]).toContain("between");
    expect(cleanTuning({ testBudget: 2.5 }).errors[0]).toContain("whole");
    expect(cleanTuning({ nope: 1 }).errors[0]).toContain("unknown");
    expect(cleanTuning({ recoverAt: 90 }).errors[0]).toContain("bloomAt");
  });

  it("goes back to the code's numbers after withContent", () => {
    withContent({ tuning: { testBudget: 2 } }, () => expect(T.testBudget).toBe(2));
    expect(T).toEqual(defaultTuning());
  });

  it("starts runs with the version's numbers", () => {
    const r = withContent({ tuning: { startEnergy: 55, startTrust: 0.6, startHealth: 30 } }, () => newRun());
    expect(r.energy).toBe(55);
    expect(r.trust.morel).toBe(0.6);
    expect(r.health).toBe(30);
  });

  it("scores a level with the run's numbers, the same in the browser and on the server", () => {
    const tuning = { testBudget: 2, l4BigMissPenalty: 25 };
    const trust = { morel: 0.8, inkcap: 0.8, bracket: 0.8, puffball: 0.8, chanterelle: 0.8 };
    const r0 = run({ seed: null, trust });
    const steps: [string, Record<string, unknown>][] = [
      ["begin", {}],
      ...Object.keys(trust).map((id): [string, Record<string, unknown>] => ["ask", { id }]),
      ...["puddle", "drift", "channel", "stump", "roots"].map((id): [string, Record<string, unknown>] => ["look", { id }]),
      ["toPick", {}],
      ["pick", { cause: "dry" }],
      ["pick", { cause: "cold" }],
      ["pick", { cause: "spring" }],
      ["toTest", {}],
      ["test", { cause: "dry", size: "big" }],
      ["test", { cause: "cold", size: "big" }],
      ["test", { cause: "spring", size: "small" }],
    ];
    const events = steps.map(([type, payload], i) => ({ seq: i + 1, type, payload, clientTs: i * 1000 }));
    const browser = withContent({ tuning }, () => {
      let s: Lab = newLab(r0);
      for (const [type, payload] of steps) s = lab(s, { type, ...payload } as never, r0);
      return level4Outcome(s);
    });
    const server = withContent({ tuning }, () => replayLevel(4, r0, events));
    // Two tests used up the budget: the third never ran, and each big miss cost 25.
    expect(browser.won).toBe(false);
    expect(server.outcome.won).toBe(false);
    expect(server.outcome.points).toBe(browser.points);
    expect(server.issues.some((i) => i.includes("test"))).toBe(true);
    // With the code's numbers the same play finds the cause.
    expect(replayLevel(4, r0, events).outcome.won).toBe(true);
  });

  it("runs a shorter council clock out", () => {
    const events: LevelEvent[] = [{ seq: 1, type: "start", payload: {}, clientTs: 0 }];
    const r = withContent({ tuning: { councilSeconds: 30 } }, () =>
      replayLevel(1, run({ seed: null }), events, { endTs: 30_000 + TICK_MS }),
    );
    expect((r.state as Council).endReason).toBe("time");
    expect(replayLevel(1, run({ seed: null }), events, { endTs: 30_000 + TICK_MS }).ended).toBe(false);
  });
});
