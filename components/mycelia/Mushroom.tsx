import { useFrame, type ThreeElements } from "@react-three/fiber";
import { useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";

import { C } from "./palette";

export type MushroomLook = {
  cap: string;
  /** The colour it glows when it feels safe. */
  glow: string;
  stem: string;
  /** Cap width and height, in metres of grove. */
  capR: number;
  capH: number;
  stemH: number;
  spots?: boolean;
  /** Cap shape: a round dome, a tall bell, a puffball, a wavy funnel, or stacked shelves. */
  shape?: "dome" | "bell" | "ball" | "funnel" | "shelf";
};

const INK = "#10201f";

/** A dome that curls under at the rim, turned on a lathe. */
function domeGeometry(r: number, h: number) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * h));
  }
  pts.push(new THREE.Vector2(r * 0.96, -h * 0.12));
  pts.push(new THREE.Vector2(r * 0.8, -h * 0.16));
  return new THREE.LatheGeometry(pts, 40);
}

/** Inkcap: a tall bell that flares a little at the hem. */
function bellGeometry(r: number, h: number) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    pts.push(new THREE.Vector2(r * Math.pow(Math.sin(t * (Math.PI / 2)), 0.6), h * (1 - t)));
  }
  pts.push(new THREE.Vector2(r * 1.08, -h * 0.04));
  pts.push(new THREE.Vector2(r * 0.85, -h * 0.02));
  return new THREE.LatheGeometry(pts, 40);
}

/** Chanterelle: a shallow funnel with a wavy, rolled rim. */
function funnelGeometry(r: number, h: number) {
  const pts = [
    new THREE.Vector2(0.001, h * 0.45),
    new THREE.Vector2(r * 0.35, h * 0.62),
    new THREE.Vector2(r * 0.7, h * 0.86),
    new THREE.Vector2(r, h),
    new THREE.Vector2(r * 1.04, h * 0.82),
    new THREE.Vector2(r * 0.9, h * 0.55),
    new THREE.Vector2(r * 0.55, h * 0.2),
    new THREE.Vector2(r * 0.3, 0),
  ];
  const g = new THREE.LatheGeometry(pts, 48);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const d = Math.hypot(x, z) / r;
    p.setY(i, p.getY(i) + Math.sin(Math.atan2(z, x) * 7) * 0.06 * r * d * d);
  }
  g.computeVertexNormals();
  return g;
}

/** A rounded little body: wider in the middle, soft at the foot. */
function stemGeometry(r: number, h: number) {
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(r * 0.9, 0.01),
    new THREE.Vector2(r * 1.12, h * 0.12),
    new THREE.Vector2(r * 1.18, h * 0.42),
    new THREE.Vector2(r * 1.02, h * 0.78),
    new THREE.Vector2(r * 0.86, h),
  ];
  return new THREE.LatheGeometry(pts, 28);
}

/** Points spread over the top of a dome or ball, for its white spots. */
function spotPoints(r: number, h: number, n: number) {
  return Array.from({ length: n }, (_, i) => {
    const a = i * 2.39996 + 0.3;
    const tilt = 0.35 + ((i * 0.37) % 0.85);
    return new THREE.Vector3(
      Math.sin(tilt) * Math.cos(a) * r * 0.97,
      Math.cos(tilt) * h * 0.97,
      Math.sin(tilt) * Math.sin(a) * r * 0.97,
    );
  });
}

/**
 * One mushroom of the grove, drawn to match its portrait: its own cap shape, a soft body,
 * big shiny eyes, rosy cheeks and little arms. `glow` (0–1) is how safe it feels: dim, droopy
 * and sad-eyed at 0, bright and upright at 1. It eases toward the value, so changes are seen.
 */
export function Mushroom({
  look,
  glow,
  children,
  ...group
}: {
  look: MushroomLook;
  glow: number;
  children?: ReactNode;
} & Omit<ThreeElements["group"], "children">) {
  const body = useRef<THREE.Group>(null);
  const capMat = useRef<THREE.MeshStandardMaterial>(null);
  const gillMat = useRef<THREE.MeshStandardMaterial>(null);
  const light = useRef<THREE.PointLight>(null);
  const eyes = useRef<THREE.Group>(null);
  const arms = useRef<(THREE.Mesh | null)[]>([]);
  const shown = useRef(glow);
  const phase = useMemo(() => Math.random() * Math.PI * 2, []);
  const blink = useRef({ next: 1 + Math.random() * 3, t: -1 });
  const shape = look.shape ?? "dome";
  const { capR: r, capH: h, stemH } = look;
  const sr = r * (shape === "bell" ? 0.36 : shape === "ball" ? 0.42 : 0.32);

  const geo = useMemo(() => {
    const cap =
      shape === "bell"
        ? bellGeometry(r, h)
        : shape === "funnel"
          ? funnelGeometry(r, h)
          : shape === "ball"
            ? new THREE.SphereGeometry(r, 36, 28)
            : shape === "shelf"
              ? null
              : domeGeometry(r, h);
    return {
      cap,
      stem: stemGeometry(sr, stemH),
      gills: new THREE.CircleGeometry(r * 0.82, 40),
    };
  }, [shape, r, h, stemH, sr]);
  const spots = useMemo(
    () => (look.spots ? (shape === "ball" ? spotPoints(r, r, 9) : spotPoints(r, h, 9)) : []),
    [look.spots, shape, r, h],
  );
  const glowColor = useMemo(() => new THREE.Color(look.glow), [look.glow]);
  const stemColor = useMemo(
    () => new THREE.Color(look.stem).lerp(new THREE.Color(C.ivory), 0.35),
    [look.stem],
  );

  // Where the face sits: on the body, or on the ball itself for a puffball.
  const capY = shape === "ball" ? stemH + r * 0.7 : stemH;
  const faceY = shape === "ball" ? capY - r * 0.08 : stemH * 0.56;
  const faceR = shape === "ball" ? r : sr * 1.15;
  const eye = Math.max(0.045, Math.min(r, 0.6) * 0.13);

  useFrame(({ clock }, dt) => {
    shown.current = THREE.MathUtils.damp(shown.current, glow, 3, dt);
    const g = shown.current;
    const t = clock.elapsedTime + phase;
    if (capMat.current)
      capMat.current.emissiveIntensity = 0.18 + g * 0.95 + Math.sin(t * 2) * 0.05 * g;
    if (gillMat.current) gillMat.current.emissiveIntensity = 0.3 + g * 3;
    if (light.current) light.current.intensity = g * 2.4;
    if (body.current) {
      // Breathing; a frightened mushroom droops and shrinks into itself.
      const breathe = 1 + Math.sin(t * 1.6) * 0.03;
      body.current.scale.set(
        1 / Math.sqrt(breathe),
        breathe * (0.88 + g * 0.12),
        1 / Math.sqrt(breathe),
      );
      body.current.rotation.z = (1 - g) * 0.16 + Math.sin(t * 0.7) * 0.03;
    }
    // Blinks now and then; sad eyes stay half-closed.
    const b = blink.current;
    const now = clock.elapsedTime;
    if (b.t < 0 && now > b.next) b.t = now;
    let open = 1;
    if (b.t >= 0) {
      const k = (now - b.t) / 0.15;
      open = k < 1 ? Math.abs(1 - 2 * k) : 1;
      if (k >= 1) {
        b.t = -1;
        b.next = now + 2 + Math.random() * 4;
      }
    }
    if (eyes.current) eyes.current.scale.y = Math.max(0.08, open * (0.6 + g * 0.4));
    arms.current.forEach((a, i) => {
      if (!a) return;
      const s = i ? 1 : -1;
      a.rotation.z = s * (0.9 - g * 0.35 + Math.sin(t * 2.2 + i) * 0.12 * (0.3 + g));
    });
  });

  const capMaterial = (
    <meshStandardMaterial
      ref={capMat}
      color={look.cap}
      emissive={glowColor}
      emissiveIntensity={0.3}
      roughness={0.5}
      side={shape === "funnel" ? THREE.DoubleSide : THREE.FrontSide}
      toneMapped={false}
    />
  );
  const front = (x: number, y: number, rr: number, out = 0) =>
    [x, y, Math.sqrt(Math.max(0, rr * rr - x * x)) + out] as [number, number, number];

  return (
    <group {...group}>
      <group ref={body}>
        <mesh geometry={geo.stem} castShadow>
          <meshStandardMaterial color={stemColor} roughness={0.7} />
        </mesh>

        {/* Little arms. */}
        {[-1, 1].map((s, i) => (
          <mesh
            key={s}
            ref={(m) => void (arms.current[i] = m)}
            position={[s * sr * 1.1, stemH * 0.42, 0]}
            scale={[1, 0.55, 0.55]}
          >
            <sphereGeometry args={[sr * 0.5, 12, 10]} />
            <meshStandardMaterial color={stemColor} roughness={0.7} />
          </mesh>
        ))}

        {/* Face: big shiny eyes, rosy cheeks, a small smile. */}
        <group position={[0, faceY, 0]}>
          <group ref={eyes}>
            {[-1, 1].map((s) => {
              const [x, , z] = front(s * faceR * 0.38, 0, faceR, -eye * 0.25);
              return (
                <group key={s} position={[x, 0, z]} rotation={[0, s * 0.35, 0]}>
                  <mesh scale={[1, 1.25, 0.6]}>
                    <sphereGeometry args={[eye, 16, 14]} />
                    <meshStandardMaterial color={INK} roughness={0.15} />
                  </mesh>
                  <mesh position={[eye * 0.32, eye * 0.42, eye * 0.5]}>
                    <sphereGeometry args={[eye * 0.34, 10, 8]} />
                    <meshBasicMaterial color="#ffffff" toneMapped={false} />
                  </mesh>
                </group>
              );
            })}
          </group>
          {[-1, 1].map((s) => {
            const [x, , z] = front(s * faceR * 0.66, 0, faceR, 0.004);
            return (
              <mesh
                key={s}
                position={[x, -eye * 1.6, z]}
                rotation={[0, s * 0.75, 0]}
                scale={[1, 0.6, 1]}
              >
                <circleGeometry args={[eye * 0.95, 18]} />
                <meshBasicMaterial color={C.coral} transparent opacity={0.75} depthWrite={false} />
              </mesh>
            );
          })}
          <mesh position={[0, -eye * 1.7, front(0, 0, faceR, 0.002)[2]]} rotation={[0, 0, Math.PI]}>
            <torusGeometry args={[eye * 0.55, eye * 0.13, 6, 14, Math.PI]} />
            <meshStandardMaterial color={INK} />
          </mesh>
        </group>

        <group position={[0, capY, 0]}>
          {shape === "shelf" ? (
            // Bracket: three soft shelves stacked like a little hat.
            [0, 1, 2].map((i) => (
              <mesh
                key={i}
                position={[0, i * h * 0.55, 0]}
                scale={[1 - i * 0.24, 0.32, 1 - i * 0.24]}
                castShadow
              >
                <sphereGeometry args={[r, 32, 18]} />
                {i === 0 ? (
                  capMaterial
                ) : (
                  <meshStandardMaterial
                    color={new THREE.Color(look.cap).lerp(new THREE.Color("#ffffff"), i * 0.12)}
                    emissive={glowColor}
                    emissiveIntensity={0.5}
                    roughness={0.5}
                    toneMapped={false}
                  />
                )}
              </mesh>
            ))
          ) : (
            <mesh geometry={geo.cap!} castShadow>
              {capMaterial}
            </mesh>
          )}
          {(shape === "dome" || shape === "bell") && (
            <mesh geometry={geo.gills} rotation={[Math.PI / 2, 0, 0]} position={[0, -h * 0.1, 0]}>
              <meshStandardMaterial
                ref={gillMat}
                color="#1d2a26"
                emissive={glowColor}
                emissiveIntensity={0.3}
                side={THREE.DoubleSide}
                toneMapped={false}
              />
            </mesh>
          )}
          {spots.map((p, i) => (
            <mesh key={i} position={p} scale={[1, 0.55, 1]}>
              <sphereGeometry args={[r * (0.07 + (i % 3) * 0.02), 10, 8]} />
              <meshStandardMaterial color={C.ivory} emissive={C.ivory} emissiveIntensity={0.5} />
            </mesh>
          ))}
          <pointLight ref={light} color={look.glow} distance={3.4} decay={2} intensity={0} />
        </group>
      </group>
      {children}
    </group>
  );
}
