import { T } from "@/engine/grove/tuning";
import { Check, Handshake, Search } from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

import { CAST } from "./cast";
import {
  Bar,
  ChoiceCard,
  Dialogue,
  EffectTag,
  KeyTag,
  LevelTitle,
  Objective as ObjectiveCard,
  Roster as TeamRoster,
  SideCard,
  type RosterRow,
} from "./hud";
import { castRules, type CastId } from "./level1";
import {
  ACCORDS,
  SIDES,
  accordOpen,
  accordsFor,
  askingOf,
  canAccord,
  checkFor,
  CHECK,
  isGuarded,
  type Ask,
  type CheckId,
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
  if (isHurt(s, side) || s.closed?.[side]) return { word: "Closed off", color: C.coral, bar: C.coral, mood: "sad", value };
  if (s.setB?.[side]) return { word: "Bristling", color: C.coral, bar: C.amber, mood: "sad", value };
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

/** Right: the conflict in one look, the steps to settle it, and the needs you've uncovered. */
export function Objective({ s, onPropose }: { s: Knot; onPropose: () => void }) {
  const found = s.revealed.chanterelle + s.revealed.bracket;
  const both = s.revealed.chanterelle >= 2 && s.revealed.bracket >= 2;
  return (
    <div className="space-y-3">
      <ObjectiveCard
        text="Chanterelle and Bracket both want the whole pool. Understand both sides, then settle it with an accord that works for both."
        steps={[
          [`Hear Chanterelle's side (${s.revealed.chanterelle}/2 needs, the 2nd optional)`, s.revealed.chanterelle >= 1],
          [`Hear Bracket's side (${s.revealed.bracket}/2 needs)`, s.revealed.bracket >= 2],
          ["Say what's underneath the two demands", !!s.understood],
          ["Propose an accord that meets both sides' needs", s.accord === "spring"],
        ]}
      />
      <SideCard
        title="The conflict"
        icon={<Search className="h-5 w-5" style={{ color: GREEN }} />}
        right={`${found} / 4 needs`}
        className="hidden max-h-[calc(100vh-26rem)] overflow-y-auto sm:block"
      >
        <div className="space-y-3">
          {(Object.keys(SIDES) as Side[]).map((side, i) => (
            <div key={side}>
              {i === 1 && (
                <div className="mb-2 text-center text-[0.7rem] font-semibold uppercase tracking-[0.3em] text-white/40">
                  versus
                </div>
              )}
              <div className="text-[0.85rem] font-semibold">
                {castRules(side).name}{" "}
                <span className="font-normal text-white/50">· {SIDES[side].roots}</span>
              </div>
              <div className="text-[0.78rem] text-white/60">
                <span className="text-white/45">Demands:</span> {SIDES[side].position}
              </div>
              <ul className="mt-1.5 space-y-1.5">
                {SIDES[side].needs.map((n, k) => (
                  <NeedRow key={k} done={k < s.revealed[side]}>
                    {k < s.revealed[side]
                      ? n
                      : s.closed?.[side]
                        ? "Never shared: it closed off after you pushed it."
                        : k === 0
                          ? "Why? Ask what it needs."
                          : side === "chanterelle"
                            ? "Optional: there's more under it. Ask again."
                            : "There's more. Ask again."}
                  </NeedRow>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {both && (
          <p className="mt-3 text-[0.78rem] leading-snug" style={{ color: "#9be3b8" }}>
            You've heard both sides fully. Look for the deal that meets a need on each side.
          </p>
        )}
      </SideCard>
      {canAccord(s) && !s.talking && <ProposeButton onClick={onPropose} className="hidden sm:flex" />}
    </div>
  );
}

/** Always in reach once both sides have shared something: open the accord. */
export function ProposeButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "pointer-events-auto w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold text-[#0B2B2B] shadow-[0_0_24px_rgba(242,184,75,0.35)] transition-transform hover:-translate-y-0.5",
        className ?? "flex",
      )}
      style={{ background: C.amber }}
    >
      <Handshake className="h-4 w-4" /> Propose an accord
    </button>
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

/** A short, situation-specific tip on how to talk this through: shown only when it adds something. */
function tipFor(s: Knot, side: Side): string | null {
  const name = castRules(side).name;
  if (s.closed?.[side]) return `${name} won't open up to you again.`;
  if (isGuarded(s, side))
    return `${name} doesn't trust you yet. Ask what would help it trust you: one wrong step and it closes off.`;
  if (s.setB?.[side]) return `That didn't land. ${name} gives you one more chance: a wrong answer now closes it off for good.`;
  if (s.revealed[side] === 0 && s.warmed[side]) return `${name} is listening now. Ask about what it needs.`;
  if (s.revealed[side] === 1)
    return side === "chanterelle"
      ? "That's one reason. There may be more under it (optional), or go to Bracket."
      : "That's one reason. There's more under this demand: ask again.";
  return null;
}

/**
 * Bottom, in a conversation: what this side says and what you can ask. Keys 1–4 ask,
 * Escape steps away. Once it has told you everything, the only thing left is to close.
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
  const [asked, setAsked] = useState<{ side: Side; text: string } | null>(null);
  // Everything heard, or shut to you for good: the only thing left is to step away.
  const heardAll = !!side && (s.revealed[side] >= 2 || !!s.closed?.[side]);
  const shut = !!side && !!s.closed?.[side];
  const asking = side ? askingOf(s, side) : null;
  const ask = (a: Ask) => {
    const text = asking?.options.find((o) => o.id === a)?.text;
    if (side && text) setAsked({ side, text });
    onAsk(a);
  };
  useEffect(() => {
    if (!side) return;
    const key = (e: KeyboardEvent) => {
      if (heardAll) {
        if (e.key === "1") onLeave();
        return;
      }
      const a = asking?.options[Number(e.key) - 1];
      if (a) ask(a.id);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side, heardAll, onAsk, onLeave, asking?.stage, asking?.set]);
  if (!side) return null;
  const name = castRules(side).name;
  const f = sideFeeling(s, side);
  const other: Side = side === "chanterelle" ? "bracket" : "chanterelle";
  const otherName = castRules(other).name;

  // Relaxed mode names what an ask will do, where the rules make it plain.
  const tag = (ask: Ask) => {
    if (!s.relaxed) return undefined;
    const last = asking?.stage === "trust" || asking?.set === "b";
    if (ask !== "need")
      return <EffectTag good={false}>{last ? `Rot jumps · ${name} closes off` : "Rot jumps · one more chance"}</EffectTag>;
    if (asking?.stage === "trust") return <EffectTag good>+ Trust ({name})</EffectTag>;
    return <EffectTag good>+ Understanding</EffectTag>;
  };

  const said = asked?.side === side ? asked.text : null;
  const tip = heardAll ? null : tipFor(s, side);
  const line = shut ? SIDES[side].hurt : heardAll ? SIDES[side].heard : (s.say[side] ?? SIDES[side].position);

  return (
    <Dialogue
      who={side}
      text={`“${line}”`}
      mood={f.mood}
      // Once you've said something you can step away; not before.
      onClose={s.spoke || heardAll ? onLeave : undefined}
      label={
        shut
          ? `${name} has closed off`
          : heardAll
            ? `You know what ${name} needs`
            : asking?.stage === "trust"
              ? `${name} is guarded. Build some trust first`
              : (asking?.goal ?? `Your question to ${name}`)
      }
      aside={
        <div className="mt-1.5 space-y-1 text-[0.8rem] text-white/60">
          <div>
            {SIDES[side].roots} · <span style={{ color: f.color }}>{f.word}</span> · needs heard{" "}
            {s.revealed[side]}/2
          </div>
          {said && (
            <div className="text-white/55">
              <span className="font-semibold uppercase tracking-wide text-[#F2B84B]/80">You asked:</span> “{said}”
            </div>
          )}
        </div>
      }
      note={
        tip ? (
          <>
            <b style={{ color: C.amber }}>How to talk this through:</b> {tip}
          </>
        ) : undefined
      }
    >
      {heardAll ? (
        <ChoiceCard
          row
          n={1}
          title={
            shut
              ? "Step away"
              : s.revealed[other] >= 2
                ? "“Thank you. I think there's a way that works for you both.”"
                : `“Thank you. Now I need to hear ${otherName}'s side.”`
          }
          line={
            shut
              ? `${name} won't tell you any more. Work with what you know.`
              : s.revealed[other] >= 2
                ? "Step away, then propose an accord."
                : `Step away and go to ${otherName}.`
          }
          onClick={onLeave}
        />
      ) : (
        (asking?.options ?? []).map((a, i) => (
          <ChoiceCard
            row
            key={`${asking?.stage}-${asking?.set}-${a.id}`}
            n={i + 1}
            title={`“${a.text}”`}
            // The kind of answer is named only in relaxed mode: otherwise the wording has to be judged.
            line={s.relaxed ? ASK_LINE[a.id] : undefined}
            onClick={() => ask(a.id)}
            tag={tag(a.id)}
            tone={s.relaxed && a.id !== "need" ? "bad" : "neutral"}
          />
        ))
      )}
    </Dialogue>
  );
}

/** Why a deal can't be offered yet: whose need you haven't heard. */
function missingFor(s: Knot, a: (typeof ACCORDS)[number]) {
  const left = (a.needs ?? []).filter((n) => s.revealed[n.side] <= n.need);
  const shut = left.filter((n) => s.closed?.[n.side]);
  if (shut.length)
    return `${shut.map((n) => castRules(n.side).name).join(" and ")} closed off before telling you enough: this deal can't be offered now.`;
  return left.length
    ? `First hear more from ${left.map((n) => castRules(n.side).name).join(" and ")}: you don't know enough to offer this yet.`
    : "You need to learn more first.";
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
          side really needs: look at the needs you've heard.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {accordsFor(s.seed).map((a, i) => {
            const open = accordOpen(s, a);
            const meets = !!a.needs;
            return (
              <ChoiceCard
                key={a.id}
                title={a.label}
                line={open ? undefined : missingFor(s, a)}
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

/**
 * Before the accord: what's underneath the two demands? One try: the answer counts, then the
 * accord opens either way. Keys 1–2 pick.
 */
export function CheckPanel({ s, onPick }: { s: Knot; onPick: (id: CheckId) => void }) {
  const options = checkFor(s.seed);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const o = options[Number(e.key) - 1];
      if (o) onPick(o.id);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [options, onPick]);
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 grid place-items-center overflow-y-auto bg-black/55 p-4 backdrop-blur-[2px]">
      <div
        className={cn(panel, "animate-rise-in w-full max-w-2xl p-6")}
        style={{ color: C.ivory, background: "rgba(8,28,26,0.94)" }}
        role="dialog"
      >
        <Eyebrow>Before you propose</Eyebrow>
        <h2 className="mt-2 text-xl font-semibold">{CHECK.prompt}</h2>
        <p className="mt-1 text-[0.85rem] text-white/65">You get one answer. Then the accord opens.</p>
        <div className="mt-4 grid gap-3">
          {options.map((o, i) => (
            <ChoiceCard
              row
              key={o.id}
              n={i + 1}
              title={o.label}
              onClick={() => onPick(o.id)}
              tag={s.relaxed ? <EffectTag good={o.id === "needs"}>{o.id === "needs" ? "The needs" : "The demands"}</EffectTag> : undefined}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
