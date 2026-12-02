import { T } from "@/engine/grove/tuning";
import { useFrame } from "@react-three/fiber";
import { BRIEFS } from "@/engine/grove/briefs";
import { SPORE_LOG } from "@/engine/grove/content";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { heightAt } from "./map";
import { LEVEL4, cluesFor, type FieldClue } from "./placements";
import { GroveWorld, type CastView, type ControlRow } from "./GroveWorld";
import { castViews, LevelEnd, standingFor, useLevel } from "./level";
import { castRules, type CastId } from "./level1";
import { clueUnlocked, evidenceFor, lab, labLeft, level4Outcome, newLab, type Lab } from "./level4";
import { LevelBar } from "./levelbar";
import { Rustles, useHiding } from "./hiding";
import {
  Board,
  ClueMarkers,
  CluesCard,
  DetailCard,
  MarkerProjector,
  NextPanel,
  nextStep,
  Objective,
  Roster,
  TitleCard,
  type Latest,
} from "./Level4Ui";
import { C } from "./palette";
import type { LevelOutcome, Run } from "./run";
import { useRecordedReducer } from "./sync";
import { HintPill } from "./hud";
import { LevelBrief, Toast } from "./ui";

/** This level's controls card. */
const CONTROLS: ControlRow[] = [
  [["W", "A", "S", "D"], "Move"],
  [["Click"], "Walk there"],
  [["Shift"], "Hold while moving: nitro"],
  [["Walk up"], "Look closer"],
  [["Space"], "Hold: ask a mushroom"],
  [["1", "2"], "Choose"],
  [["Q", "E"], "Turn camera"],
];

/** Who hides in Level 4: everyone, each in its own corner of Spore Hollow. */
const HIDERS: CastId[] = ["morel", "inkcap", "bracket", "puffball", "chanterelle"];

/** Level 4 · Spore Logic: gather information from many voices, then test small. */
export function Level4({ run, onComplete }: { run: Run; onComplete: (o: LevelOutcome) => void }) {
  const [s, dispatch] = useRecordedReducer(
    (st: Lab, a: Parameters<typeof lab>[1]) => lab(st, a, run),
    run,
    newLab,
  );
  // This run's Spore Hollow: where each thing worth looking at lies.
  const clues = useMemo(() => cluesFor(run.seed), [run.seed]);
  const life = useLevel({
    state: s,
    dispatch,
    run,
    // Blasted out by the Gloom: the level ends where it stands.
    end: () => ({ type: "giveUp" as const }),
    // The level clock; a facilitator's extra time adds to it.
    tick: (dt) => ({ type: "tick" as const, dt }),
    extend: (ms) => ({ type: "extend" as const, ms }),
  });
  const { playing, hint, setHint, stateRef: state } = life;
  // What the detail card at the bottom shows: the last thing looked at or asked.
  const [latest, setLatest] = useState<Latest>(null);
  const markers = useRef<Record<string, HTMLDivElement | null>>({});
  // Everyone hides at their corner of the hollow until you walk up to them.
  const hide = useHiding({
    ids: HIDERS,
    spots: LEVEL4.spots,
    posts: LEVEL4.posts,
    left: run.relaxed ? null : labLeft(s, run.relaxed),
    on: playing && s.phase === "gather",
    setHint,
  });

  const cast = castViews((c) => {
    const t = run.trust[c.id];
    const shared = s.readings.includes(c.id);
    const v: CastView = {
      hidden: hide.hidden(c.id),
      cloaked: hide.hidden(c.id),
      glow: shared ? 1 : 0.08 + t * 0.7,
      turned: t < T.shareBelow && !s.askedAll && !shared,
      tone: shared ? "good" : t < T.shareBelow && !s.askedAll ? "bad" : null,
      // Spoken with: it shared its reading.
      done: shared,
      bubble: s.say[c.id] ? { text: s.say[c.id]!, tone: "speak" } : null,
    };
    return v;
  });
  const evidence = evidenceFor(s, run);
  // The compass points to a clue a mushroom just told you about (the oldest still unvisited).
  const newClue = (() => {
    if (s.phase !== "gather") return null;
    const c = clues.find((x) => clueUnlocked(s, x.id) && !s.looked.includes(x.id));
    return c ? { x: c.x, z: c.z, label: `New clue: ${c.title}` } : null;
  })();
  const o = level4Outcome(s);
  const gathering = playing && s.phase === "gather";

  return (
    <GroveWorld
      posts={LEVEL4.posts}
      run={run}
      opened={run.level}
      spots={LEVEL4.spots}
      start={LEVEL4.start}
      goal={hide.guide ?? newClue}
      onTick={(l) => {
        hide.tick(l);
        if (state.current.phase !== "gather") return;
        for (const c of clues) {
          if (state.current.looked.includes(c.id) || !clueUnlocked(state.current, c.id)) continue;
          if (Math.hypot(l.player.x - c.x, l.player.z - c.z) < LEVEL4.lookRadius) {
            dispatch({ type: "look", id: c.id });
            setLatest({ kind: "field", id: c.id });
          }
        }
      }}
      cast={cast}
      heart={0.6 + (s.found ? 0.2 : 0)}
      ending={life.ending(s.found)}
      active={gathering}
      canHold={(id) =>
        hide.hidden(id)
          ? "Something is hiding there. Walk closer."
          : state.current.readings.includes(id)
          ? `${castRules(id).name} has already shared its reading.`
          : null
      }
      onHold={(id) => {
        dispatch({ type: "ask", id });
        setLatest({ kind: "ask", id });
      }}
      holdText={(name) => `Keep holding: asking ${name} what it has seen…`}
      onHint={setHint}
      labels={gathering}
      controls={CONTROLS}
      overlay={
        <>
          {playing && s.phase !== "brief" && s.phase !== "end" && (
            <LevelBar
              level={4}
              left={run.relaxed ? null : labLeft(s, run.relaxed)}
            />
          )}
          {gathering && <ClueMarkers s={s} refs={markers} />}
          {gathering && (
            <>
              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
                <div className="space-y-3">
                  <TitleCard s={s} />
                  <Roster s={s} run={run} active={latest?.kind === "ask" ? latest.id : null} />
                </div>
                <div className="space-y-3">
                  <Objective s={s} />
                  <CluesCard s={s} run={run} />
                </div>
              </div>
              <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex flex-col items-center gap-2 lg:left-[13rem] xl:right-[14rem]">
                <Toast item={s.feed} />
                <HintPill text={hint ?? nextStep(s, run)} />
                <div className="grid w-full max-w-4xl items-end gap-3 md:grid-cols-2">
                  <div>
                    <DetailCard s={s} run={run} latest={latest} />
                  </div>
                  <NextPanel
                    s={s}
                    run={run}
                    onCollect={() => setHint(nextStep(s, run))}
                    onAskAll={() => dispatch({ type: "askAll" })}
                    onBoard={() => dispatch({ type: "toPick" })}
                  />
                </div>
              </div>
            </>
          )}
          {(s.phase === "pick" || s.phase === "test") && playing && (
            <>
              <Board
                s={s}
                run={run}
                onPick={(c) => dispatch({ type: "pick", cause: c })}
                onTestAll={() => dispatch({ type: "toTest" })}
                onTest={(c, size) => dispatch({ type: "test", cause: c, size })}
                onRethink={() => dispatch({ type: "rethink" })}
                onGiveUp={() => dispatch({ type: "giveUp" })}
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-4 z-30 flex justify-center px-4">
                <Toast item={s.feed} />
              </div>
            </>
          )}
          {s.phase === "brief" && (
            <LevelBrief
              posts={LEVEL4.posts}
              level={4}
              {...BRIEFS[4]}
              standing={standingFor(4, run)}
              onStart={() => dispatch({ type: "begin" })}
            />
          )}
          <LevelEnd
            life={life}
            banner={
              s.found
                ? "Moving water reaches the rot. It stops spreading…"
                : "You stop here. The cause is still hidden."
            }
            results={{
              level: 4,
              name: "Spore Logic",
              won: s.found,
              title: s.found ? "The true cause, found" : "The rot keeps its secret",
              line: s.found
                ? "The blocked north spring left the old pool still, and still water grew the rot. Open the spring, and the grove can heal."
                : "The true cause wasn't found. The final level will be harder without it.",
              stats: [
                ["Tests used", `${s.tests.length}`],
                ["Clues", `${evidence.length}`],
                ["Big misses", `${s.bigMisses}`],
                ["Insight points", `${s.points}`],
              ],
              notes: [
                <>
                  Define the problem, gather information from many voices, test the smallest safe
                  thing.
                </>,
                ...(run.clues.length < 3
                  ? [<>Quiet mushrooms who never shared in Level 1 held the key clues.</>]
                  : []),
              ],
              badge: o.badge
                ? { name: "Spore Detective", how: "The true cause found in two tests or fewer." }
                : undefined,
            }}
            log={SPORE_LOG[4]}
            onDone={(reflection) => onComplete({ ...o, reflection })}
          />
        </>
      }
    >
      <FieldClues clues={clues} s={s} />
      {gathering && <MarkerProjector clues={clues} refs={markers} />}
      {s.picked.map((c, i) => (
        <Patch key={c} at={LEVEL4.patches[i]} test={s.tests.find((t) => t.cause === c)} />
      ))}
      <Rustles unfound={hide.unfound} spots={LEVEL4.spots} player={hide.player} />
    </GroveWorld>
  );
}

/** A test patch on the forest floor: grey while untested, green if the rot stopped, red if not. */
function Patch({ at, test }: { at: { x: number; z: number }; test?: { found: boolean } }) {
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const color = !test ? "#9aa8a2" : test.found ? "#7fd1a3" : C.coral;
  useFrame(({ clock }) => {
    if (mat.current)
      mat.current.emissiveIntensity = (test ? 1.6 : 0.4) + Math.sin(clock.elapsedTime * 2) * 0.2;
  });
  return (
    <mesh position={[at.x, heightAt(at.x, at.z) + 0.05, at.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[1.1, 32]} />
      <meshStandardMaterial
        ref={mat}
        color={color}
        emissive={color}
        emissiveIntensity={0.4}
        transparent
        opacity={0.8}
        toneMapped={false}
      />
    </mesh>
  );
}

/**
 * The things in the hollow worth looking at. Each has its own shape, and a faint shimmer
 * until you've looked at it; then it glows.
 */
function FieldClues({ clues, s }: { clues: FieldClue[]; s: Lab }) {
  return (
    <group>
      {clues.map((c) =>
        // Nothing there until a mushroom points you to it.
        clueUnlocked(s, c.id) ? <FieldThing key={c.id} c={c} seen={s.looked.includes(c.id)} /> : null,
      )}
    </group>
  );
}

/** Over a clue you've been told about but not yet looked at: a pillar of light, seen from afar. */
function Beacon() {
  const beam = useRef<THREE.MeshBasicMaterial>(null);
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (beam.current) beam.current.opacity = 0.22 + Math.sin(t * 3) * 0.08;
    if (ring.current) {
      const k = (t * 0.8) % 1;
      ring.current.scale.setScalar(0.6 + k * 2.2);
      (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k);
    }
  });
  return (
    <group>
      <mesh position={[0, 6, 0]}>
        <cylinderGeometry args={[0.35, 0.9, 12, 16, 1, true]} />
        <meshBasicMaterial ref={beam} color={C.amber} transparent opacity={0.25} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={ring} position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1, 1.2, 40]} />
        <meshBasicMaterial color={C.amber} transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <pointLight position={[0, 1.5, 0]} color={C.amber} intensity={2} distance={7} decay={2} />
    </group>
  );
}

function FieldThing({ c, seen }: { c: FieldClue; seen: boolean }) {
  const ring = useRef<THREE.MeshBasicMaterial>(null);
  const y = heightAt(c.x, c.z);
  useFrame(({ clock }) => {
    if (ring.current)
      ring.current.opacity = seen
        ? 0.55
        : 0.18 + (Math.sin(clock.elapsedTime * 2.4 + c.x) + 1) * 0.12;
  });
  return (
    <group position={[c.x, y, c.z]}>
      {!seen && <Beacon />}
      {c.id === "puddle" && (
        <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.3, 24]} />
          <meshStandardMaterial color="#3c3a2a" roughness={0.15} metalness={0.2} />
        </mesh>
      )}
      {c.id === "drift" && (
        <>
          <mesh position={[0, 0.5, 0]}>
            <cylinderGeometry args={[0.55, 0.7, 1, 10]} />
            <meshStandardMaterial color="#3a2c22" roughness={1} />
          </mesh>
          <mesh position={[0, 0.35, -0.75]} scale={[1, 0.5, 0.7]}>
            <sphereGeometry args={[0.6, 12, 8]} />
            <meshStandardMaterial
              color={C.violet}
              emissive={C.violet}
              emissiveIntensity={0.6}
              toneMapped={false}
            />
          </mesh>
        </>
      )}
      {c.id === "channel" &&
        [-1.6, -0.8, 0, 0.8, 1.6].map((dz, i) => (
          <mesh key={i} position={[(i % 2) * 0.25, 0.25, dz]} scale={0.45 + (i % 3) * 0.1}>
            <dodecahedronGeometry args={[0.8, 0]} />
            <meshStandardMaterial color="#5a605c" roughness={1} flatShading />
          </mesh>
        ))}
      {c.id === "stump" && (
        <mesh position={[0, 0.45, 0]}>
          <cylinderGeometry args={[0.7, 0.85, 0.9, 9]} />
          <meshStandardMaterial color="#4a4a52" roughness={1} />
        </mesh>
      )}
      {c.id === "roots" &&
        [0, 1, 2].map((i) => (
          <mesh key={i} position={[0, 0.15, 0]} rotation={[Math.PI / 2, 0, i * 1.1]}>
            <torusGeometry args={[0.9 + i * 0.2, 0.09, 6, 18, Math.PI]} />
            <meshStandardMaterial color="#6b5a3c" roughness={1} />
          </mesh>
        ))}
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.6, 1.9, 40]} />
        <meshBasicMaterial
          ref={ring}
          color={seen ? "#7fd1a3" : C.ivory}
          transparent
          opacity={0.2}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
