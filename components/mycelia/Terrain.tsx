import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import {
  PATHS,
  REGIONS,
  WORLD_R,
  heightAt,
  mulberry,
  pathDistance,
  regionAt,
  type Prop,
} from "./map";
import { Vegetation } from "./Flora";
import { C } from "./palette";

/** The ground: hills, paths worn into the moss, darker ground where the rot is. */
function Ground({ onWalk }: { onWalk: (x: number, z: number) => void }) {
  const geo = useMemo(() => {
    const size = WORLD_R * 2 + 30;
    const seg = 180;
    const g = new THREE.PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const moss = new THREE.Color("#1f4a3d");
    const deep = new THREE.Color("#173a31");
    const path = new THREE.Color("#8a7650");
    const glade = new THREE.Color("#245a47");
    const rot = new THREE.Color("#2a2030");
    const bright = new THREE.Color("#2f6a4f");
    const dark = new THREE.Color("#10291f");
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = heightAt(x, z);
      pos.setY(i, h);
      c.copy(moss).lerp(deep, Math.min(1, Math.max(0, (h - 1) / 4)));
      // Patches of brighter and darker moss, so the floor isn't one flat colour.
      const n =
        Math.sin(x * 0.31 + Math.sin(z * 0.17) * 2) * Math.sin(z * 0.27 + Math.sin(x * 0.13) * 2) +
        Math.sin(x * 1.3 + z * 0.9) * 0.25;
      c.lerp(n > 0 ? bright : dark, Math.min(0.55, Math.abs(n) * 0.5));
      const r = regionAt(x, z);
      if (r?.id === "glade") c.lerp(glade, 0.6);
      if (r?.id === "hollow") c.lerp(rot, 0.7);
      const pd = pathDistance(x, z);
      if (pd < 2.8) c.lerp(path, Math.min(1, (1 - pd / 2.8) * 1.4));
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh
      geometry={geo}
      receiveShadow
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        onWalk(e.point.x, e.point.z);
      }}
    >
      <meshStandardMaterial vertexColors roughness={1} />
    </mesh>
  );
}

/** Draws many copies of one shape in a single call: the only way a forest stays fast. */
function Instances({
  props,
  geometry,
  material,
  place,
  colors,
  castShadow,
}: {
  props: Prop[];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  place: (p: Prop, m: THREE.Object3D) => void;
  colors?: (p: Prop) => THREE.Color;
  castShadow?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    props.forEach((p, i) => {
      o.position.set(p.x, heightAt(p.x, p.z), p.z);
      o.rotation.set(0, p.rot, 0);
      o.scale.setScalar(p.s);
      place(p, o);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      if (colors) mesh.setColorAt(i, colors(p));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [props, place, colors]);
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, props.length]}
      castShadow={castShadow}
      frustumCulled={false}
    />
  );
}

/** Little glowing stones along the paths, so the way on is always visible. */
function PathLights() {
  const pts = useMemo(() => {
    const out: Prop[] = [];
    for (const p of PATHS)
      for (let i = 6; i < p.pts.length; i += 9) {
        const [x, z] = p.pts[i];
        const [nx, nz] = p.pts[Math.min(p.pts.length - 1, i + 1)];
        const side = i % 18 === 6 ? 1 : -1;
        const dx = nz - z;
        const dz = -(nx - x);
        const l = Math.hypot(dx, dz) || 1;
        out.push({
          x: x + (dx / l) * 2.2 * side,
          z: z + (dz / l) * 2.2 * side,
          s: 1,
          rot: 0,
          kind: 0,
        });
      }
    return out;
  }, []);
  const geo = useMemo(() => new THREE.SphereGeometry(0.1, 8, 8).translate(0, 0.15, 0), []);
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: C.amber,
        emissive: C.amber,
        emissiveIntensity: 1.2,
        toneMapped: false,
      }),
    [],
  );
  const none = useMemo(() => () => {}, []);
  return <Instances props={pts} geometry={geo} material={mat} place={none} />;
}

/** What makes each region look like itself. */
function Landmarks() {
  const whisper = REGIONS.find((r) => r.id === "whisper")!;
  const pool = REGIONS.find((r) => r.id === "pool")!;
  const edge = REGIONS.find((r) => r.id === "edge")!;
  const hollow = REGIONS.find((r) => r.id === "hollow")!;
  const arches = useMemo(() => {
    const rnd = mulberry(3);
    return Array.from({ length: 7 }, (_, i) => ({
      x: whisper.x + Math.cos(i * 0.9) * (5 + rnd() * 6),
      z: whisper.z + Math.sin(i * 0.9) * (5 + rnd() * 6),
      r: 2.2 + rnd() * 1.6,
      rot: rnd() * 3,
    }));
  }, [whisper]);
  const stones = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2;
    return { x: edge.x + Math.cos(a) * 5.5, z: edge.z + Math.sin(a) * 5.5, h: 1.6 + (i % 3) * 0.5 };
  });
  return (
    <group>
      {/* Whispering Roots: giant roots arching out of the ground */}
      {arches.map((a, i) => (
        <mesh key={i} position={[a.x, -0.3, a.z]} rotation={[0, a.rot, 0]} castShadow>
          <torusGeometry args={[a.r, 0.32, 8, 24, Math.PI]} />
          <meshStandardMaterial
            color="#2a4a3a"
            emissive={C.moss}
            emissiveIntensity={0.6}
            toneMapped={false}
          />
        </mesh>
      ))}
      {/* The Old Pool */}
      <mesh position={[pool.x, 0.05, pool.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[5.5, 48]} />
        <meshStandardMaterial
          color="#173e48"
          emissive="#2f7f8f"
          emissiveIntensity={0.35}
          roughness={0.2}
          toneMapped={false}
        />
      </mesh>
      {/* Forest Edge: a ring of standing stones */}
      {stones.map((s, i) => (
        <mesh key={i} position={[s.x, s.h / 2, s.z]} castShadow>
          <boxGeometry args={[0.7, s.h, 0.45]} />
          <meshStandardMaterial color="#4a5551" roughness={1} />
        </mesh>
      ))}
      {/* Spore Hollow: a sickly haze */}
      <mesh position={[hollow.x, 0.6, hollow.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[hollow.r, 40]} />
        <meshBasicMaterial color={C.violet} transparent opacity={0.08} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** A region that hasn't opened yet: a ring of thorns and a wall of mist. */
function Gate({ x, z, r }: { x: number; z: number; r: number }) {
  const mist = useRef<THREE.MeshBasicMaterial>(null);
  const thorns = useMemo(() => {
    const n = Math.round(r * 5);
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return {
        x: Math.cos(a) * (r + 1),
        z: Math.sin(a) * (r + 1),
        h: 1.2 + ((i * 7) % 5) * 0.25,
        tilt: ((i % 3) - 1) * 0.3,
      };
    });
  }, [r]);
  useFrame(({ clock }) => {
    if (mist.current) mist.current.opacity = 0.22 + Math.sin(clock.elapsedTime * 0.8) * 0.05;
  });
  return (
    <group position={[x, 0, z]}>
      {thorns.map((t, i) => (
        <mesh key={i} position={[t.x, t.h / 2, t.z]} rotation={[t.tilt, 0, -t.tilt]}>
          <coneGeometry args={[0.18, t.h, 5]} />
          <meshStandardMaterial color="#2a1a1f" roughness={1} />
        </mesh>
      ))}
      <mesh position={[0, 3, 0]}>
        <cylinderGeometry args={[r + 1.2, r + 1.2, 6, 40, 1, true]} />
        <meshBasicMaterial
          ref={mist}
          color="#a9c4bd"
          transparent
          opacity={0.22}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/** The whole forest beyond the glade. */
export function Forest({
  opened,
  quality,
  onWalk,
}: {
  opened: number;
  quality: "high" | "low";
  onWalk: (x: number, z: number) => void;
}) {
  return (
    <group>
      <Ground onWalk={onWalk} />
      <Vegetation quality={quality} />
      <PathLights />
      <Landmarks />
      {REGIONS.filter((r) => r.opens > opened).map((r) => (
        <Gate key={r.id} x={r.x} z={r.z} r={r.r} />
      ))}
    </group>
  );
}
