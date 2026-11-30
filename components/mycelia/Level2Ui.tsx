import { T } from "@/engine/grove/tuning";
import { AlertTriangle, Lightbulb } from "lucide-react";
import { useEffect, useMemo } from "react";

import {
  ChoiceCard,
  EffectTag,
  KeyTag,
  LevelTitle,
  Objective as ObjectiveCard,
  Roster,
  SideCard,
  Speaker,
  type RosterRow,
} from "./hud";
import { castRules, type CastId } from "./level1";
import { echoOf, phrasesFor, type Phrase, type Relay } from "./level2";
import { C } from "./palette";
import type { Run } from "./run";

const GREEN = "#7fd1a3";
const MUTED = "rgba(255,255,255,0.5)";

/** The ones who passed on a message they got wrong. */
const confusedOf = (s: Relay) =>
  s.chain.filter((_, i) => s.hops[i].misheard && s.hops[i].check === "confirm");

/** You're dealing with one mushroom: choosing words, waiting, or hearing it back. */
export const inConversation = (s: Relay) =>
  s.phase === "phrase" || s.phase === "travel" || s.phase === "echo";

/** Top left: the level, how far the warning has got, how clear it still is, and the points. */
export function TitleCard({ s, talking }: { s: Relay; talking?: boolean }) {
  const passed = s.hops.filter((h) => h.check !== undefined).length;
  return (
    <LevelTitle
      n={2}
      name="Signal Roots"
      skill="Communication"
      about="Help the warning reach every mushroom. Say it plainly, listen to what comes back, and keep the signal clear."
      talking={talking}
    >
      <div className="flex items-center justify-between text-[0.82rem]">
        <span>{passed} of 4 passed on</span>
        <span style={{ color: s.distortion === 0 ? GREEN : C.coral }}>
          {s.distortion === 0
            ? "Signal clear"
            : `${s.distortion} mistake${s.distortion === 1 ? "" : "s"}`}
        </span>
        <span className="font-semibold tabular-nums" style={{ color: C.amber }}>
          {s.points} pts
        </span>
      </div>
    </LevelTitle>
  );
}

/** Where the warning is with each mushroom, and how much it trusts you (the bar). */
function rows(s: Relay, trustOf: (id: CastId) => number): RosterRow[] {
  const morel: RosterRow = {
    id: "morel",
    word: s.heard ? "Sent" : "Has the warning",
    color: s.heard ? GREEN : C.amber,
    value: trustOf("morel"),
    mood: "calm",
    active: !s.heard,
  };
  return [
    morel,
    ...s.chain.map((id, i): RosterRow => {
      const h = s.hops[i];
      const now = s.heard && i === s.hop && h.check === undefined;
      const base = { id, value: trustOf(id) };
      if (h.check !== undefined) {
        if (h.misheard && h.check === "confirm")
          return { ...base, word: "Confused", color: C.coral, mood: "sad", barColor: C.coral };
        return {
          ...base,
          word: h.misheard ? "Fixed" : "Received",
          color: GREEN,
          mood: "happy",
        };
      }
      if (now) {
        const word =
          s.phase === "phrase"
            ? "Listening"
            : s.phase === "travel"
              ? "Incoming"
              : s.phase === "echo"
                ? "Saying it back"
                : "Next";
        return { ...base, word, color: C.amber, mood: "calm", active: true };
      }
      return { ...base, word: "Pending", color: MUTED, mood: "calm", lit: 0.45 };
    }),
  ];
}

/** The five mushrooms down the left, as in every level. */
export function Team({ s, trustOf }: { s: Relay; trustOf: (id: CastId) => number }) {
  return <Roster rows={rows(s, trustOf)} />;
}

/** Right: the objectives as a checklist, and why clear talk matters. */
export function Objectives({ s }: { s: Relay }) {
  const passed = s.hops.filter((h) => h.check !== undefined).length;
  const caught = s.hops.filter((h) => h.misheard && h.check === "correct").length;
  return (
    <ObjectiveCard
      title="Objectives"
      text="Carry Morel's warning to the Heartwood, meaning exactly what Morel said."
      steps={[
        ["Hear the warning from Morel", s.heard],
        [`Pass it through the roots (${passed}/4)`, passed === 4],
        [
          s.distortion === 0
            ? `Fix every confused signal${caught ? ` (${caught} fixed)` : ""}`
            : `Fix every confused signal (${s.distortion} slipped through)`,
          passed === 4 && s.distortion === 0,
        ],
        ["Deliver it to the Heartwood", s.phase === "end"],
      ]}
    >
      {/* On short screens this would run into the minimap. */}
      <div className="[@media(max-height:900px)]:hidden">
        <div
          className="flex items-center gap-1.5 text-[0.88rem] font-semibold"
          style={{ color: C.amber }}
        >
          <Lightbulb className="h-4 w-4" /> Why it matters
        </div>
        <p className="mt-1 text-[0.82rem] leading-snug text-white/75">
          A message only works if it lands the way you meant it. Say it plainly, then check what was
          heard instead of assuming.
        </p>
      </div>
    </ObjectiveCard>
  );
}

/** Right: what's actually gone wrong, if anything. */
export function IssueCard({ s, run }: { s: Relay; run: Run }) {
  const confused = confusedOf(s);
  const name = castRules(s.chain[s.hop]).name;
  // Relaxed mode points out a wrong echo before you answer it; otherwise you have to listen.
  const echoWrong = run.relaxed && s.phase === "echo" && s.hops[s.hop].misheard;
  if (!echoWrong && confused.length === 0) return null;
  const text = echoWrong
    ? `${name} seems confused. What it heard isn't what you sent — the message is getting distorted.`
    : `${confused.map((id) => castRules(id).name).join(" and ")} passed on a changed message. The warning is getting distorted.`;
  return (
    <SideCard
      title="Current Issue"
      icon={<AlertTriangle className="h-5 w-5" style={{ color: C.coral }} />}
      className="animate-rise-in hidden border-[#E86A5A]/50 sm:block"
    >
      <p className="text-[0.88rem] leading-snug text-white/85">{text}</p>
      {echoWrong && (
        <p className="mt-2 text-[0.8rem]" style={{ color: "#ffb3a8" }}>
          Correct it before it travels on.
        </p>
      )}
    </SideCard>
  );
}

/** What the Elder says while you're walking: where to go, and what to watch for. */
export function elderLine(s: Relay, run: Run): string {
  if (s.phase === "arrive")
    return "Chanterelle passes it on to the Heartwood… Let's hope it lands.";
  if (!s.heard)
    return "Morel saw where the rot began. Walk to Morel (the purple cap), then press and hold to hear the warning.";
  const id = s.chain[s.hop];
  const name = castRules(id).name;
  if (s.distortion > 0)
    return `The message is getting fuzzy. Let's take it to ${name}, and listen closely to what comes back.`;
  if (s.hop === 0)
    return `You have the warning. ${name} is next — the map shows where. Press and hold to pass it on.`;
  if (run.relaxed && run.trust[id] < T.mishearBelow)
    return `${name} doesn't trust you much yet. It may guess rather than ask — check what it says back.`;
  return `${name} is waiting for the message. Walk over, press and hold, and say it plainly.`;
}

/** Bottom, at a mushroom: how you say the warning. Keys 1–3 pick one. */
export function PhraseChoices({
  s,
  run,
  onPick,
}: {
  s: Relay;
  run: Run;
  onPick: (p: Phrase) => void;
}) {
  // Vary the order each hop so the plain one isn't always in the same place.
  const order = useMemo(() => phrasesFor(s.seed, s.hop), [s.seed, s.hop]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const p = order[Number(e.key) - 1];
      if (p) onPick(p.id);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [order, onPick]);
  return (
    <div className="pointer-events-auto w-full max-w-4xl space-y-3">
      <Speaker who={s.chain[s.hop]} text="I'm listening. What did Morel see?" mood="calm" />
      <div className="grid gap-3 md:grid-cols-3">
        {order.map((p, i) => {
          const good = p.id === "plain";
          return (
            <ChoiceCard
              key={p.id}
              title={`“${p.label}”`}
              onClick={() => onPick(p.id)}
              tag={
                run.relaxed ? (
                  <EffectTag good={good}>{good ? "+ Clarity" : "− Clarity"}</EffectTag>
                ) : (
                  <KeyTag n={i + 1} />
                )
              }
              tone={run.relaxed && !good ? "bad" : "neutral"}
            />
          );
        })}
      </div>
    </div>
  );
}

/** Bottom, after it arrives: the mushroom says it back; you confirm or correct. Keys 1–2. */
export function EchoChoices({
  s,
  run,
  onCheck,
}: {
  s: Relay;
  run: Run;
  onCheck: (c: "confirm" | "correct") => void;
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "1") onCheck("confirm");
      if (e.key === "2") onCheck("correct");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onCheck]);
  const wrong = !!s.hops[s.hop].misheard;
  const tag = (n: number, good: boolean) =>
    run.relaxed ? (
      <EffectTag good={good}>{good ? "+ Clarity" : "− Clarity"}</EffectTag>
    ) : (
      <KeyTag n={n} />
    );
  return (
    <div className="pointer-events-auto w-full max-w-4xl space-y-3">
      <Speaker who={s.chain[s.hop]} text={`“${echoOf(s)}”`} mood="calm">
        <p className="mt-1 text-[0.85rem] text-white/60">Is that what you meant?</p>
      </Speaker>
      <div className="grid gap-3 sm:grid-cols-2">
        <ChoiceCard
          title="“Yes, that's it.”"
          line="Confirm what they heard."
          onClick={() => onCheck("confirm")}
          tag={tag(1, !wrong)}
          tone={run.relaxed && wrong ? "bad" : "neutral"}
        />
        <ChoiceCard
          title="“Not quite — here it is again.”"
          line="Correct them and say it again."
          onClick={() => onCheck("correct")}
          tag={tag(2, wrong)}
          tone={run.relaxed && !wrong ? "bad" : "neutral"}
        />
      </div>
    </div>
  );
}
