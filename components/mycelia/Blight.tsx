import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import * as THREE from "three";

import { blightDelta, forestOf } from "@/engine/grove/forest";

import { gloom } from "./gloom";
import { PATHS, heightAt, mulberry } from "./map";
import type { Run } from "./run";

/**
 * Rot in the forest, made visible. Poor choices and disasters leave dark, smouldering patches
 * along the paths; they stay for the rest of the run (they're part of the run's forest), and
 * good choices and resolved business clear them again.
 */

/** Where rot can settle: along every path, a little to either side, in a fixed order. */
const SPOTS = (() => {
  const pts = PATHS.flatMap((p) => p.pts);
  const rnd = mulberry(7331);
  const out: { x: number; z: number; r: number }[] = [];
  for (let i = 0; i < 80; i++) {
    const [x, z] = pts[Math.floor(rnd() * pts.length)];
    const a = rnd() * Math.PI * 2;
    const d = 1.5 + rnd() * 3.5;
    out.push({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, r: 0.9 + rnd() * 1.6 });
  }
  return out;
})();

/** Rot now: the run's, plus (during a level) what this level has added or cleared so far. */
export function useBlight(run: Run | null | undefined) {
  const g = useSyncExternalStore(gloom.subscribe, gloom.get, gloom.get);
  const base = run ? forestOf(run).blight : 0;
  const now = g.level
    ? blightDelta({
        bad: g.bad ?? 0,
        good: g.good ?? 0,
        disasters: g.disasters + (g.disaster ? 1 : 0),
        mended: g.mended ?? 0,
      })
    : 0;
  return Math.max(0, Math.min(100, base + now));
}

export function BlightField({ run }: { run: Run | null | undefined }) {
  const blight = useBlight(run);
  const n = Math.round((blight / 100) * SPOTS.length);
  return (
    <group>
      {SPOTS.slice(0, n).map((s, i) => (
        <RotPatch key={i} x={s.x} z={s.z} r={s.r} />
      ))}
    </group>
  );
}

/** One patch of rot: dark, with a faint ember edge that breathes. It grows in when it appears. */
export function RotPatch({ x, z, r, fresh = false }: { x: number; z: number; r: number; fresh?: boolean }) {
  const mesh = useRef<THREE.Mesh>(null);
  const rim = useRef<THREE.MeshBasicMaterial>(null);
  const born = useRef(performance.now());
  const y = useMemo(() => heightAt(x, z) + 0.04, [x, z]);
  useFrame(({ clock }) => {
    const k = Math.min(1, (performance.now() - born.current) / (fresh ? 900 : 1600));
    if (mesh.current) mesh.current.scale.setScalar(0.2 + k * 0.8);
    if (rim.current) rim.current.opacity = (fresh && k < 1 ? 0.9 : 0.35) + Math.sin(clock.elapsedTime * 1.6 + x) * 0.12;
  });
  return (
    <mesh ref={mesh} position={[x, y, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[r, 20]} />
      <meshStandardMaterial color="#1a0f0c" roughness={1} transparent opacity={0.82} />
      <mesh position={[0, 0, 0.01]}>
        <ringGeometry args={[r * 0.82, r, 24]} />
        <meshBasicMaterial ref={rim} color="#E86A5A" transparent opacity={0.35} toneMapped={false} />
      </mesh>
    </mesh>
  );
}

/** Around the screen's edge, a red pulse each time a poor choice is made: it hurt the forest. */
export function RotFlash() {
  const last = useSyncExternalStore(gloom.subscribe, () => gloom.get().lastBad, () => gloom.get().lastBad);
  const [on, setOn] = useState<number | null>(null);
  useEffect(() => {
    if (!last) return;
    setOn(last);
    const t = setTimeout(() => setOn(null), 1400);
    return () => clearTimeout(t);
  }, [last]);
  if (!on) return null;
  return (
    <div
      key={on}
      className="animate-rot-flash pointer-events-none absolute inset-0 z-10"
      style={{
        background:
          "radial-gradient(ellipse at center, transparent 45%, rgba(120,20,10,0.38) 78%, rgba(90,10,5,0.7) 100%)",
      }}
      aria-hidden
    />
  );
}
