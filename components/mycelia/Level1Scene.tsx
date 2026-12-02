import { Sparkles } from "@react-three/drei";
import { BRIEFS } from "@/engine/grove/briefs";
import { SPORE_LOG } from "@/engine/grove/content";
import { Ear } from "lucide-react";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { T } from "@/engine/grove/tuning";

import { RotPatch } from "./Blight";
import { useLowTimeGuide } from "./hiding";
import { CAST } from "./cast";
import { LevelBar } from "./levelbar";
import { GroveWorld, type CastView } from "./GroveWorld";
import { castViews, LevelEnd, useLevel } from "./level";
import {
  CAST_RULES,
  castRules,
  council,
  councilMs,
  newCouncil,
  results,
  level1Outcome,
  type CastId,
  type Status,
} from "./level1";
import { CharacterPanel, FeedToast, Objective, Roster, TalkPanel, TitleCard } from "./Level1Ui";
import { heightAt } from "./map";
import { LEVEL1, level1Layout } from "./placements";
import type { LevelOutcome, Run } from "./run";
import { record, useRecordedReducer } from "./sync";
import { HintPill } from "./hud";
import { LevelBrief } from "./ui";

const GLOW: Record<Status, number> = { dim: 0.05, sharing: 0.45, glowing: 1, silenced: 0 };
/** Searching this long without a find offers to listen for the hidden ones. */
const LISTEN_AFTER_MS = 120_000;

/** Level 1 · Safe Soil: the grove council. */
export function Level1({ run, onComplete }: { run: Run; onComplete: (o: LevelOutcome) => void }) {
  const [s, dispatch] = useRecordedReducer(council, undefined, newCouncil);
  // This run's layout: where each quiet one hides.
  const layout = useMemo(() => level1Layout(run.seed), [run.seed]);
  const life = useLevel({
    state: s,
    dispatch,
    run,
    // Blasted out by the Gloom: the level ends where it stands.
    end: () => ({ type: "end" as const }),
    // The council clock. It only runs while the council is on.
    tick: (dt) => ({ type: "tick" as const, dt }),
    // A facilitator's extra time adds to the council clock.
    extend: (ms) => ({ type: "extend" as const, ms }),
  });
  const { playing, hint, setHint, stateRef: state } = life;
  const [burst, setBurst] = useState<{ from: string; key: number } | null>(null);
  // The quiet ones start hidden around the glade; walking close finds them.
  const [found, setFound] = useState<Set<CastId>>(
    () => new Set(CAST.map((c) => c.id).filter((id) => !LEVEL1.hidden.includes(id))),
  );
  const foundRef = useRef(found);
  foundRef.current = found;
  // Stuck searching: after a while you can listen, and the map marks where something rustles.
  const [canListen, setCanListen] = useState(false);
  const [listen, setListen] = useState<{ id: CastId; x: number; z: number } | null>(null);
  const lastFind = useRef<number | null>(null);
  const helped = useRef(new Set<CastId>());
  const player = useRef({ x: LEVEL1.start.x, z: LEVEL1.start.z });
  const unfound = LEVEL1.hidden.filter((id) => !found.has(id));
  const searched = LEVEL1.hidden.length - unfound.length - helped.current.size;
  // Low on time with someone still hiding: the compass points the way.
  const guide = useLowTimeGuide({
    unfound,
    spots: layout.spots,
    posts: layout.posts,
    left: s.relaxed ? null : councilMs() + s.extraMs - s.t,
    on: s.phase === "play" && playing && !s.talk,
    player,
    setHint,
  });
  const doListen = () => {
    const p = player.current;
    // The nearest one still hiding, marked roughly: you still have to look.
    const near = [...unfound].sort((a, b) => {
      const da = Math.hypot(layout.spots[a]!.x - p.x, layout.spots[a]!.z - p.z);
      const db = Math.hypot(layout.spots[b]!.x - p.x, layout.spots[b]!.z - p.z);
      return da - db;
    })[0];
    if (!near) return;
    const sp = layout.spots[near]!;
    record("$listen", { id: near });
    setListen({ id: near, x: sp.x + 1.5, z: sp.z - 1.2 });
    setCanListen(false);
    setHint("You stop and listen… something rustles. The map shows roughly where.");
  };
  // A mushroom that starts to glow sends light along the roots to the Heartwood.
  const prev = useRef(s.members);
  useEffect(() => {
    for (const c of CAST) {
      if (s.members[c.id].status === "glowing" && prev.current[c.id].status !== "glowing")
        setBurst({ from: c.node, key: Date.now() });
    }
    prev.current = s.members;
  }, [s.members]);

  const lit = CAST_RULES.filter((c) => s.members[c.id].status === "glowing").length;

  const view = (id: CastId): CastView => {
    const st = s.members[id].status;
    const t = s.talk;
    const said = s.say[id];
    return {
      hidden: !found.has(id),
      glow: found.has(id) ? GLOW[st] : 0.02,
      turned: st === "silenced",
      tone: st === "glowing" ? "good" : st === "silenced" ? "bad" : null,
      done: st === "glowing",
      // Not talked to yet, or talked to and shut down: worth another try.
      mark:
        st === "glowing" || t?.id === id
          ? null
          : s.members[id].firstTry
            ? "new"
            : "retry",
      // What the one you're talking to says is in the panel below; over its head, just "…".
      waiting: t?.id === id || (!t && st === "dim"),
      bubble:
        t?.by === id && t.step === "interrupted"
          ? { text: castRules(id).interrupt!, tone: "cut" }
          : // What it last said stays up until the next conversation (or you walk away).
            t?.id !== id && said
            ? { text: said.text, tone: "speak" }
            : null,
    };
  };
  const cast = castViews((c) => view(c.id));
  const r = results(s);

  return (
    <GroveWorld
      posts={layout.posts}
      run={run}
      opened={run.level}
      spots={layout.spots}
      start={LEVEL1.start}
      goal={listen ? { x: listen.x, z: listen.z, label: "Something rustles here" } : guide}
      onTick={(l) => {
        player.current = { x: l.player.x, z: l.player.z };
        if (state.current.phase !== "play") return;
        const now = performance.now();
        lastFind.current ??= now;
        for (const id of LEVEL1.hidden) {
          if (foundRef.current.has(id)) continue;
          const sp = l.spots[id];
          if (Math.hypot(l.player.x - sp.x, l.player.z - sp.z) < T.findRadius) {
            record("$found", { id });
            setFound((f) => new Set(f).add(id));
            setHint(layout.hideLine[id] ?? null);
            lastFind.current = now;
            setCanListen(false);
            if (listen?.id === id) {
              helped.current.add(id);
              setListen(null);
            }
          }
        }
        const left = LEVEL1.hidden.some((id) => !foundRef.current.has(id));
        if (left && !listen && now - lastFind.current > LISTEN_AFTER_MS) setCanListen(true);
      }}
      cast={cast}
      heart={(lit / 5) * 0.6}
      ending={life.ending(s.endReason === "all")}
      active={s.phase === "play" && playing}
      moveBlock={s.talk ? "Finish this conversation first." : null}
      canHold={(id) => {
        const name = castRules(id).name;
        if (state.current.talk) return "Finish this conversation first.";
        if (!foundRef.current.has(id)) return "Something is hiding there. Walk closer.";
        const st = state.current.members[id].status;
        if (st === "glowing") return `${name} has already shared. Its clue is in your tray.`;
        if (st === "silenced") return `${name} won't speak again this council. You shut it down.`;
        return null;
      }}
      onHold={(id) => dispatch({ type: "invite", id })}
      holdText={(name) => `Keep holding: you're making room for ${name} to speak…`}
      onHint={setHint}
      burst={burst}
      labels={s.phase !== "brief" && playing}
      focus={playing ? (s.talk?.id ?? null) : null}
      overlay={
        <>
          {s.phase === "play" && playing && (
            <LevelBar
              level={1}
              left={s.relaxed ? null : councilMs() + s.extraMs - s.t}
            />
          )}
          {s.phase === "play" && playing && !s.talk && (
            <>
              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
                <div className="space-y-3">
                  <TitleCard s={s} />
                  <Roster s={s} found={found} />
                </div>
                <Objective s={s} found={found} hidden={LEVEL1.hidden} />
              </div>
              <div className="pointer-events-none absolute inset-x-0 bottom-4 flex flex-col items-center gap-2 px-4">
                {canListen && unfound.length > 0 && (
                  <button
                    type="button"
                    onClick={doListen}
                    className="animate-rise-in pointer-events-auto flex items-center gap-2 rounded-full border border-[#bfeec4]/50 bg-[rgba(10,32,29,0.9)] px-4 py-2 text-[0.85rem] text-[#F4EBDD] backdrop-blur-md hover:bg-white/10"
                  >
                    <Ear className="h-4 w-4 text-[#bfeec4]" /> Stuck? Listen for the hidden ones
                    <span className="text-[0.72rem] text-white/55">
                      (finding them without it: +{T.searchBonus} each)
                    </span>
                  </button>
                )}
                <FeedToast s={s} />
                <HintPill
                  text={
                    hint ??
                    (unfound.length
                      ? "The quiet ones are hiding out in the forest around the glade, behind logs, rocks and stumps. Walk right up to each one to look."
                      : "Walk with WASD or the arrow keys, or click the ground. Stand next to a dim mushroom until its name lights up, then hold Space.")
                  }
                />
              </div>
            </>
          )}
          {s.phase === "play" && playing && s.talk && (
            <>
              <div className="pointer-events-none absolute left-4 top-4">
                <TitleCard s={s} talking />
              </div>
              <CharacterPanel s={s} id={s.talk.id} />
              <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex flex-col items-start gap-2 lg:right-[22rem]">
                <FeedToast s={s} />
                <TalkPanel
                  s={s}
                  onInterrupt={(choice) => dispatch({ type: "interrupt", choice })}
                  onReply={(reply) => dispatch({ type: "reply", reply })}
                  onLeave={() => dispatch({ type: "leave" })}
                />
              </div>
            </>
          )}
          {s.phase === "brief" && (
            <LevelBrief
              posts={layout.posts}
              hidden={LEVEL1.hidden}
              level={1}
              {...BRIEFS[1]}
              onStart={() => dispatch({ type: "start", relaxed: run.relaxed, at: Date.now(), seed: run.seed })}
            />
          )}
          <LevelEnd
            life={life}
            banner={
              s.endReason === "all"
                ? "Every voice was heard. The Heartwood stirs…"
                : "The council is over. The Heartwood stays dark."
            }
            results={{
              level: 1,
              name: "Safe Soil",
              won: s.endReason === "all",
              title:
                s.endReason === "all"
                  ? "The Heartwood stirs"
                  : s.endReason === "settled"
                    ? "Not every voice was heard"
                    : s.endReason === "early"
                      ? "The Gloom broke up the council"
                      : "The council ran out of time",
              line:
                s.endReason === "all"
                  ? "Every mushroom shared what it knows. The first ring of light has woken in the Heartwood."
                  : `${r.silent.map((c) => c.name).join(", ")} never got to share. What they know stays hidden, and you'll miss it later.`,
              stats: [
                ["Shared", `${r.glowing.length} of 5`],
                ["Glowed first time", `${r.firstTry.length}`],
                ["Shut down", `${s.dims}`],
                ["Trust points", `${s.points + searched * T.searchBonus}`],
                ["Found by searching", `${searched} of ${LEVEL1.hidden.length}`],
              ],
              notes: [
                <>
                  You made room for a quiet voice <b>{s.waits}</b> time{s.waits === 1 ? "" : "s"}
                  {s.overruled
                    ? `, and let a loud voice talk over one ${s.overruled} time${s.overruled === 1 ? "" : "s"}`
                    : ""}
                  .
                </>,
                ...(r.topReply
                  ? [
                      <>
                        Your most used reply was <b>“{r.topReply.label}”</b>. {r.topReply.coach}
                      </>,
                    ]
                  : []),
                <>Mushrooms who glowed will trust you in the levels to come.</>,
              ],
              badge: r.badge
                ? { name: "Safe Soil", how: "Nobody was shut down all council." }
                : undefined,
            }}
            log={SPORE_LOG[1]}
            onDone={(reflection) => {
              const o = level1Outcome(s);
              onComplete({ ...o, points: o.points + searched * T.searchBonus, reflection });
            }}
          />
        </>
      }
    >
      <HidingPlaces />
      {/* Rot spreads where someone was shut down, until they're heard. */}
      {CAST_RULES.filter((c) => !s.members[c.id].firstTry && s.members[c.id].status !== "glowing").map((c) => {
        const sp = layout.spots[c.id];
        return sp ? <RotPatch key={c.id} x={sp.x + 0.6} z={sp.z + 0.6} r={1.9} fresh /> : null;
      })}
      {unfound.map((id) => (
        <Rustle key={id} at={layout.spots[id]!} player={player} />
      ))}
    </GroveWorld>
  );
}

/** How close you must be before the spores over a hiding place show. */
const RUSTLE_NEAR = 9;

/** Spores drifting up where a mushroom is hiding: only once you're close (from afar, nothing). */
function Rustle({ at, player }: { at: { x: number; z: number }; player: React.RefObject<{ x: number; z: number }> }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const p = player.current;
    if (group.current && p) group.current.visible = Math.hypot(p.x - at.x, p.z - at.z) < RUSTLE_NEAR;
  });
  return (
    <group ref={group} visible={false}>
      <Sparkles
        count={8}
        scale={[1.6, 1.2, 1.6]}
        position={[at.x, heightAt(at.x, at.z) + 0.7, at.z]}
        size={2.4}
        speed={0.5}
        color="#bfeec4"
        opacity={0.6}
      />
    </group>
  );
}

/**
 * Cover at every hiding place in the forest (logs, rocks, hollow stumps), whether anyone hides
 * there this run or not: you have to look behind each one. The cover sits between the spot and
 * the glade, so from the council you can't see who's behind it.
 */
function HidingPlaces() {
  return (
    <group>
      {LEVEL1.hideSpots.map((h) => {
        const d = Math.hypot(h.x, h.z) || 1;
        const x = h.x - (h.x / d) * 1.4;
        const z = h.z - (h.z / d) * 1.4;
        const y = heightAt(x, z);
        const face = Math.atan2(h.x, h.z);
        if (h.kind === "log")
          return (
            <mesh key={h.id} position={[x, y + 0.5, z]} rotation={[0, face + Math.PI / 2, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.55, 0.65, 3.4, 10]} />
              <meshStandardMaterial color="#3a2c1f" roughness={1} />
            </mesh>
          );
        if (h.kind === "stump")
          return (
            <mesh key={h.id} position={[x, y + 0.75, z]} castShadow>
              <cylinderGeometry args={[1, 1.2, 1.5, 9, 1, true]} />
              <meshStandardMaterial color="#4a3a2a" roughness={1} side={THREE.DoubleSide} />
            </mesh>
          );
        return (
          <group key={h.id} position={[x, y, z]}>
            {[
              [0, 0, 1.1],
              [0.9, 0.4, 0.8],
              [-0.9, 0.3, 0.9],
            ].map(([dx, dz, sc], i) => (
              <mesh key={i} position={[dx * Math.cos(face), sc * 0.5, dz - dx * Math.sin(face)]} scale={sc} castShadow>
                <dodecahedronGeometry args={[0.85, 0]} />
                <meshStandardMaterial color="#47524e" roughness={1} flatShading />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}
