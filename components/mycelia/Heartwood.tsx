import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { Live } from "./GroveWorld";
import { C } from "./palette";
import { seeThrough } from "./seeThrough";

/** Lets the tree dissolve when it's between the camera and you. */
const see = (mat: THREE.Material | null) => void (mat && seeThrough(mat));

const flat = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

/** A wide, twisting trunk that flares into the ground. */
function trunkGeometry() {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const y = t * 6.4;
    const r = 0.95 + 1.5 * Math.pow(1 - t, 4) - 0.25 * t;
    pts.push(new THREE.Vector2(r, y));
  }
  const g = new THREE.LatheGeometry(pts, 28);
  // A slow twist and some knots, so it reads as wood rather than a pipe.
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const a = y * 0.18;
    const k = 1 + Math.sin(Math.atan2(z, x) * 6 + y * 1.4) * 0.06;
    p.setX(i, (x * Math.cos(a) - z * Math.sin(a)) * k);
    p.setZ(i, (x * Math.sin(a) + z * Math.cos(a)) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Thick branches climbing out to hold the canopy. */
function branchGeometry() {
  const parts = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const out = 2.6 + (i % 3) * 0.6;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 4.6 + (i % 2) * 0.6, 0),
      new THREE.Vector3(Math.cos(a) * out * 0.45, 6.4 + (i % 3) * 0.3, Math.sin(a) * out * 0.45),
      new THREE.Vector3(Math.cos(a) * out, 7.6 + (i % 2) * 0.5, Math.sin(a) * out),
    ]);
    return flat(new THREE.TubeGeometry(curve, 10, 0.32 - (i % 3) * 0.04, 6, false));
  });
  return mergeGeometries(parts);
}

/**
 * The Heartwood's roots: each leaves the trunk, arches over the glade floor and dives back
 * into the ground at a fine tip. Shared, so the mycelium can run its hairs along them.
 */
export const HEART_ROOTS = Array.from({ length: 9 }, (_, i) => {
  const a = (i / 9) * Math.PI * 2 + 0.15;
  const len = 3.2 + (i % 3) * 0.9;
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(Math.cos(a) * 0.9, 0.9, Math.sin(a) * 0.9),
    new THREE.Vector3(Math.cos(a + 0.08) * 1.6, 0.55, Math.sin(a + 0.08) * 1.6),
    new THREE.Vector3(Math.cos(a + 0.12) * 2.4, 0.22, Math.sin(a + 0.12) * 2.4),
    new THREE.Vector3(Math.cos(a - 0.05) * (len - 0.5), 0.06, Math.sin(a - 0.05) * (len - 0.5)),
    new THREE.Vector3(Math.cos(a - 0.1) * len, -0.12, Math.sin(a - 0.1) * len),
  ]);
});

/** How thick a root is at `t` along it: full at the trunk, tapering to a fine tip. */
export const rootRadius = (t: number) => 0.26 * (1 - Math.pow(t, 1.4) * 0.94);

/** Roots that crawl out over the glade floor, tapering into the ground. */
function rootGeometry() {
  const tubular = 28;
  const radial = 8;
  const parts = HEART_ROOTS.map((curve) => {
    const g = new THREE.TubeGeometry(curve, tubular, 1, radial, false);
    // Squeeze each ring toward the curve so the root narrows to a point.
    const p = g.attributes.position;
    const c = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const t = Math.floor(i / (radial + 1)) / tubular;
      curve.getPointAt(t, c);
      const r = rootRadius(t);
      p.setXYZ(
        i,
        c.x + (p.getX(i) - c.x) * r,
        c.y + (p.getY(i) - c.y) * r,
        c.z + (p.getZ(i) - c.z) * r,
      );
    }
    g.computeVertexNormals();
    return flat(g);
  });
  return mergeGeometries(parts);
}

/** The canopy: a crown of soft lumps above the branches. */
function canopyGeometry() {
  const blobs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 14; i++) {
    const a = i * 2.39996;
    const d = i === 0 ? 0 : 1.6 + (i % 4) * 0.8;
    blobs.push(
      new THREE.IcosahedronGeometry(1.5 + (i % 3) * 0.35, 1)
        .scale(1, 0.75, 1)
        .translate(Math.cos(a) * d, 8.3 + (i % 3) * 0.5 - d * 0.12, Math.sin(a) * d),
    );
  }
  return mergeGeometries(blobs.map(flat));
}

/**
 * The great tree at the centre of the grove. It starts grey and lifeless. Each level finished
 * restores one part of it (roots, bark, leaves, blossom, crown), as bright as its health.
 * Within a level it sleeps dark; as levels are won its heart
 * beats brighter, its roots and lanterns light, and its canopy starts to blossom. At a won
 * ending it wakes fully and sends rings of light across the glade.
 */
export function Heartwood({ live }: { live: React.RefObject<Live> }) {
  const geo = useMemo(
    () => ({
      trunk: trunkGeometry(),
      branches: branchGeometry(),
      roots: rootGeometry(),
      canopy: canopyGeometry(),
    }),
    [],
  );
  const lanterns = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => {
        const a = i * 2.39996;
        const d = 1.8 + (i % 4) * 0.85;
        return {
          x: Math.cos(a) * d,
          z: Math.sin(a) * d,
          y: 6.6 - (i % 3) * 0.45,
          len: 0.5 + (i % 3) * 0.35,
        };
      }),
    [],
  );
  const core = useRef<THREE.MeshStandardMaterial>(null);
  const halo = useRef<THREE.MeshBasicMaterial>(null);
  const rootMat = useRef<THREE.MeshStandardMaterial>(null);
  const leafMat = useRef<THREE.MeshStandardMaterial>(null);
  const lamp = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: C.amber,
        emissive: C.amber,
        emissiveIntensity: 0.25,
        toneMapped: false,
      }),
    [],
  );
  const light = useRef<THREE.PointLight>(null);
  const crownLight = useRef<THREE.PointLight>(null);
  const shown = useRef(0);
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const wake = useRef(0);
  const bloom = useMemo(() => new THREE.Color("#ffb46b"), []);
  const asleep = useMemo(() => new THREE.Color("#1f4636"), []);
  const ash = useMemo(() => new THREE.Color("#9a9b95"), []);
  const ashLeaf = useMemo(() => new THREE.Color("#585d5a"), []);
  const brown = useMemo(() => new THREE.Color("#2b2118"), []);
  const green = useMemo(() => new THREE.Color("#2f7a4f"), []);
  const blossom = useMemo(() => new THREE.Color("#ff8fb8"), []);
  const bark = useRef<THREE.MeshStandardMaterial[]>([]);
  const life = useRef(0);

  useFrame(({ clock }, dt) => {
    const won = live.current?.ending === "won";
    const goal = won ? 1.8 : (live.current?.heart ?? 0);
    shown.current = THREE.MathUtils.damp(shown.current, goal, 1.5, dt);
    const k = shown.current;
    wake.current = won ? wake.current + dt : 0;
    rings.current.forEach((m, i) => {
      if (!m) return;
      const p = ((wake.current - i * 0.7) % 2.1) / 2.1;
      m.visible = won && wake.current > i * 0.7;
      m.scale.setScalar(0.5 + p * 9);
      (m.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.7;
    });
    // How alive each part looks: grey until its level is done, then as bright as the tree's health.
    const l = live.current;
    const health = l?.health ?? 0.2;
    life.current = THREE.MathUtils.damp(life.current, won ? 1 : health, 1.2, dt);
    const part = (n: number) => (won || (l?.restored ?? 0) >= n ? 0.35 + life.current * 0.65 : 0);
    bark.current.forEach((m) => m.color.copy(ash).lerp(brown, part(2)));
    const beat = 1 + Math.sin(clock.elapsedTime * (1.2 + k * 1.5)) * 0.15;
    const lit = Math.min(1, k);
    if (core.current) core.current.emissiveIntensity = (0.6 + k * 5) * beat;
    if (halo.current) halo.current.opacity = (0.15 + lit * 0.5) * beat;
    if (rootMat.current) {
      rootMat.current.color.copy(ash).lerp(brown, part(1));
      rootMat.current.emissiveIntensity = (0.03 + lit * 1.6 * beat) * (0.15 + part(1));
    }
    if (leafMat.current) {
      leafMat.current.color
        .copy(ashLeaf)
        .lerp(green, part(3))
        .lerp(bloom, lit * 0.35 * Math.max(0.2, part(3)));
      leafMat.current.emissive.copy(part(4) ? blossom : bloom);
      leafMat.current.emissiveIntensity = lit * 0.55 * Math.max(0.15, part(3)) + part(4) * 0.35;
    }
    lamp.emissiveIntensity = 0.25 + lit * 3 * beat;
    if (light.current) light.current.intensity = (1.2 + k * 14) * beat;
    if (crownLight.current) crownLight.current.intensity = lit * 8 * part(5) + part(5) * 3;
  });

  return (
    <group>
      <mesh geometry={geo.trunk} castShadow receiveShadow>
        <meshStandardMaterial
          ref={(m) => {
            if (m) bark.current[0] = m;
            see(m);
          }}
          color="#9a9b95"
          roughness={0.95}
        />
      </mesh>
      <mesh geometry={geo.branches} castShadow>
        <meshStandardMaterial
          ref={(m) => {
            if (m) bark.current[1] = m;
            see(m);
          }}
          color="#9a9b95"
          roughness={0.95}
        />
      </mesh>
      <mesh geometry={geo.roots} castShadow receiveShadow>
        <meshStandardMaterial
          ref={rootMat}
          color="#2e2419"
          emissive={C.amber}
          emissiveIntensity={0.12}
          roughness={0.9}
          toneMapped={false}
        />
      </mesh>
      <mesh geometry={geo.canopy} castShadow>
        <meshStandardMaterial
          ref={(mat) => {
            leafMat.current = mat;
            see(mat);
          }}
          color="#1f4636"
          emissive="#ff9a5c"
          emissiveIntensity={0}
          roughness={0.85}
          flatShading
          toneMapped={false}
        />
      </mesh>
      {/* Lanterns hanging from the canopy on fine threads. */}
      {lanterns.map((l, i) => (
        <group key={i} position={[l.x, l.y, l.z]}>
          <mesh position={[0, l.len / 2, 0]}>
            <cylinderGeometry args={[0.01, 0.01, l.len, 3]} />
            <meshBasicMaterial color="#6b5a3a" />
          </mesh>
          <mesh scale={[1, 1.3, 1]} material={lamp}>
            <sphereGeometry args={[0.13, 10, 8]} />
          </mesh>
        </group>
      ))}
      {/* The heart: a glowing seed set in the trunk, with a soft halo. */}
      <group position={[0, 2.3, 1.2]}>
        <mesh scale={[0.32, 0.55, 0.18]}>
          <sphereGeometry args={[1, 24, 20]} />
          <meshStandardMaterial
            ref={core}
            color={C.amber}
            emissive={C.amber}
            emissiveIntensity={0.6}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, 0, -0.05]} scale={[0.6, 0.95, 1]}>
          <circleGeometry args={[1, 32]} />
          <meshBasicMaterial
            ref={halo}
            color={C.amber}
            transparent
            opacity={0.15}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      </group>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(m) => void (rings.current[i] = m)}
          position={[0, 0.1, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
        >
          <ringGeometry args={[0.9, 1, 64]} />
          <meshBasicMaterial color={C.amber} transparent opacity={0} toneMapped={false} />
        </mesh>
      ))}
      <pointLight
        ref={light}
        position={[0, 2.6, 1.8]}
        color={C.amber}
        distance={11}
        decay={2}
        intensity={1.2}
      />
      <pointLight
        ref={crownLight}
        position={[0, 7.2, 0]}
        color="#ffb46b"
        distance={14}
        decay={2}
        intensity={0}
      />
    </group>
  );
}
