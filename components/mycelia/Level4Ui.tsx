import { T } from "@/engine/grove/tuning";
import { useFrame } from "@react-three/fiber";
import { Check, Search, Sprout } from "lucide-react";
import { useEffect, useMemo, type ReactNode, type RefObject } from "react";
import * as THREE from "three";

import { cn } from "@/lib/utils";

import {
  ChoiceCard,
  EffectTag,
  KeyTag,
  LevelTitle,
  Objective as ObjectiveCard,
  Roster as TeamRoster,
  SideCard,
  type RosterRow,
} from "./hud";
import { CAST_RULES, castRules, type CastId } from "./level1";
import {
  MAX_PICKS,
  READINGS,
  causesFor,
  clueUnlocked,
  cluesLeft,
  evidenceFor,
  testsLeft,
  type CauseId,
  type Lab,
} from "./level4";
import { heightAt } from "./map";
import { C } from "./palette";
import { LEVEL4, type FieldClue } from "./placements";
import { PROFILES } from "./profiles";
import type { Run } from "./run";
import { Eyebrow, panel, serif } from "./ui";

/** The last thing you looked at or asked about, for the detail card. */
export type Latest = { kind: "field"; id: string } | { kind: "ask"; id: CastId } | null;

/** Number keys pick a choice; skipped while typing in a field. */
function useKeys(on: ((e: KeyboardEvent) => void) | null) {
  useEffect(() => {
    if (!on) return;
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))
        return;
      on(e);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [on]);
}

/** Top left: the level card, with the tests left and the points. */
export function TitleCard({ s }: { s: Lab }) {
  return (
    <LevelTitle
      n={4}
      name="Spore Logic"
      skill="Problem Solving"
      about="Investigate the forest, collect clues, and discover what is causing the corruption."
    >
      <div className="flex items-center justify-between text-[0.82rem]">
        <span className="tabular-nums">
          {testsLeft(s)} test{testsLeft(s) === 1 ? "" : "s"} left
        </span>
        <span className="font-semibold tabular-nums" style={{ color: C.amber }}>
          {s.points} pts
        </span>
      </div>
    </LevelTitle>
  );
}

/** Mushrooms that don't trust you keep their reading, until you ask the whole grove. */
const guarded = (s: Lab, run: Run, id: CastId) =>
  run.trust[id] < T.shareBelow && !s.askedAll && !s.readings.includes(id);

/** Left: the five, by their first trait, or holding back; bars are how much each trusts you. */
export function Roster({ s, run, active }: { s: Lab; run: Run; active: CastId | null }) {
  const rows: RosterRow[] = CAST_RULES.map((c) => {
    const t = run.trust[c.id];
    const shared = s.readings.includes(c.id);
    const held = guarded(s, run, c.id);
    return {
      id: c.id,
      word: held
        ? "Holding back"
        : shared
          ? `${PROFILES[c.id].traits[0]} · Shared`
          : PROFILES[c.id].traits[0],
      color: held ? C.coral : shared ? "#7fd1a3" : C.amber,
      value: t,
      mood: shared ? "happy" : held ? "sad" : "calm",
      lit: shared ? 1 : 0.3 + t * 0.7,
      active: active === c.id,
    };
  });
  return <TeamRoster rows={rows} />;
}

/** Right: the objective as a checklist, from the investigation so far. */
export function Objective({ s }: { s: Lab }) {
  const n = LEVEL4.clues.length;
  return (
    <ObjectiveCard
      text="Find what is really causing the rot: collect evidence, choose what you think the cause is, then test it."
      steps={[
        [
          `1. Collect evidence: ${s.readings.length}/5 mushrooms, ${s.looked.length}/${n} clues in the hollow`,
          s.looked.length === n && s.readings.length === 5,
        ],
        ["2. Choose your hypotheses at the clue board", s.picked.length > 0 || s.tests.length > 0],
        ["3. Test until one stops the rot", s.found],
      ]}
    />
  );
}

/** One line saying exactly what to do next while gathering clues. */
export function nextStep(s: Lab, run: Run) {
  const n = LEVEL4.clues.length;
  const guarded = CAST_RULES.filter(
    (c) => !s.readings.includes(c.id) && run.trust[c.id] < T.shareBelow && !s.askedAll,
  ).length;
  const waiting = LEVEL4.clues.filter((c) => clueUnlocked(s, c.id) && !s.looked.includes(c.id));
  if (waiting.length)
    return `Next: go and look at ${waiting.map((c) => c.title.toLowerCase()).join(", ")}. A mushroom pointed you there: it's lit up in the hollow, and the compass points the way.`;
  if (s.readings.length < 5)
    return guarded && guarded === 5 - s.readings.length
      ? "Next: the rest don't trust you enough to share. Ask the whole grove (option 1 below) to hear them."
      : `Next: find a mushroom and hold Space to ask what it saw (${5 - s.readings.length} left). Each one points you to a clue in the hollow.`;
  return "Next: you have all the evidence. Go to the clue board and choose what you think the cause is.";
}

/** Right, under the objective: every clue there is, ticked when you hold it. */
export function CluesCard({ s, run }: { s: Lab; run: Run }) {
  const have = evidenceFor(s, run).length;
  const total = run.clues.length + CAST_RULES.length + LEVEL4.clues.length;
  return (
    <SideCard
      title="Clues Collected"
      right={`${have} / ${total}`}
      icon={<Search className="h-5 w-5" style={{ color: "#7fd1a3" }} />}
      className="hidden sm:block"
    >
      <div className="max-h-[max(6rem,calc(100dvh-41rem))] space-y-2 overflow-y-auto pr-1">
        {run.clues.length > 0 && (
          <Group title="From Level 1">
            {run.clues.map((id) => (
              <ClueLine key={id} done title={castRules(id).clue.title} />
            ))}
          </Group>
        )}
        <Group title="Readings">
          {CAST_RULES.map((c) => (
            <ClueLine key={c.id} done={s.readings.includes(c.id)} title={`${c.name}'s reading`} />
          ))}
        </Group>
        <Group title="In the hollow">
          {LEVEL4.clues.map((c) => {
            const seen = s.looked.includes(c.id);
            const known = clueUnlocked(s, c.id);
            return (
              <ClueLine
                key={c.id}
                done={seen}
                title={seen ? c.title : known ? `${c.title}: go and look` : "Ask a mushroom to find out"}
              />
            );
          })}
        </Group>
      </div>
    </SideCard>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="text-[0.7rem] font-semibold uppercase tracking-wide text-white/50">
        {title}
      </div>
      <ul className="mt-1 space-y-1">{children}</ul>
    </div>
  );
}

function ClueLine({ done, title }: { done: boolean; title: string }) {
  return (
    <li className="flex items-center gap-2 text-[0.84rem]">
      <span
        className={cn(
          "grid h-4 w-4 shrink-0 place-items-center rounded-full border",
          done ? "border-[#7fd1a3] bg-[#7fd1a3] text-[#0B2B2B]" : "border-white/30",
        )}
      >
        {done && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
      </span>
      <span className={done ? "" : "text-white/45"}>{title}</span>
    </li>
  );
}

const Chip = ({ children, tone }: { children: ReactNode; tone?: "good" | "bad" }) => (
  <span
    className="rounded-full border px-2.5 py-0.5 text-[0.74rem]"
    style={{
      borderColor: tone === "good" ? "#7fd1a3" : tone === "bad" ? C.coral : "rgba(255,255,255,0.2)",
      color: tone === "good" ? "#9be3b8" : tone === "bad" ? "#ffb3a8" : "rgba(247,243,232,0.8)",
    }}
  >
    {children}
  </span>
);

/** Bottom: the thing you just looked at, or what the mushroom you asked said. */
export function DetailCard({ s, run, latest }: { s: Lab; run: Run; latest: Latest }) {
  if (!latest) return null;
  let title: string, text: string, chips: ReactNode;
  if (latest.kind === "field") {
    const c = LEVEL4.clues.find((x) => x.id === latest.id);
    if (!c) return null;
    title = c.title;
    text = c.text;
    chips = (
      <>
        <Chip tone="good">Clue</Chip>
        <Chip>Found in the hollow</Chip>
        <Chip>Not tested yet</Chip>
      </>
    );
  } else {
    const name = castRules(latest.id).name;
    const shared = s.readings.includes(latest.id);
    title = shared ? `${name}'s Reading` : `${name} holds back`;
    text = shared ? READINGS[latest.id].text : (s.say[latest.id] ?? "");
    chips = shared ? (
      <>
        <Chip tone="good">Clue</Chip>
        <Chip>Reading</Chip>
        <Chip>Not tested yet</Chip>
      </>
    ) : (
      <>
        <Chip tone="bad">No reading</Chip>
        <Chip>Trust {Math.round(run.trust[latest.id] * 5)} / 5</Chip>
      </>
    );
  }
  return (
    <div
      key={`${latest.kind}-${latest.id}-${s.readings.length}`}
      className={cn(panel, "animate-rise-in pointer-events-auto px-5 py-4")}
      style={{ color: C.ivory }}
    >
      <div className="flex items-center gap-2">
        <Sprout className="h-5 w-5" style={{ color: "#7fd1a3" }} />
        <span className="text-2xl leading-tight" style={serif}>
          {title}
        </span>
      </div>
      <p className="mt-1.5 text-[0.92rem] leading-snug text-white/85">{text}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">{chips}</div>
    </div>
  );
}

/**
 * Bottom, while searching: the two steps in order. 1: collect every clue (each mushroom, then
 * the thing in the hollow it points you to); 2: the clue board, shut until step 1 is done, with
 * no coming back. Asking the whole grove (for mushrooms that won't share) sits under step 1.
 * Keys 1–3. These cards stay on screen while you walk, so the arrow keys keep walking.
 */
export function NextPanel({
  s,
  run,
  onCollect,
  onAskAll,
  onBoard,
}: {
  s: Lab;
  run: Run;
  /** Step 1 pressed: say what to collect next. */
  onCollect: () => void;
  onAskAll: () => void;
  onBoard: () => void;
}) {
  const left = cluesLeft(s, run);
  const open = LEVEL4.clues.filter((c) => clueUnlocked(s, c.id));
  const found = open.filter((c) => s.looked.includes(c.id)).length;
  // Mushrooms that won't share until the whole grove is asked.
  const guarded = s.askedAll
    ? 0
    : CAST_RULES.filter((c) => !s.readings.includes(c.id) && run.trust[c.id] < T.shareBelow).length;
  const canAsk = guarded > 0;
  const on = useMemo(
    () => (e: KeyboardEvent) => {
      if (e.key === "1") onCollect();
      if (e.key === "2" && left.ready) onBoard();
      if (e.key === "3" && canAsk) onAskAll();
    },
    [canAsk, left.ready, onAskAll, onBoard, onCollect],
  );
  useKeys(on);
  const progress = `${s.readings.length}/5 mushrooms · ${found}/${open.length} clues they pointed to`;
  return (
    <div className="pointer-events-auto">
      <div className="mb-2 text-lg" style={{ ...serif, color: C.ivory }}>
        What next?
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <ChoiceCard
            passive
            title={left.ready ? "1. Clues collected" : "1. Collect clues"}
            line={
              left.ready
                ? `${progress}. You have everything you can get.`
                : `${progress}. Talk to each mushroom: it points you to a clue in the hollow, which lights up on the map.`
            }
            tone={left.ready ? "good" : "neutral"}
            picked={!left.ready}
            onClick={onCollect}
            tag={<KeyTag n={1} />}
          />
          {canAsk && (
            <button
              type="button"
              onClick={onAskAll}
              className="pointer-events-auto flex w-full items-center gap-2 rounded-xl border border-white/15 bg-black/30 px-3 py-1.5 text-left text-[0.8rem] text-white/80 hover:border-[#F2B84B]/70"
            >
              <kbd className="rounded border border-white/25 px-1.5 text-[0.7rem]">3</kbd>
              <span className="flex-1">
                {guarded} won&apos;t share. Ask the whole grove “Who has something we haven&apos;t heard?”
              </span>
              <span className="shrink-0 text-[0.72rem]" style={{ color: C.amber }}>
                costs 1 test
              </span>
            </button>
          )}
        </div>
        <ChoiceCard
          passive
          title="2. Go to the clue board"
          line={
            left.ready
              ? "Choose what you think the cause is (up to three), then test. There's no coming back."
              : `Opens once step 1 is done (${left.markers + left.voices} left).`
          }
          tone={left.ready ? "good" : "neutral"}
          picked={left.ready}
          disabled={!left.ready}
          onClick={onBoard}
          tag={left.ready ? <KeyTag n={2} /> : undefined}
        />
      </div>
    </div>
  );
}

/**
 * The clue board, over the grove: the clues you hold, and the causes as cards. Pick three
 * (keys 1–6, Enter to test), then test each one small (keys 1–3) or big.
 */
export function Board({
  s,
  run,
  onPick,
  onTestAll,
  onTest,
}: {
  s: Lab;
  run: Run;
  onPick: (c: CauseId) => void;
  onTestAll: () => void;
  onTest: (c: CauseId, size: "small" | "big") => void;
  onRethink: () => void;
  onGiveUp: () => void;
}) {
  const evidence = evidenceFor(s, run);
  const support = (id: CauseId) => evidence.filter((e) => e.points.includes(id)).length;
  const shown = causesFor(s.seed);
  const picked = shown.filter((c) => s.picked.includes(c.id));
  const left = testsLeft(s);
  const on = useMemo(
    () => (e: KeyboardEvent) => {
      const i = Number(e.key) - 1;
      if (s.phase === "pick") {
        if (i >= 0 && i < shown.length) onPick(shown[i].id);
        if (e.key === "Enter" && s.picked.length >= 1) onTestAll();
      } else if (s.phase === "test" && i >= 0 && i < picked.length && left > 0) {
        if (!s.tests.some((t) => t.cause === picked[i].id)) onTest(picked[i].id, "small");
      }
    },
    [s, shown, picked, left, onPick, onTestAll, onTest],
  );
  useKeys(on);
  const relaxed = run.relaxed;
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 overflow-y-auto p-4">
      <div
        className={cn(panel, "mx-auto grid max-w-5xl gap-5 p-5 md:grid-cols-[17rem_1fr]")}
        style={{ color: C.ivory, background: "rgba(8,28,26,0.93)" }}
      >
        <div>
          <div className="flex items-center gap-2">
            <Search className="h-5 w-5" style={{ color: "#7fd1a3" }} />
            <span className="flex-1 text-xl" style={serif}>
              Clues Collected
            </span>
            <span className="text-[0.9rem] tabular-nums text-white/70">{evidence.length}</span>
          </div>
          {evidence.length === 0 && (
            <p className="mt-2 text-[0.85rem] text-white/60">No clues. You'll be guessing.</p>
          )}
          <ul className="mt-3 space-y-2">
            {evidence.map((e) => (
              <li
                key={`${e.from}-${e.id}`}
                className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[0.82rem]"
              >
                <div className="flex items-center gap-2">
                  <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[#7fd1a3] text-[#0B2B2B]">
                    <Check className="h-2.5 w-2.5" strokeWidth={3} />
                  </span>
                  <span className="font-semibold" style={{ color: C.amber }}>
                    {e.title}
                  </span>
                  <span className="ml-auto shrink-0 text-[0.72rem] text-white/50">{e.from}</span>
                </div>
                <div className="mt-0.5 pl-6 text-white/80">{e.text}</div>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <Eyebrow>
            {s.phase === "pick"
              ? `Step 2 · Choose your hypotheses · ${s.picked.length}/${MAX_PICKS}`
              : `Step 3 · Test · ${left} test${left === 1 ? "" : "s"} left`}
          </Eyebrow>
          <div className="mt-1 text-2xl" style={serif}>
            {s.phase === "pick" ? "What do you think is causing the rot?" : "Test one hypothesis at a time"}
          </div>
          <p className="mt-1.5 max-w-2xl text-[0.86rem] leading-snug text-white/70">
            {s.phase === "pick"
              ? "Each card lists the clues that point to it. A hypothesis with no evidence behind it is a guess. Pick up to three, then test them. Once you start testing, your picks are final."
              : "A small test checks a hypothesis safely: if it's wrong, little is lost. A big test is bold, but a wrong one hurts the Heartwood. The right cause stops the rot."}
          </p>

          {s.phase === "pick" ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {shown.map((c, i) => {
                const isPicked = s.picked.includes(c.id);
                const why = evidence.filter((e) => e.points.includes(c.id)).map((e) => e.title);
                return (
                  <ChoiceCard
                    key={c.id}
                    title={c.text}
                    line={why.length ? `Evidence: ${why.join(" · ")}` : "No evidence points here: a guess."}
                    picked={isPicked}
                    disabled={!isPicked && s.picked.length >= MAX_PICKS}
                    onClick={() => onPick(c.id)}
                    tag={
                      <span className="flex items-center gap-1.5 text-white/55">
                        <kbd className="rounded border border-white/25 px-1.5 text-[0.7rem]">
                          {i + 1}
                        </kbd>
                        {isPicked ? "Picked · press to remove" : "to pick"}
                      </span>
                    }
                  />
                );
              })}
            </div>
          ) : (
            <ul className="mt-3 space-y-3">
              {picked.map((c, i) => {
                const test = s.tests.find((t) => t.cause === c.id);
                return (
                  <li key={c.id} className="rounded-2xl border border-white/10 bg-white/5 p-3">
                    <div className="flex items-start justify-between gap-2 text-[0.92rem] font-semibold">
                      <span>{c.text}</span>
                      <span className="shrink-0 text-[0.72rem] font-normal text-white/50">
                        {support(c.id)} clue{support(c.id) === 1 ? "" : "s"}
                      </span>
                    </div>
                    {test ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Chip tone={test.found ? "good" : undefined}>
                          {test.found ? "True cause" : "Ruled out"}
                        </Chip>
                        <Chip>{test.size === "small" ? "Small test" : "Big test"}</Chip>
                        <p
                          className={cn(
                            "w-full text-[0.84rem]",
                            test.found ? "text-[#9be3b8]" : "text-white/65",
                          )}
                        >
                          {c.result}
                        </p>
                      </div>
                    ) : (
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <ChoiceCard
                          title="Small, safe test"
                          line="A small patch. If it's wrong, little is lost."
                          disabled={left <= 0}
                          onClick={() => onTest(c.id, "small")}
                          tag={
                            relaxed ? (
                              <EffectTag good>Safe · − 2 Insight if wrong</EffectTag>
                            ) : (
                              <KeyTag n={i + 1} />
                            )
                          }
                        />
                        <ChoiceCard
                          title="Big test"
                          line="Bold. If it's wrong, it hurts the Heartwood."
                          disabled={left <= 0}
                          onClick={() => onTest(c.id, "big")}
                          tone={relaxed ? "bad" : "neutral"}
                          tag={
                            relaxed ? (
                              <EffectTag good={false}>Risky · − 10 Insight if wrong</EffectTag>
                            ) : (
                              <span className="text-white/55">Click to choose</span>
                            )
                          }
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            {s.phase === "pick" ? (
              <button
                type="button"
                disabled={s.picked.length < 1}
                // With three picked, Enter tests them (rather than picking a card).
                data-enter-default
                onClick={onTestAll}
                className="rounded-full px-5 py-2 text-sm font-semibold text-[#0B2B2B] disabled:opacity-40"
                style={{ background: C.amber }}
              >
                Test {s.picked.length === 1 ? "this hypothesis" : `these ${s.picked.length || ""} hypotheses`}{" "}
                <span className="opacity-60">(Enter)</span>
              </button>
            ) : (
              <p className="text-[0.8rem] text-white/55">
                Your hypotheses are final. If none of them is the cause, the investigation ends without it.
              </p>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}

/**
 * Name tags over the things in the hollow: page elements, moved over each one every frame
 * by `MarkerProjector` (inside the scene). Ticked once you've looked.
 */
export function ClueMarkers({
  s,
  refs,
}: {
  s: Lab;
  refs: RefObject<Record<string, HTMLDivElement | null>>;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {LEVEL4.clues.map((c) => {
        const seen = s.looked.includes(c.id);
        // Not pointed to yet: nothing there to see.
        if (!clueUnlocked(s, c.id)) return null;
        return (
          <div
            key={c.id}
            ref={(el) => void (refs.current![c.id] = el)}
            data-new={String(!seen)}
            className="absolute left-0 top-0"
            style={{ visibility: "hidden" }}
          >
            <div
              className={cn(
                "flex w-max items-center gap-1.5 rounded-full border px-3 py-1 text-[0.8rem] backdrop-blur-sm",
                !seen && "animate-pulse shadow-[0_0_22px_rgba(242,184,75,0.65)]",
              )}
              style={{
                color: seen ? C.ivory : "#0B2B2B",
                borderColor: seen ? "#7fd1a3" : C.amber,
                background: seen ? "rgba(10,32,29,0.78)" : C.amber,
                fontWeight: seen ? undefined : 700,
              }}
            >
              {seen ? (
                <Check className="h-3.5 w-3.5" style={{ color: "#7fd1a3" }} strokeWidth={3} />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              {seen ? c.title : `New clue: ${c.title}`}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** How far off a marker still shows. */
const MARKER_RANGE = 18;
const NEW_RANGE = 70;

/** Inside the scene: moves each `ClueMarkers` tag over its thing. */
export function MarkerProjector({
  clues,
  refs,
}: {
  clues: FieldClue[];
  refs: RefObject<Record<string, HTMLDivElement | null>>;
}) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    for (const c of clues) {
      const el = refs.current?.[c.id];
      if (!el) continue;
      v.set(c.x, heightAt(c.x, c.z) + 2.2, c.z);
      // A new clue (pointed to, not yet looked at) shows from much further off.
      const far = camera.position.distanceTo(v) > (el.dataset.new === "true" ? NEW_RANGE : MARKER_RANGE);
      v.project(camera);
      if (far || v.z > 1) {
        el.style.visibility = "hidden";
        continue;
      }
      el.style.visibility = "visible";
      el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px) translate(-50%, -100%)`;
    }
  });
  return null;
}
