import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { SCATTER, heightAt, mulberry, type Prop } from "./map";
import { C } from "./palette";
import { seeThrough } from "./seeThrough";

/**
 * Everything that grows in the forest: trees, the rot's dead trees, bushes, ferns, grass,
 * flowers and glowing mushrooms. Each kind is one instanced mesh, so thousands stay fast.
 */

/** Paints a geometry from `low` at its base to `high` at its top. */
function shade(g: THREE.BufferGeometry, low: string, high: string, from: number, to: number) {
  const p = g.attributes.position;
  const a = new THREE.Color(low);
  const b = new THREE.Color(high);
  const c = new THREE.Color();
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    c.copy(a).lerp(b, THREE.MathUtils.clamp((p.getY(i) - from) / (to - from), 0, 1));
    out.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(out, 3));
  return g;
}

/** Merges shapes that may or may not be indexed into one. */
const merge = (parts: THREE.BufferGeometry[]) =>
  mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));

/** A soft, layered canopy: four leafy lumps, darker underneath. */
function crownGeometry() {
  const blob = (r: number, x: number, y: number, z: number) =>
    new THREE.IcosahedronGeometry(r, 1).scale(1, 0.82, 1).translate(x, y, z);
  return shade(
    merge([
      blob(1.9, 0, 5.4, 0),
      blob(1.45, 1.2, 4.9, 0.5),
      blob(1.35, -1.1, 5.0, -0.6),
      blob(1.25, 0.2, 6.7, 0.1),
    ]),
    "#0f3328",
    "#4f9a6c",
    3.6,
    7.6,
  );
}

/** A trunk that flares into three roots at the ground. */
function trunkGeometry() {
  const trunk = new THREE.CylinderGeometry(0.22, 0.42, 5, 8, 4).translate(0, 2.5, 0);
  const roots = [0, 2.1, 4.2].map((a) =>
    new THREE.ConeGeometry(0.22, 1.3, 5)
      .rotateZ(Math.PI / 2 + 0.5)
      .translate(0.55, 0.25, 0)
      .rotateY(a),
  );
  return shade(merge([trunk, ...roots]), "#2a2219", "#3b3326", 0, 5);
}

/** A bare, bent tree for the rot: a crooked trunk and three dead branches. */
function deadGeometry() {
  const trunk = new THREE.CylinderGeometry(0.1, 0.32, 3.8, 6, 4).translate(0, 1.9, 0);
  const p = trunk.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setX(i, p.getX(i) + Math.sin(y * 1.3) * 0.18);
  }
  const branch = (len: number, y: number, a: number, tilt: number) =>
    new THREE.CylinderGeometry(0.03, 0.09, len, 5)
      .translate(0, len / 2, 0)
      .rotateZ(tilt)
      .rotateY(a)
      .translate(0, y, 0);
  return shade(
    merge([
      trunk,
      branch(1.4, 2.4, 0.4, 0.9),
      branch(1.1, 3.0, 2.6, 0.8),
      branch(0.9, 3.4, 4.4, 0.6),
    ]),
    "#2b2430",
    "#5b5162",
    0,
    4,
  );
}

/** A round bush of three soft lumps. */
function bushGeometry() {
  return shade(
    merge([
      new THREE.IcosahedronGeometry(0.7, 1).scale(1, 0.75, 1).translate(0, 0.45, 0),
      new THREE.IcosahedronGeometry(0.52, 1).scale(1, 0.8, 1).translate(0.55, 0.35, 0.2),
      new THREE.IcosahedronGeometry(0.48, 1).scale(1, 0.8, 1).translate(-0.45, 0.32, -0.25),
    ]),
    "#123a2c",
    "#3f8a5c",
    0,
    1,
  );
}

/** A fern: seven tapering fronds arching out from the middle. */
function fernGeometry() {
  const fronds = Array.from({ length: 7 }, (_, i) => {
    const g = new THREE.PlaneGeometry(0.26, 1, 1, 6);
    const p = g.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const t = p.getY(j) + 0.5; // 0 at the base, 1 at the tip
      p.setX(j, p.getX(j) * (1 - t * 0.85));
      // Arch out along +z and droop at the end.
      p.setZ(j, t * 0.85);
      p.setY(j, Math.sin(t * Math.PI * 0.8) * 0.55);
    }
    return g.rotateY((i / 7) * Math.PI * 2 + i * 0.3);
  });
  return shade(merge(fronds), "#163f2d", "#5aa86a", 0, 0.55);
}

/** A tuft of grass: five thin blades leaning out. */
function grassGeometry() {
  const blades = Array.from({ length: 5 }, (_, i) =>
    new THREE.ConeGeometry(0.035, 0.55 + (i % 3) * 0.12, 3)
      .translate(0, 0.28, 0)
      .rotateZ(0.25)
      .rotateY((i / 5) * Math.PI * 2)
      .translate(Math.cos(i * 2.4) * 0.06, 0, Math.sin(i * 2.4) * 0.06),
  );
  return shade(merge(blades), "#1d4a36", "#6db876", 0, 0.6);
}

/** A flower head: five petals round a centre. */
function flowerHeadGeometry() {
  const petals = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2;
    return new THREE.SphereGeometry(0.055, 6, 4)
      .scale(1, 0.4, 0.7)
      .translate(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07);
  });
  return merge([...petals, new THREE.SphereGeometry(0.035, 6, 4)]).translate(0, 0.32, 0);
}

/** A dome cap with a curled rim, for the forest's big and small mushrooms. */
function capGeometry(r: number, h: number) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * h));
  }
  pts.push(new THREE.Vector2(r * 0.95, -h * 0.15));
  pts.push(new THREE.Vector2(r * 0.6, -h * 0.1));
  // Close the underside, so it's never a hollow ring from below.
  pts.push(new THREE.Vector2(0.001, -h * 0.04));
  return new THREE.LatheGeometry(pts, 20);
}

const seeAll = <T extends Record<string, THREE.Material>>(mats: T) => {
  Object.values(mats).forEach(seeThrough);
  return mats;
};

/** Draws many copies of one shape in a single call. */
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
  place?: (p: Prop, m: THREE.Object3D) => void;
  colors?: (p: Prop, i: number) => THREE.Color;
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
      place?.(p, o);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      if (colors) mesh.setColorAt(i, colors(p, i));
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

// Unlit and brighter than white, so the bloom picks them up as glowing.
const bright = (c: string, k = 2.2) => new THREE.Color(c).multiplyScalar(k);
const GLOWS = [C.violet, C.amber, "#7fd1c7", "#ff8fb1"].map((c) => bright(c));
const LEAVES = ["#ffffff", "#d9f0e0", "#bfe6d6", "#e8f3c8", "#c8d8f0"].map(
  (c) => new THREE.Color(c),
);

/** Small glowing things hung on or set beside other props: lanterns, berries, spots. */
function satellites(
  from: Prop[],
  every: number,
  count: number,
  at: (p: Prop, j: number, rnd: () => number) => [number, number, number],
  seed: number,
  /** Grow with the prop they belong to (spots on a big cap), or stay one size (lanterns). */
  scaled = false,
) {
  const rnd = mulberry(seed);
  const out: (Prop & { y: number })[] = [];
  from.forEach((p, i) => {
    if (i % every) return;
    for (let j = 0; j < count; j++) {
      const [dx, y, dz] = at(p, j, rnd);
      const c = Math.cos(p.rot);
      const s = Math.sin(p.rot);
      out.push({
        x: p.x + (dx * c + dz * s) * p.s,
        z: p.z + (-dx * s + dz * c) * p.s,
        y: y * p.s,
        s: scaled ? p.s : 1,
        rot: 0,
        kind: Math.floor(rnd() * GLOWS.length),
      });
    }
  });
  return out;
}

export function Vegetation({ quality }: { quality: "high" | "low" }) {
  const high = quality === "high";
  const g = useMemo(
    () => ({
      crown: crownGeometry(),
      trunk: trunkGeometry(),
      dead: deadGeometry(),
      bush: bushGeometry(),
      fern: fernGeometry(),
      grass: grassGeometry(),
      flowerHead: flowerHeadGeometry(),
      flowerStem: new THREE.CylinderGeometry(0.012, 0.018, 0.32, 4).translate(0, 0.16, 0),
      orb: new THREE.SphereGeometry(0.12, 8, 6),
      berry: new THREE.SphereGeometry(0.06, 6, 5),
      rock: new THREE.DodecahedronGeometry(0.8, 1).scale(1, 0.7, 1),
      log: new THREE.CylinderGeometry(0.35, 0.4, 4, 10).rotateZ(Math.PI / 2).translate(0, 0.3, 0),
      bigStem: new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.2, 0),
          new THREE.Vector2(0.16, 0.5),
          new THREE.Vector2(0.12, 1),
          new THREE.Vector2(0.001, 1),
        ],
        12,
      ),
      bigCap: capGeometry(0.75, 0.42).translate(0, 1, 0),
      spot: new THREE.SphereGeometry(0.07, 6, 4).scale(1, 0.4, 1),
      tinyStem: new THREE.CylinderGeometry(0.03, 0.045, 0.22, 5).translate(0, 0.11, 0),
      tinyCap: capGeometry(0.11, 0.07).translate(0, 0.22, 0),
    }),
    [],
  );
  // Every plant material dissolves when it's between the camera and you.
  const m = useMemo(
    () =>
      seeAll({
        leaf: new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.9,
          flatShading: true,
        }),
        bark: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
        plant: new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.9,
          side: THREE.DoubleSide,
        }),
        bush: new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.9,
          flatShading: true,
        }),
        stem: new THREE.MeshStandardMaterial({ color: "#3f7a4e", roughness: 1 }),
        glow: new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }),
        stone: new THREE.MeshStandardMaterial({
          color: "#3e4a46",
          roughness: 1,
          flatShading: true,
        }),
        wood: new THREE.MeshStandardMaterial({ color: "#3a2c1f", roughness: 1 }),
        shroomStem: new THREE.MeshStandardMaterial({ color: "#e6dccb", roughness: 0.8 }),
        ember: new THREE.MeshBasicMaterial({ color: bright(C.coral, 1.8), toneMapped: false }),
      }),
    [],
  );

  const live = useMemo(() => SCATTER.trees.filter((t) => t.kind === 0), []);
  const dead = useMemo(() => SCATTER.trees.filter((t) => t.kind === 1), []);
  const lanterns = useMemo(
    () =>
      satellites(
        live,
        3,
        3,
        (_, j, rnd) => {
          const a = j * 2.1 + rnd();
          return [Math.cos(a) * 1.55, 4.0 + rnd() * 0.5, Math.sin(a) * 1.55];
        },
        5,
      ),
    [live],
  );
  const berries = useMemo(
    () =>
      satellites(
        SCATTER.bushes,
        2,
        5,
        (_, j, rnd) => {
          const a = rnd() * Math.PI * 2;
          return [Math.cos(a) * 0.6, 0.35 + rnd() * 0.35, Math.sin(a) * 0.6];
        },
        7,
      ),
    [],
  );
  const embers = useMemo(
    () =>
      satellites(dead, 1, 3, (_, j, rnd) => [(rnd() - 0.5) * 0.9, 0.05, (rnd() - 0.5) * 0.9], 9),
    [dead],
  );
  const spots = useMemo(
    () =>
      satellites(
        SCATTER.shrooms,
        1,
        6,
        (_, j) => {
          const a = j * 2.39996;
          const t = 0.35 + (j % 3) * 0.22;
          return [
            Math.sin(t) * Math.cos(a) * 0.72,
            1 + Math.cos(t) * 0.4,
            Math.sin(t) * Math.sin(a) * 0.72,
          ];
        },
        11,
        true,
      ),
    [],
  );
  const flowers = high ? SCATTER.flowers : SCATTER.flowers.slice(0, 250);
  const grass = high ? SCATTER.grass : SCATTER.grass.slice(0, 700);
  const ferns = high ? SCATTER.ferns : SCATTER.ferns.slice(0, 600);

  const raise = useMemo(
    () => (p: Prop & { y?: number }, o: THREE.Object3D) => {
      o.position.y += p.y ?? 0;
      o.rotation.set(0, 0, 0);
    },
    [],
  );
  const tilt = useMemo(() => (p: Prop, o: THREE.Object3D) => o.rotation.set(0.12, p.rot, 0.1), []);
  const leafTint = useMemo(() => (p: Prop, i: number) => LEAVES[i % LEAVES.length], []);
  const bushTint = useMemo(() => (p: Prop) => LEAVES[p.kind], []);
  const glowOf = useMemo(() => (p: Prop) => GLOWS[p.kind], []);
  const capOf = useMemo(
    () => (p: Prop) => bright(["#8A6BBE", "#e0913a", "#5fa8a0"][p.kind % 3], 1.15),
    [],
  );
  const tinyCapOf = useMemo(
    () => (p: Prop) => bright(["#7fd1c7", "#b79cff", "#ffd27a"][p.kind % 3], 1.8),
    [],
  );
  const spotTint = useMemo(() => () => new THREE.Color("#fff6e8"), []);

  return (
    <group>
      <Instances props={live} geometry={g.trunk} material={m.bark} castShadow={high} />
      <Instances
        props={live}
        geometry={g.crown}
        material={m.leaf}
        colors={leafTint}
        castShadow={high}
      />
      <Instances
        props={lanterns}
        geometry={g.orb}
        material={m.glow}
        place={raise}
        colors={glowOf}
      />
      <Instances props={dead} geometry={g.dead} material={m.bark} place={tilt} />
      <Instances props={embers} geometry={g.berry} material={m.ember} place={raise} />
      <Instances
        props={SCATTER.bushes}
        geometry={g.bush}
        material={m.bush}
        colors={bushTint}
        castShadow={high}
      />
      <Instances
        props={berries}
        geometry={g.berry}
        material={m.glow}
        place={raise}
        colors={glowOf}
      />
      <Instances props={ferns} geometry={g.fern} material={m.plant} />
      <Instances props={grass} geometry={g.grass} material={m.plant} />
      <Instances props={SCATTER.rocks} geometry={g.rock} material={m.stone} />
      <Instances props={SCATTER.logs} geometry={g.log} material={m.wood} />
      <Instances props={flowers} geometry={g.flowerStem} material={m.stem} />
      <Instances props={flowers} geometry={g.flowerHead} material={m.glow} colors={glowOf} />
      <Instances props={SCATTER.shrooms} geometry={g.bigStem} material={m.shroomStem} />
      <Instances props={SCATTER.shrooms} geometry={g.bigCap} material={m.glow} colors={capOf} />
      <Instances
        props={spots}
        geometry={g.spot}
        material={m.glow}
        place={raise}
        colors={spotTint}
      />
      <Instances props={SCATTER.glowCaps} geometry={g.tinyStem} material={m.shroomStem} />
      <Instances
        props={SCATTER.glowCaps}
        geometry={g.tinyCap}
        material={m.glow}
        colors={tinyCapOf}
      />
    </group>
  );
}
