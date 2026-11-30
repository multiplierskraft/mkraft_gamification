import { Sparkles } from "lucide-react";
import { useEffect, useMemo, type ReactNode } from "react";

import {
  Bar,
  ChoiceCard,
  EffectTag,
  KeyTag,
  LevelTitle,
  Objective as ObjectiveCard,
  Roster as TeamRoster,
  Segments,
  SideCard,
  Speaker,
  type RosterRow,
} from "./hud";
import { CAST_RULES, castRules, type CastId } from "./level1";
import { TASKS, choiceOrder, taskOf, tasksDone, woke, type Choice, type Finale } from "./level5";
import { C } from "./palette";
import type { Mood } from "./Portraits";
import type { Run } from "./run";

const GREEN = "#7fd1a3";

/** The task waiting at a mushroom, if any. */
const taskAt = (id: CastId) => TASKS.find((t) => t.at === id);

/** A labelled 0–1 meter with its percentage. */
function Meter({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="mt-1.5 first:mt-0">
      <div className="flex justify-between text-[0.78rem] text-white/70">
        <span>{label}</span>
        <span className="tabular-nums">{Math.round(value * 100)}%</span>
      </div>
      <div className="mt-1">
        <Bar value={value} color={color} />
      </div>
    </div>
  );
}

/** Top left: the level, the dark's progress, your energy and the one-off pause. */
export function TitleCard({
  s,
  talking,
  onRest,
}: {
  s: Finale;
  talking?: boolean;
  onRest?: () => void;
}) {
  return (
    <LevelTitle
      n={5}
      name="Heartwood Accord"
      skill="All Together"
      about="Use everything you've learned to wake the Heartwood before the Long Dark arrives."
      talking={talking}
    >
      <Meter label="The Long Dark" value={s.dark} color={C.coral} />
      <Meter label="Your energy" value={s.energy / 100} color={GREEN} />
      <div className="mt-2 flex items-center justify-between text-[0.82rem]">
        <span>{tasksDone(s)} of 4 done</span>
        <span className="font-semibold tabular-nums" style={{ color: C.amber }}>
          {s.points} pts
        </span>
      </div>
      {!s.rested && onRest && (
        <button
          type="button"
          onClick={onRest}
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full border border-white/20 px-3 py-1.5 text-[0.8rem] hover:border-[#F2B84B]"
        >
          <Sparkles className="h-3.5 w-3.5" style={{ color: C.amber }} />
          Pause to celebrate (+energy, once)
        </button>
      )}
    </LevelTitle>
  );
}

type Feeling = { word: string; color: string; mood: Mood };

/** How a mushroom stands right now: how its task went, whether it helps, or how far it trusts you. */
function feeling(s: Finale, id: CastId, trust: number): Feeling {
  const task = taskAt(id);
  const q = task && s.done[task.id];
  if (q === "good") return { word: "With you", color: GREEN, mood: "happy" };
  if (q === "ok") return { word: "Going along", color: C.amber, mood: "calm" };
  if (q === "bad") return { word: "Let down", color: C.coral, mood: "sad" };
  if (s.helpers.includes(id)) return { word: "Holding the dark", color: GREEN, mood: "happy" };
  if (trust >= 0.6) return { word: "Trusts you", color: "#a9c7c2", mood: "calm" };
  if (trust >= 0.4) return { word: "Unsure", color: "#a9c7c2", mood: "calm" };
  return { word: "Wary", color: C.coral, mood: "sad" };
}

/** Left: all five, how each stands and how much it trusts you. */
export function Roster({ s, run }: { s: Finale; run: Run }) {
  const open = s.open ? taskOf(s.open).at : null;
  const rows: RosterRow[] = CAST_RULES.map((c) => {
    const t = run.trust[c.id];
    const f = feeling(s, c.id, t);
    return {
      id: c.id,
      word: f.word,
      color: f.color,
      value: t,
      mood: f.mood,
      lit: s.helpers.includes(c.id) ? 1 : 0.3 + t * 0.7,
      active: open === c.id,
    };
  });
  return <TeamRoster rows={rows} />;
}

/** Right: the four tasks as a checklist, then how far the Heartwood has come. */
export function Objective({ s }: { s: Finale }) {
  const done = tasksDone(s);
  return (
    <div className="space-y-3">
      <ObjectiveCard
        text="Work with every mushroom to get all four things done before the Long Dark arrives."
        steps={[
          ...TASKS.map((t): [string, boolean] => [
            `${t.title} (${castRules(t.at).name})`,
            !!s.done[t.id],
          ]),
          ["Restore the Heartwood", woke(s)],
        ]}
      />
      <SideCard
        title="Forest Restoration"
        right={`${Math.round((done / TASKS.length) * 100)}%`}
        className="hidden sm:block"
      >
        <Segments done={done} total={TASKS.length} />
        <div className="mt-1.5 text-[0.8rem] text-white/70">
          {done} / {TASKS.length} tasks complete
        </div>
        <div className="mt-3">
          <Meter label="Heartwood light" value={s.light} color={C.amber} />
        </div>
      </SideCard>
    </div>
  );
}

/** What the Elder says between tasks, from how things stand. */
function elderLine(s: Finale): string {
  const done = tasksDone(s);
  const next = TASKS.find((t) => !s.done[t.id]);
  const where = next ? `${next.title}: ${castRules(next.at).name} is waiting.` : "";
  if (done === 0) {
    const helpers = s.helpers.map((id) => castRules(id).name);
    return `This is it. The Heartwood is within reach, but the Long Dark is coming. ${
      helpers.length
        ? `${helpers.join(" and ")} ${helpers.length === 1 ? "is" : "are"} already holding it back for us.`
        : "Nobody is holding it back for us yet."
    } What should we do first?`;
  }
  if (s.dark > 0.75) return `The dark is almost here. ${where}`;
  if (s.energy < 30 && !s.rested)
    return `I'm wearing thin. A moment to thank the grove would help. ${where}`;
  return `${done} of 4 done. ${where}`;
}

/** Bottom, between tasks: the Elder, and any hint from the world. */
export function ElderBar({ s, hint }: { s: Finale; hint: string | null }) {
  return (
    <Speaker who="elder" text={elderLine(s)}>
      <p className="mt-1 text-[0.82rem] text-white/55">
        {hint ?? "Walk to a mushroom with a task, then press and hold it."}
      </p>
    </Speaker>
  );
}

/** Relaxed mode: what each kind of call does to the dark, the light and your energy. */
const EFFECT_TAG: Record<Choice["quality"], ReactNode> = {
  good: <EffectTag good>Dark pushed back · + Light</EffectTag>,
  ok: <EffectTag good>+ Light · costs energy</EffectTag>,
  bad: <EffectTag good={false}>Dark comes closer</EffectTag>,
};

/** Bottom, at a task: the mushroom's line and the calls you can make. Keys 1–3 pick; Esc steps back. */
export function TaskPanel({
  s,
  run,
  onPick,
  onClose,
}: {
  s: Finale;
  run: Run;
  onPick: (i: number) => void;
  onClose: () => void;
}) {
  const task = taskOf(s.open!);
  const choices = task.choices(run);
  // This run's order for this task, so the best answer isn't in the same place every time.
  const order = useMemo(
    () => choiceOrder(s.seed, task.id, choices.length),
    [s.seed, task.id, choices.length],
  );
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      const i = Number(e.key) - 1;
      if (i >= 0 && i < order.length) onPick(order[i]);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [order, onPick, onClose]);
  return (
    <div className="pointer-events-auto w-full max-w-4xl space-y-3">
      <Speaker
        who={task.at}
        name={`${castRules(task.at).name} · ${task.title}`}
        text={task.prompt}
        mood="calm"
      >
        <button
          type="button"
          onClick={onClose}
          className="mt-1.5 text-[0.8rem] text-white/60 hover:text-white"
        >
          Not yet <kbd className="ml-1 rounded border border-white/25 px-1 text-[0.7rem]">Esc</kbd>
        </button>
      </Speaker>
      <div className="grid gap-3 sm:grid-cols-3">
        {order.map((i, n) => (
          <ChoiceCard
            key={i}
            title={choices[i].label}
            onClick={() => onPick(i)}
            tag={s.relaxed ? EFFECT_TAG[choices[i].quality] : <KeyTag n={n + 1} />}
            tone={s.relaxed && choices[i].quality === "bad" ? "bad" : "neutral"}
          />
        ))}
      </div>
    </div>
  );
}
