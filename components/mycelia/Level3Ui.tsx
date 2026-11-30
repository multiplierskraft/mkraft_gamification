import { T } from "@/engine/grove/tuning";
import { Check, Handshake, Search } from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

import { CAST } from "./cast";
import {
  Bar,
  ChoiceCard,
  EffectTag,
  KeyTag,
  LevelTitle,
  Objective as ObjectiveCard,
  Roster as TeamRoster,
  SideCard,
  Speaker,
  type RosterRow,
} from "./hud";
import { castRules, type CastId } from "./level1";
import {
  ACCORDS,
  ASKS,
  SIDES,
  accordOpen,
  accordsFor,
  asksFor,
  canAccord,
  type Ask,
  type Knot,
  type Side,
} from "./level3";
import { C } from "./palette";
import type { Mood } from "./Portraits";
import type { Run } from "./run";
import { Eyebrow, panel } from "./ui";

const GREEN = "#7fd1a3";
const CALM = "#a9c7c2";

const isSide = (id: CastId): id is Side => id === "chanterelle" || id === "bracket";

/** The last thing this side said was its hurt line: you just pushed it away. */
const isHurt = (s: Knot, side: Side) => s.say[side] === SIDES[side].hurt;

type Feeling = { word: string; color: string; bar: string; mood: Mood; value: number };

/** How one of the two sides feels: hurt, opening up, or still holding its position. */
function sideFeeling(s: Knot, side: Side): Feeling {
  const value = s.trust[side];
  if (isHurt(s, side)) return { word: "Hurt", color: C.coral, bar: C.coral, mood: "sad", value };
  if (s.revealed[side] >= 2)
    return { word: "Understood", color: GREEN, bar: GREEN, mood: "happy", value };
  if (s.revealed[side] === 1)
    return { word: "Opening up", color: C.amber, bar: GREEN, mood: "calm", value };
  if (s.warmed[side])
    return { word: "Listening", color: C.amber, bar: C.amber, mood: "calm", value };
  // Still dug in behind its demand.
  return {
    word: side === "chanterelle" ? "Frustrated" : "Defensive",
    color: C.coral,
    bar: C.coral,
    mood: "sad",
    value,
  };
}

/** How a bystander feels, from how much it trusted you coming into this level. */
function bystanderFeeling(t: number): Feeling {
  if (t >= 0.7) return { word: "Supportive", color: GREEN, bar: GREEN, mood: "happy", value: t };
  if (t >= 0.45) return { word: "Calm", color: CALM, bar: GREEN, mood: "calm", value: t };
  if (t >= 0.25) return { word: "Neutral", color: CALM, bar: C.amber, mood: "calm", value: t };
  return { word: "Wary", color: C.coral, bar: C.coral, mood: "sad", value: t };
}

const feelingOf = (s: Knot, run: Run, id: CastId) =>
  isSide(id) ? sideFeeling(s, id) : bystanderFeeling(run.trust[id]);

/** How far the rot has spread toward the pool. */
function RotMeter({ rot }: { rot: number }) {
  return (
    <div>
      <div className="flex justify-between text-[0.8rem] text-white/75">
        <span>Rot spreading to the pool</span>
        <span className="tabular-nums">{Math.round(rot)}%</span>
      </div>
      <div className="mt-1">
        <Bar value={rot / 100} color={rot > 70 ? C.coral : rot > 40 ? C.amber : GREEN} />
      </div>
    </div>
  );
}

/** Top left: the level, the rot and the points. In a conversation it shrinks to a strip. */
export function TitleCard({ s }: { s: Knot }) {
  if (s.talking)
    return (
      <div className="space-y-2">
        <LevelTitle n={3} name="Knot & Rot" skill="Conflict Resolution" talking />
        <div
          className={cn(panel, "pointer-events-auto w-72 px-4 py-2.5")}
          style={{ color: C.ivory }}
        >
          <RotMeter rot={s.rot} />
        </div>
      </div>
    );
  return (
    <LevelTitle
      n={3}
      name="Knot & Rot"
      skill="Conflict Resolution"
      about="Find what both sides really need, before the rot reaches the pool."
    >
      <RotMeter rot={s.rot} />
      <div className="mt-2 flex items-center justify-between text-[0.82rem]">
        <span className="text-white/75">
          {s.relaxed ? "Relaxed: the rot spreads slowly" : "The rot never stops"}
        </span>
        <span className="font-semibold tabular-nums" style={{ color: C.amber }}>
          {s.points} pts
        </span>
      </div>
    </LevelTitle>
  );
}

/** Left: all five, how each feels; the one you're talking to is highlighted. */
export function Roster({ s, run }: { s: Knot; run: Run }) {
  const rows: RosterRow[] = CAST.map((c) => {
    const f = feelingOf(s, run, c.id);
    return {
      id: c.id,
      word: f.word,
      color: f.color,
      value: f.value,
      barColor: f.bar,
      mood: f.mood,
      lit: 0.3 + f.value * 0.7,
      active: s.talking === c.id,
    };
  });
  return <TeamRoster rows={rows} />;
}

/** Right: the objective as a checklist, and the needs you've uncovered. */
export function Objective({ s, onPropose }: { s: Knot; onPropose: () => void }) {
  const spring = ACCORDS.find((a) => a.id === "spring")!;
  const found = s.revealed.chanterelle + s.revealed.bracket;
  return (
    <div className="space-y-3">
      <ObjectiveCard
        text="Help Chanterelle and Bracket resolve their conflict and clear the knot."
        steps={[
          ["Listen to Chanterelle's side", s.revealed.chanterelle > 0],
          ["Listen to Bracket's side", s.revealed.bracket > 0],
          ["Identify what each needs", accordOpen(s, spring)],
          ["Find a solution together", s.accord === "spring"],
          ["Clear the rot", s.accord === "spring"],
        ]}
      />
      <SideCard
        title="What You've Uncovered"
        icon={<Search className="h-5 w-5" style={{ color: GREEN }} />}
        right={`${found} / 4`}
        className="hidden max-h-[calc(100vh-24rem)] overflow-y-auto sm:block"
      >
        <div className="space-y-3">
          {(Object.keys(SIDES) as Side[]).map((side) => (
            <div key={side}>
              <div className="text-[0.85rem] font-semibold">
                {castRules(side).name}{" "}
                <span className="font-normal text-white/50">· {SIDES[side].roots}</span>
              </div>
              <div className="text-[0.78rem] text-white/55">Demands: {SIDES[side].position}</div>
              <ul className="mt-1.5 space-y-1.5">
                {SIDES[side].needs.map((n, i) => (
                  <NeedRow key={i} done={i < s.revealed[side]}>
                    {i < s.revealed[side] ? n : "A need not shared yet"}
                  </NeedRow>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {canAccord(s) && !s.talking && (
          <button
            type="button"
            onClick={onPropose}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-[#0B2B2B] transition-transform hover:-translate-y-0.5"
            style={{ background: C.amber }}
          >
            <Handshake className="h-4 w-4" /> Propose an accord
          </button>
        )}
      </SideCard>
    </div>
  );
}

/** A need as a checklist line: ticked once that side has shared it. */
function NeedRow({ done, children }: { done: boolean; children: string }) {
  return (
    <li className="flex items-start gap-2 text-[0.8rem] leading-snug">
      <span
        className={cn(
          "mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border",
          done ? "border-[#F2B84B] bg-[#F2B84B] text-[#0B2B2B]" : "border-white/35",
        )}
      >
        {done && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
      </span>
      <span className={done ? "text-white/85" : "text-white/35"}>{children}</span>
    </li>
  );
}

/** Plain words on what each ask does, shown under it. */
const ASK_LINE: Record<Ask, string> = {
  need: "Look past the demand to the reason behind it.",
  unfair: "Challenge the demand head on.",
  split: "Offer a quick compromise.",
  yourselves: "Leave them to settle it.",
};

/**
 * Bottom, in a conversation: what this side says and what you can ask. Keys 1–4 ask,
 * Escape steps away.
 */
export function TalkPanel({
  s,
  onAsk,
  onLeave,
}: {
  s: Knot;
  onAsk: (a: Ask) => void;
  onLeave: () => void;
}) {
  const side = s.talking;
  // What you last said to this leader, shown above their answer so the exchange reads as one.
  const [asked, setAsked] = useState<{ side: Side; ask: Ask } | null>(null);
  const ask = (a: Ask) => {
    if (side) setAsked({ side, ask: a });
    onAsk(a);
  };
  useEffect(() => {
    if (!side) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onLeave();
      const a = asksFor(s.seed, side)[Number(e.key) - 1];
      if (a) ask(a.id);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side, onAsk, onLeave]);
  if (!side) return null;
  const name = castRules(side).name;
  const f = sideFeeling(s, side);

  // Relaxed mode names what an ask will do, where the rules make it plain.
  const tag = (ask: Ask, n: number) => {
    if (!s.relaxed) return <KeyTag n={n} />;
    if (ask !== "need") return <EffectTag good={false}>− Trust ({name})</EffectTag>;
    if (s.revealed[side] >= 2) return <KeyTag n={n} />;
    if (s.trust[side] < T.guardedBelow && !s.warmed[side]) return <EffectTag good>+ Trust ({name})</EffectTag>;
    return <EffectTag good>+ Understanding</EffectTag>;
  };

  const other: Side = side === "chanterelle" ? "bracket" : "chanterelle";
  const heard = s.revealed[side];
  const next =
    heard >= 2
      ? s.revealed[other] >= 2
        ? "You know what both sides need. Step away and propose an accord on the right."
        : `You've heard everything ${name} needs. Step away and talk to ${castRules(other).name} next.`
      : s.trust[side] < T.guardedBelow && !s.warmed[side] && heard === 0
        ? `${name} is guarded. Ask what they need: they may need asking twice before they open up.`
        : `${name} has shared ${heard} of 2 needs. Keep asking what they need, and why.`;
  const said = asked?.side === side ? ASKS.find((a) => a.id === asked.ask) : null;

  return (
    <div className="pointer-events-auto w-full max-w-4xl space-y-3">
      {said && (
        <div className="ml-auto w-fit max-w-xl rounded-2xl rounded-br-sm border border-[#F2B84B]/40 bg-[rgba(40,30,8,0.85)] px-4 py-2 text-[0.9rem] backdrop-blur-md">
          <span className="mr-1.5 text-[0.72rem] font-semibold uppercase tracking-wide text-[#F2B84B]">
            You asked
          </span>
          “{said.label}”
        </div>
      )}
      <Speaker who={side} text={`“${s.say[side] ?? SIDES[side].position}”`} mood={f.mood}>
        <div className="mt-1 flex items-center justify-between gap-3 text-[0.8rem] text-white/55">
          <span>
            {SIDES[side].roots} · <span style={{ color: f.color }}>{f.word}</span>
          </span>
          <button type="button" onClick={onLeave} className="hover:text-white">
            Step away{" "}
            <kbd className="ml-1 rounded border border-white/25 px-1 text-[0.7rem]">Esc</kbd>
          </button>
        </div>
      </Speaker>
      <p className="rounded-xl border border-white/10 bg-black/50 px-3.5 py-2 text-[0.85rem] text-white/85 backdrop-blur-md">
        <b style={{ color: C.amber }}>Next:</b> {next}
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {asksFor(s.seed, side).map((a, i) => (
          <ChoiceCard
            key={a.id}
            title={`“${a.label}”`}
            line={ASK_LINE[a.id]}
            onClick={() => ask(a.id)}
            tag={tag(a.id, i + 1)}
            tone={s.relaxed && a.id !== "need" ? "bad" : "neutral"}
          />
        ))}
      </div>
    </div>
  );
}

/** Over everything: pick the deal to put to both sides. Keys 1–3 pick, Escape closes. */
export function AccordPanel({
  s,
  onPick,
  onClose,
}: {
  s: Knot;
  onPick: (id: (typeof ACCORDS)[number]["id"]) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      const a = accordsFor(s.seed)[Number(e.key) - 1];
      if (a && accordOpen(s, a)) onPick(a.id);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [s, onPick, onClose]);
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 grid place-items-center overflow-y-auto bg-black/55 p-4 backdrop-blur-[2px]">
      <div
        className={cn(panel, "animate-rise-in w-full max-w-3xl p-6")}
        style={{ color: C.ivory, background: "rgba(8,28,26,0.94)" }}
        role="dialog"
      >
        <Eyebrow>Propose an accord</Eyebrow>
        <p className="mt-2 text-[0.9rem] text-white/75">
          Pick the deal you put to both sides. A deal only becomes an accord if it meets what each
          side needs.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {accordsFor(s.seed).map((a, i) => {
            const open = accordOpen(s, a);
            const meets = !!a.needs;
            return (
              <ChoiceCard
                key={a.id}
                title={a.label}
                line={open ? undefined : "You need to learn more first."}
                disabled={!open}
                onClick={() => onPick(a.id)}
                tone={s.relaxed && !meets ? "bad" : "neutral"}
                tag={
                  s.relaxed ? (
                    <EffectTag good={meets}>
                      {meets ? "Meets both needs" : "Leaves a need unmet"}
                    </EffectTag>
                  ) : (
                    <KeyTag n={i + 1} />
                  )
                }
              />
            );
          })}
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-white/60 hover:text-white"
          >
            Not yet — keep talking
          </button>
        </div>
      </div>
    </div>
  );
}
