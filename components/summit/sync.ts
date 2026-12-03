/**
 * Keeps a mission run (Summit, Orbit) in step with the server. The game plays on its own
 * reducer for instant feedback; every action that matters is queued here and sent in batches
 * (about every 1.5 s after a decision, or every 30 s when only the clock moved). A shadow copy
 * of the state, advanced with the same actions, is compared with the server's checksum after
 * each batch; on any difference the browser takes the server's state.
 *
 * With no database (or offline) nothing is sent and the game plays from the browser save, as
 * before. 1:1 talks need the server run: without one they use the offline replies.
 */
import { deviceId } from "@/lib/game/player";
import { reducer, type GameAction } from "@/engine/summit/engine";
import type { AgentAnalysisResult } from "@/engine/summit/talk";
import { checksum, compact, isSynced, toWire, type MissionGame } from "@/engine/summit/sync";
import type { GameState } from "@/engine/summit/types";

export type ServerRun = { id: string; game: MissionGame; seq: number; checksum: string; state: GameState };

const DECISION_DELAY = 1_500;
const CLOCK_DELAY = 30_000;

async function call<T>(path: string, init?: RequestInit): Promise<{ status: number; data: T | null }> {
  deviceId(); // makes sure the player cookie is set
  try {
    const res = await fetch(path, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
    const text = await res.text();
    return { status: res.status, data: text ? (JSON.parse(text) as T) : null };
  } catch {
    return { status: 0, data: null };
  }
}

class MissionSync {
  game: MissionGame | null = null;
  run: { id: string; seq: number } | null = null;
  /** False once the server says it has no database: stop asking. */
  configured = true;
  private shadow: GameState | null = null;
  private queue: GameAction[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private sending: Promise<void> | null = null;
  private starting: Promise<void> | null = null;
  /** Hands the server's state to the game when the two copies disagree. */
  adopt: (s: GameState) => void = () => {};
  /** Called when the run was ended on the server (by a facilitator in admin). */
  ended: () => void = () => {};

  get runId() {
    return this.run?.id ?? null;
  }

  private attach(r: ServerRun) {
    this.run = { id: r.id, seq: r.seq };
    this.shadow = r.state;
  }

  detach() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.run = null;
    this.shadow = null;
    this.queue = [];
  }

  /** The player's run in progress on the server, if any. */
  async current(game: MissionGame): Promise<ServerRun | null> {
    this.game = game;
    const { status, data } = await call<ServerRun>(`/api/missions/${game}/runs/current`);
    if (status === 503) this.configured = false;
    return status === 200 ? data : null;
  }

  resume(r: ServerRun) {
    this.detach();
    this.attach(r);
  }

  /**
   * Starts a server run. The game has already started locally; actions taken while the server
   * answers are replayed on the server's state, which the game then takes.
   */
  start(game: MissionGame, crew: boolean) {
    this.detach();
    this.game = game;
    if (!this.configured) return;
    this.starting = (async () => {
      const { status, data } = await call<ServerRun>(`/api/missions/${game}/runs`, {
        method: "POST",
        body: JSON.stringify({ crew, replace: true }),
      });
      this.starting = null;
      if (status === 503) this.configured = false;
      if (status !== 201 || !data) {
        this.queue = [];
        return;
      }
      this.attach(data);
      let s = data.state;
      for (const a of this.queue) s = reducer(s, a);
      this.adopt(s);
      this.schedule(DECISION_DELAY);
    })();
  }

  push(a: GameAction) {
    if (!isSynced(a) || (!this.run && !this.starting)) return;
    this.queue.push(a);
    this.schedule(a.type === "TICK" ? CLOCK_DELAY : DECISION_DELAY);
  }

  private schedule(ms: number) {
    if (!this.run) return;
    if (this.timer && ms === CLOCK_DELAY) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  /** Sends everything queued; resolves once the server has it. */
  async flush(keepalive = false): Promise<void> {
    if (this.starting) await this.starting;
    if (this.sending) await this.sending;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const run = this.run;
    if (!run || !this.queue.length) return;
    const batch = this.queue.splice(0, 200);
    let expected = this.shadow!;
    for (const a of batch) expected = reducer(expected, a);
    this.sending = (async () => {
      const { status, data } = await call<{ seq: number; checksum: string } & Partial<ServerRun>>(
        `/api/missions/runs/${run.id}/actions`,
        { method: "POST", body: JSON.stringify({ seq: run.seq, actions: compact(batch.map(toWire)) }), keepalive },
      );
      this.sending = null;
      if (this.run?.id !== run.id) return;
      if (status === 200 && data) {
        run.seq = data.seq;
        this.shadow = expected;
        if (data.checksum !== checksum(expected)) await this.resync();
      } else if (status === 409 && data?.state) {
        this.takeServer(data as ServerRun);
      } else if (status === 0 || status >= 500) {
        // Offline for now: keep the actions and try again later.
        this.queue.unshift(...batch);
        this.schedule(5_000);
      }
    })();
    await this.sending;
    if (this.queue.length) this.schedule(DECISION_DELAY);
  }

  private async resync() {
    if (!this.game) return;
    const r = await this.current(this.game);
    if (r) this.takeServer(r);
  }

  private takeServer(r: ServerRun) {
    this.queue = [];
    if ((r as { status?: string }).status === "abandoned") {
      this.detach();
      this.ended();
    } else if (r.state) {
      this.attach(r);
      this.adopt(r.state);
    }
  }

  /** One 1:1 message through the server; null when there's no server run or it failed. */
  async talk(char: string, message: string): Promise<(AgentAnalysisResult & { talkTurnId: string }) | null> {
    const run = this.run;
    if (!run) return null;
    await this.flush(); // the server must know the meeting is open
    const { status, data } = await call<AgentAnalysisResult & { talkTurnId: string }>(
      `/api/missions/runs/${run.id}/talk`,
      { method: "POST", body: JSON.stringify({ char, message }) },
    );
    return status === 200 && data?.characterReply ? data : null;
  }

  /** Medallions earned in any mission game on the server (they are shared). */
  async medallions(): Promise<string[]> {
    if (!this.configured) return [];
    const { status, data } = await call<{ unlocked: string[] }>("/api/missions/medallions");
    return status === 200 && data ? data.unlocked : [];
  }
}

export const missionSync = new MissionSync();

if (typeof window !== "undefined")
  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void missionSync.flush(true);
  });
