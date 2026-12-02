import { Sparkles, Stars } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, RotateCcw } from "lucide-react";
import * as THREE from "three";

import { cn } from "@/lib/utils";

import { EDGES, NODES, curveFor, nodeById } from "./graph";
import { REGIONS, heightAt, regionAt, walk, type Obstacle } from "./map";
import { Minimap, RegionBanner } from "./Minimap";
import { Forest } from "./Terrain";
import { CAST, standPoint, type CastMember } from "./cast";
import { castRules, type CastId } from "./level1";
import { ForestSpirit } from "./ForestSpirit";
import { cue, forest } from "./audio";
import { Heartwood } from "./Heartwood";
import { Mushroom } from "./Mushroom";
import { Mycelium } from "./Mycelium";
import { PerkSpots } from "./PerkSpots";
import { PERK_KIND, usePerks, type Perk } from "./perks";
import { SEE } from "./seeThrough";
import { NavPanel, TopNav, type Tab } from "./Nav";
import { C } from "./palette";
import { healthOf, type Run } from "./run";
import { T } from "@/engine/grove/tuning";
import { BLAST_DIVE, GloomLayer, GloomToast } from "./GloomWorld";
import { gloom } from "./gloom";
import { ChoiceKeys } from "./hud";
import { BlightField, RotFlash } from "./Blight";
import { MistakeWarning } from "./levelbar";
import { BlastOverlay, PauseOverlay } from "./ui";
import { registerPlayer } from "./whereabouts";
import { NitroGauge, boost, resetBoost, stepBoost } from "./boost";

/** The night air: fog, and the sky where it meets the trees. */
const MIST = "#123d39";

/** How big the cast stand in the grove, next to you. */
const CAST_SCALE = 1.6;

/** Where you stand when a level starts: just inside the glade, facing the Heartwood. */
const START: [number, number] = [0, 9];
const SPEED = 5.5;
const HOLD_MS = 1100;
const NEAR = 3.4;

/** Keys that walk you, in the camera's frame. */
const KEYS: Record<string, [number, number]> = {
  w: [0, 1],
  arrowup: [0, 1],
  s: [0, -1],
  arrowdown: [0, -1],
  a: [-1, 0],
  arrowleft: [-1, 0],
  d: [1, 0],
  arrowright: [1, 0],
};

/** Where a level puts the cast: a spot per mushroom; anyone left out stands in the glade. */
export type Spots = Partial<Record<CastId, { x: number; z: number }>>;

function placeCast(spots: Spots | undefined) {
  return Object.fromEntries(
    CAST.map((c) => {
      const s = spots?.[c.id];
      const v = s ? new THREE.Vector3(s.x, 0, s.z) : standPoint(c.node);
      v.y = heightAt(v.x, v.z);
      return [c.id, v];
    }),
  ) as Record<CastId, THREE.Vector3>;
}

/** What the player is asking to do this frame. */
type Input = {
  keys: Set<string>;
  target: { x: number; z: number } | null;
  turn: number;
  /** Shift held: nitro while moving. */
  boost: boolean;
};

type Quality = "high" | "low";

/** Shared, per-frame state the scene parts read without re-rendering React. */
export type Live = {
  player: THREE.Vector3;
  hold: { id: CastId; start: number; timer: ReturnType<typeof setTimeout> } | null;
  heart: number;
  /** The level is over: the camera turns to the Heartwood, which wakes if you won. */
  ending: "won" | "lost" | null;
  /** Level 5: how far the Long Dark has come, 0–1. */
  darkness: number;
  /** Which way the player faces (radians, 0 = +z). */
  facing: number;
  /** Regions open so far (the run level). */
  opened: number;
  /** Set to swing the camera straight behind this heading (then cleared). */
  snapYaw?: number;
  /** Where each mushroom stands in this level. */
  spots: Record<CastId, THREE.Vector3>;
  /** In a conversation: the camera moves in on you and this mushroom. */
  focus: CastId | null;
  /** The cast stand still; you walk round them. */
  obstacles: Obstacle[];
  /** A disaster the Gloom brought: in your way until it's cleared. */
  hazards: Obstacle[];
  /** The Heartwood's health, 0–1, and how many of its five parts are restored. */
  health: number;
  restored: number;
};

export type Bubble = { text: string; tone: "speak" | "cut" } | null;

/** How a level wants one mushroom shown. */
export type CastView = {
  /** 0 (dim) to 1 (glowing). */
  glow: number;
  /** Turned away: hurt, guarded or sulking. */
  turned?: boolean;
  /** The name tag's border: glowing ally, hurt, or neutral. */
  tone?: "good" | "bad" | null;
  bubble?: Bubble;
  /** Not found yet: no name tag, no speech. */
  hidden?: boolean;
  /** Hidden out in the open (Levels 2–5): not drawn at all until found. */
  cloaked?: boolean;
  /** Has something to say: a "…" over its head. */
  waiting?: boolean;
  /** Already spoken with in this level: its name tag shows a tick. */
  done?: boolean;
  /**
   * Where it stands with you this level, for its name tag: not spoken to yet ("new"), or spoken
   * to but it went badly and is worth another try ("retry"). Done ones use `done`.
   */
  mark?: "new" | "retry" | null;
};

/**
 * The grove every level is played in: roots to walk, mushrooms to hold, the Heartwood, the
 * camera and the effects. A level decides what each mushroom looks like, what holding one
 * means, and adds its own 3D pieces (`children`) and screens (`overlay`).
 */
export function GroveWorld({
  cast,
  heart,
  ending,
  darkness = 0,
  active,
  moveBlock,
  canHold,
  onHold,
  holdText,
  onHint,
  burst,
  children,
  overlay,
  labels: showLabels,
  opened = 1,
  goal,
  spots,
  start,
  onTick,
  run,
  focus = null,
  controls,
  minimap = true,
  posts,
}: {
  cast: Record<CastId, CastView>;
  heart: number;
  ending: "won" | "lost" | null;
  darkness?: number;
  /** Walking and holding are allowed. */
  active: boolean;
  /** When set, tapping a ring shows this instead of walking. */
  moveBlock?: string | null;
  /** Return a reason to refuse a hold before it starts. */
  canHold?: (id: CastId) => string | null;
  onHold?: (id: CastId) => void;
  holdText?: (name: string) => string;
  onHint: (text: string | null) => void;
  burst?: { from: string; key: number } | null;
  children?: ReactNode;
  overlay?: ReactNode;
  labels: boolean;
  /** Regions open so far: the run's level. */
  opened?: number;
  /** Where the compass points, if anywhere. */
  goal?: { x: number; z: number; label: string } | null;
  /** Where this level puts each mushroom. */
  spots?: Spots;
  /** Where you start, and which way you face. */
  start?: { x: number; z: number; facing: number };
  /** Called four times a second with where everyone is: for finding things on the map. */
  onTick?: (live: Live) => void;
  /** The run so far, for the top bar and its pages. */
  run?: Run | null;
  /** Who you're talking to, if anyone: the camera moves in close. */
  focus?: CastId | null;
  /** This level's own controls card (keys, then what they do); a default otherwise. */
  controls?: ControlRow[];
  /** Off for a level whose left column fills the screen and that never leaves the glade. */
  minimap?: boolean;
  /** Why each mushroom stands where it does in this level, shown when you come close. */
  posts?: Partial<Record<CastId, string>>;
}) {
  const [quality, setQuality] = useState<Quality>("high");
  // A page from the top bar is open: the grove waits underneath.
  const [tab, setTab] = useState<Tab | null>(null);
  const playing = active && !tab;
  // Hidden finds at the forest's edge: taken while you're exploring, kept for the run.
  const perks = usePerks();
  const find = useCallback(
    (p: Perk) => {
      if (!props.current.active) return false;
      perks.collect(p.id);
      cue("discover");
      props.current.onHint(`${p.name}: ${p.found} (${PERK_KIND[p.kind].effect})`);
      return true;
    },
    [perks],
  );
  // Post effects start after the first frames: mounted with the canvas they can render blank.
  const [fxReady, setFxReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setFxReady(true), 600);
    return () => clearTimeout(id);
  }, []);
  const fpsText = useRef<HTMLSpanElement>(null);
  const slowSamples = useRef(0);
  const live = useRef<Live>({
    player: new THREE.Vector3(start?.x ?? START[0], 0, start?.z ?? START[1]),
    hold: null,
    heart: 0,
    ending: null,
    darkness: 0,
    facing: start?.facing ?? Math.PI,
    snapYaw: start?.facing ?? Math.PI,
    opened,
    spots: placeCast(spots),
    obstacles: [],
    hazards: [],
    health: 0.2,
    restored: 0,
    focus: null,
  });
  const placed = useMemo(() => placeCast(spots), [spots]);
  live.current.spots = placed;
  live.current.obstacles = useMemo(
    () => CAST.map((c) => ({ x: placed[c.id].x, z: placed[c.id].z, r: 0.7 })),
    [placed],
  );
  const input = useRef<Input>({ keys: new Set(), target: null, turn: 0, boost: false });
  // A full tank of nitro for every level.
  useEffect(() => void resetBoost(), []);
  // Development only: lets a tester jump around the map from the console.
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as Record<string, unknown>).__grove = {
      live,
      teleport: (x: number, z: number, facing?: number) => {
        live.current.player.set(x, heightAt(x, z), z);
        if (facing !== undefined) {
          live.current.facing = facing;
          live.current.snapYaw = facing;
        }
      },
    };
  }, []);
  const labels = useRef<Partial<Record<CastId, HTMLDivElement | null>>>({});
  // Messages that stay "until you walk away" read where you are from here.
  useEffect(() => {
    registerPlayer(() => ({ x: live.current.player.x, z: live.current.player.z }));
    return () => registerPlayer(null);
  }, []);
  // The mushroom you're standing next to is the one you'd talk to: its tag lights up and
  // holding Space starts the conversation.
  const [nearby, setNearby] = useState<CastId | null>(null);
  const castRef = useRef(cast);
  castRef.current = cast;
  useEffect(() => {
    const id = setInterval(() => {
      const l = live.current;
      let best: CastId | null = null;
      let bestD = NEAR;
      if (props.current.active && !props.current.moveBlock && !l.focus)
        for (const c of CAST) {
          if (castRef.current[c.id]?.hidden) continue;
          const d = l.player.distanceTo(l.spots[c.id]);
          if (d <= bestD) {
            best = c.id;
            bestD = d;
          }
        }
      setNearby((n) => (n === best ? n : best));
    }, 150);
    return () => clearInterval(id);
  }, []);
  const nearbyRef = useRef(nearby);
  nearbyRef.current = nearby;
  live.current.heart = heart;
  live.current.ending = ending;
  live.current.darkness = darkness;
  live.current.opened = opened;
  live.current.focus = focus;
  live.current.health = (run ? healthOf(run) : T.startHealth) / 100;
  live.current.restored = run?.results.length ?? 0;

  // Callbacks change every render; the 3D handlers read the latest through a ref.
  const props = useRef({ active: playing, moveBlock, canHold, onHold, holdText, onHint, onTick });
  props.current = { active: playing, moveBlock, canHold, onHold, holdText, onHint, onTick };
  useEffect(() => {
    const id = setInterval(() => props.current.onTick?.(live.current), 250);
    return () => clearInterval(id);
  }, []);

  const walkTo = useCallback((x: number, z: number) => {
    const p0 = props.current;
    if (!p0.active) return;
    if (p0.moveBlock) return p0.onHint(p0.moveBlock);
    input.current.target = { x, z };
    p0.onHint(null);
  }, []);
  const goTo = useCallback(
    (node: string) => {
      const n = nodeById(node);
      walkTo(n.x, n.z);
    },
    [walkTo],
  );

  // Keys walk you (WASD or arrows); Q and E turn the camera.
  useEffect(() => {
    const typing = (e: KeyboardEvent) =>
      e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return;
      // Space: hold it next to a mushroom to start talking (like pressing and holding on it).
      if (e.code === "Space") {
        e.preventDefault();
        if (e.repeat || live.current.hold) return;
        const id = nearbyRef.current;
        const c = id ? CAST.find((x) => x.id === id) : null;
        if (c) startHoldRef.current(c);
        else if (props.current.active && !props.current.moveBlock)
          props.current.onHint("Walk up to a mushroom first. When its name lights up, hold Space to talk.");
        return;
      }
      // Shift: nitro, for as long as it's held while moving.
      if (e.key === "Shift") {
        input.current.boost = true;
        return;
      }
      const k = e.key.toLowerCase();
      if (k === "q") input.current.turn = 1;
      if (k === "e") input.current.turn = -1;
      if (!KEYS[k]) return;
      e.preventDefault();
      const p0 = props.current;
      if (!p0.active) return;
      if (p0.moveBlock) return p0.onHint(p0.moveBlock);
      input.current.keys.add(k);
      input.current.target = null;
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        releaseHoldRef.current();
        return;
      }
      if (e.key === "Shift") {
        input.current.boost = false;
        return;
      }
      const k = e.key.toLowerCase();
      input.current.keys.delete(k);
      if (k === "q" || k === "e") input.current.turn = 0;
    };
    const blur = () => {
      input.current.keys.clear();
      input.current.boost = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);
  // Stop walking the moment movement isn't allowed (a conversation opens, a level ends).
  useEffect(() => {
    if (playing && !moveBlock) return;
    input.current.keys.clear();
    input.current.target = null;
  }, [playing, moveBlock]);

  const startHold = useCallback((c: CastMember) => {
    const p0 = props.current;
    if (!p0.active) return;
    const name = castRules(c.id).name;
    const refusal = p0.canHold?.(c.id);
    if (refusal) return p0.onHint(refusal);
    if (live.current.player.distanceTo(live.current.spots[c.id]) > NEAR)
      return p0.onHint(`Get closer to ${name} first: walk up to it.`);
    // Finished on a timer, not a frame count, so a slow machine is never punished.
    const timer = setTimeout(() => {
      if (live.current.hold?.id !== c.id) return;
      live.current.hold = null;
      forest().holdStop();
      cue("invite");
      props.current.onHint(null);
      props.current.onHold?.(c.id);
    }, HOLD_MS);
    live.current.hold = { id: c.id, start: performance.now(), timer };
    forest().holdStart(HOLD_MS / 1000);
    p0.onHint(p0.holdText?.(name) ?? `Keep holding: ${name} is listening…`);
  }, []);
  const startHoldRef = useRef(startHold);
  startHoldRef.current = startHold;

  // Letting go (the mouse anywhere, or Space) cancels an unfinished hold.
  const releaseHold = useCallback(() => {
    const h = live.current.hold;
    if (h) clearTimeout(h.timer);
    if (h) forest().holdStop();
    if (h && performance.now() - h.start < HOLD_MS)
      props.current.onHint(
        `Too quick: ${castRules(h.id).name} needs a moment. Hold a little longer.`,
      );
    live.current.hold = null;
  }, []);
  const releaseHoldRef = useRef(releaseHold);
  releaseHoldRef.current = releaseHold;
  useEffect(() => {
    window.addEventListener("pointerup", releaseHold);
    return () => window.removeEventListener("pointerup", releaseHold);
  }, [releaseHold]);

  // The level's moments, heard: the Heartwood waking (or not), and each mushroom lighting up,
  // being hurt, or being found.
  useEffect(() => {
    if (ending === "won") cue("wake");
    if (ending === "lost") cue("dusk");
  }, [ending]);
  const heard = useRef<Record<CastId, CastView> | null>(null);
  useEffect(() => {
    const before = heard.current;
    heard.current = cast;
    if (!before) return;
    for (const c of CAST) {
      const a = before[c.id];
      const b = cast[c.id];
      if (!a || !b) continue;
      if (a.hidden && !b.hidden) cue("discover");
      else if (b.glow - a.glow > 0.3) cue("glow");
      else if (b.tone === "bad" && a.tone !== "bad") cue("hurt");
    }
  });

  const onFps = useCallback(
    (fps: number) => {
      if (fpsText.current) fpsText.current.textContent = `${Math.round(fps)} fps`;
      // A weak work laptop: step down once, and say so.
      if (quality === "high" && fps < 35) {
        slowSamples.current += 1;
        if (slowSamples.current >= 6) {
          setQuality("low");
          props.current.onHint("Switched to low quality to keep things smooth on this machine.");
        }
      } else slowSamples.current = 0;
    },
    [quality],
  );

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden" style={{ background: C.teal }}>
      <TopNav run={run} tab={tab} onTab={setTab} />
      <div className="relative min-h-0 flex-1">
        <Canvas
          shadows={quality === "high"}
          dpr={quality === "high" ? [1, 1.75] : 1}
          camera={{ position: [0, 6, 18], fov: 50, far: 220 }}
          gl={{ antialias: quality === "high", powerPreference: "high-performance" }}
        >
          <color attach="background" args={[MIST]} />
          <NightSky live={live} />
          <Stars
            radius={160}
            depth={40}
            count={quality === "high" ? 1800 : 600}
            factor={4}
            fade
            speed={0.4}
          />
          <fog attach="fog" args={[MIST, 22, 75]} />
          <hemisphereLight args={["#7fc4b6", "#13281f", 1.15]} />
          <ambientLight intensity={0.22} color="#9fd3c9" />
          {/* Moonlight from behind the trees: a cool rim on every leaf and cap. */}
          <directionalLight
            position={[-25, 45, -30]}
            intensity={0.75}
            color="#c3d8ff"
            castShadow={quality === "high"}
            shadow-mapSize={[1024, 1024]}
          />

          <Forest opened={opened} quality={quality} onWalk={walkTo} />
          <Roots onGo={goTo} />
          <Mycelium live={live} cast={cast} burst={burst ?? null} />
          <PerkSpots live={live} found={perks.found} onFind={find} />
          <Heartwood live={live} />
          {CAST.map((c) => (
            <CastMushroom
              key={c.id}
              c={c}
              view={cast[c.id]}
              live={live}
              onHold={() => startHold(c)}
            />
          ))}
          <Player live={live} input={input} />
          <FollowCamera live={live} input={input} />
          <LabelProjector labels={labels} live={live} />
          <LongDark live={live} />
          <GloomLayer live={live} />
          <BlightField run={run} />
          {children}
          <Sparkles
            count={quality === "high" ? 500 : 140}
            scale={[150, 7, 150]}
            position={[0, 3, 0]}
            size={1.6}
            speed={0.25}
            color={C.amber}
            opacity={0.7}
          />
          <FpsProbe onSample={onFps} />
          {quality === "high" && fxReady && (
            <EffectComposer>
              <Bloom
                mipmapBlur
                intensity={1.1}
                luminanceThreshold={0.35}
                luminanceSmoothing={0.2}
              />
              <Vignette eskil={false} offset={0.2} darkness={0.75} />
            </EffectComposer>
          )}
        </Canvas>

        {/* Names and speech, moved over each mushroom by LabelProjector. */}
        {showLabels && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {CAST.map((c) => (
              <div
                key={c.id}
                ref={(el) => void (labels.current[c.id] = el)}
                className="group absolute left-0 top-0"
                style={{ visibility: "hidden" }}
              >
                <CastLabel
                  c={c}
                  view={cast[c.id]}
                  post={posts?.[c.id]}
                  near={nearby === c.id && playing && !moveBlock}
                />
              </div>
            ))}
          </div>
        )}

        {active && (
          <>
            {!focus && (
              <>
                <div className="pointer-events-none absolute bottom-4 left-4 z-20 hidden flex-col items-start gap-2 md:flex">
                  <NitroGauge />
                  {minimap && <Minimap live={live} goal={goal ?? null} opened={opened} cast={cast} />}
                </div>
                <Controls rows={controls} />
              </>
            )}
            <RegionBanner live={live} />
          </>
        )}
        {/* Always on, conversations included (where a level may set `active` off). */}
        <RotFlash />
        <GloomToast />
        <PauseOverlay />
        <BlastOverlay />
        <MistakeWarning />
        <ChoiceKeys />
        {overlay}
        {tab && (
          <NavPanel
            tab={tab}
            run={run}
            onClose={() => setTab(null)}
            quality={quality}
            fpsText={fpsText}
            onQuality={() => {
              slowSamples.current = 0;
              setQuality((q) => (q === "high" ? "low" : "high"));
            }}
          />
        )}
      </div>
    </div>
  );
}

export type ControlRow = [string[], string];

const CONTROLS: ControlRow[] = [
  [["W", "A", "S", "D"], "Move"],
  [["Click"], "Walk there"],
  [["Shift"], "Hold while moving: nitro"],
  [["Space"], "Hold to talk"],
  [["Q", "E"], "Turn camera"],
];

/** Bottom right: how to play, always in reach. */
function Controls({ rows = CONTROLS }: { rows?: ControlRow[] }) {
  return (
    <div
      className="grove-controls pointer-events-none absolute bottom-4 right-4 z-10 rounded-2xl border border-white/10 bg-[rgba(10,32,29,0.8)] px-4 py-3 text-[0.82rem] backdrop-blur-md"
      style={{ color: C.ivory }}
    >
      {rows.map(([keys, label]) => (
        <div key={label} className="flex items-center justify-between gap-5 py-1">
          <span className="flex gap-1">
            {keys.map((k) => (
              <kbd
                key={k}
                className="min-w-6 rounded-md border border-white/25 bg-white/5 px-1.5 py-0.5 text-center font-sans text-[0.72rem]"
              >
                {k}
              </kbd>
            ))}
          </span>
          <span className="text-white/80">{label}</span>
        </div>
      ))}
    </div>
  );
}

/** A gradient night sky: a soft teal glow at the horizon, deep blue overhead. */
function NightSky({ live }: { live: React.RefObject<Live> }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          low: { value: new THREE.Color(MIST) },
          high: { value: new THREE.Color("#040d16") },
          dark: { value: 0 },
        },
        vertexShader: `varying float h; void main() { h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 low; uniform vec3 high; uniform float dark; varying float h;
          void main() { vec3 c = mix(low, high, smoothstep(-0.05, 0.55, h)); gl_FragColor = vec4(mix(c, vec3(0.008, 0.03, 0.027), dark), 1.0); }`,
      }),
    [],
  );
  useFrame(({ camera }) => {
    mat.uniforms.dark.value = live.current?.darkness ?? 0;
    sky.current?.position.copy(camera.position);
  });
  const sky = useRef<THREE.Mesh>(null);
  return (
    <mesh ref={sky} material={mat} renderOrder={-1}>
      <sphereGeometry args={[190, 32, 16]} />
    </mesh>
  );
}

/** Level 5: the Long Dark closes in — the fog tightens and the light drains away. */
function LongDark({ live }: { live: React.RefObject<Live> }) {
  const { scene } = useThree();
  const shown = useRef(0);
  useFrame((_, dt) => {
    shown.current = THREE.MathUtils.damp(shown.current, live.current?.darkness ?? 0, 2, dt);
    const k = shown.current;
    const fog = scene.fog as THREE.Fog | null;
    if (fog) {
      fog.near = 22 - k * 19;
      fog.far = 75 - k * 62;
      fog.color.set(MIST).lerp(new THREE.Color("#020807"), k);
    }
    if (scene.background instanceof THREE.Color)
      scene.background.set(MIST).lerp(new THREE.Color("#020807"), k);
  });
  return null;
}

/** The roots, and the spots on them you can tap to walk to. */
function Roots({ onGo }: { onGo: (node: string) => void }) {
  const tubes = useMemo(
    () => EDGES.map(([a, b]) => new THREE.TubeGeometry(curveFor(a, b), 48, 0.07, 6, false)),
    [],
  );
  const [hover, setHover] = useState<string | null>(null);
  return (
    <group>
      {tubes.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial
            color="#2a4a3a"
            emissive={C.moss}
            emissiveIntensity={0.9}
            toneMapped={false}
          />
        </mesh>
      ))}
      {NODES.filter((n) => n.id !== "heart").map((n) => (
        <group
          key={n.id}
          position={[n.x, 0.06, n.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHover(n.id);
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            setHover(null);
            document.body.style.cursor = "";
          }}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            onGo(n.id);
          }}
        >
          {/* The whole disc is the tap target, not just the thin ring. */}
          <mesh>
            <circleGeometry args={[0.8, 24]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          <mesh>
            <ringGeometry args={[0.32, hover === n.id ? 0.62 : 0.5, 32]} />
            <meshStandardMaterial
              color={C.amber}
              emissive={C.amber}
              emissiveIntensity={hover === n.id ? 2 : 0.55}
              transparent
              opacity={0.85}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * A cast member: hold on it (when close) to invite it to speak; a ring fills while you do.
 * Its glow and posture follow the level: bright when it trusts you, turned away when hurt.
 */
function CastMushroom({
  c,
  view,
  live,
  onHold,
}: {
  c: CastMember;
  view: CastView;
  live: React.RefObject<Live>;
  onHold: () => void;
}) {
  const at = live.current!.spots[c.id];
  const ring = useRef<THREE.Mesh>(null);
  const turn = useRef<THREE.Group>(null);
  const face = Math.atan2(-at.x, -at.z);
  useFrame((_, dt) => {
    const h = live.current?.hold;
    const mine = h?.id === c.id;
    const k = mine ? Math.min(1, (performance.now() - h!.start) / HOLD_MS) : 0;
    if (ring.current) {
      ring.current.visible = mine;
      ring.current.scale.setScalar(0.4 + k * 0.6);
      (ring.current.material as THREE.MeshStandardMaterial).opacity = 0.35 + k * 0.6;
    }
    // It turns to face you when you come close; hurt, it turns its back.
    if (turn.current) {
      const p = live.current!.player;
      const near = Math.hypot(p.x - at.x, p.z - at.z) < 9;
      const base = near ? Math.atan2(p.x - at.x, p.z - at.z) : face;
      const want = base + (view.turned ? Math.PI * 0.75 : 0);
      turn.current.rotation.y = THREE.MathUtils.damp(turn.current.rotation.y, want, 4, dt);
    }
  });
  return (
    <group ref={turn} position={at} rotation={[0, face, 0]} visible={!view.cloaked}>
      <Mushroom
        look={c.look}
        glow={view.glow}
        scale={CAST_SCALE}
        onPointerDown={(e: ThreeEvent<PointerEvent>) => {
          if (view.cloaked) return;
          e.stopPropagation();
          if (e.button !== 0) return;
          onHold();
        }}
        onPointerOver={() => !view.cloaked && (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <mesh ref={ring} position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
          <ringGeometry args={[0.9, 1.05, 48]} />
          <meshStandardMaterial
            color={c.look.glow}
            emissive={c.look.glow}
            emissiveIntensity={2.5}
            transparent
            toneMapped={false}
          />
        </mesh>
      </Mushroom>
    </group>
  );
}

/** Height of a cast member's head, where its name and speech sit. */
const headOf = ({ look: l }: CastMember) =>
  (l.shape === "ball"
    ? l.stemH + l.capR * 1.7
    : l.shape === "shelf"
      ? l.stemH + l.capH * 1.1 + l.capR * 0.32
      : l.stemH + l.capH) *
    CAST_SCALE +
  0.45;

/**
 * Names and speech are plain page elements laid over the canvas; this moves each one to its
 * mushroom every frame. (Steadier than mounting a React root per label inside the scene.)
 */
function LabelProjector({
  labels,
  live,
}: {
  labels: React.RefObject<Partial<Record<CastId, HTMLDivElement | null>>>;
  live: React.RefObject<Live>;
}) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    for (const c of CAST) {
      const el = labels.current?.[c.id];
      if (!el) continue;
      const at = live.current!.spots[c.id];
      v.copy(at)
        .setY(at.y + headOf(c))
        .project(camera);
      if (v.z > 1) {
        el.style.visibility = "hidden";
        continue;
      }
      el.style.visibility = "visible";
      // Near enough to read why it's here; far enough that what it said is left behind.
      const p = live.current!.player;
      const d = Math.hypot(p.x - at.x, p.z - at.z);
      el.dataset.near = String(d < 8);
      el.dataset.far = String(d > 12 && live.current!.focus !== c.id);
      el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px) translate(-50%, -100%)`;
    }
  });
  return null;
}

function CastLabel({
  c,
  view,
  post,
  near,
}: {
  c: CastMember;
  view: CastView;
  post?: string;
  /** You're next to it: holding Space would start a conversation. */
  near?: boolean;
}) {
  if (view.hidden) return null;
  const bubble = view.bubble;
  return (
    <div className="flex flex-col items-center gap-1.5">
      {/* What it said stays until you walk away from it. */}
      {bubble && (
        <div
          key={bubble.text}
          className="animate-rise-in w-max max-w-60 rounded-2xl px-3.5 py-2 text-center text-[15px] leading-snug shadow-lg group-data-[far=true]:hidden"
          style={{
            background: bubble.tone === "cut" ? "rgba(90,30,25,0.94)" : "rgba(247,243,232,0.96)",
            color: bubble.tone === "cut" ? C.ivory : "#13211f",
          }}
        >
          {bubble.text}
        </div>
      )}
      {!bubble && view.waiting && (
        <div
          className="animate-fade-in rounded-full rounded-bl-sm px-2.5 pb-1.5 pt-0 text-xl font-bold leading-none shadow-lg"
          style={{ background: "rgba(247,243,232,0.95)", color: "#13211f" }}
          aria-hidden
        >
          …
        </div>
      )}
      <div
        className={cn(
          "flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-0.5 text-[14px] font-semibold transition-transform",
          near && "scale-110 shadow-[0_0_18px_rgba(242,184,75,0.55)]",
          view.done && !near && "opacity-85",
        )}
        style={{
          background: near ? "rgba(60,45,15,0.92)" : view.done ? "rgba(20,48,36,0.88)" : "rgba(0,0,0,0.6)",
          color: C.ivory,
          border: `1.5px solid ${
            near
              ? C.amber
              : view.tone === "good"
                ? c.look.glow
                : view.tone === "bad"
                  ? C.coral
                  : view.done
                    ? "#7fd1a3"
                    : "rgba(255,255,255,0.18)"
          }`,
        }}
      >
        {view.done && <Check className="h-3.5 w-3.5 text-[#7fd1a3]" strokeWidth={3} aria-label="Spoken with" />}
        {!view.done && view.mark === "new" && (
          <span className="h-2 w-2 rounded-full bg-[#F2B84B] shadow-[0_0_6px_#F2B84B]" aria-label="Not spoken to yet" />
        )}
        {!view.done && view.mark === "retry" && (
          <RotateCcw className="h-3.5 w-3.5 rotate-45 text-[#E86A5A]" strokeWidth={3} aria-label="Shut down" />
        )}
        {castRules(c.id).name}
      </div>
      {!near && !view.done && view.mark && (
        <div
          className="rounded-full px-2 py-px text-[11px] font-semibold"
          style={{
            background: view.mark === "new" ? "rgba(242,184,75,0.18)" : "rgba(232,106,90,0.2)",
            color: view.mark === "new" ? "#ffd98a" : "#ffb3a8",
          }}
        >
          {view.mark === "new" ? "Not spoken to yet" : "Shut down"}
        </div>
      )}
      {near && (
        <div className="animate-fade-in flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-0.5 text-[12px] text-white/90">
          Hold
          <kbd className="rounded border border-white/30 bg-white/10 px-1.5 font-sans text-[11px]">Space</kbd>
          {view.done ? "to talk again" : "to talk"}
        </div>
      )}
      {post && (
        <div className="hidden w-max max-w-56 rounded-lg bg-black/55 px-2.5 py-1 text-center text-[12px] leading-snug text-white/85 group-data-[near=true]:block">
          {post}
        </div>
      )}
    </div>
  );
}

/**
 * You: the Elder, a little forest spirit. Floats freely — keys move you relative to the camera, a click on
 * the ground walks you there — sliding round trees and rocks.
 */
function Player({ live, input }: { live: React.RefObject<Live>; input: React.RefObject<Input> }) {
  const group = useRef<THREE.Group>(null);
  const gliding = useRef(0);
  const marker = useRef<THREE.Mesh>(null);
  const flame = useRef<THREE.Group>(null);
  const shock = useRef<THREE.Mesh>(null);

  useFrame(({ camera }, rawDt) => {
    const g = group.current;
    const l = live.current;
    const inp = input.current;
    if (!g || !l || !inp) return;
    const dt = Math.min(rawDt, 0.05);
    let dx = 0;
    let dz = 0;
    if (inp.keys.size) {
      // Forward is wherever the camera looks, flattened onto the ground.
      const fx = l.player.x - camera.position.x;
      const fz = l.player.z - camera.position.z;
      const fl = Math.hypot(fx, fz) || 1;
      const [ux, uz] = [fx / fl, fz / fl];
      for (const k of inp.keys) {
        const [sx, sy] = KEYS[k] ?? [0, 0];
        dx += ux * sy - uz * sx;
        dz += uz * sy + ux * sx;
      }
    } else if (inp.target) {
      dx = inp.target.x - l.player.x;
      dz = inp.target.z - l.player.z;
      if (Math.hypot(dx, dz) < 0.35) {
        inp.target = null;
        dx = dz = 0;
      }
    }
    const len = Math.hypot(dx, dz);
    const moving = len > 1e-3;
    // Nitro: Shift while moving bursts you forward; it drains, then refills.
    const mult = stepBoost(inp.boost && moving && !l.focus, dt);
    if (moving) {
      const step = SPEED * mult * dt;
      const [nx, nz] = walk(
        l.player.x,
        l.player.z,
        (dx / len) * step,
        (dz / len) * step,
        l.opened,
        l.hazards.length ? [...l.obstacles, ...l.hazards] : l.obstacles,
      );
      // Walked into something solid: give up on a click target rather than pushing forever.
      if (inp.target && Math.hypot(nx - l.player.x, nz - l.player.z) < step * 0.2)
        inp.target = null;
      l.player.set(nx, heightAt(nx, nz), nz);
      const want = Math.atan2(dx, dz);
      let diff = want - l.facing;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      l.facing += diff * (1 - Math.exp(-10 * dt));
    }
    if (l.focus) {
      const m = l.spots[l.focus];
      let diff = Math.atan2(m.x - l.player.x, m.z - l.player.z) - l.facing;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      l.facing += diff * (1 - Math.exp(-6 * dt));
    }
    g.position.copy(l.player);
    g.rotation.y = l.facing;
    // Blasted out by the Gloom: the spirit shudders as they close in, then bursts and is gone.
    const blasted = gloom.get().blasted;
    if (blasted) {
      const t = (performance.now() - blasted) / 1000;
      const shake = t < BLAST_DIVE ? Math.sin(t * 60) * 0.08 * (t / BLAST_DIVE) : 0;
      g.position.x += shake;
      g.position.z += shake * 0.6;
      g.scale.setScalar(t < BLAST_DIVE ? 1 + 0.15 * (t / BLAST_DIVE) : Math.max(0.001, 1.15 - (t - BLAST_DIVE) * 6));
    } else if (g.scale.x !== 1) g.scale.setScalar(1);
    gliding.current = moving ? 1 : 0;
    // The nitro flame behind you, flickering with the burst; a shock ring as it fires.
    const lv = boost.level;
    if (flame.current) {
      flame.current.visible = lv > 0.03;
      const flick = 0.85 + Math.sin(performance.now() * 0.06) * 0.15;
      flame.current.scale.set(0.6 + lv * 0.5, 0.6 + lv * 0.5, lv * flick * 1.6);
    }
    if (shock.current) {
      const since = boost.startedAt ? (performance.now() - boost.startedAt) / 1000 : 9;
      shock.current.visible = since < 0.5;
      if (since < 0.05) shock.current.position.set(l.player.x, l.player.y + 0.08, l.player.z);
      if (since < 0.5) {
        shock.current.scale.setScalar(0.6 + since * 7);
        (shock.current.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - since / 0.5);
      }
    }
    if (marker.current) {
      marker.current.visible = !!inp.target;
      if (inp.target)
        marker.current.position.set(
          inp.target.x,
          heightAt(inp.target.x, inp.target.z) + 0.06,
          inp.target.z,
        );
    }
  });

  return (
    <>
      <group ref={group}>
        <ForestSpirit moving={gliding} />
        {/* Nitro: two glowing cones trailing behind (the spirit faces +z), outer blue, inner white-cyan. */}
        <group ref={flame} position={[0, 0.9, -0.45]} visible={false}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.55]}>
            <coneGeometry args={[0.42, 1.1, 16, 1, true]} />
            <meshBasicMaterial color="#3b82f6" transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.4]}>
            <coneGeometry args={[0.22, 0.8, 12, 1, true]} />
            <meshBasicMaterial color="#a5f3fc" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
          <pointLight color="#38bdf8" intensity={2.2} distance={5} decay={2} />
        </group>
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.55, 32]} />
          <meshBasicMaterial color={C.amber} transparent opacity={0.18} />
        </mesh>
        <pointLight position={[0, 2, 0]} color={C.amber} intensity={1.6} distance={9} decay={2} />
        <pointLight
          position={[0, 1.1, 0.6]}
          color="#bfeec4"
          intensity={0.8}
          distance={3}
          decay={2}
        />
        <Sparkles
          count={14}
          scale={[1.4, 1.6, 1.4]}
          position={[0, 1, 0]}
          size={2.5}
          speed={0.4}
          color="#d9f7c8"
        />
      </group>
      {/* The nitro's shock ring, on the ground where a burst fires. */}
      <mesh ref={shock} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.7, 0.95, 40]} />
        <meshBasicMaterial color="#67e8f9" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* Where a click is taking you. */}
      <mesh ref={marker} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.35, 0.5, 32]} />
        <meshBasicMaterial color={C.amber} transparent opacity={0.7} toneMapped={false} />
      </mesh>
    </>
  );
}

/**
 * A third-person camera: it settles behind you as you walk, never snaps, and Q/E swing it
 * round. At a level's end it turns to the Heartwood.
 */
function FollowCamera({
  live,
  input,
}: {
  live: React.RefObject<Live>;
  input: React.RefObject<Input>;
}) {
  const look = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const target = useMemo(() => new THREE.Vector3(), []);
  const want = useMemo(() => new THREE.Vector3(), []);
  const yaw = useRef(Math.PI);
  useFrame(({ camera }, rawDt) => {
    const l = live.current;
    const inp = input.current;
    if (!l || !inp) return;
    const dt = Math.min(rawDt, 0.05);
    const p = l.player;
    if (l.snapYaw !== undefined) {
      yaw.current = l.snapYaw;
      l.snapYaw = undefined;
    }
    if (l.ending) {
      want.set(0, 4.5, 11);
      target.set(0, 2.2, 0);
    } else if (l.focus) {
      // A conversation: come in from the side so you and the mushroom share the frame.
      const m = l.spots[l.focus];
      const mx = (p.x + m.x) / 2;
      const mz = (p.z + m.z) / 2;
      let sx = -(m.z - p.z);
      let sz = m.x - p.x;
      const sl = Math.hypot(sx, sz) || 1;
      sx /= sl;
      sz /= sl;
      // Whichever side the camera is already on, so it never swings through anyone.
      if ((camera.position.x - mx) * sx + (camera.position.z - mz) * sz < 0) {
        sx = -sx;
        sz = -sz;
      }
      want.set(mx + sx * 7.4, p.y + 2.8, mz + sz * 7.4);
      want.y = Math.max(want.y, heightAt(want.x, want.z) + 1.2);
      target.set(mx, p.y + 1.2, mz);
      yaw.current = Math.atan2(mx - want.x, mz - want.z);
    } else {
      // Drift behind the direction you face while you walk; Q/E turn it by hand.
      const walking = inp.keys.size > 0 || !!inp.target;
      if (inp.turn) yaw.current += inp.turn * dt * 1.8;
      else if (walking && !inp.keys.has("s") && !inp.keys.has("arrowdown")) {
        let diff = l.facing - yaw.current;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        yaw.current += diff * (1 - Math.exp(-1.6 * dt));
      }
      // Nitro pulls the camera back a little and widens the view: the rush of speed.
      const dist = 9 + boost.level * 1.8;
      want.set(p.x - Math.sin(yaw.current) * dist, p.y + 5.2, p.z - Math.cos(yaw.current) * dist);
      // Never sink below the hills.
      want.y = Math.max(want.y, heightAt(want.x, want.z) + 1.5);
      target.set(p.x + Math.sin(l.facing) * 2, p.y + 1.1, p.z + Math.cos(l.facing) * 2);
    }
    const cam = camera as THREE.PerspectiveCamera;
    const fov = 50 + (l.focus || l.ending ? 0 : boost.level * 12);
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov += (fov - cam.fov) * (1 - Math.exp(-8 * dt));
      cam.updateProjectionMatrix();
    }
    const k = 1 - Math.exp(-3 * dt);
    camera.position.lerp(want, k);
    look.lerp(target, k);
    camera.lookAt(look);
    // Whatever stands between the camera and you dissolves (see seeThrough).
    SEE.cam.value.copy(camera.position);
    SEE.player.value.set(p.x, p.y + 1, p.z);
  });
  return null;
}

/** Average frame rate, reported twice a second. */
function FpsProbe({ onSample }: { onSample: (fps: number) => void }) {
  const acc = useRef({ frames: 0, time: 0 });
  useFrame((_, dt) => {
    const a = acc.current;
    // A paused tab or a hidden pane is not a slow machine: skip the stall.
    if (dt > 0.25 || document.hidden) {
      a.frames = 0;
      a.time = 0;
      return;
    }
    a.frames += 1;
    a.time += dt;
    if (a.time >= 0.5) {
      onSample(a.frames / a.time);
      a.frames = 0;
      a.time = 0;
    }
  });
  return null;
}
