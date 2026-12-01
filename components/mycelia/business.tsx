import { ClipboardList, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import { shuffled } from "@/engine/grove/variation";
import { MENDS, forestOf, openThreads, type Mend, type Thread, type ThreadId } from "@/engine/grove/forest";
import { cn } from "@/lib/utils";

import { cue } from "./audio";
import { gloom } from "./gloom";
import { ChoiceCard, Dialogue } from "./hud";
import { castRules, type CastId } from "./level1";
import { mistakeStore } from "./levelbar";
import { C } from "./palette";
import type { Run } from "./run";
import { record } from "./sync";
import { panel } from "./ui";

/**
 * Unfinished business from earlier levels: the list in the corner of every later level, and the
 * short conversation that can resolve each piece. Answers are recorded (`$mend`) so the server's
 * replay resolves the same ones; the level's outcome picks them up through `mendStore`.
 */

let mends: Mend[] = [];
const listeners = new Set<() => void>();
export const mendStore = {
  get: () => mends,
  /** A new level attempt: nothing answered yet. */
  reset() {
    mends = [];
    listeners.forEach((l) => l());
  },
  add(m: Mend) {
    mends = [...mends, m];
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};

const resolvedNow = (list: Mend[]) =>
  new Set(
    list
      .filter((m) => MENDS[m.thread].options.find((o) => o.id === m.option)?.quality === "good")
      .map((m) => m.thread),
  );

/** The business still open in the level being played. */
export function useOpenThreads(run: Run | null | undefined): Thread[] {
  const list = useSyncExternalStore(mendStore.subscribe, mendStore.get, mendStore.get);
  if (!run || run.level > 5) return [];
  const done = resolvedNow(list);
  return openThreads(run, run.level).filter((t) => !done.has(t.id));
}

/** Whose business is still open: for a mark over their heads. */
export function useThreadOwners(run: Run | null | undefined): Set<CastId> {
  return new Set(useOpenThreads(run).map((t) => t.owner));
}

/** Top right, under the level's own cards: what's still unfinished, and a way to go back to it. */
export function UnfinishedBusiness({ run }: { run: Run }) {
  const open = useOpenThreads(run);
  const [talking, setTalking] = useState<ThreadId | null>(null);
  // A pill under the level clock; it opens into the list on a click (so it never covers the level).
  const [shut, setShut] = useState(true);
  const total = forestOf(run).threads.filter((t) => t.level < run.level).length;
  if (!total) return null;
  return (
    <>
      <div
        className={cn(
          "pointer-events-none absolute left-1/2 top-16 -translate-x-1/2",
          // Open, it sits over the Gloom's messages; folded, under the level's own panels.
          shut || !open.length ? "z-[25]" : "z-[31]",
        )}
      >
        {shut || !open.length ? (
          open.length > 0 && (
            <button
              type="button"
              onClick={() => setShut(false)}
              className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-[#F2B84B]/60 bg-[rgba(10,32,29,0.9)] px-3 py-1 text-[0.78rem] text-[#F4EBDD] shadow-[0_0_16px_rgba(242,184,75,0.3)] backdrop-blur-md hover:bg-white/10"
            >
              <ClipboardList className="h-3.5 w-3.5 text-[#F2B84B]" /> Unfinished business ({open.length}) ·{" "}
              <span className="text-[#F2B84B]">put it right</span>
            </button>
          )
        ) : (
          <div
            className={cn(panel, "animate-rise-in pointer-events-auto w-[22rem] max-w-[90vw] px-4 py-3")}
            style={{ color: C.ivory }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[0.8rem] font-semibold uppercase tracking-wide text-[#F2B84B]">
                <ClipboardList className="h-4 w-4" /> Unfinished business
              </span>
              <button type="button" onClick={() => setShut(true)} aria-label="Hide" className="text-white/50 hover:text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1 text-[0.75rem] leading-snug text-white/60">
              Left open in earlier levels. Resolve it now and the forest heals a little.
            </p>
            <ul className="mt-2 space-y-1.5">
              {open.map((t) => (
                <li key={t.id} className="flex items-center gap-2 rounded-lg bg-black/25 px-2.5 py-1.5 text-[0.82rem]">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-tight">{MENDS[t.id].title}</span>
                    <span className="block text-[0.72rem] text-white/50">From Level {t.level}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      cue("open");
                      setShut(true);
                      setTalking(t.id);
                    }}
                    className="shrink-0 rounded-full px-3 py-1 text-[0.75rem] font-semibold text-[#0B2B2B]"
                    style={{ background: C.amber }}
                  >
                    Talk to {castRules(t.owner).name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {talking && <MendDialog id={talking} run={run} onClose={() => setTalking(null)} />}
    </>
  );
}

/** One piece of unfinished business, talked through with the mushroom it belongs to. */
function MendDialog({ id, run, onClose }: { id: ThreadId; run: Run; onClose: () => void }) {
  const m = MENDS[id];
  // This run's order, so the answer that resolves it isn't always first.
  const options = shuffled(run.seed ?? null, `mend.${id}`, m.options);
  const [answer, setAnswer] = useState<{ line: string; good: boolean } | null>(null);
  useEffect(() => {
    if (!answer) return;
    const t = setTimeout(onClose, answer.good ? 4200 : 3200);
    return () => clearTimeout(t);
  }, [answer, onClose]);
  const pick = (optionId: string) => {
    const o = m.options.find((x) => x.id === optionId)!;
    record("$mend", { thread: id, option: o.id });
    mendStore.add({ thread: id, option: o.id });
    const tone = o.quality === "good" ? "good" : o.quality === "bad" ? "bad" : "neutral";
    gloom.choice(tone, o.quality === "bad" ? `${m.title}: ${o.line}` : undefined);
    if (o.quality === "good") gloom.mended();
    if (o.quality === "bad") mistakeStore.bad(o.line);
    cue(o.quality === "good" ? "good" : o.quality === "bad" ? "bad" : "click");
    setAnswer({ line: o.quality === "good" ? `${o.line} ${m.resolved}` : o.line, good: o.quality === "good" });
  };
  useEffect(() => {
    if (answer) return;
    // First, so the level's own number keys don't answer something else underneath.
    const key = (e: KeyboardEvent) => {
      const o = options[Number(e.key) - 1];
      if (!o) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      pick(o.id);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  return (
    <div className="pointer-events-none absolute inset-x-4 bottom-4 z-40 flex justify-center">
      <Dialogue
        who={m.owner}
        name={`${castRules(m.owner).name} · ${m.title}`}
        text={answer ? answer.line : m.prompt}
        mood={answer ? (answer.good ? "happy" : "sad") : "calm"}
        label={answer ? (answer.good ? "Resolved" : "Still unfinished") : "What do you say?"}
        onClose={onClose}
        closeLabel={answer ? "Close" : "Not now"}
      >
        {answer ? (
          <ChoiceCard row n={1} title="Carry on" onClick={onClose} />
        ) : (
          options.map((o, i) => <ChoiceCard row key={o.id} n={i + 1} title={o.label} onClick={() => pick(o.id)} />)
        )}
      </Dialogue>
    </div>
  );
}
