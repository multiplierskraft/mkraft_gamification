import { BRIEFS } from "@/engine/grove/briefs";
import { SPORE_LOG } from "@/engine/grove/content";

import { GroveWorld, type CastView, type ControlRow } from "./GroveWorld";
import { castViews, LevelEnd, standingFor, useLevel } from "./level";
import { castRules, type CastId } from "./level1";
import { TASKS, darkLeft, finale, level5Outcome, newFinale, taskOf, tasksDone, woke } from "./level5";
import { LevelBar } from "./levelbar";
import { Rustles, useHiding } from "./hiding";
import { forestOf, MENDS } from "@/engine/grove/forest";
import { ElderBar, Objective, Roster, TaskPanel, TitleCard } from "./Level5Ui";
import { LEVEL5 } from "./placements";
import type { LevelOutcome, Run } from "./run";
import { useRecordedReducer } from "./sync";
import { LevelBrief, Toast } from "./ui";

/** The finale lets the Heartwood wake a little longer than the other levels. */
const WAKE_MS = 5200;

const CONTROLS: ControlRow[] = [
  [["W", "A", "S", "D"], "Move"],
  [["Click"], "Walk there"],
  [["Shift"], "Hold while moving: nitro"],
  [["Space"], "Hold: take on a task"],
  [["1", "2", "3"], "Make the call"],
  [["Q", "E"], "Turn camera"],
];

/** Who hides in Level 5: the four with a task (Inkcap only watches for the dark). */
const HIDERS: CastId[] = TASKS.map((t) => t.at);

/** Level 5 · Heartwood Accord: everything at once, before the Long Dark arrives. */
export function Level5({ run, onComplete }: { run: Run; onComplete: (o: LevelOutcome) => void }) {
  const [s, dispatch] = useRecordedReducer(finale, run, newFinale);
  const life = useLevel({
    state: s,
    dispatch,
    run,
    // Blasted out by the Gloom: the level ends where it stands.
    end: () => ({ type: "end" as const }),
    tick: (dt) => ({ type: "tick" as const, dt }),
    // A facilitator's extra time pushes the Long Dark back.
    extend: (ms) => ({ type: "extend" as const, ms }),
    wakeMs: WAKE_MS,
  });
  const { playing, hint, setHint, stateRef: state } = life;

  const taskAt = (id: CastId) => TASKS.find((t) => t.at === id);
  const next = TASKS.find((t) => !s.done[t.id]);
  // The four with a task hide at their posts until you walk up to them.
  const hide = useHiding({
    ids: HIDERS,
    spots: LEVEL5.spots,
    posts: LEVEL5.posts,
    left: darkLeft(s),
    on: playing && s.phase === "play" && !s.open,
    setHint,
    want: next?.at,
  });
  const cast = castViews((c) => {
    const t = run.trust[c.id];
    const task = taskAt(c.id);
    const helping = s.helpers.includes(c.id);
    const v: CastView = {
      hidden: hide.hidden(c.id),
      cloaked: hide.hidden(c.id),
      glow: helping ? 1 : 0.08 + t * 0.7,
      tone: task && s.done[task.id] ? "good" : helping ? "good" : null,
      // The one you're with says its piece in the panel below; over its head, just "…".
      waiting: !!task && s.open === task.id,
      bubble:
        task && !s.done[task.id] && s.phase === "play" && s.open !== task.id
          ? { text: `${task.title} — hold Space next to me`, tone: "speak" }
          : null,
      // Spoken with: its task is done.
      done: !!task && !!s.done[task.id],
    };
    return v;
  });
  const o = level5Outcome(s);
  const open = s.open ? taskOf(s.open).at : null;
  const won = woke(s);

  return (
    <GroveWorld
      minimap={false}
      posts={LEVEL5.posts}
      run={run}
      opened={run.level}
      spots={LEVEL5.spots}
      start={LEVEL5.start}
      goal={next && s.phase === "play" ? hide.near(next.at, `${next.title}: ${castRules(next.at).name}`) : null}
      onTick={hide.tick}
      cast={cast}
      heart={0.8 + s.light * 0.4}
      ending={life.ending(won)}
      darkness={s.dark}
      active={playing && s.phase === "play"}
      moveBlock={s.open ? "Make this call first." : null}
      canHold={(id) => {
        if (hide.hidden(id)) return "Something is hiding there. Walk closer.";
        const task = taskAt(id);
        if (state.current.open) return "Make this call first.";
        if (!task)
          return `${castRules(id).name} is holding back the dark. The tasks are with the others.`;
        if (state.current.done[task.id]) return `${task.title} is done.`;
        return null;
      }}
      onHold={(id) => {
        const task = taskAt(id);
        if (task) dispatch({ type: "open", id: task.id });
      }}
      holdText={(name) => `Keep holding: ${name} turns to you…`}
      onHint={setHint}
      labels={playing && s.phase === "play"}
      focus={playing ? open : null}
      controls={CONTROLS}
      overlay={
        <>
          {s.phase === "play" && playing && (
            <LevelBar
              level={5}
              left={darkLeft(s)}
              what="until the Long Dark arrives"
            />
          )}
          {s.phase === "play" && playing && !s.open && (
            <>
              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
                <div className="space-y-3">
                  <TitleCard s={s} onRest={() => dispatch({ type: "rest" })} />
                  <Roster s={s} run={run} />
                </div>
                <Objective s={s} />
              </div>
              <div className="pointer-events-none absolute inset-x-0 bottom-4 flex flex-col items-center gap-2 px-4 md:left-[19rem] xl:right-[14rem]">
                <Toast item={s.feed} />
                <ElderBar s={s} hint={hint} />
              </div>
            </>
          )}
          {s.phase === "play" && playing && s.open && (
            <>
              <div className="pointer-events-none absolute left-4 top-4">
                <TitleCard s={s} talking />
              </div>
              <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex flex-col items-center gap-2">
                <Toast item={s.feed} />
                <TaskPanel
                  s={s}
                  run={run}
                  onPick={(i) => dispatch({ type: "choose", index: i, run })}
                  onClose={() => dispatch({ type: "close" })}
                />
              </div>
            </>
          )}
          {s.phase === "brief" && (
            <LevelBrief
              posts={LEVEL5.posts}
              level={5}
              {...BRIEFS[5]}
              standing={standingFor(5, run)}
              onStart={() => dispatch({ type: "begin" })}
            />
          )}
          <LevelEnd
            life={life}
            banner={won ? "The Heartwood wakes…" : "The Long Dark reaches the Heartwood."}
            results={{
              level: 5,
              name: "Heartwood Accord",
              won,
              title: won ? "The Heartwood is awake" : s.dark >= 1 ? "The Long Dark arrived first" : "The Heartwood stays asleep",
              line: o.summary + ".",
              stats: [
                ["Tasks done", `${tasksDone(s)} of 4`],
                ["Good calls", `${Object.values(s.done).filter((q) => q === "good").length}`],
                ["Energy left", `${s.energy}`],
                ["Growth points", `${o.points}`],
              ],
              notes: [
                ...finaleNotes(s, run),
                <>
                  Name the shared goal, keep it safe to speak, check the message, settle conflict
                  early, and celebrate progress.
                </>,
                <>Next: how the whole run went, and your ending.</>,
              ],
            }}
            log={SPORE_LOG[5]}
            onDone={(reflection) => onComplete({ ...o, reflection })}
          />
        </>
      }
    >
      <Rustles unfound={hide.unfound} spots={LEVEL5.spots} player={hide.player} />
    </GroveWorld>
  );
}

/** What this finale meant for the Heartwood, from the calls made and the run that led here. */
function finaleNotes(s: ReturnType<typeof newFinale>, run: Run) {
  const out: React.ReactNode[] = [];
  const water = s.done.water;
  if (water === "good")
    out.push(<>Water reached the Heartwood: it ran clear through the north spring, carried by both root systems.</>);
  else if (water === "ok") out.push(<>Some water reached the Heartwood, but not all it needed.</>);
  else out.push(<>The water never reached the Heartwood.</>);
  const quiet = s.done.quiet;
  if (quiet === "good")
    out.push(<>The quietest voice was finally heard: Morel saw what everyone else missed, and lit the way.</>);
  else out.push(<>Morel, the quietest voice, was never really heard tonight.</>);
  const left = forestOf(run).threads;
  if (left.length)
    out.push(<>Left undone in earlier levels: {left.map((t) => MENDS[t.id].title).join("; ")}.</>);
  return out;
}
