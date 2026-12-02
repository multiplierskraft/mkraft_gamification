import { useFrame } from "@react-three/fiber";
import { BRIEFS } from "@/engine/grove/briefs";
import { SPORE_LOG } from "@/engine/grove/content";
import { useCallback, useRef, useState } from "react";
import * as THREE from "three";

import { cn } from "@/lib/utils";

import { GroveWorld, type CastView } from "./GroveWorld";
import { castViews, LevelEnd, standingFor, useLevel } from "./level";
import { castRules, type CastId } from "./level1";
import { ACCORDS, SIDES, accordOpen, canAccord, knot, level3Outcome, newKnot, rotLeft, type Ask, type Side } from "./level3";
import { AccordPanel, CheckPanel, Objective, ProposeButton, Roster, TalkPanel, TitleCard } from "./Level3Ui";
import { LevelBar } from "./levelbar";
import { Rustles, useHiding } from "./hiding";
import { C } from "./palette";
import { LEVEL3 } from "./placements";
import type { LevelOutcome, Run } from "./run";
import { useRecordedReducer } from "./sync";
import { HintPill } from "./hud";
import { LevelBrief, Toast } from "./ui";

const POOL = new THREE.Vector3(LEVEL3.pool.x, 0.1, LEVEL3.pool.z);

/** Who hides in Level 3: the two sides of the fight. */
const HIDERS: CastId[] = ["chanterelle", "bracket"];

const isSide = (id: CastId): id is Side => id === "chanterelle" || id === "bracket";

/** Level 3 · Knot & Rot: find what each side needs before the rot reaches the pool. */
export function Level3({ run, onComplete }: { run: Run; onComplete: (o: LevelOutcome) => void }) {
  const [s, dispatch] = useRecordedReducer(knot, run, newKnot);
  const [proposing, setProposing] = useState(false);
  // "Propose an accord": the understanding check comes first, once.
  const [checking, setChecking] = useState(false);
  const propose = () => (s.understood ? setProposing(true) : setChecking(true));
  const life = useLevel({
    state: s,
    dispatch,
    run,
    // Blasted out by the Gloom: the level ends where it stands.
    end: () => ({ type: "end" as const }),
    tick: (dt) => ({ type: "tick" as const, dt }),
    // A facilitator's extra time pushes the rot back.
    extend: (ms) => ({ type: "extend" as const, ms }),
  });
  const { playing, hint, setHint, stateRef: state } = life;

  // The two sides hide on their banks of the pool until you walk up to them.
  const hide = useHiding({
    ids: HIDERS,
    spots: LEVEL3.spots,
    posts: LEVEL3.posts,
    left: rotLeft(s),
    on: playing && s.phase === "play" && !s.talking,
    setHint,
  });
  const full = s.accord === "spring";
  const cast = castViews((c) => {
    const t = isSide(c.id) ? s.trust[c.id] : run.trust[c.id];
    const side = isSide(c.id) ? c.id : null;
    const said = side ? s.say[side] : undefined;
    const v: CastView = {
      hidden: hide.hidden(c.id),
      cloaked: hide.hidden(c.id),
      glow: 0.08 + t * 0.85,
      turned: !!side && t < 0.25,
      tone: t >= 0.8 ? "good" : t < 0.3 ? "bad" : null,
      // The one you're talking to speaks in the panel below; over its head, just "…".
      // Out of a conversation, its last line stays up, and a side with needs left waits.
      waiting:
        !!side && s.phase === "play" && (s.talking === side || (!said && s.revealed[side] < 2)),
      bubble:
        side && said && s.phase === "play" && s.talking !== side
          ? { text: said, tone: said === SIDES[side].hurt ? "cut" : "speak" }
          : null,
      // Spoken with: it has shared a need (or you've asked it once).
      done: !!side && (s.revealed[side] > 0 || s.warmed[side]),
    };
    return v;
  });

  // Stable, so the conversation's key listener isn't swapped on every rot tick.
  const onAsk = useCallback((ask: Ask) => dispatch({ type: "ask", ask }), []);
  const onLeave = useCallback(() => dispatch({ type: "leave" }), []);

  const o = level3Outcome(s);
  const heart = 0.4 + (s.phase === "end" ? (full ? 0.2 : s.accord ? 0.1 : 0) : 0);

  return (
    <GroveWorld
      posts={LEVEL3.posts}
      run={run}
      opened={run.level}
      spots={LEVEL3.spots}
      start={LEVEL3.start}
      goal={hide.guide}
      onTick={hide.tick}
      cast={cast}
      heart={heart}
      ending={life.ending(full)}
      active={playing && s.phase === "play"}
      moveBlock={s.talking ? "Step away from this conversation first." : null}
      canHold={(id) =>
        hide.hidden(id)
          ? "Something is hiding there. Walk closer."
          : isSide(id)
          ? state.current.talking
            ? "Step away from this conversation first."
            : null
          : `${castRules(id).name} isn't part of this fight. Chanterelle and Bracket are.`
      }
      onHold={(id) => isSide(id) && dispatch({ type: "talk", side: id })}
      holdText={(name) => `Keep holding: ${name} is deciding whether to talk to you…`}
      onHint={setHint}
      labels={playing && s.phase === "play"}
      focus={playing && s.phase === "play" ? s.talking : null}
      overlay={
        <>
          {s.phase === "play" && playing && (
            <>
              <LevelBar
                level={3}
                left={rotLeft(s)}
                what="until the rot reaches the pool"
              />
              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
                <div className="space-y-3">
                  <TitleCard s={s} />
                  <Roster s={s} run={run} />
                </div>
                <Objective s={s} onPropose={propose} />
              </div>
              {/* In a conversation the minimap and controls hide; the objective stays right. */}
              <div
                className={cn(
                  "pointer-events-none absolute bottom-4 flex flex-col items-center gap-2",
                  s.talking
                    ? "left-4 right-4 lg:right-[22rem]"
                    : "inset-x-0 px-4 lg:left-[13rem] xl:right-[14rem]",
                )}
              >
                <Toast item={s.feed} />
                {/* Always in reach at the bottom too (the right column hides on small screens). */}
                {canAccord(s) && !s.talking && (
                  <div className="w-full max-w-xs sm:hidden">
                    <ProposeButton onClick={propose} />
                  </div>
                )}
                {s.talking ? (
                  <TalkPanel s={s} onAsk={onAsk} onLeave={onLeave} />
                ) : (
                  <HintPill text={hint ?? hintFor(s)} />
                )}
              </div>
              {checking && !s.understood && (
                <CheckPanel
                  s={s}
                  onPick={(answer) => {
                    dispatch({ type: "understand", answer });
                    setChecking(false);
                    setProposing(true);
                  }}
                />
              )}
              {proposing && (
                <AccordPanel
                  s={s}
                  onPick={(id) => {
                    setProposing(false);
                    dispatch({ type: "accord", accord: id, promise: s.revealed.chanterelle >= 2 });
                  }}
                  onClose={() => setProposing(false)}
                />
              )}
            </>
          )}
          {s.phase === "brief" && (
            <LevelBrief
              posts={LEVEL3.posts}
              level={3}
              {...BRIEFS[3]}
              standing={standingFor(3, run)}
              onStart={() => dispatch({ type: "begin" })}
            />
          )}
          <LevelEnd
            life={life}
            banner={
              full
                ? "The knot loosens. Water runs to both sides…"
                : s.accord
                  ? "A deal is made — but the knot is still there."
                  : s.rot >= 100
                    ? "The rot reached the pool."
                    : "You leave the pool. The two sides still disagree."
            }
            results={{
              level: 3,
              name: "Knot & Rot",
              won: full,
              title: full
                ? "The knot is untangled"
                : s.accord
                  ? "A deal, not an accord"
                  : s.rot >= 100
                    ? "The rot reached the pool"
                    : "The knot is still tied",
              line:
                o.summary +
                ".",
              stats: [
                ["Needs found", `${s.revealed.chanterelle + s.revealed.bracket} of 4`],
                ["Attacks", `${s.attacks}`],
                ["Rot", `${Math.round(s.rot)}%`],
                ["Resolution points", `${s.points}`],
              ],
              notes: [
                <>Positions are what people demand. Needs are why. Accords are built from needs.</>,
                full ? (
                  <>The north spring runs again. Both sides will help you in the final level.</>
                ) : (
                  <>Without a real accord, the roots stay wary of each other — and of you.</>
                ),
                ...(full && s.promiseKept
                  ? [<>You also answered Chanterelle's fear of broken promises. Extra points.</>]
                  : []),
              ],
              badge: o.badge
                ? {
                    name: "Knot Untangler",
                    how: "An accord that met both needs, with no attacks.",
                  }
                : undefined,
            }}
            log={SPORE_LOG[3]}
            onDone={(reflection) => onComplete({ ...o, reflection })}
          />
        </>
      }
    >
      <PoolAndKnot rot={s.rot} untangled={full} />
      <Rustles unfound={hide.unfound} spots={LEVEL3.spots} player={hide.player} />
    </GroveWorld>
  );
}

/** What to do next, said once and only while it adds something. */
function hintFor(s: ReturnType<typeof newKnot>) {
  const spring = ACCORDS.find((a) => a.id === "spring")!;
  const shut = (["chanterelle", "bracket"] as const).filter((x) => s.closed?.[x]);
  if (shut.length)
    return canAccord(s)
      ? `${shut.map((x) => (x === "chanterelle" ? "Chanterelle" : "Bracket")).join(" and ")} closed off. Propose the best deal you can with what you know.`
      : `${shut.map((x) => (x === "chanterelle" ? "Chanterelle" : "Bracket")).join(" and ")} closed off before sharing a need. No deal can be made now; the rot will take the pool.`;
  if (s.revealed.chanterelle === 0 && s.revealed.bracket === 0)
    return "Chanterelle holds the east bank, Bracket the west. Walk up to one and hold Space to hear its side.";
  if (accordOpen(s, spring))
    return "You know what both sides need. Propose an accord when you're ready.";
  const who = s.revealed.chanterelle < 2 ? "Chanterelle" : "Bracket";
  return canAccord(s)
    ? `You could propose a deal now, but you don't know everything yet. ${who} has more to tell you.`
    : `Now hear the other side: go to ${s.revealed.chanterelle === 0 ? "Chanterelle" : "Bracket"}.`;
}

/** The pool, the knot of roots around it, and the rot creeping out from the knot. */
function PoolAndKnot({ rot, untangled }: { rot: number; untangled: boolean }) {
  const rotMesh = useRef<THREE.Mesh>(null);
  const knots = useRef<THREE.Group>(null);
  const water = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }, dt) => {
    if (rotMesh.current) {
      const want = untangled ? 0.01 : 1.2 + (rot / 100) * 7.5;
      const s = THREE.MathUtils.damp(rotMesh.current.scale.x, want, 3, dt);
      rotMesh.current.scale.set(s, s, 1);
    }
    if (knots.current) {
      const want = untangled ? 0.01 : 1;
      const k = THREE.MathUtils.damp(knots.current.scale.x, want, 1.5, dt);
      knots.current.scale.setScalar(k);
      knots.current.rotation.y += dt * (untangled ? 2 : 0.15);
    }
    if (water.current)
      water.current.emissiveIntensity = untangled
        ? 1.6 + Math.sin(clock.elapsedTime * 2) * 0.3
        : 0.25;
  });
  return (
    <group position={POOL}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[5.4, 48]} />
        <meshStandardMaterial
          ref={water}
          color="#1d5b6b"
          emissive="#5fc3d6"
          emissiveIntensity={0.25}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={rotMesh} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[1, 48]} />
        <meshStandardMaterial
          color="#1a0f0c"
          emissive={C.coral}
          emissiveIntensity={0.18}
          transparent
          opacity={0.85}
          toneMapped={false}
        />
      </mesh>
      <group ref={knots} position={[0, 0.6, 0]}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} rotation={[i * 0.9, i * 1.3, 0]}>
            <torusKnotGeometry args={[0.45, 0.07, 96, 8, 2 + i, 3]} />
            <meshStandardMaterial color={i === 1 ? "#d98b3a" : "#7a5236"} roughness={0.8} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
