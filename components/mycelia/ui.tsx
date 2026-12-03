import { Award, Ghost, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";

import { cue } from "./audio";
import { T } from "@/engine/grove/tuning";

import { GLOOM, gloom } from "./gloom";
import { castRules, type CastId } from "./level1";
import { Portrait } from "./Portraits";
import { pauseStore } from "./sync";
import { useStickyMessage } from "./whereabouts";
import { C } from "./palette";

/** Shared pieces every Mycelia level's screens are built from. */

export const panel =
  "rounded-2xl border border-white/10 bg-[rgba(10,32,29,0.82)] shadow-[0_10px_40px_rgba(0,0,0,0.35)] backdrop-blur-md";

/** The storybook display face for headings. */
export const serif = { fontFamily: "var(--font-fraunces), Georgia, 'Times New Roman', serif", fontWeight: 600 };

export function Modal({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="absolute inset-0 z-30 grid place-items-center overflow-y-auto bg-black/55 p-4 backdrop-blur-[2px]">
      <div
        className={cn(
          panel,
          "animate-rise-in my-6 w-full p-6 sm:p-8",
          wide ? "max-w-2xl" : "max-w-lg",
        )}
        style={{ color: C.ivory, background: "rgba(8,28,26,0.92)" }}
        role="dialog"
      >
        {children}
      </div>
    </div>
  );
}

export const Eyebrow = ({ children }: { children: ReactNode }) => (
  <div
    className="text-[0.72rem] font-semibold uppercase tracking-[0.18em]"
    style={{ color: C.amber }}
  >
    {children}
  </div>
);

export const Primary = ({
  children,
  onClick,
  autoFocus,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  autoFocus?: boolean;
  disabled?: boolean;
}) => (
  <button
    type="button"
    onClick={() => {
      cue("click");
      onClick();
    }}
    autoFocus={autoFocus}
    disabled={disabled}
    className="rounded-full px-6 py-2.5 text-sm font-semibold text-[#0B2B2B] shadow-[0_0_24px_rgba(242,184,75,0.35)] transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40"
    style={{ background: `linear-gradient(180deg, #ffd98a, ${C.amber})` }}
  >
    {children}
  </button>
);

export function ChoiceButton({
  label,
  hint,
  onClick,
  disabled,
  picked,
}: {
  label: string;
  hint?: string;
  onClick: () => void;
  disabled?: boolean;
  picked?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex items-center gap-2 rounded-full border px-4 py-2 text-left text-[0.92rem] transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        picked
          ? "border-[#F2B84B] bg-[#F2B84B]/20"
          : "border-white/20 bg-white/5 hover:border-[#F2B84B] hover:bg-[#F2B84B]/15",
      )}
    >
      {hint && (
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/10 text-[0.7rem] text-white/70">
          {hint}
        </span>
      )}
      {label}
    </button>
  );
}

export type ToastItem = {
  key: number;
  text: string;
  tone: "good" | "bad" | "neutral";
  points?: number;
};

/** A small × that closes a message. */
export const CloseX = ({ onClick, label = "Close" }: { onClick: () => void; label?: string }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className="pointer-events-auto -mr-1 grid h-6 w-6 shrink-0 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
  >
    <X className="h-3.5 w-3.5" />
  </button>
);

/**
 * What just happened and why: a coaching line, with the points it earned or cost. Stays until
 * closed, replaced, or you walk away from where it appeared.
 */
export function Toast({ item }: { item: ToastItem | null }) {
  const [shown, close] = useStickyMessage(item);
  useEffect(() => {
    if (item && item.tone !== "neutral") cue(item.tone);
  }, [item]);
  if (!shown) return null;
  return (
    <div
      key={shown.key}
      className="animate-rise-in pointer-events-auto flex max-w-xl items-center gap-3 rounded-full border px-4 py-2 text-sm backdrop-blur-md"
      style={{
        color: C.ivory,
        borderColor:
          shown.tone === "good"
            ? "#7fd1a3"
            : shown.tone === "bad"
              ? C.coral
              : "rgba(255,255,255,0.15)",
        background:
          shown.tone === "good"
            ? "rgba(30,80,55,0.7)"
            : shown.tone === "bad"
              ? "rgba(90,30,25,0.7)"
              : "rgba(0,0,0,0.5)",
      }}
      role="status"
    >
      {shown.points ? (
        <span
          className="text-lg font-bold tabular-nums"
          style={{ color: shown.points > 0 ? "#9be3b8" : "#ffb3a8" }}
        >
          {shown.points > 0 ? `+${shown.points}` : shown.points}
        </span>
      ) : null}
      <span>{shown.text}</span>
      <CloseX onClick={close} />
    </div>
  );
}

/** Before a level: what it's about, the goal, and how to play it. */
export function LevelBrief({
  level,
  name,
  skill,
  story,
  goal,
  how,
  posts,
  hidden = [],
  standing = [],
  onStart,
}: {
  /** Where things stand coming into this level, from the run. */
  standing?: string[];
  level: number;
  name: string;
  skill: string;
  story: string[];
  goal: string;
  how: [string, string][];
  /** Why each mushroom is where it is this level. */
  posts?: Partial<Record<CastId, string>>;
  /** Ones still hiding: the brief doesn't give their places away. */
  hidden?: CastId[];
  onStart: () => void;
}) {
  return (
    <Modal wide>
      <Eyebrow>
        Level {level} of 5 · {skill}
      </Eyebrow>
      <h1 className="mt-2 text-3xl leading-tight" style={serif}>
        {name}
      </h1>
      {story.map((p) => (
        <p key={p} className="mt-2.5 text-[0.95rem] leading-relaxed text-white/80">
          {p}
        </p>
      ))}
      {standing.length > 0 && (
        <div className="mt-3 rounded-xl border border-white/10 bg-white/5 p-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-white/60">Where you stand</div>
          <ul className="mt-1 space-y-0.5 text-[0.86rem] leading-snug text-white/80">
            {standing.map((x) => (
              <li key={x}>· {x}</li>
            ))}
          </ul>
        </div>
      )}
      <div
        className="mt-4 rounded-xl border p-3"
        style={{ borderColor: `${C.amber}66`, background: `${C.amber}12` }}
      >
        <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: C.amber }}>
          Your goal
        </div>
        <p className="mt-1 text-[0.95rem]">{goal}</p>
      </div>
      {posts && (
        <div className="mt-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-white/60">
            Where everyone is
          </div>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {(Object.keys(posts) as CastId[]).map((id) => (
              <li key={id} className="flex items-center gap-2.5 text-[0.84rem] leading-snug">
                <Portrait id={id} size={32} mood={hidden.includes(id) ? "sad" : "calm"} />
                <span>
                  <b>{castRules(id).name}</b>{" "}
                  <span className="text-white/70">
                    {hidden.includes(id) ? "Hiding somewhere in the forest around the glade." : posts[id]}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {how.map(([title, text]) => (
          <li key={title} className="rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="text-sm font-semibold">{title}</div>
            <div className="text-[0.84rem] leading-snug text-white/70">{text}</div>
          </li>
        ))}
      </ul>
      {GLOOM[level] && (
        <div className="mt-4 flex gap-3 rounded-xl border border-[#E86A5A]/40 bg-[rgba(40,12,10,0.5)] p-3">
          <Ghost className="mt-0.5 h-5 w-5 shrink-0 text-[#ffb3a6]" />
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-[#ffb3a6]">
              Watch out: {GLOOM[level].creature}
            </div>
            <p className="mt-1 text-[0.86rem] leading-snug text-white/80">{GLOOM[level].brief}</p>
          </div>
        </div>
      )}
      <div className="mt-5 flex justify-end">
        <Primary
          onClick={() => {
            cue("begin");
            onStart();
          }}
          autoFocus
        >
          Begin
        </Primary>
      </div>
    </Modal>
  );
}

/** Badges won in the level just played, before the run is saved: so the top bar lights them at once. */
let fresh: string[] = [];
const badgeListeners = new Set<() => void>();
export const badgeStore = {
  get: () => fresh,
  add(id: string) {
    if (fresh.includes(id)) return;
    fresh = [...fresh, id];
    badgeListeners.forEach((l) => l());
  },
  clear() {
    if (!fresh.length) return;
    fresh = [];
    badgeListeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    badgeListeners.add(l);
    return () => void badgeListeners.delete(l);
  },
};

/** After a level: the headline, the numbers, what they mean, and any badge. */
export function LevelResults({
  level,
  name,
  won,
  title,
  line,
  stats,
  notes,
  badge,
  onNext,
}: {
  level: number;
  name: string;
  won: boolean;
  title: string;
  line: string;
  stats: [string, string][];
  notes: ReactNode[];
  badge?: { name: string; how: string };
  onNext: () => void;
}) {
  useEffect(() => cue(badge ? "badge" : won ? "good" : "bad"), [badge, won]);
  useEffect(() => {
    if (badge) badgeStore.add(badge.name);
  }, [badge]);
  return (
    <Modal wide>
      <Eyebrow>
        Level {level} · {name} · {won ? "complete" : "over"}
      </Eyebrow>
      <h2 className="mt-2 text-3xl leading-tight" style={serif}>
        {title}
      </h2>
      <p className="mt-2 text-[0.95rem] leading-relaxed text-white/80">{line}</p>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map(([k, v]) => (
          <div key={k} className="rounded-xl border border-white/10 bg-white/5 p-3 text-center">
            <div className="text-2xl font-semibold tabular-nums" style={{ color: C.amber }}>
              {v}
            </div>
            <div className="text-[0.75rem] text-white/60">{k}</div>
          </div>
        ))}
      </div>
      {notes.length > 0 && (
        <ul className="mt-4 space-y-1.5 text-[0.9rem] text-white/85">
          {notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
      {badge && (
        <div
          className="mt-4 flex items-center gap-3 rounded-xl border p-3"
          style={{ borderColor: `${C.amber}88`, background: `${C.amber}14` }}
        >
          <Award className="h-8 w-8 shrink-0" style={{ color: C.amber }} />
          <div>
            <div className="font-semibold">Badge earned: {badge.name}</div>
            <div className="text-[0.82rem] text-white/70">{badge.how}</div>
          </div>
        </div>
      )}
      <div className="mt-6 flex justify-end">
        <Primary onClick={onNext} autoFocus>
          Write in the Spore Log
        </Primary>
      </div>
    </Modal>
  );
}

/** One journal entry after each level, saved with the run: the player, the report and the facilitator see it. */
export function SporeLogModal({
  question,
  help,
  onDone,
}: {
  question: string;
  help: string;
  onDone: (reflection?: string) => void;
}) {
  const [text, setText] = useState("");
  return (
    <Modal>
      <Eyebrow>Spore Log · your journal</Eyebrow>
      <h2 className="mt-2 text-2xl leading-tight" style={serif}>
        {question}
      </h2>
      <p className="mt-2 text-[0.88rem] text-white/70">{help}</p>
      <p className="mt-1 text-[0.78rem] text-white/45">
        It goes into your final report and its reflection. Your facilitator can read it too.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        autoFocus
        className="mt-3 w-full rounded-xl border border-white/15 bg-black/30 p-3 text-[0.95rem] text-white outline-none focus:border-[#F2B84B]"
        style={{ fontFamily: "Caveat, 'Segoe Print', cursive", fontSize: "1.2rem" }}
        placeholder="Write a few lines…"
      />
      <div className="mt-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onDone()}
          className="text-sm text-white/60 hover:text-white"
        >
          Skip
        </button>
        <Primary onClick={() => onDone(text.trim() || undefined)}>Save and continue</Primary>
      </div>
    </Modal>
  );
}

/** Top-left frame for a level's live status: which level, the goal, and the level's own parts. */
export function LevelHud({
  level,
  goal,
  children,
}: {
  level: string;
  goal: string;
  children: ReactNode;
}) {
  const [n, name] = level.split(" · ");
  return (
    <div className={cn(panel, "pointer-events-auto max-w-sm px-4 py-3")} style={{ color: C.ivory }}>
      <Eyebrow>{n}</Eyebrow>
      {name && (
        <div className="text-2xl leading-tight" style={serif}>
          {name}
        </div>
      )}
      <div className="mt-1.5 text-[0.92rem] font-semibold leading-snug text-white/90">{goal}</div>
      {children}
    </div>
  );
}

/** The short headline shown while the camera turns to the Heartwood at a level's end. */
/**
 * The Heartwood wakes (or doesn't): a short scene with one line, so it plays by itself and the
 * results follow on their own after `ms`. The reading was done on the end card before it.
 * Enter, Space or a click skips ahead.
 */
export function EndBanner({ text, ms, onNext }: { text: string; ms: number; onNext: () => void }) {
  // The latest callback, so a re-render of the scene doesn't restart the wait.
  const next = useRef(onNext);
  useEffect(() => {
    next.current = onNext;
  });
  useEffect(() => {
    const id = setTimeout(() => next.current(), ms);
    return () => clearTimeout(id);
  }, [ms]);
  useContinueKey(true, onNext);
  return (
    <>
      {/* Anywhere on the scene skips ahead. */}
      <button
        type="button"
        aria-label="Skip to the results"
        data-continue
        className="absolute inset-0 z-20 cursor-pointer bg-transparent"
        onClick={onNext}
      />
      <div className="pointer-events-none absolute inset-x-0 top-16 z-30 flex justify-center px-4">
        <div
          className="animate-rise-in overflow-hidden rounded-full border border-white/10 bg-black/45 backdrop-blur-md"
          style={{ color: C.ivory }}
        >
          <p className="px-6 pb-2.5 pt-3 text-center text-lg font-semibold">{text}</p>
          {/* How long until the results: fills as the scene plays. */}
          <div className="h-[3px] w-full bg-white/10">
            <div
              className="animate-wake-fill h-full origin-left"
              style={{ animationDuration: `${ms}ms`, background: C.amber }}
            />
          </div>
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-8 z-30 flex justify-center">
        <span className="animate-fade-in rounded-full bg-black/35 px-3 py-1 text-[0.75rem] text-white/60">
          Results in a moment · Enter or click to skip
        </span>
      </div>
    </>
  );
}

/**
 * Enter or Space moves on once `on`, but not in the first 600 ms (a key still held from the
 * last choice can't skip ahead). A focused button handles its own Enter, so those are left alone.
 */
function useContinueKey(on: boolean, onNext: () => void) {
  // The latest callback: a re-render mustn't re-arm the 600 ms guard.
  const next = useRef(onNext);
  useEffect(() => {
    next.current = onNext;
  });
  useEffect(() => {
    if (!on) return;
    const armedAt = performance.now() + 600;
    const key = (e: KeyboardEvent) => {
      if (e.repeat || performance.now() < armedAt) return;
      if (e.key !== "Enter" && e.key !== " ") return;
      const t = e.target as HTMLElement | null;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
      // Our own Continue button, focused, clicks itself. Any other focused button (left over from
      // the last choice, or the dev panel) mustn't take the Enter instead.
      if (t instanceof HTMLButtonElement && t.closest("[data-continue]")) return;
      e.preventDefault();
      cue("click");
      next.current();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [on]);
}

/**
 * The level is over, and the last moment stays readable: the outcome in one line, the last
 * things that happened, and Continue. Nothing moves on until the player presses it.
 */
export function OutroCard({
  eyebrow,
  title,
  recent,
  onNext,
}: {
  eyebrow: string;
  title: string;
  recent: { text: string; tone: "good" | "bad" | "neutral"; gloom?: boolean }[];
  onNext: () => void;
}) {
  // The button arms after a moment, so an Enter from the last choice can't skip the card.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setArmed(true), 600);
    return () => clearTimeout(id);
  }, []);
  useContinueKey(true, onNext);
  const edge = { good: C.moss, bad: C.coral, neutral: "rgba(255,255,255,0.35)" };
  return (
    <div className="absolute inset-0 z-30 grid place-items-center overflow-y-auto bg-black/35 p-4">
      <div
        className={cn(panel, "animate-rise-in w-full max-w-xl p-6 sm:p-7")}
        style={{ color: C.ivory, background: "rgba(8,28,26,0.92)" }}
        role="dialog"
        aria-live="polite"
        data-continue
      >
        <Eyebrow>{eyebrow}</Eyebrow>
        <h2 className="mt-2 text-2xl leading-tight" style={serif}>
          {title}
        </h2>
        {recent.length > 0 && (
          <div className="mt-4">
            <div className="text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-white/45">
              What just happened
            </div>
            <ul className="mt-2 grid gap-2">
              {recent.map((r, i) => (
                <li
                  key={i}
                  className={cn(
                    "rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[0.92rem] leading-snug",
                    i === recent.length - 1 || r.gloom ? "text-white/95" : "text-white/60",
                  )}
                  style={{ borderLeft: `3px solid ${edge[r.tone]}` }}
                >
                  {r.gloom && (
                    <span
                      className="mr-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.14em]"
                      style={{ color: r.tone === "bad" ? "#F4A497" : "#bfeec4" }}
                    >
                      The Gloom ·
                    </span>
                  )}
                  {r.text}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-6 flex items-center justify-end gap-3">
          <span className="text-[0.78rem] text-white/45">Take your time.</span>
          <Primary autoFocus={armed} disabled={!armed} onClick={onNext} key={armed ? "on" : "off"}>
            Continue <span className="ml-1 opacity-60">(Enter)</span>
          </Primary>
        </div>
      </div>
    </div>
  );
}

/**
 * Asks before something that can't be undone. Yes and No buttons; Escape or a click outside
 * means No. No is focused first, so Enter doesn't confirm by accident.
 */
export function ConfirmDialog({
  title,
  text,
  yes,
  no = "No, keep going",
  onYes,
  onNo,
}: {
  title: string;
  text: string;
  yes: string;
  no?: string;
  onYes: () => void;
  onNo: () => void;
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onNo();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onNo]);
  // On the page itself, not inside the panel that opened it (which may be narrow or centred).
  return createPortal(
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-black/60 p-4 text-left backdrop-blur-[2px]"
      onClick={(e) => e.target === e.currentTarget && onNo()}
    >
      <div
        className={cn(panel, "animate-rise-in w-full max-w-md p-6")}
        style={{ color: C.ivory, background: "rgba(8,28,26,0.97)" }}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
      >
        <h2 id="confirm-title" className="text-2xl" style={serif}>
          {title}
        </h2>
        <p className="mt-2 text-[0.95rem] leading-snug text-white/80">{text}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            autoFocus
            onClick={onNo}
            className="rounded-full border border-white/20 bg-white/5 px-5 py-2 text-[0.9rem] hover:bg-white/10"
          >
            {no}
          </button>
          <button
            type="button"
            onClick={onYes}
            className="rounded-full bg-[#d9604f] px-5 py-2 text-[0.9rem] font-semibold text-white hover:bg-[#e2705f]"
          >
            {yes}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Over everything while a facilitator has paused play: the level clock has stopped, and keys
 * and clicks are held until they resume.
 */
export function PauseOverlay() {
  const s = useSyncExternalStore(pauseStore.subscribe, pauseStore.get, pauseStore.get);
  useEffect(() => {
    if (!s.paused) return;
    // Keys too: the levels listen on the window, so stop them first, in the capture phase.
    const hold = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      e.preventDefault();
    };
    // (Key-ups go through, so a key held when the pause began doesn't stay stuck down.)
    window.addEventListener("keydown", hold, true);
    return () => window.removeEventListener("keydown", hold, true);
  }, [s.paused]);
  if (!s.paused) return null;
  const who =
    s.by === "you"
      ? "Your facilitator has paused your game."
      : s.by === "org"
        ? "Your facilitator has paused the game for your group."
        : "Your facilitator has paused the game for everyone.";
  return (
    <div
      className="absolute inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-sm"
      role="alertdialog"
      aria-live="assertive"
      aria-label="Paused"
    >
      <div className={cn(panel, "animate-rise-in max-w-md p-7 text-center")} style={{ color: C.ivory }}>
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center gap-1.5 rounded-full border border-[#F2B84B]/50">
          <span className="h-5 w-1.5 rounded bg-[#F2B84B]" />
          <span className="h-5 w-1.5 rounded bg-[#F2B84B]" />
        </div>
        <h2 className="text-3xl" style={serif}>
          Paused
        </h2>
        <p className="mt-2 text-[0.95rem] text-white/80">{who}</p>
        <p className="mt-1 text-[0.85rem] text-white/55">
          The clock has stopped. You&apos;ll carry on from here when they resume.
        </p>
      </div>
    </div>
  );
}

/**
 * Blasted out by the Gloom. After the burst, the game holds: what happened, the poor choices
 * that fed them (with what each one taught), and how to keep them off next time. Then the level
 * ends as it stands: players can't restart a level (only a facilitator can, from the admin screen).
 */
export function BlastOverlay() {
  const g = useSyncExternalStore(gloom.subscribe, gloom.get, gloom.get);
  const [show, setShow] = useState<number | null>(null);
  useEffect(() => {
    if (!g.blasted) return setShow(null);
    // Continued past it: keys belong to the screens after it again.
    if (g.blastDone) return;
    cue("hurt");
    let armedAt = Infinity;
    // Let the burst play first.
    const id = setTimeout(() => {
      armedAt = performance.now() + 600;
      setShow(g.blasted);
    }, 1700);
    // Everything waits; once the explanation has been up a moment, Enter or Space continues.
    const hold = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      e.preventDefault();
      if (performance.now() >= armedAt && (e.key === "Enter" || e.key === " ") && !e.repeat) {
        cue("click");
        gloom.endAfterBlast();
      }
    };
    window.addEventListener("keydown", hold, true);
    return () => {
      clearTimeout(id);
      window.removeEventListener("keydown", hold, true);
    };
  }, [g.blasted, g.blastDone]);
  if (!g.blasted || g.blastDone || show !== g.blasted) return null;
  const creature = GLOOM[g.level]?.creature ?? "The Gloom";
  return (
    <div
      className="absolute inset-0 z-[65] grid place-items-center overflow-y-auto bg-black/60 p-4 backdrop-blur-[2px]"
      role="alertdialog"
      aria-modal="true"
      aria-label="Blasted out"
    >
      <div
        className={cn(panel, "animate-rise-in my-4 w-full max-w-lg border-[#E86A5A]/50 p-6 sm:p-7")}
        style={{ color: C.ivory, background: "rgba(40,12,10,0.96)" }}
      >
        <div className="text-[0.75rem] font-semibold uppercase tracking-[0.2em] text-[#F4A497]">
          The Gloom won this round
        </div>
        <h2 className="mt-1 text-3xl" style={serif}>
          Blasted out!
        </h2>
        <p className="mt-2 text-[0.95rem] leading-snug text-white/85">
          {creature} gathered around you, one for every poor choice that wasn&apos;t made up for. With{" "}
          {T.blastAt} already circling, one more was too many: they closed in and blew you out of the
          level. The level is over, and it counts as it stands.
        </p>
        {g.fed.length > 0 && (
          <div className="mt-4">
            <div className="text-[0.8rem] font-semibold text-white/70">What fed them</div>
            <ol className="mt-1.5 space-y-1.5">
              {g.fed.map((line, i) => (
                <li key={i} className="flex gap-2 rounded-lg bg-black/30 px-3 py-2 text-[0.85rem] leading-snug text-white/85">
                  <span className="font-semibold text-[#F4A497]">{i + 1}.</span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
        <div className="mt-4 rounded-lg border border-[#7fd1a3]/30 bg-[#7fd1a3]/10 px-3 py-2 text-[0.85rem] leading-snug text-white/85">
          <b className="text-[#bfeec4]">In the next level:</b> every good choice drives one of them away. When the
          warning says the Gloom is at its limit, make your next choice a good one.
        </div>
        <div className="mt-5 flex items-center justify-end gap-3">
          <span className="text-[0.78rem] text-white/45">Take your time.</span>
          <Primary onClick={() => gloom.endAfterBlast()}>
            Continue <span className="ml-1 opacity-60">(Enter)</span>
          </Primary>
        </div>
      </div>
    </div>
  );
}
