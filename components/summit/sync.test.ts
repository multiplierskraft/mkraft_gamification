/**
 * The browser's sync against a stand-in server that keeps state the way the real one does
 * (seq check, reducer, checksum): whatever the network does, the server ends where the browser
 * did, with no actions lost or applied twice.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MissionSync } from "@/components/summit/sync";
import { nextAction } from "@/engine/summit/autoplay";
import { newGame, reducer, type GameAction } from "@/engine/summit/engine";
import { checksum } from "@/engine/summit/sync";
import type { GameState } from "@/engine/summit/types";

vi.mock("@/lib/game/player", () => ({ deviceId: () => "p_test" }));

const start = (): GameState => ({ ...newGame(5, "space", 1_000), phase: "briefing" });

/** The server: `down` makes it fail, `slow` holds answers until released. */
function fakeServer() {
  const srv = { state: start(), seq: 0, down: false, applied: 0, held: [] as (() => void)[], slow: false };
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (srv.down) throw new TypeError("network");
    if (srv.slow) await new Promise<void>((r) => srv.held.push(r));
    if (url.endsWith("/runs/current"))
      return reply(200, { id: "r1", game: "orbit", status: "active", seq: srv.seq, checksum: checksum(srv.state), state: srv.state });
    const b = JSON.parse(String(init.body)) as { seq: number; actions: GameAction[] };
    const run = { id: "r1", game: "orbit", status: "active", seq: srv.seq, checksum: checksum(srv.state), state: srv.state };
    if (b.seq !== srv.seq) return reply(409, { error: "Out of step.", ...run });
    for (const a of b.actions) srv.state = reducer(srv.state, a);
    srv.seq += b.actions.length;
    srv.applied++;
    return reply(200, { seq: srv.seq, checksum: checksum(srv.state), status: "active" });
  });
  return srv;
}

function newSync() {
  const sync = new MissionSync();
  sync.game = "orbit";
  sync.resume({ id: "r1", game: "orbit", seq: 0, checksum: checksum(start()), state: start() });
  let browser = start();
  const adopted: GameState[] = [];
  sync.adopt = (s) => {
    adopted.push(s);
    browser = s;
  };
  /** The player makes `n` moves, a few seconds apart. */
  const play = (n: number) => {
    for (let i = 0; i < n && browser.phase !== "debrief"; i++) {
      const a = nextAction(browser, i);
      if (!a) break;
      for (const x of [a, { type: "TICK", ms: 1000 }, { type: "TICK", ms: 1000 }] as GameAction[]) {
        browser = reducer(browser, x);
        sync.push(x);
      }
    }
  };
  return { sync, play, adopted, get browser() { return browser; } };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("mission sync", () => {
  it("loses nothing through a long outage and overlapping flushes", async () => {
    const srv = fakeServer();
    const g = newSync();
    g.play(10);
    await g.sync.flush();
    srv.down = true;
    g.play(400); // most of a run, with the server away
    await Promise.all([g.sync.flush(), g.sync.flush(true), g.sync.flush()]);
    srv.down = false;
    await Promise.all([g.sync.flush(), g.sync.flush(true), g.sync.flush()]);
    expect(g.adopted).toEqual([]);
    expect(checksum(srv.state)).toBe(checksum(g.browser));
    expect(srv.state.activeMs).toBe(g.browser.activeMs);
  });

  it("sends one batch at a time while the server is slow", async () => {
    const srv = fakeServer();
    const g = newSync();
    srv.slow = true;
    g.play(5);
    const first = g.sync.flush();
    await vi.waitFor(() => expect(srv.held.length).toBe(1));
    g.play(5);
    const second = g.sync.flush();
    await vi.advanceTimersByTimeAsync(10);
    expect(srv.held.length).toBe(1); // the second waits for the first
    srv.slow = false;
    srv.held.shift()!();
    await Promise.all([first, second]);
    expect(srv.applied).toBe(2);
    expect(checksum(srv.state)).toBe(checksum(g.browser));
    expect(g.adopted).toEqual([]);
  });

  it("carries on when a send that seemed lost had reached the server", async () => {
    const srv = fakeServer();
    const g = newSync();
    g.play(5);
    // The server applies the batch but the answer never arrives.
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      await real(url, init);
      throw new TypeError("timed out");
    });
    await g.sync.flush();
    vi.stubGlobal("fetch", real);
    g.play(5);
    await g.sync.flush();
    expect(g.adopted).toEqual([]);
    expect(checksum(srv.state)).toBe(checksum(g.browser));
  });
});
