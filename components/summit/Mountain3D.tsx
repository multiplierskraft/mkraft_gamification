import { useEffect, useRef, useState, type JSX } from "react";
import * as THREE from "three";
/** Default camp names for the mountain (the world's stage labels normally replace them). */
const CAMPS = ["Base Camp", "Camp I", "Camp II", "Camp III", "High Camp", "Summit"];
import { cn } from "@/lib/utils";

export type Mountain3DProps = {
  camp: number;
  legProgress?: number;
  weather?: number;
  className?: string;
  cinematic?: boolean;
  showLabels?: boolean;
  /** Milestone names bottom → top; defaults to the AAROHAN stage names. */
  labels?: string[];
};

/* ------------------------------------------------------------------ */
/* Palette & constants                                                 */
/* ------------------------------------------------------------------ */

const IVORY = new THREE.Color("#e9e4d8");
const GOLD = new THREE.Color("var(--gold)");
const GREY = new THREE.Color("#5b606b");
const DANGER = new THREE.Color("#e0694a");
const FOG = new THREE.Color("#1a1c22");

const TERRAIN_SIZE = 22;
const TERRAIN_SEGMENTS = 200;
const COMPASS_RADIUS = 9.2;
const CAMP_COUNT = 6;
const CTRL_PER_LEG = 8;
const ROUTE_SAMPLES = 800;
const TUBE_RADIAL = 6;
const PIN_HEIGHT = 0.9;
const SNOW_MAX = 1600;
const COMPASS_LABELS: { text: string; pos: [number, number, number] }[] = [
  { text: "N", pos: [0, 0, -10] },
  { text: "E", pos: [10, 0, 0] },
  { text: "S", pos: [0, 0, 10] },
  { text: "W", pos: [-10, 0, 0] },
];

/* ------------------------------------------------------------------ */
/* Procedural terrain                                                  */
/* ------------------------------------------------------------------ */

function hash2(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    sum += amp * valueNoise(x * freq + 17.3, y * freq - 9.1);
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

function smoothstep(e0: number, e1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function terrainHeight(x: number, z: number) {
  const r = Math.hypot(x, z);
  const peak = 6.2 * Math.exp(-(r * r) / (2 * 2.9 * 2.9));
  const shoulder = 1.6 * Math.exp(-(r * r) / (2 * 5 * 5));
  const n = fbm(x * 0.32, z * 0.32);
  const ridge = 1 - Math.abs(valueNoise(x * 0.45 + 3.1, z * 0.45 - 1.7) * 2 - 1);
  const falloff = smoothstep(9.4, 5.6, r);
  return (peak * (0.85 + 0.3 * n) + shoulder * (0.4 + n) + ridge * 0.45 * falloff) * falloff;
}

/* ------------------------------------------------------------------ */
/* Shaders                                                             */
/* ------------------------------------------------------------------ */

const terrainVertex = /* glsl */ `
  #include <fog_pars_vertex>
  varying float vHeight;
  varying vec3 vWorld;
  varying vec3 vNormalV;
  varying vec3 vViewV;
  void main() {
    vHeight = position.y;
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalV = normalize(normalMatrix * normal);
    vViewV = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const terrainFragment = /* glsl */ `
  #include <fog_pars_fragment>
  uniform vec3 uLine;
  uniform vec3 uFill;
  uniform vec3 uGold;
  uniform vec3 uDanger;
  uniform vec3 uClimber;
  uniform float uFreq;
  uniform float uMaxHeight;
  uniform float uWeather;
  uniform float uTime;
  varying float vHeight;
  varying vec3 vWorld;
  varying vec3 vNormalV;
  varying vec3 vViewV;
  void main() {
    float h = vHeight * uFreq;
    float w = max(fwidth(h), 1e-4);
    float f = fract(h);
    float d = min(f, 1.0 - f) / w;
    float band = floor(h + 0.5);
    bool major = mod(band, 5.0) < 0.5;
    float line = 1.0 - smoothstep(0.0, major ? 1.4 : 1.0, d);

    float hn = clamp(vHeight / uMaxHeight, 0.0, 1.0);
    float lowFade = smoothstep(0.03, 0.25, vHeight);
    float intensity = (major ? 0.62 : 0.2) * mix(0.55, 1.0, hn) * lowFade;

    vec3 lineColor = mix(uLine, uDanger, 0.18 * uWeather);
    float cd = distance(vWorld.xz, uClimber.xz);
    float glow = exp(-cd * cd * 1.6) * (0.75 + 0.25 * sin(uTime * 2.2));
    lineColor = mix(lineColor, uGold, clamp(glow, 0.0, 1.0));
    intensity += line * glow * 0.35;

    vec3 n = normalize(vNormalV);
    vec3 v = normalize(vViewV);
    float fres = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0) * lowFade;

    vec3 col = uFill + lineColor * line * intensity + uLine * fres * 0.06 * (0.4 + hn);
    float r = length(vWorld.xz);
    float alpha = (0.94 * smoothstep(10.6, 8.2, r)) ;
    alpha = max(alpha, line * intensity * smoothstep(11.0, 9.0, r));
    gl_FragColor = vec4(col, alpha);
    #include <fog_fragment>
  }
`;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function makeGlowTexture(inner: string, outer: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, outer);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function damp(current: number, target: number, lambda: number, dt: number) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function dampAngle(current: number, target: number, lambda: number, dt: number) {
  let delta = (target - current) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return current + delta * (1 - Math.exp(-lambda * dt));
}

type CampNode = {
  base: THREE.Vector3;
  top: THREE.Vector3;
  pinMat: THREE.LineBasicMaterial;
  headMat: THREE.MeshBasicMaterial;
  head: THREE.Mesh;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
};

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export function Mountain3D({
  camp,
  legProgress = 0,
  weather = 0,
  className,
  cinematic = false,
  showLabels = true,
  labels = CAMPS,
}: Mountain3DProps): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const campLabelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const compassLabelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const propsRef = useRef({ camp, legProgress, weather, cinematic });
  const [unavailable, setUnavailable] = useState(false);

  propsRef.current = { camp, legProgress, weather, cinematic };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      setUnavailable(true);
      return;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    const canvas = renderer.domElement;
    canvas.style.position = "absolute";
    canvas.style.inset = "0";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    container.prepend(canvas);

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2(FOG.getHex(), 0.012);
    scene.fog = fog;
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
    const textures: THREE.Texture[] = [];

    /* Terrain */
    const terrainGeo = new THREE.PlaneGeometry(
      TERRAIN_SIZE,
      TERRAIN_SIZE,
      TERRAIN_SEGMENTS,
      TERRAIN_SEGMENTS,
    );
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    let maxHeight = 0;
    for (let i = 0; i < pos.count; i++) {
      const h = terrainHeight(pos.getX(i), pos.getZ(i));
      pos.setY(i, h);
      maxHeight = Math.max(maxHeight, h);
    }
    terrainGeo.computeVertexNormals();
    const terrainMat = new THREE.ShaderMaterial({
      vertexShader: terrainVertex,
      fragmentShader: terrainFragment,
      transparent: true,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uLine: { value: IVORY.clone() },
          uFill: { value: new THREE.Color("#111216") },
          uGold: { value: GOLD.clone() },
          uDanger: { value: DANGER.clone() },
          uClimber: { value: new THREE.Vector3() },
          uFreq: { value: 6.0 },
          uMaxHeight: { value: maxHeight },
          uWeather: { value: 0 },
          uTime: { value: 0 },
        },
      ]),
    });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.renderOrder = 0;
    scene.add(terrain);

    /* Compass ring */
    const ringPts: THREE.Vector3[] = [];
    for (let i = 0; i < 160; i++) {
      const a = (i / 160) * Math.PI * 2;
      ringPts.push(
        new THREE.Vector3(Math.cos(a) * COMPASS_RADIUS, 0.01, Math.sin(a) * COMPASS_RADIUS),
      );
    }
    const compassMat = new THREE.LineBasicMaterial({
      color: IVORY,
      transparent: true,
      opacity: 0.28,
    });
    scene.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ringPts), compassMat));
    const innerRing = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(ringPts.map((p) => p.clone().multiplyScalar(0.955))),
      new THREE.LineBasicMaterial({ color: IVORY, transparent: true, opacity: 0.1 }),
    );
    scene.add(innerRing);
    const tickPts: THREE.Vector3[] = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const len = i % 18 === 0 ? 0.55 : i % 9 === 0 ? 0.35 : 0.16;
      const c = Math.cos(a);
      const s = Math.sin(a);
      tickPts.push(new THREE.Vector3(c * COMPASS_RADIUS, 0.01, s * COMPASS_RADIUS));
      tickPts.push(new THREE.Vector3(c * (COMPASS_RADIUS + len), 0.01, s * (COMPASS_RADIUS + len)));
    }
    scene.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(tickPts),
        new THREE.LineBasicMaterial({ color: IVORY, transparent: true, opacity: 0.35 }),
      ),
    );

    /* Route */
    const ctrl: THREE.Vector3[] = [];
    const ctrlCount = (CAMP_COUNT - 1) * CTRL_PER_LEG;
    for (let k = 0; k <= ctrlCount; k++) {
      const s = k / ctrlCount;
      const angle = 2.4 + s * Math.PI * 2 * 1.35;
      const radius = 7 * Math.pow(1 - s, 0.9);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      ctrl.push(new THREE.Vector3(x, terrainHeight(x, z) + 0.06, z));
    }
    const curve = new THREE.CatmullRomCurve3(ctrl, false, "centripetal");
    const samples: THREE.Vector3[] = [];
    const cumLen: number[] = [];
    for (let j = 0; j <= ROUTE_SAMPLES; j++) {
      const p = curve.getPoint(j / ROUTE_SAMPLES);
      p.y = Math.max(p.y, terrainHeight(p.x, p.z) + 0.06);
      samples.push(p);
      cumLen.push(j === 0 ? 0 : cumLen[j - 1] + p.distanceTo(samples[j - 1]));
    }
    const totalLen = cumLen[ROUTE_SAMPLES];
    const sampleAt = (u: number, out: THREE.Vector3) => {
      const f = THREE.MathUtils.clamp(u, 0, 1) * ROUTE_SAMPLES;
      const i = Math.min(Math.floor(f), ROUTE_SAMPLES - 1);
      return out.copy(samples[i]).lerp(samples[i + 1], f - i);
    };

    const tubePath = new THREE.CatmullRomCurve3(samples);
    tubePath.arcLengthDivisions = 4000;
    const tubeGeo = new THREE.TubeGeometry(tubePath, ROUTE_SAMPLES, 0.028, TUBE_RADIAL, false);
    const tubeMat = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.95 });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.renderOrder = 2;
    scene.add(tube);

    const dashGeo = new THREE.BufferGeometry().setFromPoints(samples);
    const dashMat = new THREE.LineDashedMaterial({
      color: GREY,
      dashSize: 0.14,
      gapSize: 0.1,
      transparent: true,
      opacity: 0.9,
    });
    const dashLine = new THREE.Line(dashGeo, dashMat);
    dashLine.computeLineDistances();
    dashLine.renderOrder = 2;
    scene.add(dashLine);

    /* Camps */
    const headGeo = new THREE.OctahedronGeometry(0.13, 0);
    const haloRingGeo = new THREE.RingGeometry(0.28, 0.34, 48);
    haloRingGeo.rotateX(-Math.PI / 2);
    const camps: CampNode[] = [];
    for (let i = 0; i < CAMP_COUNT; i++) {
      const base = sampleAt(i / (CAMP_COUNT - 1), new THREE.Vector3());
      const top = base.clone().add(new THREE.Vector3(0, PIN_HEIGHT, 0));
      const pinMat = new THREE.LineBasicMaterial({ color: GREY, transparent: true, opacity: 0.7 });
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([base, top]), pinMat));
      const headMat = new THREE.MeshBasicMaterial({ color: GREY, transparent: true });
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.copy(top);
      head.scale.set(1, 1.5, 1);
      scene.add(head);
      const ringMat = new THREE.MeshBasicMaterial({
        color: GOLD,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(haloRingGeo, ringMat);
      ring.position.copy(base).add(new THREE.Vector3(0, 0.02, 0));
      scene.add(ring);
      camps.push({ base, top, pinMat, headMat, head, ring, ringMat });
    }
    // Summit flag
    const flagShape = new THREE.Shape();
    flagShape.moveTo(0, 0);
    flagShape.lineTo(0.42, -0.11);
    flagShape.lineTo(0, -0.24);
    flagShape.closePath();
    const flagGeo = new THREE.ShapeGeometry(flagShape);
    const flagMat = new THREE.MeshBasicMaterial({
      color: GREY,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const flag = new THREE.Mesh(flagGeo, flagMat);
    const summit = camps[CAMP_COUNT - 1];
    summit.head.visible = false;
    flag.position.copy(summit.top);
    scene.add(flag);

    /* Climber */
    const haloTex = makeGlowTexture("rgba(255,244,210,1)", "rgba(212,175,55,0.35)");
    textures.push(haloTex);
    const climber = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 20, 20),
      new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff3cf") }),
    );
    climber.renderOrder = 3;
    scene.add(climber);
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: GOLD.clone(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.setScalar(0.9);
    halo.renderOrder = 4;
    scene.add(halo);

    /* Snow */
    const snowTex = makeGlowTexture("rgba(255,255,255,1)", "rgba(255,255,255,0.4)");
    textures.push(snowTex);
    const snowPos = new Float32Array(SNOW_MAX * 3);
    const snowSeed = new Float32Array(SNOW_MAX);
    for (let i = 0; i < SNOW_MAX; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 22;
      snowPos[i * 3 + 1] = Math.random() * 12;
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * 22;
      snowSeed[i] = 0.6 + Math.random() * 0.8;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
    const snowMat = new THREE.PointsMaterial({
      color: IVORY,
      map: snowTex,
      size: 0.07,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const snow = new THREE.Points(snowGeo, snowMat);
    snow.frustumCulled = false;
    scene.add(snow);

    /* State */
    const size = { w: 1, h: 1 };
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const cam = { theta: 0.9, radius: 24, elev: 0.5, target: new THREE.Vector3(0, 2.4, 0) };
    const init = propsRef.current;
    let displayU = THREE.MathUtils.clamp((init.camp + init.legProgress) / (CAMP_COUNT - 1), 0, 1);
    let displayWeather = init.weather;
    let lastCamp = -1;
    const climberPos = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();
    const labelPos = new THREE.Vector3();
    const labelLift = new THREE.Vector3(0, 0.22, 0);

    const applyCampStatus = (current: number) => {
      camps.forEach((c, i) => {
        const reached = i <= current;
        const color = reached ? GOLD : GREY;
        c.headMat.color.copy(color);
        c.pinMat.color.copy(color);
        c.pinMat.opacity = reached ? 0.85 : 0.5;
        c.headMat.opacity = reached ? 1 : 0.7;
        if (i !== current) {
          c.head.scale.set(1, 1.5, 1);
          c.ringMat.opacity = 0;
        }
      });
      flagMat.color.copy(current >= CAMP_COUNT - 1 ? GOLD : GREY);
    };

    const resize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      size.w = w;
      size.h = h;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();

    const projectLabel = (el: HTMLDivElement | null | undefined, world: THREE.Vector3) => {
      if (!el) return;
      tmp.copy(world).project(camera);
      if (tmp.z > 1 || tmp.z < -1) {
        el.style.opacity = "0";
        return;
      }
      const x = (tmp.x * 0.5 + 0.5) * size.w;
      const y = (-tmp.y * 0.5 + 0.5) * size.h;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = "1";
    };

    /* Loop */
    const clock = new THREE.Clock();
    let elapsed = 0;
    let rafId = 0;
    let running = false;
    let onScreen = true;

    const frame = () => {
      rafId = requestAnimationFrame(frame);
      const dt = Math.min(clock.getDelta(), 0.05);
      elapsed += dt;
      const p = propsRef.current;
      const current = THREE.MathUtils.clamp(Math.round(p.camp), 0, CAMP_COUNT - 1);
      const targetU = THREE.MathUtils.clamp(
        (current + THREE.MathUtils.clamp(p.legProgress, 0, 1)) / (CAMP_COUNT - 1),
        0,
        1,
      );
      displayU = damp(displayU, targetU, 2.5, dt);
      displayWeather = damp(displayWeather, THREE.MathUtils.clamp(p.weather, 0, 1), 1.5, dt);
      const w = displayWeather;

      if (current !== lastCamp) {
        applyCampStatus(current);
        lastCamp = current;
      }

      // Route progress
      sampleAt(displayU, climberPos);
      const sIdx = Math.round(displayU * ROUTE_SAMPLES);
      const arcFrac = cumLen[sIdx] / totalLen;
      tubeGeo.setDrawRange(0, Math.floor(arcFrac * ROUTE_SAMPLES) * TUBE_RADIAL * 6);
      dashGeo.setDrawRange(sIdx, ROUTE_SAMPLES + 1 - sIdx);

      // Climber
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.4);
      climber.position.copy(climberPos).add(tmp.set(0, 0.08, 0));
      halo.position.copy(climber.position);
      halo.scale.setScalar(0.75 + pulse * 0.3);
      haloMat.color.copy(GOLD).lerp(DANGER, 0.35 * w);
      tubeMat.color.copy(GOLD).lerp(DANGER, 0.12 * w);

      // Current camp pulse
      const cc = camps[current];
      const s = 1 + pulse * 0.35;
      cc.head.scale.set(s, 1.5 * s, s);
      cc.head.rotation.y += dt * 0.8;
      const ringPhase = (elapsed * 0.6) % 1;
      cc.ring.scale.setScalar(1 + ringPhase * 2.2);
      cc.ringMat.opacity = (1 - ringPhase) * 0.6;
      flag.rotation.y = Math.sin(elapsed * 1.3) * 0.25;

      // Terrain uniforms
      terrainMat.uniforms.uTime.value = elapsed;
      terrainMat.uniforms.uWeather.value = w;
      (terrainMat.uniforms.uClimber.value as THREE.Vector3).copy(climberPos);

      // Weather: fog + snow
      fog.density = 0.012 + w * 0.045;
      const active = Math.floor(SNOW_MAX * (0.12 + 0.88 * w));
      snowGeo.setDrawRange(0, active);
      snowMat.opacity = 0.18 + 0.5 * w;
      snowMat.size = 0.06 + 0.04 * w;
      const fall = (0.35 + w * 2.6) * (reducedMotion ? 0.3 : 1);
      const wind = (0.1 + w * 1.8) * (reducedMotion ? 0.3 : 1);
      for (let i = 0; i < active; i++) {
        const k = i * 3;
        const sd = snowSeed[i];
        snowPos[k] += (wind * sd + Math.sin(elapsed * 0.7 + i) * 0.15) * dt;
        snowPos[k + 1] -= fall * sd * dt;
        if (snowPos[k + 1] < 0) {
          snowPos[k + 1] = 12;
          snowPos[k] = (Math.random() - 0.5) * 22;
          snowPos[k + 2] = (Math.random() - 0.5) * 22;
        }
        if (snowPos[k] > 11) snowPos[k] -= 22;
      }
      (snowGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

      // Camera
      pointer.x = damp(pointer.x, pointer.tx, 3, dt);
      pointer.y = damp(pointer.y, pointer.ty, 3, dt);
      if (p.cinematic) {
        const c = camps[current].base;
        const campAngle = Math.atan2(c.z, c.x);
        const sway = reducedMotion ? 0 : Math.sin(elapsed * 0.15) * 0.18;
        cam.theta = dampAngle(cam.theta, campAngle + 0.55 + sway, 0.6, dt);
        cam.radius = damp(cam.radius, 11, 0.6, dt);
        cam.elev = damp(cam.elev, 0.42, 0.6, dt);
        desiredTarget.copy(c).add(tmp.set(0, 0.35, 0));
      } else {
        if (!reducedMotion) cam.theta += dt * 0.035;
        cam.radius = damp(cam.radius, 24, 0.8, dt);
        cam.elev = damp(cam.elev, 0.5, 0.8, dt);
        desiredTarget.set(0, 2.4, 0);
      }
      cam.target.x = damp(cam.target.x, desiredTarget.x, 0.8, dt);
      cam.target.y = damp(cam.target.y, desiredTarget.y, 0.8, dt);
      cam.target.z = damp(cam.target.z, desiredTarget.z, 0.8, dt);
      const th = cam.theta + pointer.x * 0.12;
      const el = THREE.MathUtils.clamp(cam.elev - pointer.y * 0.06, 0.15, 1.2);
      camera.position.set(
        cam.target.x + cam.radius * Math.cos(el) * Math.cos(th),
        cam.target.y + cam.radius * Math.sin(el),
        cam.target.z + cam.radius * Math.cos(el) * Math.sin(th),
      );
      camera.lookAt(cam.target);

      renderer.render(scene, camera);

      // Labels
      for (let i = 0; i < CAMP_COUNT; i++) {
        projectLabel(campLabelRefs.current[i], labelPos.copy(camps[i].top).add(labelLift));
      }
      for (let i = 0; i < COMPASS_LABELS.length; i++) {
        const [x, y, z] = COMPASS_LABELS[i].pos;
        projectLabel(compassLabelRefs.current[i], labelPos.set(x, y, z));
      }
    };

    const start = () => {
      if (running || !onScreen || document.hidden) return;
      running = true;
      clock.getDelta();
      rafId = requestAnimationFrame(frame);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(rafId);
    };

    const ro = new ResizeObserver(() => {
      resize();
      if (!running) renderer.render(scene, camera);
    });
    ro.observe(container);

    const io = new IntersectionObserver(
      (entries) => {
        onScreen = entries.some((e) => e.isIntersecting);
        if (onScreen) start();
        else stop();
      },
      { threshold: 0 },
    );
    io.observe(container);

    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointer.tx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.ty = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    };
    const onPointerLeave = () => {
      pointer.tx = 0;
      pointer.ty = 0;
    };
    container.addEventListener("pointermove", onPointerMove);
    container.addEventListener("pointerleave", onPointerLeave);

    start();

    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      container.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerleave", onPointerLeave);
      scene.traverse((obj) => {
        const o = obj as THREE.Mesh;
        if (o.geometry) o.geometry.dispose();
        const mat = o.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat?.dispose();
      });
      textures.forEach((t) => t.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, []);

  const campIndex = Math.max(0, Math.min(CAMP_COUNT - 1, Math.round(camp)));

  return (
    <div ref={containerRef} className={cn("relative overflow-hidden", className)}>
      {unavailable ? (
        <div className="flex h-full w-full items-center justify-center font-mono text-[10px] uppercase tracking-widest text-[#e9e4d8]/50">
          3D view unavailable
        </div>
      ) : null}
      {!unavailable && showLabels ? (
        <div className="pointer-events-none absolute inset-0 z-10 select-none" aria-hidden="true">
          {labels.slice(0, CAMP_COUNT).map((name, i) => {
            const status = i === campIndex ? "current" : i < campIndex ? "reached" : "future";
            return (
              <div
                key={name}
                ref={(el) => {
                  campLabelRefs.current[i] = el;
                }}
                className={cn(
                  "absolute left-0 top-0 whitespace-nowrap font-mono text-[10px] uppercase tracking-widest opacity-0 transition-colors duration-500 will-change-transform",
                  status === "current" && "text-[#f0874a] drop-",
                  status === "reached" && "text-[#e9e4d8]/60",
                  status === "future" && "text-[#5b606b]/40",
                )}
              >
                {name}
              </div>
            );
          })}
          {COMPASS_LABELS.map((c, i) => (
            <div
              key={c.text}
              ref={(el) => {
                compassLabelRefs.current[i] = el;
              }}
              className="absolute left-0 top-0 font-mono text-[10px] uppercase tracking-widest text-[#e9e4d8]/40 opacity-0 will-change-transform"
            >
              {c.text}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
