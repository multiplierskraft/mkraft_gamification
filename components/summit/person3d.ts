/**
 * The seated team-member model shared by the office floor and the 1:1 meeting room:
 * built from simple shapes, it breathes, slumps, fidgets and reacts from game numbers.
 */
import * as THREE from "three";

import type { CharacterDef } from "@/engine/summit/types";

export type Tone = "up" | "down" | "tense" | "calm";
export const TONE_COLOR: Record<Tone, number> = {
  up: 0x34d399,
  down: 0xfb7185,
  tense: 0xfbbf24,
  calm: 0x5eead4,
};
export const toneHex = (t: Tone) => `#${TONE_COLOR[t].toString(16).padStart(6, "0")}`;

/** Small differences so five people don't look like one person five times. */
const LOOKS: Record<string, { skin: number; hair: number; long: boolean }> = {
  priya: { skin: 0xc68863, hair: 0x1b1210, long: true },
  rehan: { skin: 0xa86f4c, hair: 0x15110f, long: false },
  maya: { skin: 0xd9a17e, hair: 0x3b2418, long: true },
  arjun: { skin: 0xb27a55, hair: 0x101010, long: false },
  kavita: { skin: 0xc99273, hair: 0x241a16, long: true },
};

export function moodTone(mood: string): Tone | "steady" {
  if (/Overwhelmed|Withdrawn|Defensive/.test(mood)) return "down";
  if (/Strained|Guarded/.test(mood)) return "tense";
  if (/Aligned|Receptive/.test(mood)) return "up";
  return "steady";
}

export type Person = {
  /** Sits on a chair seat at y ≈ 0.48; faces −Z, hands reaching toward −Z. */
  body: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  headMesh: THREE.Mesh;
  chest: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftHand: THREE.Mesh;
  rightHand: THREE.Mesh;
  jacket: THREE.MeshStandardMaterial;
  /** Face parts that carry the expression: [left, right] eyes and brows, a mouth line. */
  eyes: THREE.Mesh[];
  brows: THREE.Mesh[];
  mouth: THREE.Mesh;
  mouthOpen: THREE.Mesh;
};

/**
 * Shared geometry and materials; build as many people as needed, dispose once.
 * `detailed` rounds the shapes off further for close-ups like the 1:1 room.
 */
export function createPersonKit(shadows: boolean, detailed = false) {
  const seg = detailed ? 2 : 1;
  const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6 * seg, 12 * seg);
  const geo = {
    pelvis: new THREE.BoxGeometry(0.34, 0.12, 0.3),
    thigh: capsule(0.065, 0.26),
    shin: capsule(0.055, 0.3),
    shoe: new THREE.BoxGeometry(0.1, 0.07, 0.2),
    torso: capsule(0.17, 0.22),
    // A V of shirt showing at the neck of the jacket.
    collar: new THREE.ConeGeometry(0.07, 0.13, 3),
    neck: new THREE.CylinderGeometry(0.045, 0.05, 0.08, 10),
    head: new THREE.SphereGeometry(0.115, 24 * seg, 18 * seg),
    hairCap: new THREE.SphereGeometry(0.122, 24 * seg, 12 * seg, 0, Math.PI * 2, 0, Math.PI * 0.55),
    hairLong: capsule(0.1, 0.14),
    upper: capsule(0.045, 0.16),
    fore: capsule(0.04, 0.16),
    hand: new THREE.SphereGeometry(0.04, 10, 8),
    eye: new THREE.SphereGeometry(0.012, 8 * seg, 6 * seg),
    brow: new THREE.BoxGeometry(0.04, 0.008, 0.008),
    // Half a ring: turned one way it smiles, flipped it frowns, squashed it is a flat line.
    mouth: new THREE.TorusGeometry(0.027, 0.0055, 8, 20, Math.PI),
    mouthOpen: new THREE.SphereGeometry(0.017, 12, 8),
    nose: new THREE.SphereGeometry(0.013, 10, 8),
    ear: new THREE.SphereGeometry(0.022, 10, 8),
  };
  const mat = {
    trouser: new THREE.MeshStandardMaterial({ color: 0x252b38, roughness: 0.75 }),
    shoe: new THREE.MeshStandardMaterial({ color: 0x12141a, roughness: 0.35, metalness: 0.2 }),
    collar: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x8a94a6, roughness: 0.28, metalness: 0.85 }),
    eye: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.15 }),
    lips: new THREE.MeshStandardMaterial({ color: 0x5a2a24, roughness: 0.5 }),
    mouthIn: new THREE.MeshStandardMaterial({ color: 0x2a0d0d, roughness: 0.8 }),
  };
  const owned: THREE.Material[] = [];

  const build = (c: CharacterDef, index: number, tag: Record<string, unknown> = {}): Person => {
    const look = LOOKS[c.id] ?? { skin: 0xc68863, hair: 0x1b1210, long: index % 2 === 0 };
    const jacket = new THREE.MeshStandardMaterial({
      color: new THREE.Color(c.color).multiplyScalar(0.75),
      roughness: 0.5,
      metalness: 0.08,
      emissive: new THREE.Color(c.color),
      emissiveIntensity: 0,
    });
    const skin = new THREE.MeshStandardMaterial({ color: look.skin, roughness: 0.55 });
    const hair = new THREE.MeshStandardMaterial({ color: look.hair, roughness: 0.75 });
    owned.push(jacket, skin, hair);

    const body = new THREE.Group();
    body.position.y = 0.53;
    body.userData = tag;
    const pelvis = new THREE.Mesh(geo.pelvis, mat.trouser);
    pelvis.position.set(0, 0.05, 0.02);
    body.add(pelvis);
    for (const side of [-1, 1]) {
      const thigh = new THREE.Mesh(geo.thigh, mat.trouser);
      thigh.rotation.x = Math.PI / 2;
      thigh.position.set(side * 0.1, 0.05, -0.15);
      const shin = new THREE.Mesh(geo.shin, mat.trouser);
      shin.position.set(side * 0.1, -0.2, -0.3);
      const shoe = new THREE.Mesh(geo.shoe, mat.shoe);
      shoe.position.set(side * 0.1, -0.47, -0.34);
      thigh.castShadow = shin.castShadow = shadows;
      body.add(thigh, shin, shoe);
    }

    const torso = new THREE.Group();
    torso.position.set(0, 0.1, 0.03);
    torso.userData = tag;
    const chest = new THREE.Mesh(geo.torso, jacket);
    chest.scale.set(1.05, 1, 0.7);
    chest.position.y = 0.2;
    chest.castShadow = shadows;
    chest.userData = tag;
    const collar = new THREE.Mesh(geo.collar, mat.collar);
    collar.position.set(0, 0.3, -0.105);
    collar.rotation.set(Math.PI, Math.PI / 6, 0);
    collar.scale.set(1, 1, 0.25);
    torso.add(chest, collar);

    const head = new THREE.Group();
    head.position.set(0, 0.42, 0);
    head.userData = tag;
    const neck = new THREE.Mesh(geo.neck, skin);
    neck.position.y = 0.03;
    const headMesh = new THREE.Mesh(geo.head, skin);
    headMesh.scale.set(0.95, 1.05, 1);
    headMesh.position.y = 0.17;
    headMesh.castShadow = shadows;
    headMesh.userData = tag;
    const cap = new THREE.Mesh(geo.hairCap, hair);
    cap.position.set(0, 0.19, 0.01);
    // Swept back enough to leave the brows showing.
    cap.rotation.x = 0.55;
    head.add(neck, headMesh, cap);
    const eyes: THREE.Mesh[] = [];
    const brows: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(geo.eye, mat.eye);
      eye.position.set(side * 0.038, 0.172, -0.107);
      const brow = new THREE.Mesh(geo.brow, hair);
      brow.position.set(side * 0.04, 0.196, -0.114);
      const ear = new THREE.Mesh(geo.ear, skin);
      ear.position.set(side * 0.108, 0.17, 0.005);
      ear.scale.set(0.45, 1, 0.8);
      head.add(eye, brow, ear);
      eyes.push(eye);
      brows.push(brow);
    }
    const nose = new THREE.Mesh(geo.nose, skin);
    nose.position.set(0, 0.146, -0.117);
    nose.scale.set(0.9, 1, 1.1);
    const mouth = new THREE.Mesh(geo.mouth, mat.lips);
    mouth.position.set(0, 0.112, -0.102);
    mouth.rotation.z = Math.PI;
    const mouthOpen = new THREE.Mesh(geo.mouthOpen, mat.mouthIn);
    mouthOpen.position.set(0, 0.108, -0.099);
    mouthOpen.scale.set(1, 0.05, 0.4);
    head.add(nose, mouth, mouthOpen);
    if (look.long) {
      const long = new THREE.Mesh(geo.hairLong, hair);
      long.scale.set(1.1, 1, 0.55);
      long.position.set(0, 0.1, 0.07);
      head.add(long);
    }
    if (c.id === "rehan") {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 6, 24, Math.PI), mat.metal);
      band.position.y = 0.19;
      band.rotation.y = Math.PI / 2;
      const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.12, 6), mat.metal);
      mic.position.set(-0.09, 0.12, -0.08);
      mic.rotation.x = Math.PI / 3;
      head.add(band, mic);
    }
    if (c.id === "kavita") {
      const lens = new THREE.TorusGeometry(0.03, 0.006, 6, 16);
      const g1 = new THREE.Mesh(lens, mat.metal);
      const g2 = new THREE.Mesh(lens, mat.metal);
      g1.position.set(-0.04, 0.172, -0.112);
      g2.position.set(0.04, 0.172, -0.112);
      head.add(g1, g2);
    }
    torso.add(head);

    const arm = (side: number) => {
      const g = new THREE.Group();
      g.position.set(side * 0.21, 0.34, 0);
      const upper = new THREE.Mesh(geo.upper, jacket);
      upper.rotation.x = Math.PI / 4;
      upper.position.set(0, -0.09, -0.08);
      const fore = new THREE.Mesh(geo.fore, jacket);
      fore.rotation.x = Math.PI / 2.4;
      fore.position.set(-side * 0.03, -0.17, -0.23);
      const hand = new THREE.Mesh(geo.hand, skin);
      hand.position.set(-side * 0.05, -0.2, -0.37);
      hand.castShadow = shadows;
      g.add(upper, fore, hand);
      return { g, hand };
    };
    const L = arm(-1);
    const R = arm(1);
    torso.add(L.g, R.g);
    body.add(torso);

    return {
      body,
      torso,
      head,
      headMesh,
      chest,
      leftArm: L.g,
      rightArm: R.g,
      leftHand: L.hand,
      rightHand: R.hand,
      jacket,
      eyes,
      brows,
      mouth,
      mouthOpen,
    };
  };

  const dispose = () => {
    Object.values(geo).forEach((g) => g.dispose());
    Object.values(mat).forEach((m) => m.dispose());
    owned.forEach((m) => m.dispose());
  };

  return { build, dispose };
}

export type Reaction = { tone: Tone; start: number };

export type PersonPose = {
  t: number;
  dt: number;
  phase: number;
  /** 0–100 game values. */
  stress: number;
  confidence: number;
  relationship: number;
  reaction: Reaction | null;
  /** Looking at the player (selected in the office, or in a 1:1). */
  attentive: boolean;
  /** Hands on a keyboard; false = resting on the table. */
  working: boolean;
  /** Thinking about a reply: hand to chin, eyes away. */
  thinking?: boolean;
  /** 0–1: how much they've opened up (leans in, opens the arms). */
  openness?: number;
  /** Their mood word ("Defensive", "Receptive"…): sets the face and body language. */
  mood?: string;
  /** 0–1: they're speaking right now (mouth moves, hands gesture). */
  talking?: number;
  /** You're typing to them: they tilt their head and listen. */
  listening?: boolean;
  /** −1…1 where the player's pointer is over the scene; their eyes follow it a little. */
  gaze?: { x: number; y: number };
  reducedMotion?: boolean;
};

/**
 * Drives one person for a frame: breathing, posture, head, hands — and a short reaction
 * (nod, head shake, fidget, deep breath) when something just happened to them.
 * Returns the reaction envelope (0 → 1 → 0) so the caller can flash a halo with it.
 */
export function animatePerson(p: Person, o: PersonPose) {
  const { t, dt, phase } = o;
  const stress = (o.stress - 5) / 95;
  const energy = Math.max(
    0,
    Math.min(1, ((100 - o.stress * 0.65) * 0.5 + o.confidence * 0.5 - 5) / 95),
  );
  const trust = (o.relationship - 5) / 95;
  const motion = o.reducedMotion ? 0.3 : 1;
  const open = o.openness ?? 0;
  const damp = THREE.MathUtils.damp;

  const r = o.reaction;
  const age = r ? t - r.start : 99;
  const env = r && age < 2.4 ? Math.sin(Math.min(1, age / 2.4) * Math.PI) : 0;

  // Breathing: fast and shallow under stress; one deep breath when calmed
  const br = Math.sin(t * (1.2 + stress * 3) + phase) * (0.012 + energy * 0.014);
  const deep = r?.tone === "calm" ? env * 0.05 : 0;
  p.torso.scale.set(1 + br * 0.5 + deep, 1 + br + deep, 1 + br * 0.7 + deep);

  const mood = o.mood ? moodTone(o.mood) : "steady";
  const talking = o.talking ?? 0;

  // Posture: slump when tired or hurt; upright when attentive; leans in as they open up
  let pitch = (1 - energy) * 0.12 + Math.max(0, stress - 0.65) * 0.14;
  if (o.attentive) pitch = -0.05 + (1 - trust) * 0.06 - open * 0.12;
  // Body language by mood: hurt people fold in, tense ones sit back stiffly, warm ones lean in.
  if (mood === "down") pitch += 0.1;
  if (mood === "tense") pitch -= 0.06;
  if (mood === "up") pitch -= 0.05;
  if (o.listening) pitch -= 0.04;
  if (r?.tone === "down") pitch += env * 0.18;
  if (r?.tone === "up") pitch -= env * 0.1;
  p.torso.rotation.x = damp(p.torso.rotation.x, pitch, 4, dt);
  // A slow weight shift so nobody sits like a statue.
  p.torso.rotation.z = damp(
    p.torso.rotation.z,
    Math.sin(t * 0.33 + phase * 2) * 0.022 * motion + (mood === "down" ? 0.03 : 0),
    3,
    dt,
  );

  // Head: idle scan, stress tremor, fatigue droop, then the reaction on top
  let yaw = Math.sin(t * (0.4 + energy * 0.5) + phase * 1.7) * (0.05 + energy * 0.06) * motion;
  let hp = Math.cos(t * 0.6 + phase) * 0.03 * motion;
  let roll = 0;
  if (stress > 0.6) {
    const j = (stress - 0.6) / 0.4;
    yaw += Math.sin(t * 11.5 + phase) * 0.015 * j * motion;
    roll = Math.cos(t * 9.2 + phase) * 0.01 * j * motion;
  }
  if (energy < 0.4) {
    const period = 11 + phase;
    const tt = (t + phase) % period;
    if (tt > period - 2.5)
      hp += Math.sin(((tt - (period - 2.5)) / 2.5) * Math.PI) * 0.16 * (1 - energy / 0.4);
  }
  if (o.attentive) {
    // Eye contact grows with trust; low trust keeps glancing away.
    yaw = yaw * 0.4 + (1 - trust) * 0.25 * Math.sin(t * 0.5 + phase);
    hp = hp * 0.5 - 0.04;
  } else {
    yaw += (0.5 - trust) * 0.35;
  }
  if (o.thinking) {
    yaw += 0.25;
    hp -= 0.08;
    roll += 0.06;
  }
  if (r?.tone === "up") hp += Math.sin(age * 9) * 0.14 * env; // nods
  if (r?.tone === "down") {
    yaw += Math.sin(age * 10) * 0.2 * env; // shakes head
    hp += 0.18 * env; // then looks down
  }
  if (r?.tone === "tense") roll += Math.sin(age * 18) * 0.04 * env;
  if (mood === "down" && o.attentive) {
    hp += 0.1; // eyes drop to the table
    yaw += Math.sin(t * 0.3 + phase) * 0.12 * motion; // and drift away
  }
  if (mood === "tense") roll -= 0.03;
  if (o.listening) {
    roll += 0.09; // the listening tilt
    hp += Math.max(0, Math.sin(t * 1.7)) * 0.04 * motion; // small "go on" nods
  }
  if (talking > 0) {
    hp += Math.sin(t * 6.5) * 0.025 * talking * motion;
    yaw += Math.sin(t * 2.1 + phase) * 0.05 * talking * motion;
  }
  p.head.rotation.y = damp(p.head.rotation.y, yaw, 6, dt);
  p.head.rotation.x = damp(p.head.rotation.x, hp, 6, dt);
  p.head.rotation.z = damp(p.head.rotation.z, roll, 6, dt);

  // Hands: typing in bursts at work; resting on the table in a talk; a lift on good news
  const inBurst = Math.sin(t * ((2 * Math.PI) / (5 + phase)) + phase) > -0.3 + (1 - energy) * 0.6;
  const typing = o.working && inBurst && r?.tone !== "down" && !o.attentive;
  const speed = 10 + energy * 12 + stress * 10;
  p.leftHand.position.y = -0.2 + (typing ? Math.abs(Math.sin(t * speed)) * 0.018 * motion : 0);
  p.rightHand.position.y =
    -0.2 + (typing ? Math.abs(Math.cos(t * speed + 1.2)) * 0.018 * motion : 0);
  // Thinking: the right hand comes up toward the chin.
  const think = o.thinking ? -0.9 : 0;
  const lift = r?.tone === "up" ? env * -0.35 : 0;
  // Guarded people keep their arms in close; open people rest them wider.
  let spread = o.attentive ? (open - 0.5) * 0.12 : 0;
  if (mood === "down" || mood === "tense") spread -= 0.08;
  if (mood === "up") spread += 0.06;
  // Speaking: the hands help make the point.
  const gest = talking * motion;
  const gl = Math.max(0, Math.sin(t * 2.6 + 0.8)) * -0.4 * gest;
  const gr = Math.max(0, Math.sin(t * 2.2)) * -0.5 * gest;
  // Tense: a restless finger-tap on the table.
  const tap = mood === "tense" && !o.thinking ? Math.abs(Math.sin(t * 7)) * -0.05 * motion : 0;
  p.leftArm.rotation.x = damp(p.leftArm.rotation.x, lift + gl, 6, dt);
  p.rightArm.rotation.x = damp(p.rightArm.rotation.x, lift + think + gr + tap, 5, dt);
  // Shoulders rise and fall with the breath; hunched when hurt.
  const hunch = mood === "down" ? 0.02 : 0;
  p.leftArm.position.y = p.rightArm.position.y = 0.34 + br * 0.6 + hunch;
  p.leftArm.rotation.z = damp(p.leftArm.rotation.z, -spread, 4, dt);
  p.rightArm.rotation.z = damp(p.rightArm.rotation.z, spread, 4, dt);

  // ── Face: the mood reads at a glance — brows, mouth, eyelids, blinking
  // Smile (+) to frown (−): mood first, then trust and the moment's reaction.
  const curveBy = { up: 0.75, down: -0.7, tense: -0.2, calm: 0.4, steady: 0.15 };
  let curve = curveBy[mood] + (trust - 0.5) * 0.4 + open * 0.3 - Math.max(0, stress - 0.6) * 0.6;
  if (r?.tone === "up") curve += env * 0.8;
  if (r?.tone === "down") curve -= env * 0.9;
  curve = Math.max(-1, Math.min(1, curve));
  // The mouth flips from smile to frown through a flat line; it never vanishes.
  const shown = Math.sign(curve || 1) * Math.max(0.12, Math.abs(curve) * 0.75);
  p.mouth.scale.y = damp(p.mouth.scale.y, shown, 5, dt);
  p.mouth.scale.x = damp(
    p.mouth.scale.x,
    mood === "tense" ? 0.75 : 1 + Math.max(0, curve) * 0.15,
    5,
    dt,
  );
  // Talking: the mouth opens and closes in a speech-like rhythm.
  const jaw = talking * (0.45 + 0.55 * Math.abs(Math.sin(t * 13) * Math.sin(t * 4.7 + 1)));
  p.mouthOpen.scale.y = damp(p.mouthOpen.scale.y, 0.05 + jaw * 0.75, 18, dt);
  p.mouthOpen.visible = p.mouthOpen.scale.y > 0.08;

  // Brows: worried (inner ends up) when hurt, knitted when tense, raised as they open up.
  const tiltBy = { up: 0, down: 0.32, tense: -0.3, calm: 0, steady: 0 };
  const liftBy = { up: 0.006, down: 0.002, tense: -0.004, calm: 0.003, steady: 0 };
  let tilt = tiltBy[mood];
  let browY = liftBy[mood] + open * 0.004 + (o.listening ? 0.003 : 0);
  if (r?.tone === "down") tilt += env * 0.3;
  if (r?.tone === "tense") tilt -= env * 0.3;
  if (r?.tone === "up") browY += env * 0.008;
  p.brows.forEach((b, i) => {
    const side = i === 0 ? -1 : 1;
    b.rotation.z = damp(b.rotation.z, -side * tilt, 6, dt);
    b.position.y = damp(b.position.y, 0.196 + browY, 6, dt);
  });

  // Eyes: heavy-lidded when hurt, narrowed when tense, blinking more under stress,
  // and glancing toward the pointer once there's some trust.
  const period = 4.2 - stress * 2 + (phase % 1) * 1.5;
  const bt = (t + phase * 3.1) % period;
  const blink = bt < 0.16 ? Math.sin((bt / 0.16) * Math.PI) : 0;
  const lid = mood === "down" ? 0.55 : mood === "tense" ? 0.75 : 1;
  const wide = r?.tone === "up" ? env * 0.25 : 0;
  const gx = (o.gaze?.x ?? 0) * 0.004 * trust;
  const gy = -(o.gaze?.y ?? 0) * 0.003 * trust;
  p.eyes.forEach((e, i) => {
    const side = i === 0 ? -1 : 1;
    e.scale.y = damp(e.scale.y, Math.max(0.08, (lid + wide) * (1 - blink * 0.95)), 30, dt);
    e.position.x = damp(e.position.x, side * 0.038 + gx, 8, dt);
    e.position.y = damp(e.position.y, 0.172 + gy, 8, dt);
  });

  return { env, typing, stress };
}
