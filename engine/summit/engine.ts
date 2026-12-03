import { getWorld } from "@/engine/summit/worlds";
import { evaluateMedallions, medallionById } from "@/engine/summit/medallions";
import {
  CAMP_ALTITUDE,
  CAPABILITIES,
  CORE_CAPABILITIES,
  avgRelationship,
  avgStress,
  charIds,
  type World,
} from "@/engine/summit/world";
import type {
  Capability,
  Card,
  CharDelta,
  CharId,
  CharState,
  GameState,
  InboxMessage,
  LogEntry,
  LogKind,
  MetricKey,
  Metrics,
  Outcome,
  OvernightNote,
  PeerRating,
  Phase,
  PlanOwner,
  Toast,
  Tone,
  WorldId,
} from "@/engine/summit/types";

export const W = (s: Pick<GameState, "world">): World => getWorld(s.world);
export const cardById = (s: GameState, id: string) => W(s).cards.find((c) => c.id === id);
export const eventById = (s: GameState, id: string) => W(s).events.find((e) => e.id === id);
export const crisisById = (s: GameState, id: string) => W(s).crises.find((c) => c.id === id);
export const characterById = (s: GameState, id: string) => W(s).characters.find((c) => c.id === id);

/**
 * Deterministic simulation core. The LLM never writes to this state directly:
 * every number changes here, from content data, so runs are testable and auditable.
 */

const METRIC_KEYS: MetricKey[] = ["trust", "momentum", "delivery", "self"];
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(n)));
/** Ids for log, inbox, toast and report entries: a counter in the state, so replays match. */
const nextId = (s: GameState, p: string) => `${p}_${(s.ids = (s.ids ?? 0) + 1).toString(36)}`;

// mulberry32 — small seeded PRNG so a run is replayable from its seed.
function rand(s: GameState): number {
  let t = (s.rng += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function moodFor(c: Pick<CharState, "relationship" | "stress">): string {
  if (c.stress >= 80) return "Overwhelmed";
  if (c.relationship < 35) return "Withdrawn";
  if (c.relationship < 50) return c.stress > 60 ? "Defensive" : "Guarded";
  if (c.stress >= 65) return "Strained";
  if (c.relationship >= 78) return "Aligned";
  if (c.relationship >= 62) return "Receptive";
  return "Steady";
}

/**
 * A fresh run. The server passes `seed` and `startedAt` so its copy is exact; the browser's
 * offline fallback lets them default.
 */
export function newGame(
  seed = Math.floor(Math.random() * 1e9),
  worldId: WorldId = "expedition",
  startedAt = Date.now(),
): GameState {
  const w = getWorld(worldId);
  const ch0 = w.chapters[0];
  const chars = Object.fromEntries(
    w.characters.map((m) => [
      m.id,
      {
        relationship: m.relationship,
        stress: m.stress,
        confidence: m.confidence,
        mood: m.mood,
        lastNote: m.recent,
        meetings: 0,
      },
    ]),
  ) as Record<CharId, CharState>;

  return {
    version: 2,
    world: w.id,
    seed,
    rng: seed,
    phase: "title",
    chapter: 0,
    roundInChapter: 0,
    totalRounds: 0,
    tokens: ch0.tokens,
    clock: ch0.startClock,
    metrics: { ...w.startMetrics },
    chars,
    camp: 0,
    altitude: CAMP_ALTITUDE[0],
    hand: [],
    played: [],
    flags: [],
    firedEvents: [],
    pending: [],
    evidence: [],
    log: [],
    inbox: w.intro.map((m, i) => ({
      id: `intro_${i}`,
      from: m.from,
      subject: m.subject,
      body: m.body,
      round: 0,
      clock: ch0.startClock,
      tone: "neutral" as Tone,
      read: false,
    })),
    activeEvent: null,
    crisisChoices: {},
    meetingsThisChapter: [],
    objectivesMet: [],
    medallions: [],
    equippedMedallion: null,
    toasts: [],
    deltas: {},
    startedAt,
    activeMs: 0,
    outcome: null,
    redraws: 1,
  };
}

// ─────────────────────────────────────────────────────────────── helpers

function addLog(
  s: GameState,
  kind: LogKind,
  title: string,
  detail: string,
  tone: Tone,
  extra: Partial<LogEntry> = {},
) {
  s.log = [
    {
      id: nextId(s, "log"),
      round: s.totalRounds,
      chapter: s.chapter,
      clock: s.clock,
      kind,
      title,
      detail,
      tone,
      ...extra,
    },
    ...s.log,
  ];
}

function addInbox(
  s: GameState,
  from: InboxMessage["from"],
  subject: string,
  body: string,
  tone: Tone,
) {
  s.inbox = [
    {
      id: nextId(s, "msg"),
      from,
      subject,
      body,
      round: s.totalRounds,
      clock: s.clock,
      tone,
      read: false,
    },
    ...s.inbox,
  ];
}

function toast(
  s: GameState,
  kind: LogKind,
  title: string,
  text: string,
  tone: Tone,
  effects?: Partial<Metrics>,
  extra?: Pick<Toast, "fromPlan" | "source">,
) {
  s.toasts = [...s.toasts, { id: nextId(s, "t"), kind, title, text, tone, effects, ...extra }].slice(
    -5,
  );
}

function syncMedallions(s: GameState) {
  const current = new Set(s.medallions ?? []);
  const earned = evaluateMedallions(s);
  const unlockedNow: string[] = [];
  for (const id of earned) {
    if (current.has(id)) continue;
    current.add(id);
    unlockedNow.push(id);
    const def = medallionById(id);
    if (!def) continue;
    addLog(
      s,
      "milestone",
      `Medallion unlocked: ${def.title}`,
      `${def.cosmeticLabel} — ${def.milestone}`,
      "good",
      { sourceId: def.id },
    );
    toast(
      s,
      "milestone",
      `Medallion: ${def.title}`,
      `${def.cosmeticLabel} unlocked in HUD`,
      "good",
      undefined,
      { source: def.subtitle },
    );
  }
  if (unlockedNow.length > 0) {
    s.medallions = Array.from(current);
    if (s.equippedMedallion == null) s.equippedMedallion = unlockedNow[0];
  }
}

function applyChar(s: GameState, id: CharId, d: CharDelta) {
  const c = { ...s.chars[id] };
  if (d.relationship) c.relationship = clamp(c.relationship + d.relationship, 5, 100);
  if (d.stress) c.stress = clamp(c.stress + d.stress, 5, 100);
  if (d.confidence) c.confidence = clamp(c.confidence + d.confidence, 5, 100);
  c.mood = moodFor(c);
  s.chars = { ...s.chars, [id]: c };
}

function mergeDeltas(a: Partial<Metrics>, b: Partial<Metrics> = {}) {
  const out = { ...a };
  for (const k of METRIC_KEYS) if (b[k]) out[k] = (out[k] ?? 0) + (b[k] ?? 0);
  return out;
}

/** Applies an Outcome to state. Returns the metric deltas actually applied. */
function applyOutcome(
  s: GameState,
  o: Omit<Outcome, "result">,
  source: { id: string; title: string },
): Partial<Metrics> {
  const applied: Partial<Metrics> = {};
  if (o.effects) {
    const m = { ...s.metrics };
    for (const k of METRIC_KEYS) {
      const d = o.effects[k];
      if (!d) continue;
      const before = m[k];
      m[k] = clamp(before + d);
      applied[k] = m[k] - before;
    }
    s.metrics = m;
  }
  if (o.chars) for (const [id, d] of Object.entries(o.chars)) applyChar(s, id as CharId, d!);
  if (o.target && o.targetDelta) {
    let ids: CharId[] = charIds(s);
    if (o.target === "most_stressed")
      ids = [[...charIds(s)].sort((a, b) => s.chars[b].stress - s.chars[a].stress)[0]];
    if (o.target === "lowest_relationship")
      ids = [[...charIds(s)].sort((a, b) => s.chars[a].relationship - s.chars[b].relationship)[0]];
    for (const id of ids) applyChar(s, id, o.targetDelta);
  }
  if (o.evidence)
    s.evidence = [
      ...s.evidence,
      ...o.evidence.map((e) => ({
        ...e,
        round: s.totalRounds,
        chapter: s.chapter,
        source: source.title,
      })),
    ];
  if (o.setFlags) s.flags = Array.from(new Set([...s.flags, ...o.setFlags]));
  if (o.later)
    s.pending = [
      ...s.pending,
      ...o.later.map((l) => ({
        ...l,
        dueRound: s.totalRounds + l.inRounds,
        sourceId: source.id,
        sourceTitle: source.title,
      })),
    ];
  if (o.ascent)
    s.altitude = Math.min(CAMP_ALTITUDE[s.camp + 1] ?? s.altitude, s.altitude + o.ascent);
  s.deltas = mergeDeltas(s.deltas, applied);
  return applied;
}

export function chapterOf(s: GameState) {
  const chapters = W(s).chapters;
  return chapters[Math.min(s.chapter, chapters.length - 1)];
}

export function legProgress(s: GameState) {
  const lo = CAMP_ALTITUDE[s.camp];
  const hi = CAMP_ALTITUDE[s.camp + 1];
  if (hi === undefined) return 1;
  return Math.max(0, Math.min(1, (s.altitude - lo) / (hi - lo)));
}

/** 0 calm → 1 storm. Chapter weather plus how badly the world is fraying. */
export function weatherOf(s: GameState) {
  const strain = 1 - (s.metrics.trust + s.metrics.self + s.metrics.delivery) / 300;
  return Math.max(0, Math.min(1, chapterOf(s).weather * 0.6 + strain * 0.7));
}

export function morale(s: GameState) {
  return clamp(avgRelationship(s) * 0.6 + (100 - avgStress(s)) * 0.4);
}

export function pressure(s: GameState) {
  const ch = chapterOf(s);
  const timeUsed = (s.clock - ch.startClock) / Math.max(1, ch.deadlineClock - ch.startClock);
  return clamp(avgStress(s) * 0.5 + (100 - s.metrics.self) * 0.25 + timeUsed * 25);
}

export function expeditionHealth(s: GameState) {
  return clamp(
    ((s.metrics.trust + s.metrics.momentum + s.metrics.delivery + s.metrics.self) / 4) * 0.75 +
      morale(s) * 0.25,
  );
}

function cardEligible(s: GameState, c: Card) {
  if (!c.chapters.includes(s.chapter)) return false;
  // Universal fillers can recur; chapter cards are one-shot.
  if (s.played.includes(c.id) && !c.id.startsWith("u_")) return false;
  if (c.requiresFlag && !s.flags.includes(c.requiresFlag)) return false;
  if (c.blockedByFlag && s.flags.includes(c.blockedByFlag)) return false;
  if (c.requires && !c.requires(s)) return false;
  return true;
}

function drawHand(s: GameState) {
  const pool = W(s).cards.filter((c) => cardEligible(s, c));
  // Chapter-specific cards are weighted above universal fillers.
  const weighted = pool.map((c) => ({ c, w: (c.id.startsWith("u_") ? 0.5 : 2) * (0.5 + rand(s)) }));
  weighted.sort((a, b) => b.w - a.w);
  const hand: string[] = [];
  const kinds = new Set<string>();
  // Prefer variety of kinds for a more interesting hand.
  for (const { c } of weighted) {
    if (hand.length >= 3) break;
    if (!kinds.has(c.kind) || weighted.length - hand.length <= 3) {
      hand.push(c.id);
      kinds.add(c.kind);
    }
  }
  for (const { c } of weighted) if (hand.length < 3 && !hand.includes(c.id)) hand.push(c.id);
  // Never deal a hand the player can't act on.
  if (!hand.some((id) => cardById(s, id)!.cost <= s.tokens)) {
    const free = weighted.find(({ c }) => c.cost <= s.tokens && !hand.includes(c.id));
    if (free) hand[hand.length - 1] = free.c.id;
  }
  s.hand = hand;
}

/** Thin air: every round at altitude costs something, so standing still is not safe. */
function altitudeDrain(s: GameState) {
  const k = 1 + s.chapter * 0.25;
  applyOutcome(
    s,
    {
      effects: {
        self: -Math.round(1.4 * k),
        delivery: -1,
        momentum: -1,
        trust: s.chapter >= 2 ? -1 : 0,
      },
    },
    { id: "altitude", title: "Altitude" },
  );
  for (const id of charIds(s)) applyChar(s, id, { stress: 1 });
  s.deltas = {};
}

function resolveDue(s: GameState) {
  const due = s.pending.filter((p) => p.dueRound <= s.totalRounds);
  s.pending = s.pending.filter((p) => p.dueRound > s.totalRounds);
  for (const p of due) {
    if (p.unless && s.flags.includes(p.unless)) continue;
    const applied = applyOutcome(s, p, { id: p.id, title: p.title });
    addLog(s, "consequence", p.title, p.text, p.tone, {
      effects: applied,
      sourceId: p.id,
      causedBy: p.sourceTitle,
    });
    toast(s, "consequence", p.title, p.text, p.tone, applied, { source: p.sourceTitle });
    addInbox(
      s,
      "coach",
      `Echo: ${p.title}`,
      `${p.text}\n\nThis traces back to: “${p.sourceTitle}”.`,
      p.tone,
    );
  }
}

function maybeFireEvent(s: GameState) {
  if (s.roundInChapter === 0) return;
  const eligible = W(s).events.filter(
    (e) =>
      e.chapters.includes(s.chapter) &&
      !s.firedEvents.includes(e.id) &&
      (!e.requiresFlag || s.flags.includes(e.requiresFlag)) &&
      (!e.blockedByFlag || !s.flags.includes(e.blockedByFlag)) &&
      (!e.when || e.when(s)),
  );
  if (!eligible.length) return;
  // ~60% chance of an event per round; forced events (weight ≥ 8) always fire.
  const forced = eligible.find((e) => e.weight >= 8);
  if (!forced && rand(s) > 0.6) return;
  let e = forced;
  if (!e) {
    const total = eligible.reduce((a, x) => a + x.weight, 0);
    let r = rand(s) * total;
    e = eligible.find((x) => (r -= x.weight) <= 0) ?? eligible[0];
  }
  s.firedEvents = [...s.firedEvents, e.id];
  if (e.severity === "critical") {
    s.activeEvent = e.id;
    addInbox(s, e.from ?? "system", e.title, e.text, "warn");
    return;
  }
  const applied = e.outcome ? applyOutcome(s, e.outcome, { id: e.id, title: e.title }) : {};
  addLog(s, "event", e.title, e.text, e.tone ?? "neutral", { effects: applied });
  toast(s, "event", e.title, e.text, e.tone ?? "neutral", applied);
  addInbox(
    s,
    e.from ?? "system",
    e.title,
    `${e.text}\n\n${e.outcome?.result ?? ""}`,
    e.tone ?? "neutral",
  );
}

function startRound(s: GameState) {
  if (s.roundInChapter > 0) altitudeDrain(s);
  resolveDue(s);
  maybeFireEvent(s);
  drawHand(s);
}

function checkCrisisTransition(s: GameState) {
  const ch = chapterOf(s);
  if (s.roundInChapter >= ch.rounds || s.clock >= ch.deadlineClock) {
    if (s.clock >= ch.deadlineClock && s.roundInChapter < ch.rounds) {
      applyOutcome(
        s,
        { effects: { momentum: -4, self: -2 } },
        { id: "deadline", title: "Deadline" },
      );
      toast(s, "event", "The clock ran out", "You reach the crisis with rounds unplayed.", "warn", {
        momentum: -4,
        self: -2,
      });
    }
    resolvePlan(s, Infinity);
    s.phase = "crisis";
    s.hand = [];
    addLog(
      s,
      "crisis",
      "War Room opened",
      `${ch.crises.length} decision(s) to close ${ch.camp}.`,
      "warn",
    );
    return true;
  }
  return false;
}

const firstName = (name: string) => name.replace(/^Dr\.\s+/, "").split(" ")[0];

export function ownerName(s: GameState, who: PlanOwner | null) {
  if (!who) return "no one";
  if (who === "you") return "you";
  return firstName(characterById(s, who)?.name ?? who);
}

/** How well a person suits a job, before their current state is taken into account. */
export function planFit(task: { best: CharId; poor: CharId }, who: PlanOwner | null) {
  if (!who) return "none" as const;
  if (who === "you") return "self" as const;
  return who === task.best ? ("best" as const) : who === task.poor ? ("poor" as const) : "ok";
}

/**
 * The day's jobs play out one per round. Fit sets the baseline; the person's stress and
 * trust in the leader can move it a step; a job the leader flagged gets caught before it slips.
 */
function resolvePlan(s: GameState, upTo: number) {
  const ch = chapterOf(s);
  const plan = s.plans?.[ch.index];
  if (!ch.plan || !plan) return;
  const results = [...plan.results];
  const note = (cap: Capability, weight: number, text: string, title: string) =>
    applyOutcome(s, { evidence: [{ cap, weight, note: text }] }, { id: "plan", title });

  ch.plan.tasks.forEach((task, i) => {
    if (i >= upTo || results.some((r) => r.taskId === task.id)) return;
    const who = plan.assign[task.id] ?? null;
    const fit = planFit(task, who);
    const name = ownerName(s, who);
    const job = `“${task.label}”`;
    let level = fit === "best" ? 2 : fit === "ok" || fit === "self" ? 1 : 0;
    let why: string | undefined;
    if (who && who !== "you") {
      const c = s.chars[who];
      if (c.stress >= 70 && level > 0) {
        level -= 1;
        why = `${name} was already overstretched (stress ${c.stress}).`;
        note("empathy", -1, `Loaded ${name} with ${job} while already overstretched.`, task.label);
      } else if (c.relationship < 40 && level > 0) {
        level -= 1;
        why = `${name} doesn't trust you enough yet to raise problems early.`;
      } else if (c.relationship >= 75 && fit === "ok") {
        level = 2;
        why = `Not ${name}'s usual job — but ${name} trusts you and went the extra mile.`;
      }
    }
    const worried = plan.worry === task.id;
    const caught = worried && level === 0;
    if (caught) level = 1;
    const result = level === 2 ? "win" : level === 1 ? "ok" : "slip";

    const effects: Partial<Metrics> = {};
    for (const k of METRIC_KEYS) {
      const v = task.effects[k];
      if (!v) continue;
      const d = result === "win" ? v : result === "ok" ? Math.trunc(v / 2) : -v;
      if (d) effects[k] = d;
    }
    const applied = applyOutcome(s, { effects }, { id: task.id, title: task.label });
    if (who && who !== "you")
      applyChar(
        s,
        who,
        result === "win"
          ? { relationship: 2, confidence: 5 }
          : result === "slip"
            ? { relationship: -3, stress: 8, confidence: -5 }
            : { stress: 2 },
      );

    if (fit === "best")
      note("delegation", 1, `Gave ${job} to ${name} — the right person for it.`, task.label);
    if (fit === "poor")
      note("delegation", -1, `Gave ${job} to ${name}, who was the wrong fit.`, task.label);
    if (fit === "self")
      note("delegation", -1, `Kept ${job} for yourself instead of handing it over.`, task.label);
    if (fit === "none") note("delegation", -1, `Left ${job} without an owner.`, task.label);
    if (caught)
      note("risk", 1.5, `Flagged ${job} as the weak point before it slipped.`, task.label);
    if (worried && result === "win" && who && who !== "you") {
      applyChar(s, who, { relationship: -2 });
      note("delegation", -0.5, `Hovered over ${name} on a job already handled.`, task.label);
    }

    const line = caught
      ? `You'd flagged this one. When it started to slide you were already there, and ${fit === "none" ? "you" : name} recovered it.`
      : fit === "none"
        ? "Nobody owned it, so nobody did it. It surfaced as a problem instead of a job."
        : fit === "self"
          ? "You did it yourself. It's done properly — and for those hours nobody was leading."
          : result === "win"
            ? fit === "best"
              ? task.win.replaceAll("{who}", name)
              : `${name} isn't the specialist here, but cared enough to get it right.`
            : result === "slip"
              ? fit === "poor"
                ? task.slip.replaceAll("{who}", name)
                : `${name} was struggling before the job started. It slid, and you heard about it late.`
              : fit === "best"
                ? `${name} got it done, but well below ${name}'s usual standard.`
                : `${name} got it done. Not a natural fit, so it took longer than it should have.`;
    const tone: Tone = result === "win" ? "good" : result === "slip" ? "bad" : "neutral";
    const title = `${fit === "none" ? "Unowned" : fit === "self" ? "You" : name} · ${task.label}`;
    addLog(s, "event", title, line, tone, { effects: applied, sourceId: task.id });
    toast(s, "event", title, line, tone, applied, { fromPlan: true });
    results.push({
      taskId: task.id,
      label: task.label,
      who,
      fit,
      result,
      why,
      caught,
      line,
      effects: applied,
    });
  });

  if (results.length === ch.plan.tasks.length && plan.results.length < results.length) {
    const slipped = results.some((r) => r.result === "slip");
    if (!plan.worry && !slipped)
      note("delegation", 1, "Trusted the day's plan without hovering, and it held.", "Plan");
    if (!plan.worry && slipped)
      note("risk", -1, "Didn't see the weak point in the day's plan.", "Plan");
  }
  s.plans = { ...s.plans, [ch.index]: { ...plan, results } };
}

function fmtCost(c: Card) {
  return `${c.cost} token${c.cost === 1 ? "" : "s"} · ${c.minutes}m`;
}

// ─────────────────────────────────────────────────────────────── actions

export type GameAction =
  | { type: "NEW_GAME"; seed?: number; world: WorldId; crewMode?: boolean }
  | { type: "SET_BASELINE"; ratings: Partial<Record<Capability, number>> }
  | { type: "CLIMAX_CALL"; optionId: string | null }
  | { type: "CLIMAX_DONE" }
  | { type: "SAVE_PEER"; ratings: PeerRating[] }
  | { type: "LOAD"; state: GameState }
  | { type: "BEGIN_CHAPTER" }
  | { type: "SET_PLAN"; assign: Record<string, PlanOwner>; worry: string | null }
  | { type: "PLAY_CARD"; id: string }
  | { type: "REDRAW" }
  | { type: "CHOOSE_EVENT"; choiceId: string }
  | { type: "START_MEETING"; char: CharId }
  | {
      type: "MEETING_TURN";
      char: CharId;
      tags: { category: string; label: string }[];
      approach?: { id: string; title: string; effects: Partial<Metrics> };
      /** The server-recorded talk turn these tags came from (server-held runs). */
      talkTurnId?: string;
    }
  | { type: "END_MEETING"; char: CharId; turns: number }
  | { type: "RESOLVE_CRISIS"; crisisId: string; optionId: string }
  | { type: "LEAVE_WAR_ROOM" }
  | { type: "SETUP_DONE"; leader?: string; crew?: { name: string; seat: CharId }[] }
  | { type: "DISMISS_REPORT" }
  | { type: "BRIEFING_DONE" }
  | { type: "USE_HINT" }
  | {
      type: "SAVE_JOURNAL";
      skipped: boolean;
      mood?: string;
      ratings?: Partial<Record<Capability, number>>;
      change?: string;
      answers?: { q: string; a: string }[];
      commitment?: string;
    }
  | { type: "JOURNAL_DONE" }
  | { type: "CONTINUE_FROM_CAMP" }
  | { type: "DISMISS_TOAST"; id: string }
  | { type: "CLEAR_DELTAS" }
  | { type: "READ_INBOX"; id?: string }
  | { type: "EQUIP_MEDALLION"; id: string | null }
  | { type: "TICK"; ms: number }
  | { type: "BACK" };

export function canAfford(s: GameState, c: Card) {
  return s.tokens >= c.cost;
}

/** Screens you can step back from: nothing on them is locked in until you move forward. */
const BACKABLE: ReadonlySet<Phase> = new Set([
  "briefing",
  "setup",
  "baseline",
  "chapter_intro",
  "plan",
  "journal",
]);

/** Moves between screens that change nothing you can't undo, so Back can return to them. */
function isStep(a: GameAction, next: GameState) {
  switch (a.type) {
    case "BRIEFING_DONE":
    case "SETUP_DONE":
    case "SET_BASELINE":
    case "CONTINUE_FROM_CAMP":
    case "JOURNAL_DONE":
      return true;
    case "BEGIN_CHAPTER":
      return next.phase === "plan";
    default:
      return false;
  }
}

export function canGoBack(s: GameState) {
  return Boolean(s.back) || s.phase === "briefing";
}

export function reducer(prev: GameState, a: GameAction): GameState {
  if (a.type === "BACK") {
    if (prev.back) return { ...prev.back, activeMs: prev.activeMs };
    return prev.phase === "briefing" ? { ...prev, phase: "title" } : prev;
  }
  const next = step(prev, a);
  if (next === prev) return prev;
  const back = isStep(a, next) ? prev : next.back;
  if (back && BACKABLE.has(next.phase)) return back === next.back ? next : { ...next, back };
  return next.back ? { ...next, back: undefined } : next;
}

function step(prev: GameState, a: GameAction): GameState {
  if (a.type === "LOAD") {
    const loaded: GameState = {
      ...a.state,
      medallions: a.state.medallions ?? [],
      equippedMedallion: a.state.equippedMedallion ?? null,
    };
    syncMedallions(loaded);
    return loaded;
  }
  if (a.type === "NEW_GAME")
    return { ...newGame(a.seed, a.world), phase: "briefing", crewMode: a.crewMode || undefined };
  if (a.type === "EQUIP_MEDALLION") {
    if (a.id !== null && !medallionById(a.id)) return prev;
    return { ...prev, equippedMedallion: a.id };
  }
  if (a.type === "BRIEFING_DONE") {
    if (prev.phase !== "briefing") return prev;
    // Setup is for choosing a character or seating a crew; solo players then rate themselves.
    return {
      ...prev,
      phase: W(prev).leaderOptions?.length || prev.crewMode ? "setup" : "baseline",
    };
  }
  if (a.type === "SET_BASELINE") {
    if (prev.phase !== "baseline") return prev;
    return { ...prev, baseline: a.ratings, phase: "chapter_intro" };
  }
  if (a.type === "TICK") {
    if (prev.phase === "title" || prev.phase === "debrief") return prev;
    return { ...prev, activeMs: prev.activeMs + a.ms };
  }
  if (a.type === "DISMISS_TOAST")
    return { ...prev, toasts: prev.toasts.filter((t) => t.id !== a.id) };
  if (a.type === "CLEAR_DELTAS") return { ...prev, deltas: {} };
  if (a.type === "DISMISS_REPORT") return { ...prev, report: null };
  if (a.type === "USE_HINT") return { ...prev, hintsUsed: (prev.hintsUsed ?? 0) + 1 };
  if (a.type === "READ_INBOX")
    return {
      ...prev,
      inbox: prev.inbox.map((m) => (!a.id || m.id === a.id ? { ...m, read: true } : m)),
    };

  const s: GameState = { ...prev, deltas: {} };
  const result = stepMutable(s, prev, a);
  if (result !== prev) syncMedallions(result);
  return result;
}

function stepMutable(s: GameState, prev: GameState, a: GameAction): GameState {
  switch (a.type) {
    case "SETUP_DONE": {
      if (s.phase !== "setup") return prev;
      const opt = W(s).leaderOptions?.find((o) => o.id === a.leader);
      s.leader = opt?.id;
      if (opt) {
        applyOutcome(
          s,
          { effects: opt.effects, chars: opt.chars },
          { id: opt.id, title: opt.name },
        );
        s.deltas = {};
      }
      addLog(
        s,
        "milestone",
        opt ? `You are ${opt.name}` : "Mission set",
        opt ? opt.trait : "Five days. Eight leadership capabilities.",
        "neutral",
      );
      const seats = new Set<string>();
      const players = (a.crew ?? [])
        .map((p) => ({ name: p.name.trim(), seat: p.seat }))
        .filter((p) => p.name && s.chars[p.seat] && !seats.has(p.seat) && seats.add(p.seat));
      if (s.crewMode && players.length >= 2) s.crew = { players };
      // A crew learns from each other's feedback; a solo player starts with a self-rating.
      s.phase = s.crew ? "chapter_intro" : "baseline";
      return s;
    }

    case "BEGIN_CHAPTER": {
      const ch = chapterOf(s);
      s.phase = "play";
      s.roundInChapter = 0;
      s.tokens = ch.tokens;
      s.clock = ch.startClock;
      s.meetingsThisChapter = [];
      s.redraws = 1;
      s.flags = s.flags.filter((f) => f !== "delegated_today" && f !== "rested");
      if (s.chapter > 0) {
        // A new camp: the week's fatigue settles in overnight.
        applyOutcome(
          s,
          {
            effects: { self: -3, delivery: -3, momentum: -3 },
            target: "all",
            targetDelta: { stress: -6 },
          },
          { id: "overnight", title: "Overnight" },
        );
        s.deltas = {};
      }
      addLog(s, "milestone", `${ch.day} — ${ch.title}`, ch.stakes, "neutral");
      // Days with jobs to hand out start at the planning table.
      if (ch.plan && !s.plans?.[ch.index]) {
        s.phase = "plan";
        return s;
      }
      startRound(s);
      return s;
    }

    case "SET_PLAN": {
      const ch = chapterOf(s);
      if (s.phase !== "plan" || !ch.plan) return prev;
      const out = new Set(
        [...(ch.plan.out ?? []), ...(s.sidelined?.[ch.index] ?? [])].map((o) => o.id),
      );
      const assign: Record<string, PlanOwner> = {};
      const used = new Set<string>();
      for (const task of ch.plan.tasks) {
        const who = a.assign[task.id];
        if (!who) continue;
        if (who !== "you" && (!s.chars[who] || out.has(who) || used.has(who))) continue;
        if (who !== "you") used.add(who);
        assign[task.id] = who;
      }
      const rested = charIds(s).filter((id) => !used.has(id) && !out.has(id));
      for (const id of rested) applyChar(s, id, { stress: -5 });
      const own = Object.values(assign).filter((w) => w === "you").length;
      if (own) {
        applyOutcome(s, { effects: { self: -4 * own } }, { id: "plan_self", title: "Plan" });
        s.deltas = {};
      }
      s.plans = {
        ...(s.plans ?? {}),
        [ch.index]: {
          assign,
          worry: ch.plan.tasks.some((x) => x.id === a.worry) ? a.worry : null,
          rested,
          results: [],
        },
      };
      addLog(
        s,
        "decision",
        "Plan locked",
        ch.plan.tasks.map((x) => `${x.label}: ${ownerName(s, assign[x.id] ?? null)}`).join(" · "),
        "neutral",
      );
      s.phase = "play";
      startRound(s);
      return s;
    }

    case "PLAY_CARD": {
      const c = cardById(s, a.id);
      if (!c || s.phase !== "play" || s.activeEvent || !s.hand.includes(c.id) || !canAfford(s, c))
        return prev;
      s.tokens -= c.cost;
      s.clock += c.minutes;
      s.played = [...s.played, c.id];
      const before = { ...s.metrics };
      const charsBefore = s.chars;
      const pendingBefore = s.pending.length;
      const applied = applyOutcome(s, c, { id: c.id, title: c.title });
      addLog(s, "decision", c.title, c.result, toneOf(applied), {
        effects: applied,
        sourceId: c.id,
      });
      const report = beginReport(s, "decision", c.title, c.result, before, charsBefore);
      report.echoesPlanted = s.pending.length - pendingBefore;
      report.evidence = c.evidence ?? [];
      s.roundInChapter += 1;
      s.totalRounds += 1;
      const toastsBefore = s.toasts.length;
      resolvePlan(s, s.roundInChapter);
      if (!checkCrisisTransition(s)) startRound(s);
      report.meanwhile = s.toasts.slice(toastsBefore);
      s.report = report;
      return s;
    }

    case "REDRAW": {
      if (s.phase !== "play" || s.redraws <= 0) return prev;
      s.redraws -= 1;
      s.clock += 15;
      drawHand(s);
      addLog(
        s,
        "decision",
        "Reconsidered options",
        "Spent 15 minutes looking for a better move.",
        "neutral",
      );
      return s;
    }

    case "CHOOSE_EVENT": {
      const e = s.activeEvent ? eventById(s, s.activeEvent) : null;
      const choice = e?.choices?.find((c) => c.id === a.choiceId);
      if (!e || !choice) return prev;
      s.activeEvent = null;
      s.clock += choice.minutes ?? 0;
      const before = { ...s.metrics };
      const charsBefore = s.chars;
      const pendingBefore = s.pending.length;
      const applied = applyOutcome(s, choice, {
        id: `${e.id}:${choice.id}`,
        title: `${e.title} → ${choice.label}`,
      });
      addLog(s, "event", e.title, `${choice.label}. ${choice.result}`, toneOf(applied), {
        effects: applied,
      });
      const report = beginReport(s, "event", choice.label, choice.result, before, charsBefore);
      report.echoesPlanted = s.pending.length - pendingBefore;
      report.evidence = choice.evidence ?? [];
      s.report = report;
      return s;
    }

    case "START_MEETING": {
      if (s.phase !== "play" || s.tokens < 1 || s.activeEvent) return prev;
      s.tokens -= 1;
      s.clock += 30;
      s.meetingsThisChapter = Array.from(new Set([...s.meetingsThisChapter, a.char]));
      s.chars = {
        ...s.chars,
        [a.char]: { ...s.chars[a.char], meetings: s.chars[a.char].meetings + 1 },
      };
      return s;
    }

    case "MEETING_TURN": {
      // Tags come from the AI's reading of the conversation; the *numbers* are decided here.
      const POS: Record<string, Capability> = {
        empathy: "empathy",
        safety: "coaching",
        constructive: "communication",
      };
      const NEG: Record<string, Capability> = {
        warning: "empathy",
        bias: "integrity",
      };
      let relD = 0;
      let stressD = 0;
      const ev = [] as NonNullable<Outcome["evidence"]>;
      const name = characterById(s, a.char)?.name ?? a.char;
      for (const t of a.tags.slice(0, 4)) {
        if (POS[t.category]) {
          relD += 2;
          stressD -= 2;
          ev.push({ cap: POS[t.category], weight: 0.5, note: `1:1 with ${name}: ${t.label}` });
        } else if (NEG[t.category]) {
          relD -= 3;
          stressD += 3;
          ev.push({ cap: NEG[t.category], weight: -0.5, note: `1:1 with ${name}: ${t.label}` });
        }
      }
      relD = Math.max(-6, Math.min(6, relD));
      stressD = Math.max(-6, Math.min(6, stressD));
      const effects = a.approach
        ? Object.fromEntries(
            Object.entries(a.approach.effects).map(([k, v]) => [k, Math.round((v ?? 0) * 0.6)]),
          )
        : undefined;
      applyOutcome(
        s,
        {
          chars: { [a.char]: { relationship: relD, stress: stressD } },
          evidence: ev,
          effects,
          ascent: 25,
        },
        { id: `meeting_${a.char}`, title: `1:1 with ${name}` },
      );
      return s;
    }

    case "END_MEETING": {
      const name = characterById(s, a.char)?.name ?? a.char;
      const c = s.chars[a.char];
      s.chars = {
        ...s.chars,
        [a.char]: {
          ...c,
          lastNote: `1:1 on ${chapterOf(s).day.split(" · ")[0]} — ${c.mood.toLowerCase()} afterwards.`,
        },
      };
      addLog(
        s,
        "meeting",
        `1:1 with ${name}`,
        `${a.turns} exchange${a.turns === 1 ? "" : "s"}. Left ${c.mood.toLowerCase()} (relationship ${c.relationship}).`,
        c.relationship >= 60 ? "good" : "neutral",
      );
      if (a.char === "rehan") s.flags = Array.from(new Set([...s.flags, "reconnected_rehan"]));
      if (a.char === "priya") s.flags = Array.from(new Set([...s.flags, "priya_reviewed"]));
      return s;
    }

    case "RESOLVE_CRISIS": {
      const crisis = crisisById(s, a.crisisId);
      const opt = crisis?.options.find((o) => o.id === a.optionId);
      if (!crisis || !opt || s.crisisChoices[a.crisisId] || s.phase !== "crisis") return prev;
      s.crisisChoices = { ...s.crisisChoices, [a.crisisId]: a.optionId };
      s.totalRounds += 1;
      const extras = W(s).crisisExtras(a.optionId, s) ?? {};
      const applied = applyOutcome(
        s,
        { ...extras, effects: mergeDeltas(opt.effects, extras.effects), ascent: 250 },
        { id: a.optionId, title: `${crisis.title}: ${opt.label.replace(/^Option [A-C]: /, "")}` },
      );
      const out = crisis.outcomes[a.optionId];
      addLog(
        s,
        "crisis",
        crisis.title,
        `${opt.label.replace(/^Option [A-C]: /, "")} — ${out?.summary ?? ""}`,
        toneOf(applied),
        {
          effects: applied,
          sourceId: a.optionId,
        },
      );
      return s;
    }

    case "LEAVE_WAR_ROOM": {
      if (s.phase !== "crisis" || !chapterOf(s).crises.every((id) => s.crisisChoices[id]))
        return prev;
      // The last day ends with a timed sequence that the whole week feeds into.
      if (s.chapter >= W(s).chapters.length - 1 && W(s).climax && !s.climaxCalls) {
        s.phase = "climax";
        s.climaxCalls = [];
        return s;
      }
      completeChapter(s);
      return s;
    }

    case "CLIMAX_CALL": {
      const cx = W(s).climax;
      const calls = s.climaxCalls;
      if (s.phase !== "climax" || !cx || !calls) return prev;
      const beat = cx.beats[calls.length];
      if (!beat) return prev;
      const strong = beat.strong(s);
      const score = (o: (typeof beat.options)[number]) =>
        METRIC_KEYS.reduce((n, k) => n + ((strong ? o.yes : o.no).effects[k] ?? 0), 0);
      let opt = beat.options.find((o) => o.id === a.optionId);
      const froze = !opt;
      if (!opt) {
        // You froze: a team that trusts you makes the good call; one that doesn't, waits.
        const ranked = [...beat.options].sort((x, y) => score(y) - score(x));
        opt = s.metrics.trust >= 60 ? ranked[0] : ranked[1];
      }
      const out = strong ? opt.yes : opt.no;
      const good = score(opt) > 0;
      const applied = applyOutcome(
        s,
        {
          effects: out.effects,
          evidence: froze
            ? [{ cap: "resilience", weight: -1, note: `Froze on a timed call: “${beat.title}”.` }]
            : good
              ? [
                  {
                    cap: "resilience",
                    weight: 1,
                    note: `Made a clear call under time pressure: “${beat.title}”.`,
                  },
                ]
              : [],
        },
        { id: beat.id, title: beat.title },
      );
      const text = froze
        ? `${
            s.metrics.trust >= 60
              ? "You froze. The team made the call for you, the way you'd taught them to."
              : "You froze, and nobody moved until the choice had made itself."
          } ${out.text}`
        : out.text;
      s.climaxCalls = [
        ...calls,
        {
          beatId: beat.id,
          title: beat.title,
          optionId: opt.id,
          label: opt.label,
          froze,
          strong,
          text,
          because: strong ? beat.because.yes : beat.because.no,
          effects: applied,
        },
      ];
      addLog(
        s,
        "crisis",
        beat.title,
        `${froze ? "No call made" : opt.label} — ${out.text}`,
        toneOf(applied),
        {
          effects: applied,
          sourceId: beat.id,
        },
      );
      return s;
    }

    case "CLIMAX_DONE": {
      const cx = W(s).climax;
      if (s.phase !== "climax" || !cx || (s.climaxCalls?.length ?? 0) < cx.beats.length)
        return prev;
      completeChapter(s);
      return s;
    }

    case "SAVE_PEER": {
      if (s.phase !== "journal" || !s.crew || s.peer?.[s.chapter]) return prev;
      const leader = leaderOfDay(s);
      const ratings = a.ratings.filter((r) => r.from !== leader?.name);
      let sum = 0;
      for (const r of ratings) {
        const avg = (r.listen + r.clear) / 2;
        sum += avg;
        const seat = s.crew.players.find((p) => p.name === r.from)?.seat;
        if (seat) applyChar(s, seat, { relationship: Math.round((avg - 3) * 3) });
      }
      if (ratings.length) {
        const d = Math.round((sum / ratings.length - 3) * 2);
        if (d) applyOutcome(s, { effects: { trust: d } }, { id: "peer", title: "Crew feedback" });
        s.deltas = {};
      }
      s.peer = { ...(s.peer ?? {}), [s.chapter]: { leader: leader?.name ?? "", ratings } };
      addLog(
        s,
        "milestone",
        "Crew feedback given",
        `${ratings.length} crew member(s) rated ${leader?.name ?? "the leader"}.`,
        "neutral",
      );
      return s;
    }

    case "CONTINUE_FROM_CAMP": {
      if (s.phase !== "camp_reached") return prev;
      // Every day closes with reflection before the story moves on.
      s.phase = "journal";
      return s;
    }

    case "SAVE_JOURNAL": {
      if (s.phase !== "journal") return prev;
      const ratings = a.ratings ?? {};
      const entry = {
        chapter: s.chapter,
        skipped: a.skipped,
        mood: a.mood,
        ratings,
        change: a.change?.trim() || undefined,
        answers: a.answers?.map((x) => ({ q: x.q, a: x.a.trim() })).filter((x) => x.a),
        commitment: a.commitment?.trim() || undefined,
        coachReply: a.skipped ? "" : journalReply(s, ratings),
      };
      s.journal = [...(s.journal ?? []).filter((j) => j.chapter !== s.chapter), entry];
      if (!a.skipped)
        addLog(
          s,
          "milestone",
          "Reflection written",
          entry.commitment ?? "Journal entry saved.",
          "good",
        );
      return s;
    }

    case "JOURNAL_DONE": {
      if (s.phase !== "journal") return prev;
      if (s.outcome) {
        s.phase = "debrief";
        return s;
      }
      s.chapter += 1;
      s.phase = "chapter_intro";
      overnightMoves(s);
      return s;
    }
  }
  return prev;
}

/** In crew mode the leader's chair rotates: one player leads each day. */
export function leaderOfDay(s: Pick<GameState, "crew" | "chapter">, chapter = s.chapter) {
  const p = s.crew?.players;
  return p?.length ? p[chapter % p.length] : undefined;
}

/**
 * Between days the crew act on how they've been led: trusted people take initiative,
 * ignored people pull back or refuse, tired people clash, and yesterday's slip is still there.
 */
function overnightMoves(s: GameState) {
  const w = W(s);
  const notes: OvernightNote[] = [];
  const sidelined: { id: CharId; why: string }[] = [];
  const add = (n: Omit<OvernightNote, "id" | "effects">, effects: Partial<Metrics> = {}) => {
    const applied = applyOutcome(s, { effects }, { id: "overnight", title: n.title });
    notes.push({ ...n, id: nextId(s, "on"), effects: applied });
    addLog(s, "consequence", n.title, n.text, n.tone, { effects: applied });
  };
  const name = (id: CharId) => ownerName(s, id);
  const ids = charIds(s);

  const slip = s.plans?.[s.chapter - 1]?.results.find((r) => r.result === "slip");
  if (slip)
    add(
      {
        kind: "carry",
        title: `Still open: ${slip.label}`,
        text: "Yesterday's slip didn't fix itself overnight. The team starts today working around it.",
        tone: "bad",
      },
      { delivery: -2 },
    );

  const top = [...ids].sort((x, y) => s.chars[y].relationship - s.chars[x].relationship)[0];
  if (top && s.chars[top].relationship >= 72 && s.chars[top].stress < 65) {
    const m = w.crewMoves?.[top]?.initiative ?? {
      text: `${name(top)} dealt with a problem before it reached you, and told you afterwards.`,
      effects: { delivery: 2 },
    };
    add(
      {
        kind: "initiative",
        who: top,
        title: `${name(top)} took the initiative`,
        text: m.text,
        tone: "good",
      },
      m.effects,
    );
    applyChar(s, top, { confidence: 3 });
  }

  const low = [...ids].sort((x, y) => s.chars[x].relationship - s.chars[y].relationship)[0];
  if (low && low !== top && s.chars[low].relationship < 38) {
    const c = s.chars[low];
    const m = w.crewMoves?.[low]?.withdraw ?? {
      text: `${name(low)} does what is asked and has stopped offering anything more.`,
      effects: { trust: -2 },
    };
    if (c.relationship < 28 || c.stress >= 88) {
      sidelined.push({ id: low, why: "Won't take a job from you today" });
      add(
        {
          kind: "refuse",
          who: low,
          title: `${name(low)} has stepped back`,
          text: `${m.text} Today ${name(low)} won't take a job from you. A conversation might change that; an order won't.`,
          tone: "bad",
        },
        m.effects,
      );
    } else
      add(
        {
          kind: "withdraw",
          who: low,
          title: `${name(low)} is pulling away`,
          text: m.text,
          tone: "warn",
        },
        m.effects,
      );
  }

  const hot = ids
    .filter((id) => s.chars[id].stress >= 68)
    .sort((x, y) => s.chars[y].stress - s.chars[x].stress)
    .slice(0, 2);
  if (hot.length === 2) {
    add(
      {
        kind: "friction",
        who: hot[0],
        title: `${name(hot[0])} and ${name(hot[1])} clashed`,
        text: "Two exhausted people, one small disagreement, and it got loud. Everyone else heard all of it.",
        tone: "warn",
      },
      { trust: -2 },
    );
    for (const id of hot) applyChar(s, id, { stress: 3 });
  }

  s.deltas = {};
  s.overnight = { ...(s.overnight ?? {}), [s.chapter]: notes };
  s.sidelined = { ...(s.sidelined ?? {}), [s.chapter]: sidelined };
}

function beginReport(
  s: GameState,
  kind: "decision" | "event",
  title: string,
  result: string,
  before: Metrics,
  charsBefore: GameState["chars"],
): NonNullable<GameState["report"]> {
  const people = charIds(s)
    .map((id) => ({
      id,
      relationship:
        s.chars[id].relationship - (charsBefore[id]?.relationship ?? s.chars[id].relationship),
      stress: s.chars[id].stress - (charsBefore[id]?.stress ?? s.chars[id].stress),
    }))
    .filter((p) => p.relationship !== 0 || p.stress !== 0);
  return {
    id: nextId(s, "r"),
    kind,
    title,
    result,
    before,
    after: { ...s.metrics },
    people,
    echoesPlanted: 0,
    evidence: [],
    meanwhile: [],
  };
}

/**
 * The coach's reply to a journal entry: one reflective question built from the gap
 * between how the player rated themselves and what the evidence showed. Never a grade.
 */
export function journalReply(s: GameState, ratings: Partial<Record<Capability, number>>): string {
  const ch = chapterOf(s);
  const trim = (t: string) => t.replace(/\.$/, "");
  for (const cap of ch.focus) {
    const r = ratings[cap];
    if (!r) continue;
    const e = capabilityEvidence(s, cap, ch.index);
    const label = CAPABILITIES[cap].label.toLowerCase();
    const neg = e.items.find((i) => i.weight < 0);
    const pos = e.items.find((i) => i.weight > 0);
    if (r >= 4 && e.net < 0 && neg)
      return `You rated your ${label} ${r}/5, but I noticed this: “${trim(neg.note)}.” What made that feel right in the moment?`;
    if (r <= 2 && e.net > 0 && pos)
      return `You were harder on your ${label} than the evidence: “${trim(pos.note)}.” What would it take to trust that instinct more?`;
  }
  const cap = ch.focus[0];
  const e = capabilityEvidence(s, cap, ch.index);
  // Self-ratings are optional; only claim a match when there was one to compare.
  const rated = Object.keys(ratings).length > 0;
  return e.count
    ? rated
      ? `Your sense of your ${CAPABILITIES[cap].label.toLowerCase()} matches what I saw today. Where at work will you test it this week?`
      : `Today gave your ${CAPABILITIES[cap].label.toLowerCase()} a real test. Where at work will you meet the same kind of moment this week?`
    : `Today didn't test your ${CAPABILITIES[cap].label.toLowerCase()} much. What situation at work would?`;
}

/** Net evidence and count for one capability, optionally within one day. */
export function capabilityEvidence(s: GameState, cap: Capability, chapter?: number) {
  const ev = s.evidence.filter(
    (e) => e.cap === cap && (chapter === undefined || e.chapter === chapter),
  );
  return { count: ev.length, net: ev.reduce((a, e) => a + e.weight, 0), items: ev };
}

export const SUCCESS_HEALTH = 68;
export const SUCCESS_FLOOR = 40;
export const PARTIAL_HEALTH = 50;

/** Where the mission is heading if it ended now — the same rule the final verdict uses. */
export function outlook(s: GameState) {
  const h = expeditionHealth(s);
  const keys: MetricKey[] = ["trust", "momentum", "delivery", "self"];
  const weakest = keys.reduce((a, k) => (s.metrics[k] < s.metrics[a] ? k : a), keys[0]);
  const lo = s.metrics[weakest];
  const outcome: "summit" | "partial" | "retreat" =
    h >= SUCCESS_HEALTH && lo >= SUCCESS_FLOOR
      ? "summit"
      : h >= PARTIAL_HEALTH
        ? "partial"
        : "retreat";
  return { outcome, health: h, weakest, weakestValue: lo };
}

function toneOf(d: Partial<Metrics>): Tone {
  const sum = METRIC_KEYS.reduce((a, k) => a + (d[k] ?? 0), 0);
  return sum > 1 ? "good" : sum < -1 ? "bad" : "neutral";
}

function completeChapter(s: GameState) {
  const ch = chapterOf(s);
  // Objectives pay out at camp.
  for (const o of ch.objectives) {
    const [n, total] = o.progress(s);
    if (n >= total && !s.objectivesMet.includes(o.id)) {
      s.objectivesMet = [...s.objectivesMet, o.id];
      const applied = applyOutcome(
        s,
        { effects: W(s).objectiveRewards[o.id] },
        { id: o.id, title: o.label },
      );
      addLog(s, "milestone", `Objective met: ${o.label}`, o.reward, "good", { effects: applied });
    }
  }
  // Any echoes still pending from this chapter land before camp.
  s.pending = s.pending.map((p) => ({ ...p, dueRound: Math.min(p.dueRound, s.totalRounds + 2) }));

  s.camp = Math.min(5, s.camp + 1);
  s.altitude = CAMP_ALTITUDE[s.camp];
  s.phase = "camp_reached";
  addLog(
    s,
    "milestone",
    `Reached ${ch.camp}`,
    `Altitude ${s.altitude.toLocaleString()} m.`,
    "good",
  );
  addInbox(
    s,
    "coach",
    `Camp reached: ${ch.camp}`,
    `${coachCampNote(s)}\n\nPractice for the next leg: ${W(s).chapters[s.chapter + 1]?.practice ?? "Bring it home."}`,
    "good",
  );

  const health = expeditionHealth(s);
  const lowest = Math.min(...METRIC_KEYS.map((k) => s.metrics[k]));
  if (s.chapter >= W(s).chapters.length - 1) {
    // Resolve every outstanding echo before the verdict.
    s.totalRounds += 99;
    resolveDue(s);
    const h = expeditionHealth(s);
    const lo = Math.min(...METRIC_KEYS.map((k) => s.metrics[k]));
    s.outcome =
      h >= SUCCESS_HEALTH && lo >= SUCCESS_FLOOR
        ? "summit"
        : h >= PARTIAL_HEALTH
          ? "partial"
          : "retreat";
    if (s.outcome !== "summit") {
      s.camp = 4;
      s.altitude = CAMP_ALTITUDE[4] + (s.outcome === "partial" ? 450 : 0);
    }
  } else if (health < 32 || lowest <= 10) {
    s.outcome = "retreat";
    addLog(
      s,
      "milestone",
      "The expedition turns back",
      "The team can't safely climb higher this week.",
      "bad",
    );
  }
}

function coachCampNote(s: GameState) {
  const f = fingerprint(s);
  const best = f[0];
  const worst = f[f.length - 1];
  return `So far your clearest strength is ${best.label.toLowerCase()} (${(best.evidence.find((e) => e.weight > 0)?.note ?? "consistent pattern").replace(/\.$/, "")}). Watch ${worst.label.toLowerCase()}${
    worst.evidence.find((e) => e.weight < 0)
      ? `: ${worst.evidence
          .find((e) => e.weight < 0)!
          .note.toLowerCase()
          .replace(/\.$/, "")}.`
      : "."
  }`;
}

// ─────────────────────────────────────────────────────────────── assessment

export type FingerprintRow = {
  cap: Capability;
  label: string;
  family: string;
  score: number;
  level: "Strong" | "Solid" | "Developing" | "Emerging" | "Not observed";
  evidence: { note: string; weight: number; source: string; chapter: number }[];
};

export function fingerprint(s: GameState): FingerprintRow[] {
  // The eight core skills always show; any other skill only once something observed it.
  const extra = (Object.keys(CAPABILITIES) as Capability[]).filter(
    (cap) => !CORE_CAPABILITIES.includes(cap) && s.evidence.some((e) => e.cap === cap),
  );
  const rows = [...CORE_CAPABILITIES, ...extra].map((cap) => {
    const ev = s.evidence.filter((e) => e.cap === cap);
    const sum = ev.reduce((a, e) => a + e.weight, 0);
    const score = ev.length ? clamp(55 + sum * 7, 5, 98) : 50;
    const level: FingerprintRow["level"] = !ev.length
      ? "Not observed"
      : score >= 80
        ? "Strong"
        : score >= 62
          ? "Solid"
          : score >= 45
            ? "Developing"
            : "Emerging";
    return {
      cap,
      label: CAPABILITIES[cap].label,
      family: CAPABILITIES[cap].family,
      score,
      level,
      evidence: ev
        .map((e) => ({ note: e.note, weight: e.weight, source: e.source, chapter: e.chapter }))
        .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight)),
    };
  });
  return rows.sort((a, b) => b.score - a.score);
}

export type Recognition = { id: string; title: string; detail: string };

export function recognitions(s: GameState): Recognition[] {
  const f = Object.fromEntries(fingerprint(s).map((r) => [r.cap, r]));
  const out: Recognition[] = [];
  if (f.empathy.score >= 75)
    out.push({
      id: "listener",
      title: "The Listener",
      detail: "People told you the real story because you made it safe to.",
    });
  if (f.coaching.score >= 72)
    out.push({
      id: "coach",
      title: "Coach, Not Hero",
      detail: "You helped others solve it instead of solving it for them.",
    });
  if (f.integrity.score >= 75)
    out.push({
      id: "truth",
      title: "Truth Under Pressure",
      detail: "You told the truth when a smaller truth was easier.",
    });
  if (f.delegation.score >= 72)
    out.push({
      id: "delegator",
      title: "Force Multiplier",
      detail: "Your team's capability grew because you handed over real ownership.",
    });
  if (f.resilience.score >= 72)
    out.push({
      id: "steady",
      title: "Steady Hands",
      detail: "You managed your own energy so your judgement survived.",
    });
  if (f.risk.score >= 72)
    out.push({
      id: "scout",
      title: "Early Warning",
      detail: "You looked for trouble before it found you.",
    });
  if (charIds(s).every((id) => s.chars[id].relationship >= 60))
    out.push({
      id: "roped",
      title: "No One Left Behind",
      detail: "Every relationship on the team finished strong.",
    });
  if (s.outcome === "summit")
    out.push({
      id: "summit",
      title: "Manthan",
      detail: "You reached the summit with the team intact.",
    });
  return out;
}

export function keyMoments(s: GameState) {
  const scored = s.log
    .filter(
      (l) =>
        l.kind === "decision" ||
        l.kind === "crisis" ||
        l.kind === "event" ||
        l.kind === "consequence",
    )
    .map((l) => ({
      l,
      impact:
        METRIC_KEYS.reduce((a, k) => a + Math.abs(l.effects?.[k] ?? 0), 0) +
        (l.kind === "crisis" ? 1 : 0),
    }))
    .sort((a, b) => b.impact - a.impact);
  return scored
    .slice(0, 6)
    .map((x) => x.l)
    .sort((a, b) => a.round - b.round);
}

export function consequenceChains(s: GameState) {
  return s.log
    .filter((l) => l.kind === "consequence" && l.causedBy)
    .map((l) => ({
      cause: l.causedBy!,
      effect: l.title,
      detail: l.detail,
      tone: l.tone,
      effects: l.effects,
    }))
    .reverse();
}

export function coachDebrief(s: GameState) {
  const f = fingerprint(s).filter((r) => r.level !== "Not observed");
  const top = f.slice(0, 2);
  const low = [...f].reverse().slice(0, 2);
  const chains = consequenceChains(s).filter((c) => c.tone === "bad");
  const lines: string[] = [];
  if (top[0])
    lines.push(
      `Your clearest pattern was ${top[0].label.toLowerCase()}. For example: “${top[0].evidence.find((e) => e.weight > 0)?.note ?? top[0].evidence[0]?.note}”`,
    );
  if (low[0] && low[0].score < 55)
    lines.push(
      `The behaviour that created most friction was around ${low[0].label.toLowerCase()}: “${low[0].evidence.find((e) => e.weight < 0)?.note ?? "few observations"}”.`,
    );
  if (chains.length)
    lines.push(
      `${chains.length} earlier decision${chains.length > 1 ? "s" : ""} came back later — e.g. “${chains[0].cause}” led to “${chains[0].effect}”.`,
    );
  else
    lines.push("None of your decisions came back to bite you later. That's rarer than it sounds.");
  const practice =
    low[0] && low[0].score < 60
      ? `Practise next: ${low[0].label}. Try one deliberate ${low[0].label.toLowerCase()} move in your next real 1:1 this week.`
      : `Practise next: stretch ${top[0]?.label.toLowerCase() ?? "your strengths"} into a harder setting — the next mission world.`;
  return { lines, practice, top, low };
}

export function fmtClock(min: number) {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function fmtDuration(ms: number) {
  const t = Math.floor(ms / 1000);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export { fmtCost };
