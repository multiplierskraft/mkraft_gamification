import { CircleCheck, Leaf, Star, Timer } from "lucide-react";
import { useEffect, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { castOf } from "./cast";
import {
  Bar,
  ChoiceCard,
  Dialogue,
  EffectTag,
  LevelTitle,
  Objective as ObjectiveCard,
  Roster as TeamRoster,
  type RosterRow,
} from "./hud";
import {
  CAST_RULES,
  councilMs,
  repliesFor,
  replyLabel,
  castRules,
  type CastId,
  type Council,
  type ReplyId,
  type Status,
} from "./level1";
import { C } from "./palette";
import { Portrait, type Mood } from "./Portraits";
import { PROFILES } from "./profiles";
import { panel, serif, Toast } from "./ui";

const fmtClock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

type Feeling = { word: string; trust: number; mood: Mood; color: string };

/** How a mushroom feels right now, from its place in the council. */
function feeling(id: CastId, st: Status, found: boolean, firstTry = true): Feeling {
  const quiet = castRules(id).voice === "quiet";
  if (!found) return { word: "Hiding", trust: 0, mood: "calm", color: "rgba(255,255,255,0.45)" };
  if (st === "glowing") return { word: "Shared ✓", trust: 1, mood: "happy", color: "#7fd1a3" };
  if (st === "silenced") return { word: "Hurt", trust: 0.15, mood: "sad", color: C.coral };
  // Spoken to before, and it went badly: it can be won back.
  if (st === "dim" && !firstTry) return { word: "Try again", trust: 0.25, mood: "sad", color: "#ffb3a8" };
  if (st === "sharing")
    return { word: "Opening up", trust: quiet ? 0.4 : 0.6, mood: "calm", color: C.amber };
  return quiet
    ? { word: "Not spoken to", trust: 0.35, mood: "sad", color: C.amber }
    : { word: "Not spoken to", trust: 0.45, mood: "calm", color: C.amber };
}

/** Top left: which level, the clock and the points. */
export function TitleCard({ s, talking }: { s: Council; talking?: boolean }) {
  const lit = CAST_RULES.filter((c) => s.members[c.id].status === "glowing").length;
  return (
    <LevelTitle n={1} name="Safe Soil" skill="Psychological Safety" talking={talking}>
      <div className="flex items-center justify-between text-[0.82rem]">
        <span>{lit} of 5 shared</span>
        <span className="flex items-center gap-1 tabular-nums text-white/80">
          <Timer className="h-3.5 w-3.5" />
          {s.relaxed ? "Relaxed" : fmtClock(councilMs() + s.extraMs - s.t)}
        </span>
        <span className="font-semibold tabular-nums" style={{ color: C.amber }}>
          {s.points} pts
        </span>
      </div>
    </LevelTitle>
  );
}

/** Left: the five mushrooms, how each one feels and how much it trusts you. */
export function Roster({ s, found }: { s: Council; found: Set<CastId> }) {
  const rows: RosterRow[] = CAST_RULES.map((c) => {
    const seen = found.has(c.id);
    const f = feeling(c.id, s.members[c.id].status, seen, s.members[c.id].firstTry);
    return {
      id: c.id,
      word: f.word,
      color: f.color,
      value: f.trust,
      mood: f.mood,
      lit: seen ? 0.3 + f.trust * 0.7 : 0.15,
      state: !seen
        ? undefined
        : s.members[c.id].status === "glowing"
          ? "done"
          : s.members[c.id].firstTry
            ? "new"
            : "retry",
    };
  });
  return <TeamRoster rows={rows} />;
}

/** Right: the current objective as a checklist, and the clues you've earned for later. */
export function Objective({
  s,
  found,
  hidden,
}: {
  s: Council;
  found: Set<CastId>;
  /** The mushrooms that start out hiding. */
  hidden: CastId[];
}) {
  const spotted = hidden.filter((id) => found.has(id)).length;
  const heard = CAST_RULES.filter(
    (c) => s.members[c.id].status !== "dim" || !s.members[c.id].firstTry,
  ).length;
  const lit = CAST_RULES.filter((c) => s.members[c.id].status === "glowing").length;
  const clues = CAST_RULES.filter((c) => s.members[c.id].status === "glowing");
  return (
    <ObjectiveCard
      text="Bring every mushroom into the council, and help each one share what it knows."
      steps={[
        [`Find the hidden mushrooms (${spotted}/${hidden.length})`, spotted === hidden.length],
        [`Listen to every idea (${heard}/5)`, heard === 5],
        [`Make them feel safe (${lit}/5)`, lit === 5],
        ["Wake the first ring of light", s.endReason === "all"],
      ]}
    >
      <div className="flex items-center justify-between text-[0.78rem] font-semibold uppercase tracking-wide text-white/60">
        <span>Clues for later</span>
        <span className="tabular-nums">{clues.length}/5</span>
      </div>
      {clues.length > 0 ? (
        <ul className="mt-2 space-y-1.5">
          {clues.map((c) => (
            <li key={c.id} className="animate-rise-in text-[0.8rem] leading-snug">
              <span className="font-semibold" style={{ color: C.amber }}>
                {c.clue.title}:
              </span>{" "}
              <span className="text-white/80">{c.clue.text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-[0.8rem] text-white/45">
          Each mushroom knows one. They share it once they feel safe.
        </p>
      )}
    </ObjectiveCard>
  );
}

/** Right, in a conversation: who you're talking to and what helps them. */
export function CharacterPanel({ s, id }: { s: Council; id: CastId }) {
  const p = PROFILES[id];
  const rules = castRules(id);
  const f = feeling(id, s.members[id].status, true);
  const cutOff = s.talk?.step === "interrupted";
  const emotion = cutOff
    ? { word: "Shrinking", text: "Being talked over. About to give up." }
    : rules.voice === "quiet"
      ? { word: "Anxious", text: "Just took a risk by speaking. Watching how you react." }
      : { word: "Certain", text: "Sure of the plan — but there may be more underneath." };
  return (
    <aside
      className={cn(
        panel,
        "animate-rise-in pointer-events-auto absolute right-4 top-4 hidden max-h-[calc(100%-2rem)] w-80 overflow-y-auto p-5 lg:block",
      )}
      style={{ color: C.ivory }}
      aria-label={`About ${rules.name}`}
    >
      <div className="flex items-center gap-3">
        <Portrait id={id} size={64} mood={cutOff ? "sad" : f.mood} />
        <div>
          <div className="text-2xl leading-tight" style={serif}>
            {rules.name}
          </div>
          <div className="text-[0.85rem]" style={{ color: castOf(id).look.glow }}>
            {p.role}
          </div>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between text-[0.88rem]">
        <span style={{ color: "#7fd1a3" }}>Trust Level</span>
        <span className="tabular-nums">{Math.round(f.trust * 5)} / 5</span>
      </div>
      <div className="mt-1.5">
        <Bar value={f.trust} color="#4fd68a" />
      </div>

      <Section title="Current Emotion">
        <div className="text-lg" style={{ ...serif, color: C.amber }}>
          {emotion.word}
        </div>
        <p className="mt-1 text-[0.82rem] text-white/70">{emotion.text}</p>
      </Section>

      <Section title="Traits">
        <div className="flex flex-wrap gap-1.5">
          {p.traits.map((t) => (
            <span key={t} className="rounded-full border border-white/20 px-3 py-1 text-[0.8rem]">
              {t}
            </span>
          ))}
        </div>
      </Section>

      <Section title="How to Support">
        <ul className="space-y-1.5">
          {p.support.map((t) => (
            <li key={t} className="flex items-center gap-2 text-[0.86rem]">
              <CircleCheck className="h-4 w-4 shrink-0" style={{ color: "#4fd68a" }} />
              {t}
            </li>
          ))}
        </ul>
      </Section>

      <div
        className="mt-4 rounded-xl border p-3"
        style={{ borderColor: `${C.amber}88`, background: `${C.amber}12` }}
      >
        <div className="flex items-center gap-2 font-semibold" style={{ color: C.amber }}>
          <Star className="h-4 w-4 fill-current" /> Potential Outcome
        </div>
        <p className="mt-1 text-[0.82rem] leading-snug text-white/85">{p.outcome}</p>
      </div>
    </aside>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-4 border-t border-white/10 pt-3">
      <div className="mb-2 flex items-center gap-1.5 text-[0.88rem] text-white/85">
        <Leaf className="h-3.5 w-3.5" style={{ color: "#7fd1a3" }} />
        {title}
      </div>
      {children}
    </div>
  );
}

/** Bottom, in a conversation: what they said, and how you can answer. Keys 1–5 pick a reply. */
export function TalkPanel({
  s,
  onInterrupt,
  onReply,
  onLeave,
}: {
  s: Council;
  onInterrupt: (c: "wait" | "let") => void;
  onReply: (r: ReplyId) => void;
  /** Step away without answering. */
  onLeave: () => void;
}) {
  const talk = s.talk;
  useEffect(() => {
    if (!talk) return;
    const key = (e: KeyboardEvent) => {
      if (talk.step === "interrupted") {
        if (e.key === "1") onInterrupt("wait");
        if (e.key === "2") onInterrupt("let");
        return;
      }
      if (talk.step === "answered") {
        if (e.key === "1") onLeave();
        return;
      }
      const r = repliesFor(s.seed, talk.id)[Number(e.key) - 1];
      if (r) onReply(r.id);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [talk, s.seed, onReply, onInterrupt, onLeave]);
  if (!talk) return null;
  const who = castRules(talk.id);
  const by = talk.by ? castRules(talk.by) : null;
  // Relaxed mode shows what each answer does to trust; otherwise you find out.
  const tag = (good: boolean) =>
    s.relaxed ? <EffectTag good={good}>{good ? "+ Trust" : "− Trust"}</EffectTag> : undefined;
  const interrupted = talk.step === "interrupted" && by;
  // It answered what you asked: what it said, then what it adds now it feels safe.
  if (talk.step === "answered" && talk.reply) {
    const answer = talk.reply === "why" ? who.answers.why : who.answers.more;
    return (
      <Dialogue
        who={talk.id}
        text={`“${answer}”`}
        mood="happy"
        onClose={onLeave}
        closeLabel="Close"
        label={`${who.name} feels safe with you`}
        aside={
          <div className="mt-1.5 space-y-1 text-[0.85rem]">
            <p className="text-white/75">
              <span className="font-semibold uppercase tracking-wide text-[#F2B84B]/80">You asked:</span> “
              {replyLabel(talk.id, talk.reply)}”
            </p>
            <p className="text-white/85">“{who.thanks}”</p>
            <p style={{ color: "#9be3b8" }}>
              <b>Clue for later:</b> {who.clue.title}. {who.clue.text}
            </p>
          </div>
        }
      >
        <ChoiceCard row n={1} title={`“Thank you, ${who.name}. That helps the whole grove.”`} onClick={onLeave} />
      </Dialogue>
    );
  }
  return (
    <Dialogue
      who={talk.id}
      text={`“${who.idea}”`}
      mood={interrupted ? "sad" : "calm"}
      onClose={onLeave}
      label={interrupted ? `${by.name} cut in. What do you do?` : `Your answer to ${who.name}`}
      aside={
        interrupted ? (
          <p className="mt-2 flex items-center gap-2 rounded-xl bg-[rgba(90,30,25,0.55)] px-3 py-1.5 text-[0.92rem]" style={{ color: "#ffc9c0" }}>
            <Portrait id={by.id} size={26} />
            <span>
              <b>{by.name} cuts in:</b> “{by.interrupt}”
            </span>
          </p>
        ) : null
      }
    >
      {interrupted ? (
        <>
          <ChoiceCard
            row
            n={1}
            title={`“Hold on, ${by.name}. Let ${who.name} finish.”`}
            line="Make room, so the quiet voice is heard."
            onClick={() => onInterrupt("wait")}
            tag={tag(true)}
          />
          <ChoiceCard
            row
            n={2}
            title={`Let ${by.name} speak`}
            line={`Move on to ${by.name}'s point.`}
            onClick={() => onInterrupt("let")}
            tag={tag(false)}
            tone={s.relaxed ? "bad" : "neutral"}
          />
        </>
      ) : (
        repliesFor(s.seed, talk.id).map((r, i) => (
          <ChoiceCard
            row
            key={r.id}
            n={i + 1}
            title={`“${replyLabel(talk.id, r.id)}”`}
            onClick={() => onReply(r.id)}
            tag={tag(r.good)}
            tone={s.relaxed && !r.good ? "bad" : "neutral"}
          />
        ))
      )}
    </Dialogue>
  );
}

export const FeedToast = ({ s }: { s: Council }) => <Toast item={s.feed} />;
