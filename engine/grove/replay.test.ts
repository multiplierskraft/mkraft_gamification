/**
 * The server's replay must reach the same result as the browser did. Each test plays a level
 * the way the browser does (reducer + a 250 ms clock), records the events the browser would
 * send, then replays them and compares.
 */
import { describe, expect, it } from "vitest";

import { council, level1Outcome, newCouncil, type Council } from "./level1";
import { level2Outcome, newRelay, relay, type Relay } from "./level2";
import { askingOf, knot, level3Outcome, newKnot, type Knot } from "./level3";
import { lab, level4Outcome, newLab, type Lab } from "./level4";
import { finale, level5Outcome, newFinale, type Finale } from "./level5";
import { replayLevel, TICK_MS, type LevelEvent } from "./replay";
import { T } from "./tuning";
import { newRun, type LevelOutcome, type Run } from "./run";

type Step = [atMs: number, type: string, payload?: Record<string, unknown>];

/** Plays steps like the browser: a clock that ticks every 250 ms once the level starts. */
function play<S extends { phase: string }>(
  init: S,
  reduce: (s: S, a: { type: string } & Record<string, unknown>) => S,
  steps: Step[],
  opts: { tick?: boolean; starts: string; t0?: number; endAt?: number },
) {
  const t0 = opts.t0 ?? 1_700_000_000_000;
  let s = init;
  let clock: number | null = null;
  const events: LevelEvent[] = [];
  const advance = (to: number) => {
    if (!opts.tick || clock === null) return;
    while (to - clock >= TICK_MS && s.phase !== "end") {
      s = reduce(s, { type: "tick", dt: TICK_MS });
      clock += TICK_MS;
    }
  };
  steps.forEach(([at, type, payload = {}], i) => {
    const ts = t0 + at;
    advance(ts);
    if (type === opts.starts && clock === null) clock = ts;
    if (!type.startsWith("$")) s = reduce(s, { type, ...payload, at: ts });
    events.push({ seq: i + 1, type, payload, clientTs: ts });
  });
  if (opts.endAt !== undefined) advance(t0 + opts.endAt);
  return { state: s, events, endTs: opts.endAt !== undefined ? t0 + opts.endAt : undefined };
}

const same = (a: LevelOutcome, b: LevelOutcome) => {
  // The replay adds what the Gloom did (heart, and the Gloom and rot carried on); the level doesn't.
  const strip = (o: LevelOutcome) => ({
    ...o,
    heart: undefined,
    carry: { ...o.carry, gloom: undefined, blight: undefined },
  });
  expect(strip(b)).toEqual(strip(a));
};

/** A run with the original layout (no seed), unless the patch gives one. */
const runWith = (patch: Partial<Run> = {}): Run => ({ ...newRun(false), seed: null, ...patch });

describe("Level 1 replay", () => {
  it("matches a won council, with the search bonus and listening help", () => {
    const run = runWith();
    const steps: Step[] = [
      [0, "start", { relaxed: false }],
      [1000, "invite", { id: "puffball" }],
      [2000, "reply", { reply: "more" }],
      // It answers; you close the conversation.
      [2500, "leave"],
      [3000, "invite", { id: "chanterelle" }],
      [4000, "reply", { reply: "why" }],
      [4500, "leave"],
      [5000, "$found", { id: "morel" }],
      [6000, "invite", { id: "morel" }],
      [7000, "reply", { reply: "risky" }],
      [22_000, "$listen", { id: "inkcap" }],
      [23_000, "$found", { id: "inkcap" }],
      [24_000, "invite", { id: "inkcap" }],
      [25_000, "reply", { reply: "more" }],
      [25_500, "leave"],
      [26_000, "$found", { id: "bracket" }],
      [27_000, "invite", { id: "bracket" }],
      [28_000, "reply", { reply: "more" }],
      [28_500, "leave"],
    ];
    const client = play<Council>(newCouncil(), (s, a) => council(s, a as never), steps, {
      tick: true,
      starts: "start",
    });
    const r = replayLevel(1, run, client.events);
    expect(r.ended).toBe(true);
    // Found by searching: morel and bracket (inkcap was found with help).
    const o = level1Outcome(client.state);
    same({ ...o, points: o.points + 2 * T.searchBonus }, r.outcome);
    expect(r.decisions.map((d) => `${d.promptId}:${d.chosen.id}`)).toEqual([
      "L1.reply:more",
      "L1.reply:why",
      "L1.reply:risky",
      "L1.reply:more",
      "L1.reply:more",
    ]);
    const risky = r.decisions[2];
    expect(risky.chosen.quality).toBe("bad");
    expect(risky.chosen.style).toBe("command");
    expect(risky.prompt).toContain("old pool");
    expect(risky.effects.points).toBe(-5);
    expect(r.issues).toEqual([]);
  });

  it("can't invite a mushroom that hasn't been found", () => {
    const r = replayLevel(1, runWith(), [
      { seq: 1, type: "start", payload: {}, clientTs: 0 },
      { seq: 2, type: "invite", payload: { id: "morel" }, clientTs: 1000 },
    ]);
    expect(r.issues).toContain("#2 invite: not found yet");
  });

  it("runs the council clock out", () => {
    const steps: Step[] = [[0, "start", { relaxed: false }]];
    const client = play<Council>(newCouncil(), (s, a) => council(s, a as never), steps, {
      tick: true,
      starts: "start",
      endAt: T.councilSeconds * 1000 + 300,
    });
    const r = replayLevel(1, runWith(), client.events, { endTs: client.endTs });
    expect(client.state.endReason).toBe("time");
    expect(r.ended).toBe(true);
    expect((r.state as Council).endReason).toBe("time");
  });
});

describe("Level 2 replay", () => {
  it("matches a relay with one caught mistake and records the phrasing", () => {
    const run = runWith({ trust: { morel: 1, inkcap: 1, bracket: 0.3, puffball: 1, chanterelle: 1 } });
    const steps: Step[] = [[0, "begin"], [500, "heard"]];
    let t = 1000;
    for (const p of ["plain", "plain", "jargon", "plain"]) {
      steps.push([t, "heard"], [t + 500, "phrase", { phrase: p }], [t + 1500, "arrived"]);
      steps.push([t + 2500, "check", { check: p === "jargon" ? "confirm" : "confirm" }]);
      t += 4000;
    }
    steps.push([t, "delivered"]);
    const client = play<Relay>(newRelay(run), (s, a) => relay(s, a as never, run), steps, {
      starts: "begin",
    });
    const r = replayLevel(2, run, client.events);
    same(level2Outcome(client.state), r.outcome);
    const phrases = r.decisions.filter((d) => d.promptId === "L2.phrase");
    expect(phrases).toHaveLength(4);
    expect(phrases[2].chosen.id).toBe("jargon");
    expect(phrases[1].context.misheard).toBe(true); // bracket: trust 0.3
    // Shown in the rotated order the player saw.
    expect(phrases[1].optionsShown[0].id).toBe("jargon");
  });
});

describe("Level 3 replay", () => {
  it("works out the promise itself and blocks a spring accord that isn't open", () => {
    const run = runWith({ trust: { morel: 0.4, inkcap: 0.4, bracket: 0.8, puffball: 0.4, chanterelle: 0.8 } });
    const steps: Step[] = [
      [0, "begin"],
      [1000, "talk", { side: "chanterelle" }],
      [2000, "ask", { ask: "need" }],
      [3000, "ask", { ask: "need" }],
      [4000, "leave"],
      [5000, "talk", { side: "bracket" }],
      [6000, "ask", { ask: "need" }],
      [7000, "leave"],
      [7500, "understand", { answer: "needs" }],
      // Spring needs Bracket's second need: blocked.
      [8000, "accord", { accord: "spring", promise: true }],
      [8500, "talk", { side: "bracket" }],
      [9000, "ask", { ask: "need" }],
      [9500, "leave"],
      [10_000, "accord", { accord: "spring", promise: false }],
    ];
    const client = play<Knot>(newKnot(run), (s, a) => knot(s, a as never), steps, {
      tick: true,
      starts: "begin",
    });
    const r = replayLevel(3, run, client.events);
    same(level3Outcome(client.state), r.outcome);
    expect(r.outcome.won).toBe(true);
    expect((r.state as Knot).promiseKept).toBe(true);
    expect(r.issues).toContain("#10 accord: no effect");
    expect(r.decisions.find((d) => d.promptId === "L3.check")!.chosen.quality).toBe("good");
    const accord = r.decisions.find((d) => d.promptId === "L3.accord")!;
    expect(accord.optionsShown.find((o) => o.id === "spring")!.available).toBe(true);
    // Rot grew with time.
    expect((r.state as Knot).rot).toBeGreaterThan(T.rotStart);
  });
});

describe("Level 3 question sets", () => {
  const start = (trust: number) => {
    const run = runWith({ trust: { morel: 0.4, inkcap: 0.4, bracket: trust, puffball: 0.4, chanterelle: trust } });
    return knot(knot(newKnot(run), { type: "begin" }), { type: "talk", side: "bracket" });
  };
  const ask = (s: Knot, a: "need" | "unfair" | "split" | "yourselves") => knot(s, { type: "ask", ask: a });

  it("a wrong answer in Set A brings Set B; a wrong one in Set B closes the side", () => {
    let s = start(0.8);
    expect(askingOf(s, "bracket")!.set).toBe("a");
    s = ask(s, "split");
    expect(askingOf(s, "bracket")!.set).toBe("b");
    expect(s.closed?.bracket).toBeFalsy();
    expect(s.rot).toBeGreaterThan(T.rotStart);
    s = ask(s, "unfair");
    expect(s.closed?.bracket).toBe(true);
    expect(askingOf(s, "bracket")).toBeNull();
    expect(ask(s, "need").revealed.bracket).toBe(0);
  });

  it("a right answer in Set B reveals the need and the next stage starts on Set A", () => {
    let s = ask(start(0.8), "yourselves");
    s = ask(s, "need");
    expect(s.revealed.bracket).toBe(1);
    expect(askingOf(s, "bracket")).toMatchObject({ stage: 1, set: "a" });
  });

  it("a guarded side needs the trust question first, and a wrong answer there closes it", () => {
    let s = start(0.2);
    expect(askingOf(s, "bracket")!.stage).toBe("trust");
    expect(ask(s, "unfair").closed?.bracket).toBe(true);
    s = ask(s, "need");
    expect(s.warmed.bracket).toBe(true);
    expect(s.revealed.bracket).toBe(0);
    expect(askingOf(s, "bracket")).toMatchObject({ stage: 0, set: "a" });
  });

  it("the accord waits for the understanding check", () => {
    let s = ask(start(0.8), "need");
    s = ask(s, "need");
    s = knot(s, { type: "leave" });
    s = knot(knot(s, { type: "talk", side: "chanterelle" }), { type: "ask", ask: "need" });
    s = knot(s, { type: "leave" });
    expect(knot(s, { type: "accord", accord: "spring" }).accord).toBeNull();
    s = knot(s, { type: "understand", answer: "positions" });
    expect(s.understood).toBe("positions");
    expect(knot(s, { type: "accord", accord: "spring" }).accord).toBe("spring");
  });
});

describe("Level 4 replay", () => {
  it("keeps the clue board shut until every clue is collected", () => {
    // Puffball doesn't trust you: the board opens without its reading, unless the grove is asked.
    const run = runWith({ trust: { morel: 0.8, inkcap: 0.8, bracket: 0.8, puffball: 0, chanterelle: 0.8 } });
    let s = lab(newLab(), { type: "begin" }, run);
    s = lab(s, { type: "toPick" }, run);
    expect(s.phase).toBe("gather");
    for (const id of ["morel", "inkcap", "bracket", "chanterelle"] as const) s = lab(s, { type: "ask", id }, run);
    for (const id of ["puddle", "drift", "channel", "stump"]) s = lab(s, { type: "look", id }, run);
    expect(lab(s, { type: "toPick" }, run).phase).toBe("gather");
    s = lab(s, { type: "look", id: "roots" }, run);
    expect(lab(s, { type: "toPick" }, run).phase).toBe("pick");
    // Once the grove is asked, Puffball's reading has to be heard too.
    s = lab(s, { type: "askAll" }, run);
    expect(lab(s, { type: "toPick" }, run).phase).toBe("gather");
    // The frost-split stump was Puffball's to point to: not there until now.
    expect(s.looked).not.toContain("stump");
    s = lab(s, { type: "ask", id: "puffball" }, run);
    expect(lab(s, { type: "toPick" }, run).phase).toBe("gather");
    s = lab(s, { type: "look", id: "stump" }, run);
    expect(lab(s, { type: "toPick" }, run).phase).toBe("pick");
  });

  it("matches a lab session and records picks and tests", () => {
    const run = runWith({ trust: { morel: 0.8, inkcap: 0.8, bracket: 0.8, puffball: 0.8, chanterelle: 0.8 } });
    const steps: Step[] = [
      [0, "begin"],
      // The board stays shut until every clue is collected.
      [500, "toPick"],
      [1000, "ask", { id: "morel" }],
      [1100, "ask", { id: "inkcap" }],
      [1200, "ask", { id: "bracket" }],
      [1300, "ask", { id: "puffball" }],
      [1400, "ask", { id: "chanterelle" }],
      [2000, "look", { id: "puddle" }],
      [2100, "look", { id: "drift" }],
      [2200, "look", { id: "channel" }],
      [2300, "look", { id: "stump" }],
      [2400, "look", { id: "roots" }],
      [3000, "toPick"],
      [4000, "pick", { cause: "dry" }],
      [4500, "pick", { cause: "cold" }],
      [5000, "pick", { cause: "east" }],
      // Changing your mind before testing is fine: east off, spring on.
      [5500, "pick", { cause: "east" }],
      [5600, "pick", { cause: "spring" }],
      [6000, "toTest"],
      [7000, "test", { cause: "dry", size: "big" }],
      [8000, "rethink"],
      [11_000, "test", { cause: "spring", size: "small" }],
    ];
    const client = play<Lab>(newLab(), (s, a) => lab(s, a as never, run), steps, { starts: "begin" });
    const r = replayLevel(4, run, client.events);
    same(level4Outcome(client.state), r.outcome);
    expect(r.outcome.won).toBe(true);
    expect(r.decisions.map((d) => d.promptId)).toEqual([
      "L4.gather",
      "L4.pick",
      "L4.test",
      "L4.test",
    ]);
    expect(r.decisions[2].chosen.quality).toBe("bad");
  });
});

describe("Level 5 replay", () => {
  it("uses the server's run for the choices, not the browser's", () => {
    const run = runWith({ accord: "full", energy: 60 });
    const steps: Step[] = [[0, "begin"]];
    let t = 1000;
    for (const id of ["water", "flare", "message", "quiet"]) {
      steps.push([t, "open", { id }], [t + 2000, "choose", { index: 0, run: { accord: null } }]);
      t += 5000;
    }
    const client = play<Finale>(newFinale(run), (s, a) => finale(s, { ...a, run } as never), steps, {
      tick: true,
      starts: "begin",
    });
    const r = replayLevel(5, run, client.events);
    same(level5Outcome(client.state), r.outcome);
    expect(r.outcome.won).toBe(true);
    const water = r.decisions[0];
    expect(water.promptId).toBe("L5.water");
    expect(water.chosen).toMatchObject({ id: "spring", quality: "good" });
    expect(r.decisions[1].optionsShown[0].id).toBe("decide"); // rotated by 1
  });

  it("lets the Long Dark win when time runs out", () => {
    const run = runWith({ energy: 20 });
    const client = play<Finale>(newFinale(run), (s, a) => finale(s, { ...a, run } as never), [[0, "begin"]], {
      tick: true,
      starts: "begin",
      endAt: T.longDarkSeconds * 1000 + 10_000,
    });
    const r = replayLevel(5, run, client.events, { endTs: client.endTs });
    expect(r.ended).toBe(true);
    expect(r.outcome.won).toBe(false);
  });
});

describe("Gloom", () => {
  it("counts a disaster after two poor choices and charges the Heartwood", () => {
    const run = runWith();
    const r = replayLevel(1, run, [
      { seq: 1, type: "start", payload: {}, clientTs: 0 },
      { seq: 2, type: "invite", payload: { id: "puffball" }, clientTs: 100 },
      { seq: 3, type: "reply", payload: { reply: "risky" }, clientTs: 200 },
      { seq: 4, type: "invite", payload: { id: "chanterelle" }, clientTs: 300 },
      { seq: 5, type: "reply", payload: { reply: "gotit" }, clientTs: 400 },
    ]);
    expect(r.gloom).toEqual({ disasters: 1, active: true, healthLost: 8 });
    expect(r.outcome.heart?.lost).toBe(8);
  });
});
