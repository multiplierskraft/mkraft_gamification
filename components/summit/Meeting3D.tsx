/**
 * The 1:1 meeting room: the team member sits across a small table from you and reacts,
 * turn by turn, to what you say — leaning in as they open up, pulling back when it lands badly.
 */
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import type { CharacterDef, CharState } from "@/engine/summit/types";
import { cn } from "@/lib/utils";

import {
  animatePerson,
  createPersonKit,
  moodTone,
  TONE_COLOR,
  type Reaction,
  type Tone,
} from "./person3d";

type Props = {
  c: CharacterDef;
  state: CharState;
  /** The latest turn's effect on them; a new `key` plays it once. */
  reaction: { tone: Tone; key: number } | null;
  /** Waiting for their reply. */
  thinking: boolean;
  /** 0–1: progress toward them opening up. */
  openness: number;
  unlocked: boolean;
  /** Their latest reply: a new `key` makes them speak it for about `seconds`. */
  speech?: { key: number; seconds: number } | null;
  /** You're typing to them right now. */
  listening?: boolean;
  /** Where the talk happens: an office meeting room, a tent on the mountain, a ship cabin. */
  setting?: Setting;
  className?: string;
};

export type Setting = "office" | "tent" | "ship";
const ROOM: Record<
  Setting,
  { bg: number; wall: number; sky: number; lamp: number; floor: number }
> = {
  office: { bg: 0x111827, wall: 0x1f2633, sky: 0x2a3554, lamp: 0xffd8a8, floor: 0x1a2030 },
  tent: { bg: 0x1a120b, wall: 0x6b3f1f, sky: 0x5a6f8f, lamp: 0xffb35c, floor: 0x2a2219 },
  ship: { bg: 0x070b14, wall: 0x2a3140, sky: 0x02040a, lamp: 0xbfe3ff, floor: 0x161b26 },
};

export function Meeting3D({
  c,
  state,
  reaction,
  thinking,
  openness,
  unlocked,
  speech = null,
  listening = false,
  setting = "office",
  className,
}: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const live = useRef({ state, thinking, openness, unlocked, listening });
  live.current = { state, thinking, openness, unlocked, listening };
  const reactionRef = useRef<Reaction | null>(null);
  const unlockedAt = useRef<number | null>(null);
  const speechRef = useRef<{ start: number; seconds: number } | null>(null);

  useEffect(() => {
    if (reaction) reactionRef.current = { tone: reaction.tone, start: performance.now() / 1000 };
  }, [reaction]);
  useEffect(() => {
    if (speech) speechRef.current = { start: performance.now() / 1000, seconds: speech.seconds };
  }, [speech]);
  useEffect(() => {
    if (unlocked && unlockedAt.current === null) unlockedAt.current = performance.now() / 1000;
  }, [unlocked]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const w0 = el.clientWidth || 340;
    const h0 = el.clientHeight || 360;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w0, h0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const room = ROOM[setting];
    scene.background = new THREE.Color(room.bg);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(30, w0 / h0, 0.1, 50);
    const camHome = new THREE.Vector3(0, 1.34, 1.85);
    const look = new THREE.Vector3(0, 1.08, -0.1);
    camera.position.copy(camHome);
    camera.lookAt(look);

    // ── Lights: warm pendant over the table, cool window fill, a rim in their colour
    scene.add(new THREE.HemisphereLight(0x9fb3c8, 0x1a1f2b, 0.55));
    const pendant = new THREE.SpotLight(room.lamp, 9, 6, Math.PI / 4.5, 0.55, 1.6);
    pendant.position.set(0, 2.6, 0.45);
    pendant.target.position.set(0, 0.8, 0.3);
    pendant.castShadow = true;
    pendant.shadow.mapSize.set(1024, 1024);
    pendant.shadow.bias = -0.0005;
    scene.add(pendant, pendant.target);
    const windowFill = new THREE.DirectionalLight(0x8fb4ff, 0.5);
    windowFill.position.set(-2.5, 2, -2);
    scene.add(windowFill);
    const rim = new THREE.PointLight(new THREE.Color(c.color), 2.2, 3.5, 2);
    rim.position.set(0.6, 1.6, -0.9);
    scene.add(rim);

    // ── Room: back wall with a window onto the city, floor, a lamp shade overhead
    const wallMat = new THREE.MeshStandardMaterial({ color: room.wall, roughness: 0.9 });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), wallMat);
    wall.position.set(0, 2, -1.6);
    scene.add(wall);
    const sky = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 1.3),
      new THREE.MeshBasicMaterial({ color: room.sky }),
    );
    sky.position.set(-0.9, 1.75, -1.58);
    scene.add(sky);
    // The view: city lights, a snowy ridge through the tent flap, or stars past the hull.
    if (setting === "office") {
      const towerMat = new THREE.MeshBasicMaterial({ color: 0x0d1424 });
      const litMat = new THREE.MeshBasicMaterial({ color: 0xfbd38d });
      for (let i = 0; i < 9; i++) {
        const h = 0.3 + Math.abs(Math.sin(i * 2.3)) * 0.7;
        const b = new THREE.Mesh(new THREE.PlaneGeometry(0.22, h), towerMat);
        b.position.set(-2.1 + i * 0.29, 1.1 + h / 2, -1.57);
        scene.add(b);
        for (let y = 0.1; y < h - 0.08; y += 0.12)
          if (Math.sin(i * 5.1 + y * 17) > 0.2) {
            const lit = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.03), litMat);
            lit.position.set(b.position.x, 1.1 + y, -1.565);
            scene.add(lit);
          }
      }
    } else if (setting === "tent") {
      const snow = new THREE.MeshBasicMaterial({ color: 0xdfe8f3 });
      const rock = new THREE.MeshBasicMaterial({ color: 0x3b4658 });
      for (const [x, h, m] of [
        [-1.7, 0.9, rock],
        [-1.0, 1.15, snow],
        [-0.3, 0.8, rock],
      ] as const) {
        const peak = new THREE.Mesh(new THREE.ConeGeometry(0.55, h, 3), m);
        peak.position.set(x, 1.1 + h / 2, -1.57);
        scene.add(peak);
      }
    } else {
      const star = new THREE.MeshBasicMaterial({ color: 0xffffff });
      for (let i = 0; i < 40; i++) {
        const s = new THREE.Mesh(new THREE.CircleGeometry(0.006 + (i % 3) * 0.003, 6), star);
        s.position.set(-2.15 + ((i * 0.37) % 2.5), 1.13 + ((i * 0.53) % 1.25), -1.57);
        scene.add(s);
      }
      const planet = new THREE.Mesh(
        new THREE.CircleGeometry(0.18, 32),
        new THREE.MeshBasicMaterial({ color: 0x3b6fb6 }),
      );
      planet.position.set(-0.4, 2.05, -1.569);
      scene.add(planet);
    }
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x3a4252,
      roughness: 0.4,
      metalness: 0.6,
    });
    for (const [x, y, w, h] of [
      [-0.9, 2.42, 2.7, 0.05],
      [-0.9, 1.08, 2.7, 0.05],
      [-2.23, 1.75, 0.05, 1.38],
      [0.43, 1.75, 0.05, 1.38],
      [-0.9, 1.75, 0.03, 1.38],
    ]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), frameMat);
      bar.position.set(x, y, -1.56);
      scene.add(bar);
    }
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 8),
      new THREE.MeshStandardMaterial({ color: room.floor, roughness: 0.35, metalness: 0.15 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.16, 32, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x2b2f3a,
        emissive: 0xffc98a,
        emissiveIntensity: 0.25,
        side: THREE.DoubleSide,
      }),
    );
    shade.position.set(0, 2.62, 0.45);
    scene.add(shade);

    // ── Table between you, with a mug and their notes
    const wood = new THREE.MeshStandardMaterial({ color: 0x5b4636, roughness: 0.5 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.8), wood);
    top.position.set(0, 0.76, 0.55);
    top.castShadow = top.receiveShadow = true;
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.18, 0.73, 16),
      new THREE.MeshStandardMaterial({ color: 0x2a2f3a, metalness: 0.6, roughness: 0.35 }),
    );
    leg.position.set(0, 0.365, 0.55);
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.035, 0.09, 16),
      new THREE.MeshStandardMaterial({ color: 0xe8e2d6, roughness: 0.4 }),
    );
    mug.position.set(0.42, 0.835, 0.5);
    mug.castShadow = true;
    const notes = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.01, 0.27),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 }),
    );
    notes.position.set(-0.36, 0.795, 0.48);
    notes.rotation.y = -0.25;
    scene.add(top, leg, mug, notes);

    // ── Chair and the person, facing you
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x20252f, roughness: 0.7 });
    const chair = new THREE.Group();
    chair.rotation.y = Math.PI;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.52), seatMat);
    seat.position.y = 0.48;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.65, 0.07), seatMat);
    back.position.set(0, 0.84, 0.24);
    seat.castShadow = back.castShadow = true;
    chair.add(seat, back);
    chair.position.set(0, 0, -0.1);
    const kit = createPersonKit(true, true);
    const person = kit.build(c, 0);
    chair.add(person.body);
    scene.add(chair);

    // Mood halo on the floor
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.72, 48), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(0, 0.015, -0.1);
    scene.add(halo);

    // ── Pointer parallax
    const pointer = new THREE.Vector2();
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pointer.set(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        ((e.clientY - r.top) / r.height) * 2 - 1,
      );
    };
    const onLeave = () => pointer.set(0, 0);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);

    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(el);

    const camTarget = new THREE.Vector3();
    const lookAt = look.clone();
    const lookTarget = new THREE.Vector3();
    const gaze = { x: 0, y: 0 };
    const moodLight = new THREE.Color();
    const gold = new THREE.Color(0xd4af37);
    const own = new THREE.Color(c.color);
    let frame = 0;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = now / 1000;
      const { state: st, thinking, openness, unlocked, listening } = live.current;
      const r = reactionRef.current;
      if (r && t - r.start > 2.4) reactionRef.current = null;
      // Speaking eases in and out rather than snapping on and off.
      const sp = speechRef.current;
      const since = sp ? t - sp.start : 99;
      const talking =
        sp && since < sp.seconds ? Math.min(1, since * 4, (sp.seconds - since) * 2.5) : 0;
      if (sp && since >= sp.seconds) speechRef.current = null;
      // Smoothed pointer: their eyes follow it, the camera drifts with it.
      gaze.x = THREE.MathUtils.damp(gaze.x, pointer.x, 4, dt);
      gaze.y = THREE.MathUtils.damp(gaze.y, pointer.y, 4, dt);

      const { env } = animatePerson(person, {
        t,
        dt,
        phase: 0.7,
        stress: st.stress,
        confidence: st.confidence,
        relationship: st.relationship,
        reaction: reactionRef.current,
        attentive: true,
        working: false,
        thinking,
        openness,
        mood: st.mood,
        talking: thinking ? 0 : talking,
        listening: listening && !thinking,
        // The model faces the camera, so screen-right is their left.
        gaze: { x: -gaze.x, y: gaze.y },
        reducedMotion,
      });

      // Opening up: a warm glow that grows with openness, and a burst when they unlock.
      const sinceUnlock = unlockedAt.current === null ? 99 : t - unlockedAt.current;
      const burst = sinceUnlock < 2 ? Math.sin((sinceUnlock / 2) * Math.PI) : 0;
      person.jacket.emissive.copy(unlocked ? gold : own);
      person.jacket.emissiveIntensity = THREE.MathUtils.damp(
        person.jacket.emissiveIntensity,
        openness * 0.12 + burst * 0.45 + (unlocked ? 0.08 : 0),
        5,
        dt,
      );
      pendant.intensity = 8 + openness * 3 + burst * 4;

      const mood = moodTone(st.mood);
      const rest = mood === "steady" ? 0x94a3b8 : TONE_COLOR[mood];
      if (unlocked && burst > 0) haloMat.color.copy(gold);
      else haloMat.color.setHex(reactionRef.current ? TONE_COLOR[reactionRef.current.tone] : rest);
      haloMat.opacity = 0.22 + env * 0.55 + burst * 0.5;
      halo.scale.setScalar(1 + env * 0.2 + burst * 0.3);
      // The rim light behind them takes on their mood, so the feeling reads from across the room.
      moodLight.setHex(mood === "steady" ? 0x94a3b8 : TONE_COLOR[mood]);
      if (unlocked) moodLight.copy(gold);
      rim.color.lerp(moodLight, 1 - Math.exp(-2 * dt));
      rim.intensity = THREE.MathUtils.damp(rim.intensity, 2.6 + env * 3 + burst * 3, 4, dt);

      // You lean in a little as they open up; the view drifts with the pointer.
      camTarget.set(
        camHome.x + gaze.x * 0.18,
        camHome.y - gaze.y * 0.08 - openness * 0.05,
        camHome.z - openness * 0.25,
      );
      camera.position.lerp(camTarget, 1 - Math.exp(-3 * dt));
      // Ease the aim too, and settle a touch closer on their face while they speak.
      lookTarget.set(look.x, look.y + talking * 0.04, look.z);
      lookAt.lerp(lookTarget, 1 - Math.exp(-3 * dt));
      camera.lookAt(lookAt);

      renderer.render(scene, camera);
      frame = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      renderer.domElement.remove();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const ms = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        ms.forEach((x) => x.dispose());
      });
      kit.dispose();
      scene.environment?.dispose();
      renderer.dispose();
    };
    // Built once per person; live values reach the loop through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id]);

  return <div ref={mountRef} className={cn("relative overflow-hidden", className)} />;
}
