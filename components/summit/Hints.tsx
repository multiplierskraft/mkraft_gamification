import { HelpCircle, Lightbulb, Scale, Users, X } from "lucide-react";
import { useState } from "react";

import { chapterOf } from "@/engine/summit/engine";
import type { Capability, Card, CharId, GameState, MetricKey } from "@/engine/summit/types";
import { CAPABILITIES } from "@/engine/summit/world";
import { cn } from "@/lib/utils";

import { Avatar, HudButton, METRIC_KEYS, useWorld } from "./meta";

/** Coaching questions per capability — they point at what to consider, never at an answer. */
const QUESTIONS: Record<Capability, [string, string]> = {
  empathy: [
    "Who on the team is under the most strain right now — and what do they need from you?",
    "If you were in their seat, how would this decision land?",
  ],
  coaching: [
    "Is there a choice here that helps someone grow, rather than you solving it for them?",
    "Who could own this if you asked a good question instead of giving an answer?",
  ],
  strategy: [
    "Which option still looks good three days from now, not just in the next hour?",
    "What are you trading away — and is it something you'll need later?",
  ],
  delegation: [
    "Which of these is yours to do, and which belongs with someone on the team?",
    "Who is best placed to own this — and have you given them the authority to?",
  ],
  communication: [
    "Who needs to know about this decision before you make it?",
    "Is there information sitting with someone that hasn't reached you yet?",
  ],
  risk: [
    "What's the worst realistic outcome of each option — and can you live with it?",
    "What do you not know yet that would change your mind?",
  ],
  integrity: [
    "Which option would you be comfortable explaining in full, to everyone involved?",
    "Is any option asking you to hide something?",
  ],
  resilience: [
    "How much have you got left today — and what will you need tomorrow?",
    "Is there an option that protects your judgement, not just your output?",
  ],
  safety: [
    "Who hasn't spoken yet — and what would make it safe for them to?",
    "How will you react if someone tells you something you don't want to hear?",
  ],
  conflict: [
    "What does each side really need, under what they are asking for?",
    "Is there an option that works for both, not just a winner and a loser?",
  ],
  problemSolving: [
    "What is the real problem here, in one sentence?",
    "What small, cheap test would tell you if your idea is right?",
  ],
};

export type Reaction = { id: CharId; dir: 1 | -1; strong: boolean };

/** Who a card would affect, and which way — the same rules the engine applies. */
export function cardReactions(s: GameState, card: Card): Reaction[] {
  const out = new Map<CharId, number>();
  const add = (id: CharId, rel = 0, stress = 0) =>
    out.set(id, (out.get(id) ?? 0) + rel - stress * 0.6);
  for (const [id, d] of Object.entries(card.chars ?? {})) add(id, d?.relationship, d?.stress);
  if (card.target && card.targetDelta) {
    const ids = Object.keys(s.chars);
    const pick =
      card.target === "all"
        ? ids
        : card.target === "most_stressed"
          ? [[...ids].sort((a, b) => s.chars[b].stress - s.chars[a].stress)[0]]
          : [[...ids].sort((a, b) => s.chars[a].relationship - s.chars[b].relationship)[0]];
    for (const id of pick) add(id, card.targetDelta.relationship, card.targetDelta.stress);
  }
  return [...out.entries()]
    .filter(([, v]) => Math.abs(v) >= 1)
    .map(([id, v]) => ({ id, dir: v > 0 ? 1 : -1, strong: Math.abs(v) >= 6 }) as Reaction);
}

/** Direction-and-size preview of a card's effect on the vitals (no exact numbers). */
export function previewOf(card: Card | null): Partial<Record<MetricKey, number>> {
  if (!card?.effects) return {};
  return card.effects;
}

export function HintButton({
  s,
  cards,
  onUse,
  pulse,
}: {
  s: GameState;
  cards: Card[];
  onUse: () => void;
  pulse: boolean;
}) {
  const [level, setLevel] = useState(0);
  const open = (n: number) => {
    if (n > level) onUse();
    setLevel(n);
  };
  return (
    <div className="relative">
      <HudButton
        sound="open"
        onClick={() => (level ? setLevel(0) : open(1))}
        className={cn(
          "hud-panel flex items-center gap-1.5 rounded-full px-4 py-1 text-[0.84rem] text-gold-soft hover:text-gold",
          pulse && !level && "animate-glow",
        )}
        aria-expanded={level > 0}
      >
        <HelpCircle className="h-3.5 w-3.5" />
        <span className="hud-label">{pulse && !level ? "Need a hint?" : "Hint"}</span>
      </HudButton>
      {level > 0 && (
        <HintPanel
          s={s}
          cards={cards}
          level={level}
          onMore={() => open(level + 1)}
          onClose={() => setLevel(0)}
        />
      )}
    </div>
  );
}

function HintPanel({
  s,
  cards,
  level,
  onMore,
  onClose,
}: {
  s: GameState;
  cards: Card[];
  level: number;
  onMore: () => void;
  onClose: () => void;
}) {
  const w = useWorld();
  const ch = chapterOf(s);
  const cap = ch.focus[s.roundInChapter % 2];
  const question = QUESTIONS[cap][s.roundInChapter % 2 === 0 ? 0 : 1];
  const unheard = Object.keys(s.chars)
    .filter((id) => s.chars[id].meetings === 0)
    .sort((a, b) => s.chars[a].relationship - s.chars[b].relationship)[0];
  const unheardName = w.characters.find((c) => c.id === unheard)?.name;

  return (
    <div className="hud-panel animate-rise-in absolute bottom-full left-1/2 z-40 mb-3 w-[min(92vw,560px)] -translate-x-1/2 rounded-2xl p-4 text-left">
      <div className="flex items-center justify-between">
        <span className="hud-label text-[0.72rem] text-gold-soft">
          Coach hint · level {level} of 3
        </span>
        <button
          onClick={onClose}
          aria-label="Close hint"
          className="text-muted-foreground hover:text-ivory"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-2 flex gap-2">
        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
        <div>
          <div className="text-[0.75rem] uppercase tracking-wide text-muted-foreground">
            Think about · {CAPABILITIES[cap].label}
          </div>
          <p className="text-[0.88rem] leading-snug text-ivory">{question}</p>
          {unheardName && (
            <p className="mt-1 text-[0.86rem] text-muted-foreground">
              You haven't talked privately with {unheardName} yet.
            </p>
          )}
        </div>
      </div>

      {level >= 2 && (
        <div className="mt-3 border-t border-white/10 pt-3">
          <div className="mb-1.5 flex items-center gap-1.5 text-[0.75rem] uppercase tracking-wide text-muted-foreground">
            <Users className="h-3.5 w-3.5" /> How the team would take each option
          </div>
          <ul className="space-y-1.5">
            {cards.map((c) => {
              const r = cardReactions(s, c);
              const pro = r.filter((x) => x.dir > 0);
              const con = r.filter((x) => x.dir < 0);
              return (
                <li key={c.id} className="text-[0.88rem]">
                  <span className="text-ivory">{c.title}</span>
                  <span className="ml-2 inline-flex flex-wrap items-center gap-1 align-middle">
                    {pro.map((x) => (
                      <Who key={x.id} id={x.id} tone="pro" />
                    ))}
                    {con.map((x) => (
                      <Who key={x.id} id={x.id} tone="con" />
                    ))}
                    {!r.length && (
                      <span className="text-muted-foreground">no one strongly either way</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {level >= 3 && (
        <div className="mt-3 border-t border-white/10 pt-3">
          <div className="mb-1.5 flex items-center gap-1.5 text-[0.75rem] uppercase tracking-wide text-muted-foreground">
            <Scale className="h-3.5 w-3.5" /> The trade-off in each
          </div>
          <ul className="space-y-1.5">
            {cards.map((c) => {
              const gains = METRIC_KEYS.filter((k) => (c.effects?.[k] ?? 0) > 0).map(
                (k) => w.metrics[k].short,
              );
              const costs = METRIC_KEYS.filter((k) => (c.effects?.[k] ?? 0) < 0).map(
                (k) => w.metrics[k].short,
              );
              return (
                <li key={c.id} className="text-[0.88rem] text-ivory/85">
                  <span className="text-ivory">{c.title}: </span>
                  {gains.length ? (
                    <span className="text-rise">gains {gains.join(", ")}</span>
                  ) : null}
                  {gains.length && costs.length ? " · " : ""}
                  {costs.length ? (
                    <span className="text-fall">costs {costs.join(", ")}</span>
                  ) : null}
                  {!gains.length && !costs.length ? (
                    <span className="text-muted-foreground">mostly about people</span>
                  ) : null}
                  {c.later?.length ? (
                    <span className="text-sky-200"> · may come back later</span>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[0.82rem] text-muted-foreground">
            No option is right or wrong — pick the trade-off you can stand behind.
          </p>
        </div>
      )}

      {level < 3 && (
        <button
          onClick={onMore}
          className="mt-3 text-[0.84rem] text-gold-soft underline-offset-4 hover:text-gold hover:underline"
        >
          {level === 1 ? "Show me how the team sees it →" : "Show me the trade-offs →"}
        </button>
      )}
    </div>
  );
}

function Who({ id, tone }: { id: CharId; tone: "pro" | "con" }) {
  const w = useWorld();
  const c = w.characters.find((x) => x.id === id);
  if (!c) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border py-0.5 pl-0.5 pr-2 text-[0.78rem]",
        tone === "pro" ? "border-rise/40 text-rise" : "border-fall/40 text-fall",
      )}
    >
      <Avatar c={c} size={16} />
      {c.name.split(" ").filter((p) => p !== "Dr.")[0]} {tone === "pro" ? "▲" : "▼"}
    </span>
  );
}
