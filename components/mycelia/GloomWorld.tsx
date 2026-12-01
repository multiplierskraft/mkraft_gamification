import { Sparkles } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { TreePine } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CloseX } from "./ui";
import { useStickyMessage } from "./whereabouts";
import * as THREE from "three";

import { cn } from "@/lib/utils";

import { cue } from "./audio";
import { GLOOM, gloom, healthLost, type Disaster } from "./gloom";
import type { Live } from "./GroveWorld";
import { heightAt } from "./map";
import { C } from "./palette";
import { healthOf, type Run } from "./run";

const useGloom = () => useSyncExternalStore(gloom.subscribe, gloom.get, gloom.get);

/**
 * The Gloom in the world: shadow creatures circling you, one for each poor choice not yet
 * made up for, and the disaster they bring, standing in your way until the Gloom is gone.
 */
export function GloomLayer({ live }: { live: React.RefObject<Live> }) {
  const g = useGloom();
  live.current!.hazards = g.disaster ? [{ x: g.disaster.x, z: g.disaster.z, r: g.disaster.r }] : [];
  // A disaster lands in your path: ahead as you walk, or behind you in a conversation.
  useFrame(() => {
    if (!gloom.get().pending) return;
    const l = live.current!;
    const d = l.focus ? -4.2 : 5;
    gloom.strike(l.player.x + Math.sin(l.facing) * d, l.player.z + Math.cos(l.facing) * d);
  });
  return (
    <group>
      {Array.from({ length: Math.min(5, g.gloom) }, (_, i) => (
        <Wraith key={i} i={i} live={live} />
      ))}
      {g.disaster && <DisasterMesh key={g.disaster.born} d={g.disaster} />}
    </group>
  );
}

/** One shadow creature: a wisp of smoke with two ember eyes, circling the spirit. */
function Wraith({ i, live }: { i: number; live: React.RefObject<Live> }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const p = live.current?.player;
    if (!g.current || !p) return;
    const t = clock.elapsedTime;
    const a = t * (0.5 + i * 0.07) + i * 1.257;
    const r = 3.4 + i * 0.55;
    const x = p.x + Math.cos(a) * r;
    const z = p.z + Math.sin(a) * r;
    g.current.position.set(x, heightAt(x, z) + 1.3 + Math.sin(t * 1.7 + i) * 0.25, z);
    g.current.lookAt(p.x, g.current.position.y, p.z);
  });
  return (
    <group ref={g}>
      <mesh scale={[0.45, 0.6, 0.45]}>
        <sphereGeometry args={[1, 14, 12]} />
        <meshStandardMaterial color="#07090b" transparent opacity={0.82} roughness={1} />
      </mesh>
      <mesh position={[0, -0.55, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.38, 0.9, 10, 1, true]} />
        <meshStandardMaterial color="#07090b" transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>
      {[-0.14, 0.14].map((x) => (
        <mesh key={x} position={[x, 0.1, 0.4]}>
          <sphereGeometry args={[0.06, 8, 6]} />
          <meshBasicMaterial color="#ff4a2e" toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** A landslide, a flash flood or a forest fire, rising out of the ground where it struck. */
function DisasterMesh({ d }: { d: Disaster }) {
  const root = useRef<THREE.Group>(null);
  const y = heightAt(d.x, d.z);
  useFrame(() => {
    const k = Math.min(1, (performance.now() - d.born) / 900);
    root.current?.scale.setScalar(0.2 + 0.8 * (1 - Math.pow(1 - k, 3)));
  });
  return (
    <group ref={root} position={[d.x, y, d.z]}>
      {d.kind === "landslide" && <Landslide r={d.r} />}
      {d.kind === "flood" && <Flood r={d.r} />}
      {d.kind === "fire" && <Fire r={d.r} />}
    </group>
  );
}

function Landslide({ r }: { r: number }) {
  const rocks = useMemo(
    () =>
      Array.from({ length: 11 }, (_, i) => {
        const a = i * 2.39996;
        const d = (i / 11) * r * 0.9;
        return { x: Math.cos(a) * d, z: Math.sin(a) * d, s: 0.35 + ((i * 7) % 5) * 0.12 };
      }),
    [r],
  );
  return (
    <group>
      <mesh scale={[r, 0.7, r]} position={[0, 0.05, 0]} castShadow receiveShadow>
        <sphereGeometry args={[1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#4a3826" roughness={1} flatShading />
      </mesh>
      {rocks.map((k, i) => (
        <mesh key={i} position={[k.x, 0.55 - k.s * 0.2, k.z]} scale={k.s} castShadow>
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#5b5148" roughness={1} flatShading />
        </mesh>
      ))}
    </group>
  );
}

function Flood({ r }: { r: number }) {
  const ripple = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const m = ripple.current;
    if (!m) return;
    const p = (clock.elapsedTime * 0.5) % 1;
    m.scale.setScalar(0.3 + p * 0.7);
    (m.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.5;
  });
  return (
    <group position={[0, 0.12, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[r, 40]} />
        <meshStandardMaterial
          color="#245c78"
          emissive="#1a5f86"
          emissiveIntensity={0.5}
          transparent
          opacity={0.82}
          roughness={0.15}
        />
      </mesh>
      <mesh ref={ripple} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[r * 0.92, r, 48]} />
        <meshBasicMaterial color="#9fe0ff" transparent opacity={0.4} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Fire({ r }: { r: number }) {
  const flames = useRef<(THREE.Mesh | null)[]>([]);
  const light = useRef<THREE.PointLight>(null);
  const spots = useMemo(
    () =>
      Array.from({ length: 8 }, (_, i) => {
        const a = i * 2.39996;
        const d = i === 0 ? 0 : r * (0.35 + (i % 3) * 0.2);
        return { x: Math.cos(a) * d, z: Math.sin(a) * d, h: 1 + ((i * 5) % 4) * 0.35 };
      }),
    [r],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    flames.current.forEach((m, i) => {
      if (!m) return;
      const f = 1 + Math.sin(t * 9 + i * 1.7) * 0.18;
      m.scale.set(1, f, 1);
    });
    if (light.current) light.current.intensity = 9 + Math.sin(t * 13) * 2.5;
  });
  return (
    <group>
      {spots.map((s, i) => (
        <mesh key={i} ref={(m) => void (flames.current[i] = m)} position={[s.x, s.h / 2, s.z]}>
          <coneGeometry args={[0.32, s.h, 8]} />
          <meshStandardMaterial
            color={i % 2 ? "#ffb347" : "#ff6a2b"}
            emissive={i % 2 ? "#ffb347" : "#ff5a1f"}
            emissiveIntensity={2.4}
            toneMapped={false}
          />
        </mesh>
      ))}
      <Sparkles
        count={40}
        scale={[r * 2, 3, r * 2]}
        position={[0, 1.6, 0]}
        size={3}
        speed={1.2}
        color="#ffb347"
      />
      <pointLight ref={light} position={[0, 1.4, 0]} color="#ff7a2f" distance={10} decay={2} />
    </group>
  );
}

/**
 * In the top bar, always: the Heartwood's health, what this level has cost it so far, and how
 * strong the Gloom is. It lives in the bar so it never covers a level's own panels.
 */
export function HeartChip({ run }: { run: Run }) {
  const g = useGloom();
  const lost = healthLost(g);
  const h = Math.max(0, healthOf(run) - lost);
  const creature = g.level ? GLOOM[g.level].creature : null;
  return (
    <div
      className="flex items-center gap-2.5 rounded-full border border-white/10 bg-white/5 py-1 pl-1 pr-3.5"
      title={lost ? `−${lost} to the Gloom this level` : "Keep it bright and healthy"}
      aria-label={`Heartwood health ${h} of 100`}
    >
      <HealthRing value={h} size={34} />
      <span className="whitespace-nowrap leading-tight">
        <span className="block text-[0.85rem] font-semibold tabular-nums">
          {h}
          <span className="font-normal text-white/55"> / 100</span>
        </span>
        <span className="hidden text-[0.68rem] text-white/55 sm:block">
          {lost ? `Heartwood −${lost}` : "Heartwood"}
        </span>
      </span>
      {creature && g.gloom > 0 && (
        <span
          className="flex items-center gap-1.5 border-l border-white/15 pl-2.5"
          title={creature}
        >
          <span className="flex gap-0.5">
            {Array.from({ length: Math.min(5, g.gloom) }, (_, i) => (
              <span
                key={i}
                className="h-2.5 w-2.5 rounded-full bg-black ring-1 ring-[#ff4a2e]/70"
              />
            ))}
          </span>
          <span className="hidden text-[0.7rem] text-[#ffb3a6] xl:inline">{creature}</span>
        </span>
      )}
    </div>
  );
}

/**
 * A word when the Gloom grows, strikes or fades, just under the top bar: stays until closed,
 * replaced, or you walk away from where it appeared.
 */
export function GloomToast() {
  const g = useGloom();
  const [msg, close] = useStickyMessage(g.message);
  useEffect(() => {
    if (g.message) cue(g.message.tone === "bad" ? "hurt" : "glow");
  }, [g.message]);
  if (!g.level || !msg) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-36 z-30 flex justify-center px-4">
      <div
        key={msg.key}
        className={cn(
          "animate-rise-in pointer-events-auto flex max-w-md items-start gap-2 rounded-2xl border py-2.5 pl-4 pr-2.5 text-left text-[0.88rem] shadow-lg backdrop-blur-md",
          msg.tone === "bad"
            ? "border-[#E86A5A]/50 bg-[rgba(40,12,10,0.92)]"
            : "border-[#7fd1a3]/50 bg-[rgba(10,40,28,0.92)]",
        )}
        style={{ color: C.ivory }}
        role="status"
      >
        <span className="flex-1">{msg.text}</span>
        <CloseX onClick={close} />
      </div>
    </div>
  );
}

export function HealthRing({ value, size = 38 }: { value: number; size?: number }) {
  const r = size / 2 - 4;
  const len = 2 * Math.PI * r;
  const color = value >= 80 ? "#7fd1a3" : value >= 50 ? C.amber : C.coral;
  return (
    <span
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.15)"
          strokeWidth={4}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={`${(len * value) / 100} ${len}`}
          style={{ transition: "stroke-dasharray 0.8s ease" }}
        />
      </svg>
      <TreePine className="absolute h-4 w-4" style={{ color }} />
    </span>
  );
}
