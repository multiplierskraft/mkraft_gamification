import {
  ArrowLeft,
  Home,
  Lock,
  Send,
  Sparkles,
  Unlock,
  Volume2,
  VolumeX,
  Wind,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { analyzeAndRespondWithAgent, type AgentPsychologicalTag } from "@/components/summit/talk";
import { sfx } from "@/components/summit/sound";
import type { CharId, GameState, Metrics } from "@/engine/summit/types";
import { VoiceConversationEngine } from "@/components/summit/voice";

import { Meeting3D } from "./Meeting3D";
import { moodTone, toneHex, type Tone } from "./person3d";
import { useSoundSettings } from "@/components/summit/useGame";
import { cn } from "@/lib/utils";

import { Avatar, DeltaChips, HudButton, useWorld } from "./meta";

type Line = { from: "you" | "them"; text: string; tags?: AgentPsychologicalTag[] };

export type ConversationMove = {
  id: string;
  label: string;
  hint: string;
  text: string;
  effects: Partial<Metrics>;
};

/** Leadership moves available in any conversation. The AI reads the words; the engine scores the behaviour. */
const MOVES: ConversationMove[] = [
  {
    id: "worry",
    label: "Ask what's worrying them",
    hint: "Open",
    text: "Before we get into plans — what's worrying you right now? I'd rather hear it from you than find out later.",
    effects: { trust: 2, delivery: 1 },
  },
  {
    id: "know",
    label: "Ask what they know",
    hint: "Diagnose",
    text: "What do you know about our situation that the rest of us might not?",
    effects: { delivery: 2 },
  },
  {
    id: "recognise",
    label: "Recognise their effort",
    hint: "Appreciate",
    text: "I've seen how much you've been carrying lately. Thank you — it hasn't gone unnoticed.",
    effects: { trust: 2, self: 1 },
  },
  {
    id: "recommend",
    label: "Ask for their call",
    hint: "Coach",
    text: "If it were your call, what would you do next — and what would make you change your mind?",
    effects: { delivery: 1, trust: 1 },
  },
  {
    id: "push",
    label: "Push for commitment",
    hint: "Direct",
    text: "We don't have time to debate this. I need you to commit to the plan and make it work.",
    effects: { momentum: 2, trust: -2 },
  },
];

/** What their mood looks like across the table, in plain words. */
function behaviourOf(tone: Tone | "steady", stress: number): string {
  if (tone === "down")
    return stress >= 70
      ? "Shoulders hunched, eyes on the table"
      : "Arms in close, avoiding your eyes";
  if (tone === "tense") return "Sitting stiffly, brows knitted, tapping the table";
  if (tone === "up") return "Leaning in, relaxed, meeting your eyes";
  return "Composed, watching you closely";
}

const MAX_EXCHANGES = 5;
const OPENNESS_TO_UNLOCK = 3;
const POSITIVE = ["empathy", "safety", "constructive"];
const NEGATIVE = ["warning", "bias"];

/**
 * A focused, game-like conversation (1:1 in the office, tent talk on the mountain).
 * Goal: earn enough openness to unlock what only this person knows, within a few exchanges.
 */
export function ConversationRoom({
  s,
  id,
  onTurn,
  onEnd,
  onHome,
}: {
  s: GameState;
  id: CharId;
  onTurn: (tags: AgentPsychologicalTag[], move?: ConversationMove) => void;
  onEnd: () => void;
  onHome?: () => void;
}) {
  const snd = useSoundSettings();
  const world = useWorld();
  const c = world.characters.find((x) => x.id === id)!;
  const live = s.chars[id];
  const start = useRef({ relationship: live.relationship, stress: live.stress });
  const [thread, setThread] = useState<Line[]>([{ from: "them", text: c.recent }]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [used, setUsed] = useState<string[]>([]);
  const [coach, setCoach] = useState<string>(c.coachingTip);
  const [openness, setOpenness] = useState(0);
  const [exchanges, setExchanges] = useState(0);
  const [voice, setVoice] = useState(false);
  const [reaction3d, setReaction3d] = useState<{ tone: Tone; key: number } | null>(null);
  const [speech, setSpeech] = useState<{ key: number; seconds: number } | null>(null);
  // How your last line landed, shown on the scene for a few seconds.
  const [landed, setLanded] = useState<Tone | null>(null);
  const voiceRef = useRef<VoiceConversationEngine | null>(null);
  const chatRef = useRef<HTMLElement>(null);

  const unlocked = openness >= OPENNESS_TO_UNLOCK;
  const over = exchanges >= MAX_EXCHANGES;
  const first = c.name.startsWith("Dr.")
    ? c.name.split(" ").slice(0, 2).join(" ")
    : c.name.split(" ")[0];
  const setting = world.conversationSetting;

  useEffect(() => {
    if (!reaction3d) return;
    setLanded(reaction3d.tone);
    const id = setTimeout(() => setLanded(null), 4000);
    return () => clearTimeout(id);
  }, [reaction3d]);

  useEffect(() => {
    // Scroll only the chat list, so the fixed-height room never shifts.
    const el = chatRef.current;
    el?.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [thread, busy]);

  useEffect(() => () => voiceRef.current?.stopSpeaking(), []);

  const send = async (text: string, move?: ConversationMove) => {
    if (!text.trim() || busy || over) return;
    sfx("click");
    const history = thread.map((t) => ({ from: t.from, text: t.text }));
    setThread((t) => [...t, { from: "you", text }]);
    setBusy(true);
    try {
      const r = await analyzeAndRespondWithAgent({
        memberId: c.id,
        memberName: c.name,
        memberRole: c.role,
        memberMood: live.mood,
        stressLevel: live.stress,
        relationship: live.relationship,
        needs: c.needs,
        stressors: c.stressors,
        communicationStyle: c.communicationStyle,
        theme: world.title,
        userMessage: text,
        conversationHistory: history,
        worldContext: world.aiContext,
        fallbackLines: c.lines,
      });
      const tags = r.psychologicalTags ?? [];
      const good = tags.filter((x) => POSITIVE.includes(x.category)).length;
      const bad = tags.filter((x) => NEGATIVE.includes(x.category)).length;
      const was = openness;
      const next = Math.max(
        0,
        Math.min(OPENNESS_TO_UNLOCK, was + (good > 0 ? 1 : 0) - (bad > 0 ? 1 : 0)),
      );
      setOpenness(next);
      setExchanges((e) => e + 1);
      if (bad || good) setReaction3d({ tone: bad ? "down" : "up", key: Date.now() });
      setThread((t) => {
        const n = [...t];
        n[n.length - 1] = { ...n[n.length - 1], tags };
        return [...n, { from: "them", text: r.characterReply }];
      });
      // Roughly reading pace, so the mouth and hands move about as long as the line.
      setSpeech({
        key: Date.now(),
        seconds: Math.min(7, 1.2 + r.characterReply.split(/\s+/).length * 0.28),
      });
      if (r.aiCoachTip) setCoach(r.aiCoachTip);
      onTurn(tags, move);
      if (next >= OPENNESS_TO_UNLOCK && was < OPENNESS_TO_UNLOCK) sfx("camp");
      else sfx(bad ? "fall" : good ? "rise" : "click");
      if (voice) {
        voiceRef.current ??= new VoiceConversationEngine({});
        void voiceRef.current.speakText(r.characterReply, c.name);
      }
    } finally {
      setBusy(false);
    }
  };

  const tone = moodTone(live.mood);
  // A fresh reaction outranks the standing mood until it fades.
  const shownTone = landed ?? tone;
  const moodColor = shownTone === "steady" ? "#94a3b8" : toneHex(shownTone);
  const relDelta = live.relationship - start.current.relationship;
  const stressDelta = live.stress - start.current.stress;

  return (
    <div className="relative h-[100dvh] overflow-hidden bg-background">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(55% 45% at 50% 10%, color-mix(in oklab, ${c.color} 20%, transparent), transparent 70%)`,
        }}
      />
      <div className="frost-edge pointer-events-none absolute inset-0" />

      <div className="relative z-10 mx-auto flex h-full max-w-5xl flex-col px-4 py-4">
        {/* Top bar: who, goal, exchanges */}
        <header className="hud-panel flex shrink-0 flex-wrap items-center gap-4 rounded-2xl px-4 py-3">
          <HudButton
            onClick={onEnd}
            className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-[0.84rem] text-ivory/80 hover:border-gold/40 hover:text-ivory"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> End {world.conversationName}
          </HudButton>
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Avatar c={c} size={44} />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display text-xl text-ivory">{c.name}</span>
                <span className="font-mono text-[0.72rem] uppercase tracking-wide text-muted-foreground">
                  {live.mood}
                </span>
              </div>
              <div className="truncate text-[0.82rem] text-muted-foreground">
                {c.role} · {setting}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Meter label="Trust" value={live.relationship} delta={relDelta} good />
            <Meter label="Stress" value={live.stress} delta={stressDelta} />
            <div title="Exchanges left in this conversation">
              <div className="flex gap-1">
                {Array.from({ length: MAX_EXCHANGES }).map((_, i) => (
                  <span
                    key={i}
                    className={cn(
                      "h-2.5 w-2.5 rotate-45 border",
                      i < MAX_EXCHANGES - exchanges ? "border-gold bg-gold" : "border-white/20",
                    )}
                  />
                ))}
              </div>
              <div className="hud-label mt-1 text-[0.68rem] text-muted-foreground">Exchanges</div>
            </div>
            <HudButton
              onClick={snd.toggleAmbient}
              className={cn(
                "grid h-8 w-8 place-items-center rounded-full border transition-colors",
                snd.ambient
                  ? "border-gold/40 text-gold"
                  : "border-white/10 text-muted-foreground hover:text-ivory",
              )}
              aria-label={snd.ambient ? "Pause ambient sound" : "Play ambient sound"}
              title={snd.ambient ? "Ambient audio: ON" : "Ambient audio: OFF"}
            >
              <Wind className="h-4 w-4" />
            </HudButton>
            <HudButton
              onClick={snd.toggleMute}
              className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-muted-foreground hover:text-ivory"
              aria-label={snd.muted ? "Unmute sound effects" : "Mute sound effects"}
              title={snd.muted ? "SFX: MUTED" : "SFX: ON"}
            >
              {snd.muted ? (
                <VolumeX className="h-4 w-4 text-fall" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </HudButton>
            <HudButton
              onClick={() => {
                if (voice) voiceRef.current?.stopSpeaking();
                setVoice((v) => !v);
              }}
              className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-muted-foreground hover:text-ivory"
              aria-label={voice ? "Stop reading replies aloud" : "Read replies aloud"}
              title={voice ? "Voice reading on" : "Voice reading off"}
            >
              {voice ? <Sparkles className="h-4 w-4 text-gold" /> : <Volume2 className="h-4 w-4" />}
            </HudButton>
            {onHome && (
              <HudButton
                onClick={onHome}
                className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-muted-foreground hover:text-ivory"
                aria-label="Return to Base Camp (Home)"
                title="Return to Base Camp (Home)"
              >
                <Home className="h-4 w-4" />
              </HudButton>
            )}
          </div>
        </header>

        {/* Objective */}
        <div
          className={cn(
            "mt-3 flex shrink-0 items-center gap-3 rounded-xl border px-4 py-2.5 transition-colors",
            unlocked ? "border-gold/50 bg-gold/10" : "border-white/10 bg-black/20",
          )}
        >
          {unlocked ? (
            <Unlock className="h-4 w-4 shrink-0 text-gold" />
          ) : (
            <Lock className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <div className="min-w-0 flex-1">
            <div className="hud-label text-[0.72rem] text-gold-soft">
              {unlocked ? "Unlocked — what only they know" : "Objective"}
            </div>
            <p className="text-[0.82rem] text-ivory/90">
              {unlocked
                ? c.hidden
                : `Earn ${first}'s openness to learn what they haven't told anyone.`}
            </p>
          </div>
          {!unlocked && (
            <div className="flex shrink-0 items-center gap-1.5" title="Openness">
              {Array.from({ length: OPENNESS_TO_UNLOCK }).map((_, i) => (
                <span
                  key={i}
                  className={cn(
                    "h-2 w-7 rounded-full transition-colors duration-500",
                    i < openness ? "bg-gold" : "bg-white/10",
                  )}
                />
              ))}
              <span className="hud-label ml-1 text-[0.7rem] text-muted-foreground">Openness</span>
            </div>
          )}
        </div>

        <div className="mt-3 flex min-h-0 flex-1 flex-col gap-3 md:flex-row-reverse">
          {/* Across the table: they react to every turn */}
          <figure className="hud-panel relative h-[16dvh] max-h-56 min-h-[90px] sm:h-[24dvh] shrink-0 overflow-hidden rounded-2xl md:h-[min(400px,calc(100dvh-460px))] md:max-h-full md:min-h-[200px] md:w-[260px] md:self-start lg:w-[340px]">
            <Meeting3D
              c={c}
              state={live}
              reaction={reaction3d}
              thinking={busy}
              openness={openness / OPENNESS_TO_UNLOCK}
              unlocked={unlocked}
              speech={speech}
              listening={draft.trim().length > 0}
              setting={
                world.visual === "mountain" ? "tent" : world.visual === "space" ? "ship" : "office"
              }
              className="absolute inset-0"
            />
            {/* How they feel right now, and what that looks like */}
            <div
              className="pointer-events-none absolute left-2 right-2 top-2 rounded-xl border bg-background/75 px-3 py-2 backdrop-blur-sm transition-colors duration-700"
              style={{ borderColor: `color-mix(in oklab, ${moodColor} 55%, transparent)` }}
            >
              <div className="flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5">
                  <span
                    className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60"
                    style={{ background: moodColor }}
                  />
                  <span
                    className="relative inline-flex h-2.5 w-2.5 rounded-full"
                    style={{ background: moodColor }}
                  />
                </span>
                <span
                  className="hud-label text-[0.78rem] font-semibold"
                  style={{ color: moodColor }}
                >
                  {landed === "down" ? "Stung" : landed === "up" ? "Warming up" : live.mood}
                </span>
                <span className="ml-auto font-mono text-[0.68rem] text-muted-foreground">
                  Stress {live.stress}
                </span>
              </div>
              <p className="mt-0.5 text-[0.74rem] leading-snug text-ivory/85">
                {busy
                  ? "Thinking it over, looking away"
                  : landed === "down"
                    ? "Frowning, pulling back from you"
                    : landed === "up"
                      ? "Nodding, face brightening"
                      : draft.trim()
                        ? "Head tilted, listening to you"
                        : behaviourOf(tone, live.stress)}
              </p>
            </div>
            <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-background/90 to-transparent px-3 pb-2.5 pt-8 text-[0.78rem]">
              <span className="font-semibold text-ivory">{first}</span>{" "}
              <span className="text-muted-foreground">
                ·{" "}
                {busy
                  ? "thinking about what you said…"
                  : unlocked
                    ? "has opened up to you"
                    : openness >= 2
                      ? "leaning in — almost ready to share"
                      : openness === 1
                        ? "starting to relax"
                        : live.relationship < 40
                          ? "guarded, keeping their distance"
                          : "listening, not yet open"}
              </span>
            </figcaption>
          </figure>

          {/* Conversation */}
          <section
            ref={chatRef}
            className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain rounded-2xl px-1 py-3"
          >
            {thread.map((l, i) => (
              <div key={i} className={cn("flex gap-3", l.from === "you" && "flex-row-reverse")}>
                {l.from === "them" ? (
                  <Avatar c={c} size={36} />
                ) : (
                  <span className="hud-medallion grid h-9 w-9 shrink-0 place-items-center font-mono text-[0.7rem] text-gold">
                    YOU
                  </span>
                )}
                <div className={cn("max-w-[75%]", l.from === "you" && "text-right")}>
                  <div
                    className={cn(
                      "animate-rise-in inline-block rounded-2xl px-4 py-2.5 text-left text-[0.92rem] leading-relaxed",
                      l.from === "them"
                        ? "rounded-tl-sm bg-white/[0.07] text-ivory"
                        : "rounded-tr-sm border border-gold/30 bg-gold/10 text-ivory",
                    )}
                  >
                    {l.from === "them" && i === 0 ? (
                      <span className="text-ivory/70">{l.text}</span>
                    ) : (
                      l.text
                    )}
                  </div>
                  {l.tags && l.tags.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap justify-end gap-1">
                      {l.tags.slice(0, 3).map((t) => (
                        <span
                          key={t.label}
                          title={t.description}
                          className={cn(
                            "rounded-full border px-2 py-0.5 font-mono text-[0.7rem] uppercase tracking-wide",
                            NEGATIVE.includes(t.category)
                              ? "border-fall/40 text-fall"
                              : POSITIVE.includes(t.category)
                                ? "border-rise/40 text-rise"
                                : "border-white/15 text-muted-foreground",
                          )}
                        >
                          {NEGATIVE.includes(t.category)
                            ? "▼ "
                            : POSITIVE.includes(t.category)
                              ? "▲ "
                              : ""}
                          {t.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-[0.88rem] text-muted-foreground">
                <Avatar c={c} size={26} />
                <span className="animate-pulse">{first} is thinking…</span>
              </div>
            )}
          </section>
        </div>

        {/* Coach whisper: a fixed two-line slot so tips never resize the room */}
        <div className="mb-3 flex h-[2.75rem] shrink-0 items-start gap-2 px-1 text-[0.88rem] leading-snug text-ivory/75">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
          <span className="line-clamp-2" title={coach}>
            <span className="hud-label mr-1.5 text-[0.7rem] text-gold-soft">Coach</span>
            {coach}
          </span>
        </div>

        {/* Controls / result */}
        {over ? (
          <div className="hud-panel animate-rise-in flex shrink-0 flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
            <div>
              <div className="hud-label text-[0.72rem] text-gold-soft">
                {unlocked ? "Conversation won" : "Conversation over"}
              </div>
              <p className="mt-1 text-sm text-ivory/85">
                {unlocked
                  ? `${first} trusted you with what they know.`
                  : `${first} kept their guard up. Different moves might open them up next time.`}
              </p>
              <div className="mt-2 flex items-center gap-3 text-[0.82rem] text-muted-foreground">
                Trust {relDelta >= 0 ? "+" : ""}
                {relDelta} · Stress {stressDelta >= 0 ? "+" : ""}
                {stressDelta}
              </div>
            </div>
            <HudButton
              sound="open"
              onClick={onEnd}
              className="flex items-center gap-2 rounded-full border border-gold bg-gold/90 px-6 py-3 text-background hover:bg-gold"
            >
              <span className="hud-label text-sm font-semibold">Back to the team</span>
            </HudButton>
          </div>
        ) : (
          <div className="hud-panel shrink-0 rounded-2xl p-3 sm:p-4">
            <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0 sm:pb-0">
              {MOVES.map((m) => {
                const spent = used.includes(m.id);
                return (
                  <HudButton
                    key={m.id}
                    sound={null}
                    disabled={busy || spent}
                    onClick={() => {
                      setUsed((u) => [...u, m.id]);
                      void send(m.text, m);
                    }}
                    className="game-card flex w-36 shrink-0 flex-col items-start gap-1 p-3 text-left disabled:opacity-35 sm:w-auto"
                    title={m.text}
                  >
                    <span className="hud-label text-[0.68rem] text-gold-soft">{m.hint}</span>
                    <span className="text-[0.88rem] leading-snug text-ivory">{m.label}</span>
                    <DeltaChips effects={m.effects} size="xs" />
                  </HudButton>
                );
              })}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const t = draft;
                setDraft("");
                void send(t);
              }}
            >
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Or say it in your own words to ${first}…`}
                className="flex-1 rounded-full border border-white/15 bg-black/30 px-4 py-2.5 text-sm text-ivory placeholder:text-muted-foreground focus:border-gold/60 focus:outline-none"
                aria-label="Your message"
              />
              <HudButton
                type="submit"
                sound={null}
                disabled={busy || !draft.trim()}
                className="grid h-10 w-10 place-items-center rounded-full bg-gold text-background disabled:opacity-40"
                aria-label="Send"
              >
                <Send className="h-4 w-4" />
              </HudButton>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

function Meter({
  label,
  value,
  delta,
  good,
}: {
  label: string;
  value: number;
  delta: number;
  good?: boolean;
}) {
  const positive = good ? delta > 0 : delta < 0;
  return (
    <div className="w-20">
      <div className="flex items-baseline justify-between">
        <span className="hud-label text-[0.68rem] text-muted-foreground">{label}</span>
        <span className="hud-num text-xs text-ivory">
          {value}
          {delta !== 0 && (
            <span className={cn("ml-1 text-[0.72rem]", positive ? "text-rise" : "text-fall")}>
              {delta > 0 ? "+" : ""}
              {delta}
            </span>
          )}
        </span>
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
        <span
          className="block h-full rounded-full transition-[width] duration-700"
          style={{
            width: `${value}%`,
            background: good ? "var(--gold)" : value >= 70 ? "var(--danger)" : "#e0a84a",
          }}
        />
      </div>
    </div>
  );
}
