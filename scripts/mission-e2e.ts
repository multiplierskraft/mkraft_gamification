/**
 * End-to-end check of the mission backend against a running server:
 *   npx tsx scripts/mission-e2e.ts http://localhost:3000 [--talk]
 * Plays a whole Summit and a whole Orbit run through the API with the autoplay bot, checking
 * that the server's state matches the browser's (checksums) at every batch, and that forged
 * or out-of-step input is refused. With --talk it also sends two real 1:1 messages (two
 * Claude calls) on the Orbit run.
 */
import { nextAction } from "@/engine/summit/autoplay";
import { reducer, type GameAction } from "@/engine/summit/engine";
import { checksum, compact, toWire, type MissionGame } from "@/engine/summit/sync";
import type { GameState } from "@/engine/summit/types";

const BASE = process.argv[2] ?? "http://localhost:3000";
const TALK = process.argv.includes("--talk");
const player = `p_e2e${Date.now().toString(36)}`;
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};

async function api<T = Record<string, unknown>>(path: string, body?: unknown) {
  const res = await fetch(BASE + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", cookie: `grove_player=${player}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: (text ? JSON.parse(text) : null) as T };
}

type Run = { id: string; seq: number; checksum: string; state: GameState };

async function playThrough(game: MissionGame) {
  const start = await api<Run>(`/api/missions/${game}/runs`, { replace: true });
  check(start.status === 201, `${game}: run started`);
  const again = await api(`/api/missions/${game}/runs`, {});
  check(again.status === 409, `${game}: second start without replace refused`);
  const run = start.data;
  let s = run.state;
  let seq = run.seq;
  let batch: GameAction[] = [];
  let batches = 0;
  let mismatches = 0;
  let talked = false;

  const send = async () => {
    const r = await api<{ seq: number; checksum: string }>(`/api/missions/runs/${run.id}/actions`, {
      seq,
      actions: compact(batch.map(toWire)),
    });
    batches++;
    if (r.status !== 200) throw new Error(`batch ${batches}: ${r.status} ${JSON.stringify(r.data)}`);
    seq = r.data.seq;
    if (r.data.checksum !== checksum(s)) mismatches++;
    batch = [];
  };
  const act = (a: GameAction) => {
    s = reducer(s, a);
    batch.push(a, { type: "TICK", ms: 1000 });
  };

  for (let i = 0; i < 3000 && s.phase !== "debrief"; i++) {
    if (s.phase === "play" && !talked && s.tokens >= 1 && !s.activeEvent && !s.report) {
      talked = true;
      const who = Object.keys(s.chars)[0];
      act({ type: "START_MEETING", char: who });
      await send();
      // The client sends a forged MEETING_TURN (made-up turn id, glowing tags): no effect allowed.
      const forged = await api<{ seq: number; checksum: string }>(`/api/missions/runs/${run.id}/actions`, {
        seq,
        actions: [{ type: "MEETING_TURN", char: who, talkTurnId: crypto.randomUUID(), tags: [{ category: "empathy", label: "x" }] }],
      });
      const honest = reducer(s, { type: "MEETING_TURN", char: who, tags: [] });
      check(forged.status === 200 && forged.data.checksum === checksum(honest), `${game}: forged talk tags ignored`);
      s = honest;
      seq = forged.data.seq;
      if (TALK && game === "orbit") {
        for (const msg of ["Before we get into plans: what's worrying you right now?", "Thank you. What would you do next if it were your call?"]) {
          const t0 = Date.now();
          const t = await api<{ talkTurnId: string; characterReply: string; source: string; psychologicalTags: { category: string; label: string }[] }>(
            `/api/missions/runs/${run.id}/talk`,
            { char: who, message: msg },
          );
          check(t.status === 200 && Boolean(t.data.talkTurnId), `${game}: talk turn (${t.data?.source}, ${Date.now() - t0} ms): ${t.data?.characterReply?.slice(0, 70)}…`);
          act({ type: "MEETING_TURN", char: who, tags: t.data.psychologicalTags.map((x) => ({ category: x.category, label: x.label })), talkTurnId: t.data.talkTurnId });
          await send();
        }
        const reuse = await api(`/api/missions/runs/${run.id}/actions`, {
          seq,
          actions: [{ type: "MEETING_TURN", char: who, talkTurnId: "00000000-0000-0000-0000-000000000000" }],
        });
        seq = (reuse.data as { seq: number }).seq;
        s = reducer(s, { type: "MEETING_TURN", char: who, tags: [] });
      }
      act({ type: "END_MEETING", char: who, turns: 1 });
      await send();
      const closed = await api(`/api/missions/runs/${run.id}/talk`, { char: who, message: "hello?" });
      check(closed.status === 409, `${game}: talk refused once the meeting is closed`);
      continue;
    }
    const a = nextAction(s, i);
    if (!a) throw new Error(`bot stuck in ${s.phase}`);
    act(a);
    if (batch.length >= 30) await send();
  }
  if (batch.length) await send();
  check(s.phase === "debrief", `${game}: reached the debrief (${s.outcome}) in ${batches} batches, ${seq} actions stored`);
  check(mismatches === 0, `${game}: server and browser agreed on every batch (${mismatches} mismatches)`);

  const stale = await api<Run>(`/api/missions/runs/${run.id}/actions`, { seq: 0, actions: [{ type: "TICK", ms: 1 }] });
  check(stale.status === 409, `${game}: finished run refuses more actions`);
  const cur = await api(`/api/missions/${game}/runs/current`);
  check(cur.status === 204, `${game}: no current run after finishing`);
  const board = await api<{ top: { name: string }[]; you: { rank: number } | null }>(`/api/missions/${game}/leaderboard`);
  check(board.status === 200 && board.data.you !== null, `${game}: on the leaderboard (rank ${board.data.you?.rank})`);
  return run.id;
}

async function main() {
  // Out of step and junk input.
  const r = await api<Run>(`/api/missions/summit/runs`, { replace: true });
  const wrong = await api<Run>(`/api/missions/runs/${r.data.id}/actions`, { seq: 5, actions: [] });
  check(wrong.status === 409 && wrong.data.seq === 0, "out-of-step batch refused with the server's seq");
  const junk = await api<{ seq: number }>(`/api/missions/runs/${r.data.id}/actions`, {
    seq: 0,
    actions: [{ type: "LOAD", state: {} }, { type: "START_MEETING", char: "nobody" }, { type: "TICK", ms: 99_999_999 }],
  });
  check(junk.status === 200 && junk.data.seq === 1, "LOAD and unknown crew dropped, huge TICK capped");
  const other = await fetch(`${BASE}/api/missions/runs/${r.data.id}/actions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie: "grove_player=p_someoneelse1" },
    body: JSON.stringify({ seq: 1, actions: [] }),
  });
  check(other.status === 404, "another player can't touch the run");
  check((await api("/api/missions/nowhere/runs/current")).status === 404, "unknown game is a 404");

  await playThrough("summit");
  await playThrough("orbit");
  const med = await api<{ unlocked: string[] }>("/api/missions/orbit/medallions");
  check(med.status === 200, `orbit medallions: ${med.data.unlocked.join(", ") || "(none earned)"}`);
  console.log(`\nplayer ${player}: ${failures ? `${failures} FAILED` : "all passed"}`);
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
