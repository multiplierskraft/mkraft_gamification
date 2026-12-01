import { ArrowRight, Check, Leaf, MessageCircle, Target, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { cue } from "./audio";
import { castOf } from "./cast";
import { castRules, type CastId } from "./level1";
import { C } from "./palette";
import { Portrait, type Mood } from "./Portraits";
import { Eyebrow, panel, serif } from "./ui";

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
      className={cn(panel, "pointer-events-auto w-[19rem] px-4 py-3")}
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
          <div className="text-3xl leading-tight" style={serif}>
            {name}
          </div>
          <div className="text-[0.88rem]" style={{ color: C.amber }}>
            {skill}
          </div>
          {about && <p className="mt-2 text-[0.85rem] leading-snug text-white/75">{about}</p>}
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
};

/**
 * The team: a column down the left, or (`row`) a strip across the top. Each shows a
 * portrait, a word for its state and a bar.
 */
export function Roster({ rows, row }: { rows: RosterRow[]; row?: boolean }) {
  return (
    <ul
      className={cn(
        "pointer-events-auto",
        row ? "hidden gap-1.5 rounded-2xl p-1.5 lg:flex" : "hidden w-72 space-y-2 md:block",
      )}
      style={row ? { background: "rgba(10,32,29,0.82)" } : undefined}
    >
      {rows.map((r) => (
        <li
          key={r.id}
          className={cn(
            "flex items-center gap-3 rounded-full border py-1 pl-1",
            row ? "w-40 pr-3" : "pr-4",
            r.active ? "border-[#F2B84B]/80" : "border-transparent",
          )}
          style={{
            color: C.ivory,
            background: row
              ? "rgba(255,255,255,0.04)"
              : "linear-gradient(90deg, rgba(10,32,29,0.9), rgba(10,32,29,0.55))",
          }}
        >
          <Portrait id={r.id} size={row ? 42 : 50} mood={r.mood} lit={r.lit ?? 1} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[0.92rem] font-semibold leading-tight">
              {castRules(r.id).name}
            </div>
            <div
              className="truncate text-[0.76rem] leading-tight"
              style={{ color: r.color ?? "#a9c7c2" }}
            >
              {r.word}
            </div>
            <div className="mt-1">
              <Bar value={r.value} color={r.barColor ?? "#7fd1a3"} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** One line of a checklist. */
export function Step({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3 text-[0.92rem]">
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

/** Right: what to do now, as a checklist. */
export function Objective({
  text,
  steps,
  title = "Current Objective",
  children,
}: {
  text: string;
  steps: [string, boolean][];
  title?: string;
  children?: ReactNode;
}) {
  return (
    <SideCard
      title={title}
      icon={<Target className="h-5 w-5" style={{ color: C.amber }} />}
      className="hidden sm:block"
    >
      <p className="text-[0.9rem] leading-snug text-white/80">{text}</p>
      <ul className="mt-3 space-y-2">
        {steps.map(([label, done]) => (
          <Step key={label} done={done}>
            {label}
          </Step>
        ))}
      </ul>
      {children && <div className="mt-4 border-t border-white/10 pt-3">{children}</div>}
    </SideCard>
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
  return (
    <div
      className="animate-rise-in pointer-events-auto flex w-full max-w-4xl items-center gap-4 rounded-[2rem] border border-white/15 px-4 py-3 backdrop-blur-md"
      style={{ background: "rgba(10,32,29,0.9)", color: C.ivory }}
    >
      <Portrait id={who} size={76} mood={mood} />
      <div className="min-w-0 flex-1">
        <div className="text-xl" style={{ ...serif, color }}>
          {name ?? (who === "elder" ? "The Elder" : castRules(who).name)}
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
}: {
  title: ReactNode;
  line?: ReactNode;
  onClick: () => void;
  /** Bottom row: the key to press, or what the choice does. */
  tag?: ReactNode;
  tone?: "good" | "bad" | "neutral";
  disabled?: boolean;
  picked?: boolean;
}) {
  return (
    <button
      type="button"
      data-choice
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
      [...document.querySelectorAll<HTMLButtonElement>("button[data-choice]")].filter(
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
      const b = (e.target as HTMLElement | null)?.closest?.("button[data-choice]");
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
