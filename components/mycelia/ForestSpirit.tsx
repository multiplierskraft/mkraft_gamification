import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

import { C } from "./palette";

/** Head radius, in metres of grove. Everything else is sized from it. */
const R = 0.42;
/** How high the spirit floats above the ground at rest. */
const HOVER = 0.4;
/** How far the wispy tail trails below the head. */
const TAIL = 0.5;

const BODY = "#eaf7e6";
const GLOW = "#bfeec4";

/** A round head that tapers into a wisp, turned on a lathe. Origin is the head's centre. */
function bodyGeometry() {
  const pts: THREE.Vector2[] = [];
  // Top of the head round to its widest point.
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.sin(a) * R, Math.cos(a) * R));
  }
  // Then a soft taper down into the tail tip.
  for (let i = 1; i <= 14; i++) {
    const k = i / 14;
    const r = R * Math.cos(k * (Math.PI / 2)) ** 1.4;
    pts.push(new THREE.Vector2(Math.max(r, 0.004), -k * (R * 0.35 + TAIL)));
  }
  return new THREE.LatheGeometry(pts, 40);
}

/** A leaf: a flattened, pointed sphere. */
function leafGeometry() {
  const g = new THREE.SphereGeometry(1, 16, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    // Pinch the far end to a point.
    const pinch = 1 - Math.max(0, y) * 0.75;
    p.setX(i, p.getX(i) * pinch);
    p.setZ(i, p.getZ(i) * pinch);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * You: a small floating forest spirit. It bobs on the air, its tail streams behind it as it
 * moves, it blinks, and the sprout on its head sways. `moving` (0–1) leans it into the glide.
 */
export function ForestSpirit({ moving }: { moving: React.RefObject<number> }) {
  const root = useRef<THREE.Group>(null);
  const tilt = useRef<THREE.Group>(null);
  const eyes = useRef<THREE.Group>(null);
  const sprout = useRef<THREE.Group>(null);
  const arms = useRef<(THREE.Mesh | null)[]>([]);
  const bodyMat = useRef<THREE.MeshStandardMaterial>(null);
  const shadow = useRef<THREE.Mesh>(null);

  const geo = useMemo(() => {
    const body = bodyGeometry();
    return {
      body,
      base: (body.attributes.position.array as Float32Array).slice(),
      leaf: leafGeometry(),
    };
  }, []);
  const blink = useRef({ next: 2, t: -1 });
  const lean = useRef(0);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    const m = moving.current ?? 0;
    lean.current = THREE.MathUtils.damp(lean.current, m, 6, dt);
    const go = lean.current;

    // Float: a slow bob, a little quicker while gliding.
    const bob = Math.sin(t * 2.1) * 0.07 + Math.sin(t * 5.3) * 0.015 * go;
    if (root.current) root.current.position.y = HOVER + R * 0.35 + TAIL + bob;
    if (tilt.current) {
      tilt.current.rotation.x = go * 0.32;
      tilt.current.rotation.z = Math.sin(t * 1.3) * 0.06;
    }

    // The tail sways, and streams back behind it as it glides.
    const pos = geo.body.attributes.position;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const y = geo.base[i + 1];
      if (y >= 0) continue;
      const d = -y / (R * 0.35 + TAIL);
      const w = d * d;
      arr[i] = geo.base[i] + Math.sin(t * 3.2 - d * 3) * 0.09 * w;
      arr[i + 2] = geo.base[i + 2] - go * 0.38 * w + Math.cos(t * 2.4 - d * 2.5) * 0.04 * w;
    }
    pos.needsUpdate = true;

    if (bodyMat.current) bodyMat.current.emissiveIntensity = 0.32 + Math.sin(t * 1.7) * 0.08;

    // Blink every few seconds.
    const b = blink.current;
    if (b.t < 0 && t > b.next) b.t = t;
    let open = 1;
    if (b.t >= 0) {
      const k = (t - b.t) / 0.16;
      open = k < 1 ? Math.abs(1 - 2 * k) : 1;
      if (k >= 1) {
        b.t = -1;
        b.next = t + 2.2 + Math.random() * 3;
      }
    }
    if (eyes.current) eyes.current.scale.y = Math.max(0.08, open);

    if (sprout.current) sprout.current.rotation.z = Math.sin(t * 2.4) * 0.18 - go * 0.05;
    if (sprout.current) sprout.current.rotation.x = -go * 0.4;
    arms.current.forEach((a, i) => {
      if (!a) return;
      const s = i ? 1 : -1;
      a.position.y = -R * 0.25 + Math.sin(t * 4 + i * Math.PI) * 0.03;
      a.rotation.z = s * (0.5 + Math.sin(t * 4 + i) * 0.25);
    });
    // The shadow shrinks as it rises.
    if (shadow.current) shadow.current.scale.setScalar(1 - bob * 1.5);
  });

  const eyeY = R * 0.05;
  const eyeX = R * 0.38;
  const front = (x: number, y: number, inset = 0) => {
    const z = Math.sqrt(Math.max(0, R * R - x * x - y * y)) - inset;
    return [x, y, z] as [number, number, number];
  };

  return (
    <group>
      <mesh ref={shadow} position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.32, 32]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.22} depthWrite={false} />
      </mesh>
      <group ref={root}>
        <group ref={tilt}>
          <mesh geometry={geo.body} castShadow>
            <meshStandardMaterial
              ref={bodyMat}
              color={BODY}
              emissive={GLOW}
              emissiveIntensity={0.55}
              roughness={0.4}
              transparent
              opacity={0.96}
              toneMapped={false}
            />
          </mesh>

          {/* Big shiny eyes. */}
          <group ref={eyes} position={[0, eyeY, 0]}>
            {[-1, 1].map((s) => {
              const [x, , z] = front(s * eyeX, eyeY, R * 0.04);
              return (
                <group key={s} position={[x, 0, z]} rotation={[0, s * 0.38, 0]}>
                  <mesh scale={[1, 1.25, 0.55]}>
                    <sphereGeometry args={[R * 0.19, 20, 20]} />
                    <meshStandardMaterial color="#10201f" roughness={0.15} />
                  </mesh>
                  <mesh position={[R * 0.06, R * 0.09, R * 0.09]}>
                    <sphereGeometry args={[R * 0.065, 12, 12]} />
                    <meshBasicMaterial color="#ffffff" toneMapped={false} />
                  </mesh>
                  <mesh position={[-R * 0.04, -R * 0.06, R * 0.075]}>
                    <sphereGeometry args={[R * 0.022, 8, 8]} />
                    <meshBasicMaterial color="#ffffff" toneMapped={false} />
                  </mesh>
                </group>
              );
            })}
          </group>

          {/* Rosy cheeks. */}
          {[-1, 1].map((s) => {
            const [x, y, z] = front(s * R * 0.62, -R * 0.2, -0.004);
            return (
              <mesh key={s} position={[x, y, z]} rotation={[0.15, s * 0.75, 0]} scale={[1, 0.6, 1]}>
                <circleGeometry args={[R * 0.12, 24]} />
                <meshBasicMaterial
                  color={C.coral}
                  transparent
                  opacity={0.8}
                  depthWrite={false}
                  toneMapped={false}
                />
              </mesh>
            );
          })}

          {/* A small smile. */}
          <mesh position={front(0, -R * 0.2, -0.002)} rotation={[0, 0, Math.PI]}>
            <torusGeometry args={[R * 0.07, R * 0.018, 8, 16, Math.PI]} />
            <meshStandardMaterial color="#10201f" />
          </mesh>

          {/* Little nub arms. */}
          {[-1, 1].map((s, i) => (
            <mesh
              key={s}
              ref={(m) => {
                arms.current[i] = m;
              }}
              position={[s * R * 0.98, -R * 0.25, R * 0.1]}
              scale={[1.5, 0.75, 0.75]}
            >
              <sphereGeometry args={[R * 0.12, 14, 14]} />
              <meshStandardMaterial
                color={BODY}
                emissive={GLOW}
                emissiveIntensity={0.5}
                toneMapped={false}
              />
            </mesh>
          ))}

          {/* A sprout on its head. */}
          <group ref={sprout} position={[0, R * 0.96, 0]}>
            <mesh position={[0, R * 0.16, 0]}>
              <cylinderGeometry args={[R * 0.025, R * 0.035, R * 0.34, 8]} />
              <meshStandardMaterial color={C.moss} />
            </mesh>
            {[-1, 1].map((s) => (
              <mesh
                key={s}
                geometry={geo.leaf}
                position={[s * R * 0.16, R * 0.36, 0]}
                rotation={[0, 0, -s * 1.05]}
                scale={[R * 0.12, R * 0.22, R * 0.04]}
              >
                <meshStandardMaterial
                  color="#7cc46a"
                  emissive="#7cc46a"
                  emissiveIntensity={0.35}
                  roughness={0.6}
                  toneMapped={false}
                />
              </mesh>
            ))}
          </group>
        </group>
      </group>
    </group>
  );
}
