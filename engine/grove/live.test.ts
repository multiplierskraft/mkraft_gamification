/**
 * A facilitator's pause and extra time in the server's replay: the clock stands still for as
 * long as the server allowed, and extra time is granted only up to what was given.
 */
import { describe, expect, it } from "vitest";

import type { Council } from "./level1";
import type { Knot } from "./level3";
import { replayLevel, type LevelEvent } from "./replay";
import { newRun, type Run } from "./run";
import { T } from "./tuning";

const run = (): Run => ({ ...newRun(false), seed: null });
const ev = (seq: number, type: string, clientTs: number, payload: Record<string, unknown> = {}): LevelEvent => ({
  seq,
  type,
  payload,
  clientTs,
});
const council = T.councilSeconds * 1000;

describe("pause", () => {
  it("stops the council clock for an allowed pause", () => {
    const events = [ev(1, "start", 0), ev(2, "$pause", 60_000), ev(3, "$resume", 660_000)];
    // 10 minutes paused, all allowed: one minute of council time has passed, plus a little.
    const r = replayLevel(1, run(), events, { endTs: council - 30_000 + 600_000, maxPauseMs: 600_000 });
    expect(r.ended).toBe(false);
    expect((r.state as Council).t).toBeLessThan(council);
  });

  it("counts a pause longer than allowed as play time", () => {
    const events = [ev(1, "start", 0), ev(2, "$pause", 60_000), ev(3, "$resume", 660_000)];
    const r = replayLevel(1, run(), events, { endTs: 660_000, maxPauseMs: 0 });
    expect(r.ended).toBe(true);
    expect((r.state as Council).endReason).toBe("time");
    expect(r.issues.some((i) => i.includes("pause longer than allowed"))).toBe(true);
  });
});

describe("extra time", () => {
  it("adds to the council clock, but only what was given", () => {
    const events = [ev(1, "start", 0), ev(2, "extend", 1000, { ms: 600_000 })];
    // Asked for 10 minutes; 2 were given.
    const r = replayLevel(1, run(), events, { endTs: council + 60_000, maxExtendMs: 120_000 });
    expect((r.state as Council).extraMs).toBe(120_000);
    expect(r.ended).toBe(false);
    const late = replayLevel(1, run(), events, { endTs: council + 130_000, maxExtendMs: 120_000 });
    expect(late.ended).toBe(true);
  });

  it("is refused when none was given", () => {
    const r = replayLevel(1, run(), [ev(1, "start", 0), ev(2, "extend", 1000, { ms: 60_000 })], {});
    expect((r.state as Council).extraMs).toBe(0);
    expect(r.issues.some((i) => i.includes("extend"))).toBe(true);
  });

  it("pushes the rot back in Level 3", () => {
    const events = [ev(1, "begin", 0), ev(2, "extend", 20_000, { ms: 20_000 })];
    const r = replayLevel(3, run(), events, { endTs: 20_000, maxExtendMs: 20_000 });
    // 20 s of spread, then 20 s taken back: back where it started.
    expect((r.state as Knot).rot).toBeCloseTo(T.rotStart, 0);
  });
});
