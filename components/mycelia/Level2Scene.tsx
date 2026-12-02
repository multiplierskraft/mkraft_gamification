import { useFrame } from "@react-three/fiber";
import { BRIEFS } from "@/engine/grove/briefs";
import { SPORE_LOG } from "@/engine/grove/content";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { GroveWorld, type CastView, type ControlRow } from "./GroveWorld";
import { HintPill, Speaker } from "./hud";
import { castViews, LevelEnd, standingFor, useLevel } from "./level";
import { castRules, type CastId } from "./level1";
import { arrivedText, level2Outcome, newRelay, relay, relayLeft, targetOf, type Relay } from "./level2";
import { LevelBar } from "./levelbar";
import { Rustles, useHiding } from "./hiding";
import {
  EchoChoices,
  IssueCard,
  Objectives,
  PhraseChoices,
  Team,
  TitleCard,
  elderLine,
  inConversation,
} from "./Level2Ui";
import { PATHS, heightAt } from "./map";
import { LEVEL2, level2Layout } from "./placements";
import { C } from "./palette";
import type { LevelOutcome, Run } from "./run";
import { useRecordedReducer } from "./sync";
import { LevelBrief, Toast } from "./ui";

const CONTROLS: ControlRow[] = [
  [["W", "A", "S", "D"], "Move"],
  [["Click"], "Walk there"],
  [["Shift"], "Hold while moving: nitro"],
  [["Space"], "Hold: listen / pass on"],
  [["Q", "E"], "Turn camera"],
];
/** Who hides in Level 2: everyone, each at its relay root (Morel where the rot began). */
const HIDERS: CastId[] = ["morel", "inkcap", "bracket", "puffball", "chanterelle"];

/** Level 2 · Signal Roots: pass a warning through the roots without it changing on the way. */
export function Level2({ run, onComplete }: { run: Run; onComplete: (o: LevelOutcome) => void }) {
  const [s, dispatch] = useRecordedReducer(
    (st: Relay, a: Parameters<typeof relay>[1]) => relay(st, a, run),
    run,
    newRelay,
  );
  // This run's relay: the order the warning travels in, and who stands where.
  const CHAIN = s.chain;
  const layout = useMemo(() => level2Layout(s.chain), [s.chain]);
  const life = useLevel({
    state: s,
    dispatch,
    run,
    // Blasted out by the Gloom: the level ends where it stands.
    end: () => ({ type: "end" as const }),
    // The level clock; a facilitator's extra time adds to it.
    tick: (dt) => ({ type: "tick" as const, dt }),
    extend: (ms) => ({ type: "extend" as const, ms }),
  });
  const { playing, hint, setHint, stateRef: state } = life;

  const trustOf = (id: CastId) => s.trust[id] ?? run.trust[id];
  // The warning flies from the last mushroom that had it to the next; at the end, back along
  // the valley path to the Heartwood.
  const flight = useMemo<[number, number][]>(() => {
    const spot = (id: CastId) => layout.spots[id];
    if (s.phase === "arrive") {
      const valley = PATHS.find((p) => p.to === "whisper")!.pts;
      const last = spot(CHAIN.at(-1)!);
      return [
        [last.x, last.z],
        ...[...valley].reverse().map(([x, z]) => [x, z] as [number, number]),
        [0, 0],
      ];
    }
    const a = s.hop === 0 ? spot("morel") : spot(CHAIN[s.hop - 1]);
    const b = spot(CHAIN[s.hop]);
    return [
      [a.x, a.z],
      [b.x, b.z],
    ];
  }, [s.phase, s.hop, layout, CHAIN]);
  const target = targetOf(s);
  // Hints from holding the wrong mushroom only last until the warning moves on.
  useEffect(() => setHint(null), [setHint, s.phase, s.hop, s.heard]);
  // Everyone hides at their post until you walk up to them.
  const hide = useHiding({
    ids: HIDERS,
    spots: layout.spots,
    posts: layout.posts,
    left: run.relaxed ? null : relayLeft(s, run.relaxed),
    on: playing && s.phase === "find",
    setHint,
    want: target,
  });

  const cast = castViews((c) => {
    const t = trustOf(c.id);
    const i = CHAIN.indexOf(c.id);
    const h = i >= 0 ? s.hops[i] : null;
    // Passed the warning on wrong: a "?" stays over its head.
    const confused = !!h?.misheard && h.check === "confirm";
    const v: CastView = {
      hidden: hide.hidden(c.id),
      cloaked: hide.hidden(c.id),
      glow: 0.08 + t * 0.85,
      tone: t >= 0.8 ? "good" : t < 0.3 ? "bad" : null,
      bubble:
        c.id === "morel" && s.heard && s.hop === 0 && (s.phase === "find" || s.phase === "phrase")
          ? { text: "The rot started at the old pool! Tell the Heartwood, quick.", tone: "speak" }
          : confused
            ? { text: "?", tone: "cut" }
            : null,
      // Still waiting for the warning (what the one you're with says is in the panel below).
      waiting: c.id === "morel" ? !s.heard : !!h && h.check === undefined,
      // Spoken with: Morel once you've heard it, the others once the warning has passed.
      done: c.id === "morel" ? s.heard : !!h && h.check !== undefined,
    };
    return v;
  });
  const talking = inConversation(s);

  const base = 0.2;
  const heart =
    base + (s.phase === "end" ? (s.distortion === 0 ? 0.2 : 0.08) : (s.hop / CHAIN.length) * 0.1);
  const o = level2Outcome(s);

  return (
    <GroveWorld
      posts={layout.posts}
      run={run}
      opened={run.level}
      spots={layout.spots}
      start={LEVEL2.start}
      goal={
        s.phase === "find"
          ? hide.near(target, `${s.heard ? "Send it to" : "Listen to"} ${castRules(target).name}`)
          : null
      }
      onTick={hide.tick}
      cast={cast}
      heart={heart}
      ending={life.ending(o.won)}
      active={playing && s.phase === "find"}
      canHold={(id) => {
        if (hide.hidden(id)) return "Something is hiding there. Walk closer.";
        const want = targetOf(state.current);
        if (id === want) return null;
        return state.current.heard
          ? `The warning goes to ${castRules(want).name} next. Find it — the map shows where.`
          : "Morel saw the rot first. Go and listen to Morel.";
      }}
      onHold={() => dispatch({ type: "heard" })}
      holdText={(name) =>
        state.current.heard
          ? `Keep holding: ${name} turns to listen…`
          : "Keep holding: Morel is telling you what it saw…"
      }
      onHint={setHint}
      labels={playing && s.phase !== "brief"}
      focus={playing && talking ? CHAIN[s.hop] : null}
      controls={CONTROLS}
      overlay={
        <>
          {s.phase !== "brief" && s.phase !== "end" && playing && (
            <LevelBar
              level={2}
              left={run.relaxed ? null : relayLeft(s, run.relaxed)}
            />
          )}
          {s.phase !== "brief" && s.phase !== "end" && playing && !talking && (
            <>
              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
                <div className="space-y-3">
                  <TitleCard s={s} />
                  <Team s={s} trustOf={trustOf} />
                </div>
                <div className="flex flex-col items-end gap-3">
                  <Objectives s={s} />
                  <IssueCard s={s} run={run} />
                </div>
              </div>
              <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex flex-col items-center gap-2 lg:left-[13rem] xl:right-[14rem]">
                <Toast item={s.feed} />
                {/* One voice: a hint when there is one, otherwise what to do next. */}
                <div className="w-full max-w-3xl">
                  <HintPill text={hint ?? elderLine(s, run)} />
                </div>
              </div>
            </>
          )}
          {playing && talking && (
            <>
              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
                <TitleCard s={s} talking />
                <IssueCard s={s} run={run} />
              </div>
              <div className="pointer-events-none absolute inset-x-4 bottom-4 flex flex-col items-center gap-2">
                <Toast item={s.feed} />
                {s.phase === "phrase" && (
                  <PhraseChoices
                    s={s}
                    run={run}
                    onPick={(p) => dispatch({ type: "phrase", phrase: p })}
                    onLeave={() => dispatch({ type: "leave" })}
                  />
                )}
                {s.phase === "travel" && (
                  <div className="w-full max-w-3xl">
                    <Speaker
                      who="elder"
                      text={`The warning travels along the roots to ${castRules(CHAIN[s.hop]).name}… Now listen to what it says back.`}
                    />
                  </div>
                )}
                {s.phase === "echo" && (
                  <EchoChoices
                    s={s}
                    run={run}
                    onCheck={(c) => dispatch({ type: "check", check: c })}
                  />
                )}
              </div>
            </>
          )}
          {s.phase === "brief" && (
            <LevelBrief
              posts={layout.posts}
              level={2}
              {...BRIEFS[2]}
              standing={standingFor(2, run)}
              onStart={() => dispatch({ type: "begin" })}
            />
          )}
          <LevelEnd
            life={life}
            banner={
              !s.delivered
                ? "The warning never reached the Heartwood."
                : s.distortion === 0
                  ? "The warning arrived exactly as sent. A new root opens…"
                  : "The warning arrived — but not as you sent it."
            }
            results={{
              level: 2,
              name: "Signal Roots",
              won: o.won,
              title: !s.delivered
                ? "The warning didn't arrive"
                : s.distortion === 0
                  ? "A clear signal"
                  : "The message changed on the way",
              line: s.delivered
                ? `The Heartwood heard: ${arrivedText(s)}`
                : "The level ended before the warning reached the Heartwood.",
              stats: [
                ["Mistakes that travelled", `${s.distortion}`],
                [
                  "Wrong echoes caught",
                  `${s.hops.filter((h) => h.misheard && h.check === "correct").length}`,
                ],
                ["Plain sends", `${s.hops.filter((h) => h.phrase === "plain").length} of 4`],
                ["Clarity points", `${s.points}`],
              ],
              notes: [
                <>Closed-loop talk: say it, they say it back, you confirm or correct.</>,
                o.won ? (
                  <>A shortcut root to the Heartwood is open. It will help in the final level.</>
                ) : (
                  <>Without a clean signal, the shortcut root stays closed.</>
                ),
              ],
              badge:
                o.won
                  ? { name: "Clear Signal", how: "The warning arrived with no distortion." }
                  : undefined,
            }}
            log={SPORE_LOG[2]}
            onDone={(reflection) => onComplete({ ...o, reflection })}
          />
        </>
      }
    >
      <Orb
        points={flight}
        moving={s.phase === "travel" || s.phase === "arrive"}
        distortion={s.distortion}
        onDone={() => dispatch({ type: s.phase === "arrive" ? "delivered" : "arrived" })}
      />
      {s.phase === "end" && o.won && <Shortcut />}
      <Rustles unfound={hide.unfound} spots={layout.spots} player={hide.player} />
    </GroveWorld>
  );
}

/** The warning itself: a ball of light that flies between mushrooms, dimmer for every mistake. */
function Orb({
  points,
  moving,
  distortion,
  onDone,
}: {
  points: [number, number][];
  moving: boolean;
  distortion: number;
  onDone: () => void;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const walk = useRef({ leg: 0, t: 0, done: false });
  const done = useRef(onDone);
  done.current = onDone;
  const legLen = (i: number) =>
    Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]) || 0.01;
  useEffect(() => {
    walk.current = { leg: 0, t: 0, done: false };
  }, [points, moving]);
  useFrame(({ clock }, dt) => {
    const m = mesh.current;
    if (!m) return;
    const w = walk.current;
    m.visible = moving;
    if (!moving || w.done || points.length < 2) return;
    w.t += (Math.min(dt, 0.05) * 9) / legLen(w.leg);
    while (w.t >= 1 && !w.done) {
      w.t -= 1;
      w.leg += 1;
      if (w.leg >= points.length - 1) {
        w.done = true;
        // The orb must be seen arriving, even on a slow machine.
        setTimeout(() => done.current(), 150);
        return;
      }
    }
    const [ax, az] = points[w.leg];
    const [bx, bz] = points[w.leg + 1];
    const x = ax + (bx - ax) * w.t;
    const z = az + (bz - az) * w.t;
    // A short hop between mushrooms arcs up; the long run home hugs the path.
    const arc = points.length === 2 ? Math.sin(w.t * Math.PI) * 2.5 : 0;
    m.position.set(x, heightAt(x, z) + 0.8 + arc + Math.sin(clock.elapsedTime * 6) * 0.06, z);
  });
  // A safety net: if frames stall (hidden tab), the message still arrives.
  useEffect(() => {
    if (!moving) return;
    let len = 0;
    for (let i = 0; i < points.length - 1; i++) len += legLen(i);
    const id = setTimeout(
      () => {
        if (!walk.current.done) {
          walk.current.done = true;
          done.current();
        }
      },
      (len / 9) * 1000 + 2500,
    );
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moving, points]);
  const color = distortion === 0 ? C.ivory : distortion === 1 ? C.amber : C.coral;
  return (
    <mesh ref={mesh} visible={false}>
      <sphereGeometry args={[0.3, 20, 20]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={4 - distortion}
        toneMapped={false}
      />
      <pointLight color={color} intensity={3} distance={8} decay={2} />
    </mesh>
  );
}

/** A clean signal opens a new glowing root along the valley path, all the way to the Heartwood. */
function Shortcut() {
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const geo = useMemo(() => {
    const pts = [...PATHS.find((p) => p.to === "whisper")!.pts]
      .reverse()
      .map(([x, z]) => new THREE.Vector3(x + 1.6, heightAt(x + 1.6, z) + 0.08, z));
    pts.push(new THREE.Vector3(0, 0.08, 0));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.12, 8, false);
  }, []);
  useFrame(({ clock }) => {
    if (mat.current) mat.current.emissiveIntensity = 2 + Math.sin(clock.elapsedTime * 3) * 0.8;
  });
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial
        ref={mat}
        color={C.ivory}
        emissive={C.amber}
        emissiveIntensity={2}
        toneMapped={false}
      />
    </mesh>
  );
}
