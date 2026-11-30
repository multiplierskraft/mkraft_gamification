import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";

import type { Live } from "./GroveWorld";
import { heightAt } from "./map";
import { PERK_KIND, PERKS, type Perk } from "./perks";

/** How close you must come before a find shows itself, and before you pick it up. */
const SHOW = 16;
const TAKE = 1.7;

/**
 * The hidden finds at the forest's edge: a small glowing crystal over a ring of light. They
 * stay invisible until you wander close, then grow into view; walk into one to take it.
 */
export function PerkSpots({
  live,
  found,
  onFind,
}: {
  live: React.RefObject<Live>;
  found: string[];
  /** You walked into a find; return false if it can't be taken right now. */
  onFind: (p: Perk) => boolean;
}) {
  return (
    <group>
      {PERKS.filter((p) => !found.includes(p.id)).map((p) => (
        <PerkSpot key={p.id} perk={p} live={live} onFind={onFind} />
      ))}
    </group>
  );
}

function PerkSpot({
  perk,
  live,
  onFind,
}: {
  perk: Perk;
  live: React.RefObject<Live>;
  onFind: (p: Perk) => boolean;
}) {
  const root = useRef<THREE.Group>(null);
  const gem = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  const shown = useRef(0);
  const taken = useRef(false);
  const color = PERK_KIND[perk.kind].color;
  const y = heightAt(perk.x, perk.z);

  useFrame(({ clock }, dt) => {
    const p = live.current?.player;
    if (!p || !root.current) return;
    const d = Math.hypot(p.x - perk.x, p.z - perk.z);
    shown.current = THREE.MathUtils.damp(shown.current, d < SHOW ? 1 : 0, 3, dt);
    const k = shown.current;
    root.current.visible = k > 0.02;
    root.current.scale.setScalar(0.2 + k * 0.8);
    const t = clock.elapsedTime;
    if (gem.current) {
      gem.current.position.y = 1 + Math.sin(t * 1.8 + perk.x) * 0.12;
      gem.current.rotation.y = t * 0.9;
    }
    if (light.current) light.current.intensity = k * (1.4 + Math.sin(t * 3) * 0.3);
    if (!taken.current && d < TAKE && onFind(perk)) taken.current = true;
  });

  return (
    <group ref={root} position={[perk.x, y, perk.z]} visible={false}>
      <mesh ref={gem} scale={[0.75, 1.2, 0.75]}>
        <octahedronGeometry args={[0.28, 0]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={2.2}
          roughness={0.2}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.55, 0.75, 40]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.55}
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>
      {/* A faint shaft of light, so a find is easy to spot once you're near. */}
      <mesh position={[0, 2.2, 0]}>
        <cylinderGeometry args={[0.05, 0.35, 4.4, 12, 1, true]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.12}
          side={THREE.DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <pointLight
        ref={light}
        position={[0, 1.2, 0]}
        color={color}
        distance={6}
        decay={2}
        intensity={0}
      />
    </group>
  );
}
