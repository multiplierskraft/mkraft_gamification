import { ArrowRight, Check, Leaf, MessageCircle, Sparkles, Target, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { cue } from "./audio";
import { castOf } from "./cast";
import { castRules, type CastId } from "./level1";
import { C } from "./palette";
import { Portrait, type Mood } from "./Portraits";
import { Eyebrow, panel, serif } from "./ui";
import { useStickyMessage } from "./whereabouts";

/**
 * The in-level screen parts every level is built from, so all five look like one game:
 * the title card, the team, the objective, a speaker and the choices.
 */

export function Bar({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
      <div
        className="h-full rounded-full transition-[width] duration-700"
        style={{
          width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`,
          background: color,
        }}
      />
    </div>
  );
}

/** Top left: the level, its name and skill, and an optional line or numbers under it. */
export function LevelTitle({
  n,
  name,
  skill,
  about,
  talking,
  children,
}: {
  n: number;
  name: string;
  skill: string;
  /** A sentence on what to do here. */
  about?: string;
  /** In a conversation the card just says so. */
  talking?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(panel, "pointer-events-auto w-[17rem] px-4 py-3")}
      style={{ color: C.ivory }}
    >
      {talking ? (
        <>
          <div className="flex items-center gap-1.5 text-[0.85rem] text-white/80">
            Level {n} · {name} <Leaf className="h-3.5 w-3.5" style={{ color: "#7fd1a3" }} />
          </div>
          <div className="text-2xl leading-tight" style={serif}>
            In Conversation
          </div>
          {children && <div className="mt-2 border-t border-white/10 pt-2">{children}</div>}
        </>
      ) : (
        <>
          <Eyebrow>Level {n}</Eyebrow>
          <div className="text-[1.65rem] leading-tight" style={serif}>
            {name}
          </div>
          <div className="text-[0.88rem]" style={{ color: C.amber }}>
            {skill}
          </div>
          {about && <p className="mt-1.5 text-[0.8rem] leading-snug text-white/65">{about}</p>}
          {children && <div className="mt-2 border-t border-white/10 pt-2">{children}</div>}
        </>
      )}
    </div>
  );
}

export type RosterRow = {
  id: CastId;
  /** One word for how it feels or where it is ("Shy", "Received", "Hurt"…). */
  word: string;
  /** Colour of that word. */
  color?: string;
  /** 0–1: the bar under the name. */
  value: number;
  barColor?: string;
  mood?: Mood;
  /** 0–1: how lit its portrait is. */
  lit?: number;
  /** The one you're dealing with now. */
  active?: boolean;
  /** Where it stands with you this level, shown on the portrait: spoken with, not yet, or shut down. */
  state?: "done" | "new" | "retry";
};

/**
 * The team: a slim column of portraits down the left (or, with `row`, a strip across the top).
 * Each portrait wears a ring in the colour of how it's doing, with a thin bar under it; the one
 * you're dealing with now opens out with its name and state. Hover any to read it.
 */
export function Roster({ rows, row }: { rows: RosterRow[]; row?: boolean }) {
  return (
    <ul
      className={cn(
        "pointer-events-auto",
        row ? "hidden gap-1.5 rounded-2xl p-1.5 lg:flex" : "hidden flex-col items-start gap-1.5 md:flex",
      )}
      style={row ? { background: "rgba(10,32,29,0.72)" } : undefined}
      aria-label="Your team"
    >
      {rows.map((r) => {
        const ring = r.color ?? "#a9c7c2";
        return (
          <li
            key={r.id}
            className={cn(
              "group relative flex items-center gap-2 rounded-full border p-[3px] transition-all",
              r.active
                ? "border-[#F2B84B]/80 bg-[rgba(10,32,29,0.88)] pr-3.5 shadow-[0_0_18px_rgba(242,184,75,0.25)]"
                : "border-transparent bg-[rgba(10,32,29,0.55)] hover:bg-[rgba(10,32,29,0.88)] hover:pr-3.5",
            )}
            style={{ color: C.ivory }}
            title={`${castRules(r.id).name}: ${r.word}`}
          >
            <span className="relative">
              <span
                className="block rounded-full p-[2px]"
                style={{ background: `conic-gradient(${r.barColor ?? ring} ${Math.round(Math.max(0, Math.min(1, r.value)) * 360)}deg, rgba(255,255,255,0.12) 0)` }}
              >
                <span className="block rounded-full bg-[#0a201d]">
                  <Portrait id={r.id} size={38} mood={r.mood} lit={r.lit ?? 1} />
                </span>
              </span>
              {r.state ? (
                <span
                  className="absolute -bottom-1 -right-1 grid h-[18px] w-[18px] place-items-center rounded-full border-2 border-[#0a201d] text-[10px] font-bold text-[#0B2B2B]"
                  style={{ background: r.state === "done" ? "#7fd1a3" : r.state === "new" ? C.amber : C.coral }}
                  aria-label={r.state === "done" ? "Spoken with" : r.state === "new" ? "Not spoken to yet" : "Shut down"}
                >
                  {r.state === "done" ? "✓" : r.state === "new" ? "•" : "✕"}
                </span>
              ) : (
                <span
                  className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#0a201d]"
                  style={{ background: ring }}
                />
              )}
            </span>
            <span className={cn("min-w-0 leading-tight", r.active ? "block" : "hidden group-hover:block")}>
              <span className="block whitespace-nowrap text-[0.85rem] font-semibold">{castRules(r.id).name}</span>
              <span className="block whitespace-nowrap text-[0.72rem]" style={{ color: ring }}>
                {r.word}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** One line of a checklist. */
export function Step({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 text-[0.84rem]">
      <span
        className={cn(
          "grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors",
          done ? "border-[#F2B84B] bg-[#F2B84B] text-[#0B2B2B]" : "border-white/40",
        )}
      >
        {done && <Check className="h-3 w-3" strokeWidth={3} />}
      </span>
      <span className={done ? "text-white/70" : ""}>{children}</span>
    </li>
  );
}

/** A titled glass card for the right-hand column. */
export function SideCard({
  icon,
  title,
  right,
  children,
  className,
}: {
  icon?: ReactNode;
  title: string;
  /** Top-right corner: a count, usually. */
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(panel, "pointer-events-auto w-80 px-5 py-4", className)}
      style={{ color: C.ivory }}
    >
      <div className="flex items-center gap-2">
        {icon ?? <Leaf className="h-5 w-5" style={{ color: "#7fd1a3" }} />}
        <span className="flex-1 text-xl" style={serif}>
          {title}
        </span>
        {right && <span className="text-[0.9rem] tabular-nums text-white/70">{right}</span>}
      </div>
      <div className="mt-2">{children}</div>
    </div>
  );
}

/**
 * Right: what to do. Always one clear "Now" (the first step not done yet) and how far along you
 * are; the goal and the whole checklist open with "All steps". Anything the level adds (clues,
 * a button) sits underneath.
 */
export function Objective({
  text,
  steps,
  title = "Your goal",
  children,
}: {
  text: string;
  steps: [string, boolean][];
  title?: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const now = steps.findIndex(([, done]) => !done);
  const done = steps.filter(([, d]) => d).length;
  return (
    <div
      className={cn(panel, "pointer-events-auto hidden w-[17.5rem] px-4 py-3 sm:block")}
      style={{ color: C.ivory, background: "rgba(10,32,29,0.78)" }}
    >
      <div className="flex items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-[#F2B84B]/90">
        <Target className="h-3.5 w-3.5" />
        <span className="flex-1">{title}</span>
        <span className="tabular-nums tracking-normal text-white/55">
          {done}/{steps.length}
        </span>
      </div>
      <div className="mt-2 flex gap-1" aria-hidden>
        {steps.map(([label, d], i) => (
          <span
            key={label}
            className={cn(
              "h-1 flex-1 rounded-full",
              d ? "bg-[#F2B84B]" : i === now ? "animate-pulse bg-[#F2B84B]/45" : "bg-white/12",
            )}
          />
        ))}
      </div>
      {now >= 0 ? (
        <div className="mt-2.5 flex gap-2.5 rounded-xl border border-[#F2B84B]/35 bg-[#F2B84B]/[0.08] px-3 py-2">
          <span className="relative mt-1.5 flex h-2 w-2 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#F2B84B] opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#F2B84B]" />
          </span>
          <div className="min-w-0">
            <div className="text-[0.64rem] font-semibold uppercase tracking-[0.18em] text-[#F2B84B]/80">Now</div>
            <div className="text-[0.95rem] font-semibold leading-snug">{steps[now][0]}</div>
          </div>
        </div>
      ) : (
        <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-[#7fd1a3]/35 bg-[#7fd1a3]/10 px-3 py-2 text-[0.92rem] font-semibold">
          <Check className="h-4 w-4 text-[#7fd1a3]" strokeWidth={3} /> All done
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="mt-2 text-[0.75rem] text-white/50 hover:text-white"
        aria-expanded={open}
      >
        {open ? "Hide steps" : "All steps"}
      </button>
      {open && (
        <div className="mt-1.5">
          <p className="text-[0.82rem] leading-snug text-white/70">{text}</p>
          <ul className="mt-2 space-y-1.5">
            {steps.map(([label, d]) => (
              <Step key={label} done={d}>
                {label}
              </Step>
            ))}
          </ul>
        </div>
      )}
      {children && <div className="mt-2.5 border-t border-white/10 pt-2.5 text-[0.88rem]">{children}</div>}
    </div>
  );
}

/** Bottom: who's speaking, with their portrait, and what they say. */
export function Speaker({
  who,
  text,
  name,
  mood,
  children,
  closable,
}: {
  who: CastId | "elder";
  text: ReactNode;
  /** Defaults to the character's name. */
  name?: string;
  mood?: Mood;
  /** Anything under the line: a second voice, tags. */
  children?: ReactNode;
  /** A guidance line you can close: it comes back when what it says changes. */
  closable?: boolean;
}) {
  const color = who === "elder" ? "#bfeec4" : castOf(who).look.glow;
  const [closed, setClosed] = useState<string | null>(null);
  const said = typeof text === "string" ? text : null;
  if (closable && said !== null && closed === said) return null;
  if (who === "elder")
    return (
      <ElderVoice text={text} onClose={closable && said !== null ? () => setClosed(said) : undefined}>
        {children}
      </ElderVoice>
    );
  return (
    <div
      className="animate-rise-in pointer-events-auto flex w-full max-w-4xl items-center gap-4 rounded-[2rem] border border-white/15 px-4 py-3 backdrop-blur-md"
      style={{ background: "rgba(10,32,29,0.9)", color: C.ivory }}
    >
      <Portrait id={who} size={76} mood={mood} />
      <div className="min-w-0 flex-1">
        <div className="text-xl" style={{ ...serif, color }}>
          {name ?? castRules(who).name}
        </div>
        <div className="text-[1.02rem] leading-snug text-white/90">{text}</div>
        {children}
      </div>
      {closable && said !== null && (
        <button
          type="button"
          onClick={() => setClosed(said)}
          aria-label="Close"
          className="grid h-8 w-8 shrink-0 place-items-center self-start rounded-full text-white/60 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

/** A choice as a card: what you'd say, a line under it, and a tag along the bottom. */
export function ChoiceCard({
  title,
  line,
  onClick,
  tag,
  tone = "neutral",
  disabled,
  picked,
  row,
  n,
  passive,
}: {
  title: ReactNode;
  line?: ReactNode;
  onClick: () => void;
  /** Bottom row: the key to press, or what the choice does. In a row: shown on the right. */
  tag?: ReactNode;
  tone?: "good" | "bad" | "neutral";
  disabled?: boolean;
  picked?: boolean;
  /** As a line in a conversation's answer list (see `Dialogue`), not a card. */
  row?: boolean;
  /** Its number key, shown as a badge in a row. */
  n?: number;
  /**
   * On screen while the player walks (not an answer to pick): the arrow keys and Enter stay
   * with walking, so it's left out of the arrow-key highlight. Number keys still work.
   */
  passive?: boolean;
}) {
  if (row)
    return (
      <button
        type="button"
        data-choice={passive ? "passive" : ""}
        onClick={() => {
          cue("choose");
          onClick();
        }}
        disabled={disabled}
        className={cn(
          "group pointer-events-auto flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40",
          "data-[active=true]:border-[#F2B84B] data-[active=true]:bg-[rgba(242,184,75,0.12)]",
          tone === "bad"
            ? "border-[#E86A5A]/45 bg-[rgba(70,22,18,0.55)] hover:border-[#E86A5A]"
            : "border-white/10 bg-white/[0.03] hover:border-[#F2B84B]/70 hover:bg-white/[0.06]",
        )}
        style={{ color: C.ivory }}
      >
        {n !== undefined && (
          <kbd className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/20 bg-black/30 font-sans text-[0.8rem] font-semibold text-white/80 group-data-[active=true]:border-[#F2B84B] group-data-[active=true]:bg-[#F2B84B] group-data-[active=true]:text-[#0B2B2B]">
            {n}
          </kbd>
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-[1.02rem] font-semibold leading-snug">{title}</span>
          {line && <span className="mt-0.5 block text-[0.8rem] leading-snug text-white/55">{line}</span>}
        </span>
        {tag !== undefined && <span className="shrink-0 text-[0.78rem]">{tag}</span>}
        <ArrowRight className="h-4 w-4 shrink-0 opacity-0 transition-opacity group-hover:opacity-70 group-data-[active=true]:opacity-100" />
      </button>
    );
  return (
    <button
      type="button"
      data-choice={passive ? "passive" : ""}
      onClick={() => {
        cue("choose");
        onClick();
      }}
      disabled={disabled}
      className={cn(
        "group pointer-events-auto flex flex-col rounded-2xl border-2 p-3.5 text-left backdrop-blur-md transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0",
        // The one the arrow keys are on: Enter picks it.
        "data-[active=true]:-translate-y-0.5 data-[active=true]:border-[#F2B84B] data-[active=true]:shadow-[0_0_0_3px_rgba(242,184,75,0.35),0_0_24px_rgba(242,184,75,0.3)]",
        tone === "bad"
          ? "border-[#E86A5A]/60 bg-[rgba(70,22,18,0.85)] hover:border-[#E86A5A]"
          : picked
            ? "border-[#F2B84B] bg-[rgba(60,45,15,0.9)]"
            : "border-[#7fd1c7]/25 bg-[rgba(10,32,29,0.9)] hover:border-[#F2B84B] hover:shadow-[0_0_24px_rgba(242,184,75,0.25)]",
      )}
      style={{ color: C.ivory }}
    >
      <div className="flex items-start gap-2">
        <MessageCircle
          className="mt-0.5 h-4 w-4 shrink-0"
          style={{ color: tone === "bad" ? C.coral : C.amber }}
        />
        <span className="text-[0.95rem] font-semibold leading-snug">{title}</span>
      </div>
      {line && (
        <p className="mt-1 hidden flex-1 pl-6 text-[0.82rem] leading-snug text-white/75 lg:block">
          {line}
        </p>
      )}
      {tag !== undefined && (
        <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2 text-[0.8rem]">
          {tag}
          <ArrowRight className="h-4 w-4 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100" />
        </div>
      )}
    </button>
  );
}

/** The tag for a choice picked by number key. */
export const KeyTag = ({ n }: { n: number }) => (
  <span className="flex items-center gap-1.5 text-white/55">
    <kbd className="rounded border border-white/25 px-1.5 text-[0.7rem]">{n}</kbd> to choose
  </span>
);

/** The tag for a choice that shows what it does (relaxed mode). */
export const EffectTag = ({ good, children }: { good: boolean; children: ReactNode }) => (
  <span
    className="flex items-center gap-1.5 font-semibold"
    style={{ color: good ? "#7fd1a3" : C.coral }}
  >
    <Leaf className="h-4 w-4" /> {children}
  </span>
);

/** A row of segments filled from the left: levels done, tasks done. */
export function Segments({ done, total }: { done: number; total: number }) {
  return (
    <div className="flex gap-1">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className="h-2.5 flex-1 rounded-full"
          style={{ background: i < done ? "#4fd68a" : "rgba(255,255,255,0.1)" }}
        />
      ))}
    </div>
  );
}

/**
 * Keys for the answers on screen, in every level: when answer cards appear the first is
 * highlighted; the arrow keys move along them and Enter picks the highlighted one. Moving the
 * mouse over a card highlights it too. Works on any `ChoiceCard` (they carry `data-choice`),
 * in the order they appear. While a Yes/No dialog is open, it leaves the keys to the dialog.
 */
export function ChoiceKeys() {
  useEffect(() => {
    let active = 0;
    let sig = "";
    const cards = () =>
      [...document.querySelectorAll<HTMLButtonElement>("button[data-choice]:not([data-choice=passive])")].filter(
        (b) => !b.disabled && b.offsetParent !== null,
      );
    const paint = (list: HTMLButtonElement[]) =>
      list.forEach((b, i) => (b.dataset.active = String(i === active)));
    // New answers on screen: start again from the first.
    const sync = () => {
      const list = cards();
      const next = list.map((b) => b.textContent ?? "").join("|");
      if (next !== sig) {
        sig = next;
        active = 0;
      }
      if (active >= list.length) active = 0;
      paint(list);
    };
    const obs = new MutationObserver(sync);
    // Cards come and go with their panels (not styles: labels move every frame).
    obs.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["disabled"] });
    sync();
    const over = (e: PointerEvent) => {
      const b = (e.target as HTMLElement | null)?.closest?.("button[data-choice]:not([data-choice=passive])");
      if (!b) return;
      const list = cards();
      const i = list.indexOf(b as HTMLButtonElement);
      if (i >= 0 && i !== active) {
        active = i;
        paint(list);
      }
    };
    const key = (e: KeyboardEvent) => {
      if (document.querySelector("[role=alertdialog]")) return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      const list = cards();
      if (!list.length) return;
      const step =
        e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (step) {
        active = (active + step + list.length) % list.length;
        paint(list);
        // (No scrollIntoView: it would scroll the world's clipped container and hide the 3D view.)
        cue("click");
      } else if (e.key === "Enter") {
        // A panel can say what Enter does once it's ready (e.g. "Test" with three causes picked).
        const main = document.querySelector<HTMLButtonElement>("button[data-enter-default]:not(:disabled)");
        (main ?? list[Math.min(active, list.length - 1)]).click();
      } else return;
      // These keys belong to the answers now: not to walking, and not to the page.
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerover", over);
    return () => {
      obs.disconnect();
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerover", over);
    };
  }, []);
  return null;
}

/**
 * A conversation: who's speaking and what they said (the focus), then your answers as a list
 * underneath. Arrows move along the answers, Enter or a number picks one, and "Step away" (Esc)
 * leaves the conversation when there's a way out.
 */
export function Dialogue({
  who,
  name,
  text,
  mood,
  aside,
  label = "Your answer",
  note,
  onClose,
  closeLabel = "Step away",
  children,
}: {
  who: CastId | "elder";
  /** Defaults to the character's name. */
  name?: ReactNode;
  /** What they said: the main line. */
  text: ReactNode;
  mood?: Mood;
  /** Under their line: a second voice, how they feel, what they said before. */
  aside?: ReactNode;
  /** Over the answers. */
  label?: ReactNode;
  /** A hint between their line and your answers. */
  note?: ReactNode;
  /** Leaves the conversation (also on Escape); none: you have to answer. */
  onClose?: () => void;
  closeLabel?: string;
  children: ReactNode;
}) {
  const color = who === "elder" ? "#bfeec4" : castOf(who).look.glow;
  useEffect(() => {
    if (!onClose) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("[role=alertdialog]")) return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div
      className="animate-rise-in pointer-events-auto w-full max-w-3xl overflow-hidden rounded-[1.6rem] border border-white/15 shadow-[0_18px_50px_rgba(0,0,0,0.45)] backdrop-blur-md"
      style={{ background: "rgba(8,26,24,0.95)", color: C.ivory }}
      role="dialog"
      aria-label={typeof name === "string" ? name : who === "elder" ? "The Elder" : castRules(who).name}
    >
      <div className="flex items-start gap-4 px-5 pb-3 pt-4">
        <Portrait id={who} size={64} mood={mood} />
        <div className="min-w-0 flex-1">
          <div className="text-[1.05rem]" style={{ ...serif, color }}>
            {name ?? (who === "elder" ? "The Elder" : castRules(who).name)}
          </div>
          <p className="mt-0.5 text-[1.22rem] font-medium leading-snug text-white">{text}</p>
          {aside}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 text-[0.8rem] text-white/70 hover:border-white/40 hover:text-white"
          >
            {closeLabel}
            <kbd className="rounded border border-white/25 px-1 font-sans text-[0.68rem]">Esc</kbd>
          </button>
        )}
      </div>
      {note && <div className="mx-5 mb-2 text-[0.85rem] leading-snug text-white/70">{note}</div>}
      <div className="border-t border-white/10 bg-black/25 px-3 pb-3 pt-2">
        <div className="mb-1.5 flex items-center justify-between px-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-[#F2B84B]/85">
          <span>{label}</span>
          <span className="hidden normal-case tracking-normal text-white/40 sm:inline">
            ↑ ↓ to choose · Enter to answer
          </span>
        </div>
        <div className="grid gap-1.5">{children}</div>
      </div>
    </div>
  );
}

/**
 * The Elder, guiding you: not a chat box but a voice from the forest. The spirit floats in a
 * soft halo, and the words glow in the storybook serif.
 */
/**
 * Anything the game tells the player (a hint, what to do next, what just happened): said by the
 * Elder, in the Elder's voice box. It stays until you close it, it's replaced, or you walk away.
 */
export function HintPill({ text }: { text: string }) {
  const [shown, close] = useStickyMessage(text ? { key: text, text } : null);
  if (!shown) return null;
  return <ElderVoice key={shown.key} text={shown.text} onClose={close} />;
}

export function ElderVoice({ text, onClose, children }: { text: ReactNode; onClose?: () => void; children?: ReactNode }) {
  return (
    <div className="animate-float pointer-events-auto relative mx-auto flex w-full max-w-2xl items-center gap-4 py-2 pl-3 pr-5">
      {/* The glow it speaks from. */}
      <div
        className="absolute inset-0 -z-10 rounded-[2.5rem]"
        style={{
          background:
            "radial-gradient(ellipse 60% 120% at 12% 50%, rgba(191,238,196,0.30), transparent 70%), linear-gradient(90deg, rgba(8,34,30,0.82), rgba(8,34,30,0.45) 70%, rgba(8,34,30,0.15))",
          boxShadow: "0 0 60px rgba(127,209,163,0.18), inset 0 0 0 1px rgba(191,238,196,0.16)",
        }}
        aria-hidden
      />
      <div className="relative shrink-0">
        <span className="absolute -inset-3 animate-pulse rounded-full bg-[#bfeec4]/25 blur-xl" aria-hidden />
        <span className="absolute -inset-1 rounded-full border border-[#bfeec4]/40" aria-hidden />
        <Portrait id="elder" size={62} mood="happy" />
        <Sparkles className="absolute -right-2 -top-1 h-4 w-4 text-[#ffe7a8] drop-shadow-[0_0_6px_rgba(255,231,168,0.9)]" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-[#bfeec4]/80">
          The Elder guides you
        </div>
        <p
          className="mt-0.5 text-[1.12rem] leading-snug text-[#f3fbef]"
          style={{ ...serif, fontWeight: 500, textShadow: "0 0 18px rgba(191,238,196,0.45)" }}
        >
          {text}
        </p>
        {children}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="grid h-7 w-7 shrink-0 place-items-center self-start rounded-full text-white/45 hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
