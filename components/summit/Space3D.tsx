import { useEffect, useRef, useState, type JSX } from "react";
import * as THREE from "three";
import { cn } from "@/lib/utils";

export type Space3DProps = {
  level: number;
  progress?: number;
  pressure?: number;
  labels?: string[];
  className?: string;
  cinematic?: boolean;
  showLabels?: boolean;
};

/* ------------------------------------------------------------------ */
/* Palette & constants                                                 */
/* ------------------------------------------------------------------ */

const IVORY = new THREE.Color("#e9e4d8");
const GOLD = new THREE.Color("var(--gold)");
const GREY = new THREE.Color("#5b606b");
const DANGER = new THREE.Color("#e0694a");
const SUN_WARM = new THREE.Color("#f3e3c0");
const COOL = new THREE.Color("#aeb6c6");
const HULL = new THREE.Color("#0f1115");

const DEFAULT_LABELS = [
  "Kepler Relay",
  "Stabilised",
  "Signal Source",
  "Solar Shadow",
  "Deep Target",
  "Return Corridor",
];

const NODES = 6;
const LEGS = NODES - 1;
const SIGNAL_NODE = 2;
const ROUTE_SAMPLES = 600; // multiple of LEGS so node i sits exactly on a sample
const TUBE_RADIAL = 6;
const NODE_POSITIONS: [number, number, number][] = [
  [-7.6, -1.6, 1.6],
  [-4.7, 0.5, -0.4],
  [-1.4, 1.9, -2.3],
  [2.0, 1.2, -1.4],
  [4.9, -0.2, 0.4],
  [6.2, -2.3, 3.0],
];
const FAR_STARS = 2600;
const NEAR_STARS = 700;
const STORM_MAX = 900;
const STORM_X = 24;
const SUN_POS = new THREE.Vector3(-46, 14, -62);
const PLANET_POS = new THREE.Vector3(10.5, -9.5, -19);
const PLANET_R = 9;
const STORM_DIR = new THREE.Vector3(1, -0.18, 0.28).normalize();

/* ------------------------------------------------------------------ */
/* Shaders                                                             */
/* ------------------------------------------------------------------ */

const starVertex = /* glsl */ `
  attribute float aSize;
  attribute float aBright;
  attribute float aTint;
  uniform float uPixelRatio;
  uniform float uTime;
  varying float vBright;
  varying float vTint;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.82 + 0.18 * sin(uTime * (0.35 + aTint * 1.1) + aBright * 41.0);
    vBright = aBright * tw;
    vTint = aTint;
    gl_PointSize = aSize * uPixelRatio;
  }
`;

const starFragment = /* glsl */ `
  uniform vec3 uWarm;
  uniform vec3 uCool;
  uniform float uOpacity;
  varying float vBright;
  varying float vTint;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    a *= a;
    gl_FragColor = vec4(mix(uCool, uWarm, vTint), a * vBright * uOpacity);
  }
`;

const planetVertex = /* glsl */ `
  varying vec3 vObj;
  varying vec3 vNormalV;
  varying vec3 vViewV;
  varying vec3 vNormalW;
  void main() {
    vObj = normalize(position);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalV = normalize(normalMatrix * normal);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewV = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const planetFragment = /* glsl */ `
  uniform vec3 uFill;
  uniform vec3 uLine;
  uniform vec3 uDanger;
  uniform vec3 uSunDir;
  uniform float uFreq;
  uniform float uPressure;
  uniform float uTime;
  varying vec3 vObj;
  varying vec3 vNormalV;
  varying vec3 vViewV;
  varying vec3 vNormalW;
  void main() {
    float lat = asin(clamp(vObj.y, -1.0, 1.0));
    float lon = atan(vObj.z, vObj.x);
    float h = lat * uFreq + 0.35 * sin(lon * 2.0 + lat * 6.0 + uTime * 0.03)
      + 0.12 * sin(lon * 5.0 - lat * 11.0);
    float w = max(fwidth(h), 1e-4);
    float f = fract(h);
    float d = min(f, 1.0 - f) / w;
    float band = floor(h + 0.5);
    bool major = mod(band, 6.0) < 0.5;
    float line = 1.0 - smoothstep(0.0, major ? 1.3 : 0.9, d);

    float lit = smoothstep(-0.25, 0.65, dot(normalize(vNormalW), uSunDir));
    float polar = 1.0 - smoothstep(0.82, 0.98, abs(vObj.y));
    float intensity = (major ? 0.5 : 0.16) * (0.18 + 0.82 * lit) * polar;

    vec3 n = normalize(vNormalV);
    vec3 v = normalize(vViewV);
    float fres = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0);
    vec3 rim = mix(uLine, uDanger, uPressure * 0.35);

    vec3 col = uFill * (0.7 + 0.5 * lit) + uLine * line * intensity + rim * fres * (0.08 + 0.3 * lit);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const atmoVertex = /* glsl */ `
  varying vec3 vNormalV;
  varying vec3 vViewV;
  varying vec3 vNormalW;
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalV = normalize(normalMatrix * normal);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewV = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const atmoFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uSunDir;
  uniform float uStrength;
  varying vec3 vNormalV;
  varying vec3 vViewV;
  varying vec3 vNormalW;
  void main() {
    float d = abs(dot(normalize(vNormalV), normalize(vViewV)));
    float glow = smoothstep(0.0, 0.36, d) * (1.0 - smoothstep(0.36, 0.8, d));
    float lit = 0.25 + 0.75 * smoothstep(-0.4, 0.6, dot(normalize(vNormalW), uSunDir));
    gl_FragColor = vec4(uColor * glow * lit * uStrength, 1.0);
  }
`;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function hash1(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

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

function makeDiscTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.2, "rgba(255,252,244,1)");
    g.addColorStop(0.26, "rgba(255,240,215,0.45)");
    g.addColorStop(0.5, "rgba(255,230,200,0.08)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeNebulaTexture(seed: number) {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 22; i++) {
      const a = hash1(seed + i * 3.1) * Math.PI * 2;
      const r = Math.pow(hash1(seed + i * 7.7), 1.4) * size * 0.28;
      const x = size / 2 + Math.cos(a) * r * 1.3;
      const y = size / 2 + Math.sin(a) * r * 0.7;
      const rad = size * (0.1 + hash1(seed + i * 11.3) * 0.22);
      const alpha = 0.05 + hash1(seed + i * 5.9) * 0.08;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    }
    // Soft vignette so the sprite never shows a square edge.
    ctx.globalCompositeOperation = "destination-in";
    const m = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    m.addColorStop(0, "rgba(0,0,0,1)");
    m.addColorStop(0.6, "rgba(0,0,0,0.6)");
    m.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = m;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStarLayer(
  count: number,
  rMin: number,
  rMax: number,
  sizeMin: number,
  sizeMax: number,
  seed: number,
) {
  const pos = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const bright = new Float32Array(count);
  const tint = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = hash1(seed + i * 1.13);
    const v = hash1(seed + i * 2.71);
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = rMin + hash1(seed + i * 3.37) * (rMax - rMin);
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi);
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    const b = Math.pow(hash1(seed + i * 4.19), 3);
    sizes[i] = sizeMin + (sizeMax - sizeMin) * Math.pow(hash1(seed + i * 5.53), 2.2);
    bright[i] = 0.18 + 0.82 * b;
    tint[i] = hash1(seed + i * 6.61);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aBright", new THREE.BufferAttribute(bright, 1));
  geo.setAttribute("aTint", new THREE.BufferAttribute(tint, 1));
  return geo;
}

function circlePoints(segments: number) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0));
  }
  return pts;
}

function damp(current: number, target: number, lambda: number, dt: number) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

type RouteNode = {
  pos: THREE.Vector3;
  diamond: THREE.LineSegments;
  diamondMat: THREE.LineBasicMaterial;
  core: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  orbit: THREE.LineLoop;
  orbitMat: THREE.LineBasicMaterial;
};

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export function Space3D({
  level,
  progress = 0,
  pressure = 0,
  labels,
  className,
  cinematic = false,
  showLabels = true,
}: Space3DProps): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const propsRef = useRef({ level, progress, pressure, cinematic });
  const [unavailable, setUnavailable] = useState(false);

  propsRef.current = { level, progress, pressure, cinematic };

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
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 320);
    const textures: THREE.Texture[] = [];
    const sunDir = SUN_POS.clone().sub(PLANET_POS).normalize();

    /* Star field (two layers for parallax) */
    const makeStarMaterial = (opacity: number) =>
      new THREE.ShaderMaterial({
        vertexShader: starVertex,
        fragmentShader: starFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uWarm: { value: IVORY.clone() },
          uCool: { value: COOL.clone() },
          uOpacity: { value: opacity },
          uPixelRatio: { value: renderer.getPixelRatio() },
          uTime: { value: 0 },
        },
      });
    const farStarMat = makeStarMaterial(0.85);
    const farStars = new THREE.Points(makeStarLayer(FAR_STARS, 90, 150, 1.2, 3.4, 11), farStarMat);
    farStars.frustumCulled = false;
    farStars.renderOrder = -3;
    scene.add(farStars);
    const nearStarMat = makeStarMaterial(0.5);
    const nearStars = new THREE.Points(
      makeStarLayer(NEAR_STARS, 34, 60, 1.0, 2.4, 57),
      nearStarMat,
    );
    nearStars.frustumCulled = false;
    nearStars.renderOrder = -3;
    scene.add(nearStars);

    /* Nebula */
    const nebulaTexA = makeNebulaTexture(3);
    const nebulaTexB = makeNebulaTexture(19);
    textures.push(nebulaTexA, nebulaTexB);
    const nebulaMatA = new THREE.SpriteMaterial({
      map: nebulaTexA,
      color: new THREE.Color("#8e95a6"),
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const nebulaA = new THREE.Sprite(nebulaMatA);
    nebulaA.position.set(-14, 12, -120);
    nebulaA.scale.set(150, 90, 1);
    nebulaA.renderOrder = -4;
    scene.add(nebulaA);
    const nebulaMatB = new THREE.SpriteMaterial({
      map: nebulaTexB,
      color: new THREE.Color("#a39a8c"),
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const nebulaB = new THREE.Sprite(nebulaMatB);
    nebulaB.position.set(24, -4, -130);
    nebulaB.scale.set(120, 70, 1);
    nebulaB.renderOrder = -4;
    scene.add(nebulaB);

    /* Sun */
    const discTex = makeDiscTexture();
    const glowTex = makeGlowTexture("rgba(255,244,220,1)", "rgba(255,226,190,0.25)");
    textures.push(discTex, glowTex);
    const sunCoreMat = new THREE.SpriteMaterial({
      map: discTex,
      color: SUN_WARM.clone(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sunCore = new THREE.Sprite(sunCoreMat);
    sunCore.position.copy(SUN_POS);
    sunCore.scale.setScalar(9);
    sunCore.renderOrder = -2;
    scene.add(sunCore);
    const sunGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: SUN_WARM.clone(),
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sunGlow = new THREE.Sprite(sunGlowMat);
    sunGlow.position.copy(SUN_POS);
    sunGlow.scale.setScalar(46);
    sunGlow.renderOrder = -2;
    scene.add(sunGlow);

    /* Planet */
    const planetMat = new THREE.ShaderMaterial({
      vertexShader: planetVertex,
      fragmentShader: planetFragment,
      uniforms: {
        uFill: { value: new THREE.Color("#0d0e12") },
        uLine: { value: IVORY.clone() },
        uDanger: { value: DANGER.clone() },
        uSunDir: { value: sunDir.clone() },
        uFreq: { value: 12.0 },
        uPressure: { value: 0 },
        uTime: { value: 0 },
      },
    });
    const planetGroup = new THREE.Group();
    planetGroup.position.copy(PLANET_POS);
    planetGroup.rotation.set(0.18, 0, -0.32);
    scene.add(planetGroup);
    const planet = new THREE.Mesh(new THREE.SphereGeometry(PLANET_R, 96, 64), planetMat);
    planetGroup.add(planet);
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: atmoVertex,
      fragmentShader: atmoFragment,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: IVORY.clone() },
        uSunDir: { value: sunDir.clone() },
        uStrength: { value: 0.4 },
      },
    });
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(PLANET_R * 1.08, 64, 32), atmoMat);
    atmo.renderOrder = -1;
    planetGroup.add(atmo);
    // Thin ring system
    const ringGroup = new THREE.Group();
    ringGroup.rotation.set(1.28, 0.12, 0);
    planetGroup.add(ringGroup);
    const ringGeo = new THREE.BufferGeometry().setFromPoints(circlePoints(256));
    const ringSpecs: [number, number][] = [
      [1.42, 0.2],
      [1.47, 0.1],
      [1.58, 0.14],
      [1.78, 0.06],
    ];
    for (const [scale, opacity] of ringSpecs) {
      const ring = new THREE.LineLoop(
        ringGeo,
        new THREE.LineBasicMaterial({
          color: IVORY,
          transparent: true,
          opacity,
          depthWrite: false,
        }),
      );
      ring.scale.setScalar(PLANET_R * scale);
      ringGroup.add(ring);
    }

    /* Route */
    const ctrl = NODE_POSITIONS.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(ctrl, false, "centripetal");
    const samples: THREE.Vector3[] = [];
    const cumLen: number[] = [];
    for (let j = 0; j <= ROUTE_SAMPLES; j++) {
      const p = curve.getPoint(j / ROUTE_SAMPLES);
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
    const tubeGeo = new THREE.TubeGeometry(tubePath, ROUTE_SAMPLES, 0.022, TUBE_RADIAL, false);
    const tubeMat = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.95 });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.renderOrder = 2;
    scene.add(tube);

    const dashGeo = new THREE.BufferGeometry().setFromPoints(samples);
    const dashMat = new THREE.LineDashedMaterial({
      color: GREY,
      dashSize: 0.18,
      gapSize: 0.12,
      transparent: true,
      opacity: 0.9,
    });
    const dashLine = new THREE.Line(dashGeo, dashMat);
    dashLine.computeLineDistances();
    dashLine.renderOrder = 2;
    scene.add(dashLine);

    /* Nodes */
    const octa = new THREE.OctahedronGeometry(0.15, 0);
    const diamondGeo = new THREE.EdgesGeometry(octa);
    const orbitGeo = new THREE.BufferGeometry().setFromPoints(circlePoints(96));
    const nodes: RouteNode[] = [];
    for (let i = 0; i < NODES; i++) {
      const pos = sampleAt(i / LEGS, new THREE.Vector3());
      const diamondMat = new THREE.LineBasicMaterial({
        color: GREY,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      });
      const diamond = new THREE.LineSegments(diamondGeo, diamondMat);
      diamond.position.copy(pos);
      diamond.scale.set(1, 1.45, 1);
      diamond.renderOrder = 4;
      scene.add(diamond);
      const coreMat = new THREE.MeshBasicMaterial({
        color: GREY,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
      });
      const core = new THREE.Mesh(octa, coreMat);
      core.position.copy(pos);
      core.scale.set(1, 1.45, 1);
      core.renderOrder = 3;
      scene.add(core);
      const orbitMat = new THREE.LineBasicMaterial({
        color: GREY,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      });
      const orbit = new THREE.LineLoop(orbitGeo, orbitMat);
      orbit.position.copy(pos);
      orbit.scale.setScalar(0.42);
      orbit.rotation.set(1.15, 0.2 + i * 0.35, 0);
      orbit.renderOrder = 3;
      scene.add(orbit);
      nodes.push({ pos, diamond, diamondMat, core, coreMat, orbit, orbitMat });
    }

    /* Signal pulse (node 2) */
    const signalRings: { ring: THREE.LineLoop; mat: THREE.LineBasicMaterial }[] = [];
    for (let k = 0; k < 3; k++) {
      const mat = new THREE.LineBasicMaterial({
        color: IVORY,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const ring = new THREE.LineLoop(orbitGeo, mat);
      ring.position.copy(nodes[SIGNAL_NODE].pos);
      ring.renderOrder = 3;
      scene.add(ring);
      signalRings.push({ ring, mat });
    }

    /* Ship */
    const ship = new THREE.Group();
    ship.scale.setScalar(1.1);
    scene.add(ship);
    const hullFillMat = new THREE.MeshBasicMaterial({
      color: HULL,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const hullEdgeMat = new THREE.LineBasicMaterial({
      color: IVORY,
      transparent: true,
      opacity: 0.6,
    });
    const addPart = (geo: THREE.BufferGeometry, threshold = 20) => {
      const mesh = new THREE.Mesh(geo, hullFillMat);
      mesh.renderOrder = 5;
      ship.add(mesh);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, threshold), hullEdgeMat);
      edges.renderOrder = 6;
      ship.add(edges);
    };
    const hullGeo = new THREE.CylinderGeometry(0.075, 0.095, 0.7, 8);
    hullGeo.rotateX(Math.PI / 2);
    addPart(hullGeo);
    const noseGeo = new THREE.ConeGeometry(0.075, 0.2, 8);
    noseGeo.rotateX(Math.PI / 2);
    noseGeo.translate(0, 0, 0.45);
    addPart(noseGeo);
    const engineGeo = new THREE.BoxGeometry(0.16, 0.16, 0.12);
    engineGeo.translate(0, 0, -0.41);
    addPart(engineGeo);
    const ringModuleGeo = new THREE.TorusGeometry(0.22, 0.024, 6, 28);
    ringModuleGeo.translate(0, 0, 0.08);
    addPart(ringModuleGeo, 40);
    const spokeGeo = new THREE.BoxGeometry(0.44, 0.02, 0.02);
    spokeGeo.translate(0, 0, 0.08);
    addPart(spokeGeo);
    const panelGeoL = new THREE.PlaneGeometry(0.48, 0.13);
    panelGeoL.rotateX(-Math.PI / 2);
    panelGeoL.translate(-0.38, 0, -0.16);
    const panelGeoR = panelGeoL.clone();
    panelGeoR.translate(0.76, 0, 0);
    addPart(panelGeoL);
    addPart(panelGeoR);
    const strutGeo = new THREE.BoxGeometry(0.28, 0.012, 0.012);
    strutGeo.translate(0, 0, -0.16);
    addPart(strutGeo);
    // Solar cell divisions
    const cellPts: THREE.Vector3[] = [];
    for (const side of [-1, 1]) {
      for (let c = 1; c < 4; c++) {
        const x = side * (0.14 + (c / 4) * 0.48);
        cellPts.push(new THREE.Vector3(x, 0.001, -0.225), new THREE.Vector3(x, 0.001, -0.095));
      }
      cellPts.push(
        new THREE.Vector3(side * 0.14, 0.001, -0.16),
        new THREE.Vector3(side * 0.62, 0.001, -0.16),
      );
    }
    const cellMat = new THREE.LineBasicMaterial({
      color: IVORY,
      transparent: true,
      opacity: 0.22,
    });
    const cells = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(cellPts),
      cellMat,
    );
    cells.renderOrder = 6;
    ship.add(cells);

    const haloTex = makeGlowTexture("rgba(255,244,210,1)", "rgba(212,175,55,0.35)");
    textures.push(haloTex);
    const engineMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: GOLD.clone(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const engine = new THREE.Sprite(engineMat);
    engine.position.set(0, 0, -0.52);
    engine.renderOrder = 7;
    ship.add(engine);
    const lightOffsets = [
      new THREE.Vector3(0, 0.08, 0.44),
      new THREE.Vector3(-0.62, 0, -0.16),
      new THREE.Vector3(0.62, 0, -0.16),
    ];
    const hullLights = lightOffsets.map((o) => {
      const mat = new THREE.SpriteMaterial({
        map: haloTex,
        color: IVORY.clone(),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const s = new THREE.Sprite(mat);
      s.position.copy(o);
      s.scale.setScalar(0.12);
      s.renderOrder = 7;
      ship.add(s);
      return { sprite: s, mat };
    });

    /* Solar-storm streaks */
    const stormPos = new Float32Array(STORM_MAX * 6);
    const stormCol = new Float32Array(STORM_MAX * 6);
    const stormState = new Float32Array(STORM_MAX * 4);
    const respawn = (i: number, edge: boolean) => {
      stormState[i * 4] = edge ? -STORM_X - Math.random() * 6 : (Math.random() * 2 - 1) * STORM_X;
      stormState[i * 4 + 1] = (Math.random() * 2 - 1) * 10;
      stormState[i * 4 + 2] = -14 + Math.random() * 22;
      stormState[i * 4 + 3] = 0.5 + Math.random() * 0.9;
    };
    for (let i = 0; i < STORM_MAX; i++) {
      respawn(i, false);
      const b = 0.35 + hash1(i * 2.3) * 0.65;
      stormCol[i * 6] = b;
      stormCol[i * 6 + 1] = b;
      stormCol[i * 6 + 2] = b;
      // tail vertex stays black → fades out under additive blending
    }
    const stormGeo = new THREE.BufferGeometry();
    stormGeo.setAttribute("position", new THREE.BufferAttribute(stormPos, 3));
    stormGeo.setAttribute("color", new THREE.BufferAttribute(stormCol, 3));
    const stormMat = new THREE.LineBasicMaterial({
      color: IVORY.clone(),
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const storm = new THREE.LineSegments(stormGeo, stormMat);
    storm.frustumCulled = false;
    storm.renderOrder = 8;
    scene.add(storm);

    /* State */
    const size = { w: 1, h: 1 };
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const cam = { yaw: 0, radius: 20, elev: 0.14, target: new THREE.Vector3(0, 0.2, 0) };
    const init = propsRef.current;
    let displayU = THREE.MathUtils.clamp(
      (init.level + THREE.MathUtils.clamp(init.progress, 0, 1)) / LEGS,
      0,
      1,
    );
    let displayPressure = THREE.MathUtils.clamp(init.pressure, 0, 1);
    let lastLevel = -1;
    let shipOriented = false;
    const shipPos = new THREE.Vector3();
    const ahead = new THREE.Vector3();
    const behind = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();
    const labelPos = new THREE.Vector3();
    const labelLift = new THREE.Vector3(0, 0.36, 0);
    const orienter = new THREE.Object3D();
    const bank = new THREE.Quaternion();
    const zAxis = new THREE.Vector3(0, 0, 1);

    const applyStatus = (current: number) => {
      nodes.forEach((n, i) => {
        const reached = i <= current;
        const color = reached ? GOLD : GREY;
        n.diamondMat.color.copy(color);
        n.coreMat.color.copy(color);
        n.orbitMat.color.copy(color);
        n.diamondMat.opacity = reached ? 0.95 : 0.6;
        n.coreMat.opacity = reached ? 0.22 : 0.08;
        n.orbitMat.opacity = reached ? 0.3 : 0.14;
        if (i !== current) {
          n.diamond.scale.set(1, 1.45, 1);
          n.core.scale.set(1, 1.45, 1);
          n.orbit.scale.setScalar(0.42);
        }
      });
      const signalColor = current >= SIGNAL_NODE ? GOLD : IVORY;
      signalRings.forEach((s) => s.mat.color.copy(signalColor));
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
      const motion = reducedMotion ? 0.3 : 1;
      const current = THREE.MathUtils.clamp(Math.round(p.level), 0, LEGS);
      const targetU = THREE.MathUtils.clamp(
        (current + (current >= LEGS ? 0 : THREE.MathUtils.clamp(p.progress, 0, 1))) / LEGS,
        0,
        1,
      );
      displayU = damp(displayU, targetU, 2.2, dt);
      displayPressure = damp(displayPressure, THREE.MathUtils.clamp(p.pressure, 0, 1), 1.5, dt);
      const pr = displayPressure;
      const red = THREE.MathUtils.smoothstep(pr, 0.6, 1);

      if (current !== lastLevel) {
        applyStatus(current);
        lastLevel = current;
      }

      // Route progress
      sampleAt(displayU, shipPos);
      const sIdx = Math.round(displayU * ROUTE_SAMPLES);
      const arcFrac = cumLen[sIdx] / totalLen;
      tubeGeo.setDrawRange(0, Math.floor(arcFrac * ROUTE_SAMPLES) * TUBE_RADIAL * 6);
      dashGeo.setDrawRange(sIdx, ROUTE_SAMPLES + 1 - sIdx);
      tubeMat.color.copy(GOLD).lerp(DANGER, 0.12 * pr);

      // Ship
      sampleAt(Math.min(displayU + 0.004, 1), ahead);
      sampleAt(Math.max(displayU - 0.004, 0), behind);
      tangent.subVectors(ahead, behind);
      if (tangent.lengthSq() < 1e-8) tangent.set(1, 0, 0);
      tangent.normalize();
      const bob = reducedMotion ? 0 : Math.sin(elapsed * 0.9) * 0.03;
      ship.position.copy(shipPos).add(tmp.set(0, 0.1 + bob, 0));
      orienter.position.copy(ship.position);
      orienter.lookAt(tmp.copy(ship.position).add(tangent));
      bank.setFromAxisAngle(zAxis, Math.sin(elapsed * 0.4) * 0.12 * motion);
      orienter.quaternion.multiply(bank);
      if (!shipOriented) {
        ship.quaternion.copy(orienter.quaternion);
        shipOriented = true;
      } else {
        ship.quaternion.slerp(orienter.quaternion, 1 - Math.exp(-3 * dt));
      }
      const thrust = THREE.MathUtils.clamp(Math.abs(targetU - displayU) * 25, 0, 1);
      const enginePulse = 0.5 + 0.5 * Math.sin(elapsed * 9 * motion);
      engine.scale.setScalar(0.36 + thrust * 0.3 + enginePulse * 0.04);
      engineMat.opacity = 0.7 + thrust * 0.3;
      engineMat.color.copy(GOLD).lerp(DANGER, 0.25 * pr);
      hullEdgeMat.color.copy(IVORY).lerp(DANGER, red * 0.3);

      // Hull lights: slow nav blink; red flicker under crisis
      hullLights.forEach((l, i) => {
        const blink = Math.pow(Math.max(0, Math.sin(elapsed * 1.3 * motion + i * 2.1)), 10);
        const baseOpacity = 0.25 + blink * 0.65;
        const flickSeed = hash1(Math.floor(elapsed * (reducedMotion ? 3 : 14)) + i * 7.3);
        const flick = flickSeed > 0.35 ? 1 : 0.15;
        l.mat.color.copy(i === 0 ? GOLD : IVORY).lerp(DANGER, red);
        l.mat.opacity = THREE.MathUtils.lerp(baseOpacity, flick, red);
        l.sprite.scale.setScalar(0.1 + (blink * (1 - red) + flick * red) * 0.08);
      });

      // Nodes
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.4 * motion);
      const curNode = nodes[current];
      const s = 1 + pulse * 0.35;
      curNode.diamond.scale.set(s, 1.45 * s, s);
      curNode.core.scale.copy(curNode.diamond.scale);
      curNode.diamond.rotation.y += dt * 0.8 * motion;
      curNode.core.rotation.y = curNode.diamond.rotation.y;
      curNode.orbit.scale.setScalar(0.42 + pulse * 0.08);
      curNode.orbitMat.opacity = 0.3 + pulse * 0.3;
      for (let i = 0; i < NODES; i++) {
        if (i !== current) nodes[i].diamond.rotation.y += dt * 0.15 * motion;
        nodes[i].orbit.rotation.z += dt * 0.1 * motion;
      }

      // Signal
      for (let k = 0; k < signalRings.length; k++) {
        const sr = signalRings[k];
        const phase = (elapsed * 0.3 * motion + k / signalRings.length) % 1;
        sr.ring.scale.setScalar(0.3 + phase * 1.9);
        sr.mat.opacity = Math.pow(1 - phase, 1.6) * 0.45;
        sr.ring.quaternion.copy(camera.quaternion);
      }

      // Backdrop
      farStars.rotation.y += dt * 0.0035 * motion;
      nearStars.rotation.y += dt * 0.007 * motion;
      farStarMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
      nearStarMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
      planet.rotation.y += dt * 0.012 * motion;
      planetMat.uniforms.uTime.value = elapsed;
      planetMat.uniforms.uPressure.value = pr;
      (atmoMat.uniforms.uColor.value as THREE.Color).copy(IVORY).lerp(DANGER, pr * 0.3);
      const sunFlare = red * (0.5 + 0.5 * Math.sin(elapsed * (reducedMotion ? 0.6 : 1.7)));
      sunGlowMat.color.copy(SUN_WARM).lerp(DANGER, Math.min(1, pr * 0.7 + sunFlare * 0.3));
      sunGlowMat.opacity = 0.32 + pr * 0.25 + sunFlare * 0.12;
      sunGlow.scale.setScalar(46 + pr * 14);
      sunCoreMat.color.copy(SUN_WARM).lerp(DANGER, pr * 0.35);

      // Solar-storm streaks
      const active = Math.floor(STORM_MAX * pr);
      stormGeo.setDrawRange(0, active * 2);
      stormMat.opacity = 0.08 + 0.5 * pr;
      stormMat.color.copy(IVORY).lerp(DANGER, 0.25 + 0.5 * pr);
      if (active > 0) {
        const speed = (6 + pr * 22) * motion;
        const len = 0.4 + pr * 2.6;
        for (let i = 0; i < active; i++) {
          const d = i * 4;
          const v = speed * stormState[d + 3] * dt;
          stormState[d] += STORM_DIR.x * v;
          stormState[d + 1] += STORM_DIR.y * v;
          stormState[d + 2] += STORM_DIR.z * v;
          if (stormState[d] > STORM_X) respawn(i, true);
          const x = stormState[d];
          const y = stormState[d + 1];
          const z = stormState[d + 2];
          const l = len * stormState[d + 3];
          const k = i * 6;
          stormPos[k] = x;
          stormPos[k + 1] = y;
          stormPos[k + 2] = z;
          stormPos[k + 3] = x - STORM_DIR.x * l;
          stormPos[k + 4] = y - STORM_DIR.y * l;
          stormPos[k + 5] = z - STORM_DIR.z * l;
        }
        (stormGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }

      // Camera
      pointer.x = damp(pointer.x, pointer.tx, 3, dt);
      pointer.y = damp(pointer.y, pointer.ty, 3, dt);
      const narrow = camera.aspect < 1.2 ? 1 + (1.2 - camera.aspect) * 0.9 : 1;
      const drift = reducedMotion ? 0 : Math.sin(elapsed * 0.045) * 0.14;
      let yawTarget: number;
      if (p.cinematic) {
        yawTarget = -0.38 + drift * 0.6;
        cam.radius = damp(cam.radius, 6.5 * narrow, 0.6, dt);
        cam.elev = damp(cam.elev, 0.2, 0.6, dt);
        desiredTarget.copy(ship.position);
      } else {
        yawTarget = drift;
        cam.radius = damp(cam.radius, 20 * narrow, 0.8, dt);
        cam.elev = damp(cam.elev, 0.14, 0.8, dt);
        desiredTarget.set(0, 0.2, 0);
      }
      cam.yaw = damp(cam.yaw, yawTarget, 0.6, dt);
      cam.target.x = damp(cam.target.x, desiredTarget.x, 0.8, dt);
      cam.target.y = damp(cam.target.y, desiredTarget.y, 0.8, dt);
      cam.target.z = damp(cam.target.z, desiredTarget.z, 0.8, dt);
      const yaw = cam.yaw + pointer.x * 0.08;
      const el = THREE.MathUtils.clamp(cam.elev - pointer.y * 0.05, -0.2, 0.8);
      camera.position.set(
        cam.target.x + cam.radius * Math.cos(el) * Math.sin(yaw),
        cam.target.y + cam.radius * Math.sin(el),
        cam.target.z + cam.radius * Math.cos(el) * Math.cos(yaw),
      );
      camera.lookAt(cam.target);

      renderer.render(scene, camera);

      // Labels
      for (let i = 0; i < NODES; i++) {
        projectLabel(labelRefs.current[i], labelPos.copy(nodes[i].pos).add(labelLift));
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
      octa.dispose();
      textures.forEach((t) => t.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, []);

  const currentIndex = Math.max(0, Math.min(NODES - 1, Math.round(level)));
  const names = Array.from({ length: NODES }, (_, i) => labels?.[i] ?? DEFAULT_LABELS[i]);

  return (
    <div ref={containerRef} className={cn("relative overflow-hidden", className)}>
      {unavailable ? (
        <div className="flex h-full w-full items-center justify-center font-mono text-[10px] uppercase tracking-widest text-[#e9e4d8]/50">
          3D view unavailable
        </div>
      ) : null}
      {!unavailable && showLabels ? (
        <div className="pointer-events-none absolute inset-0 z-10 select-none" aria-hidden="true">
          {names.map((name, i) => {
            const status = i === currentIndex ? "current" : i < currentIndex ? "reached" : "future";
            return (
              <div
                key={i}
                ref={(el) => {
                  labelRefs.current[i] = el;
                }}
                className={cn(
                  "absolute left-0 top-0 whitespace-nowrap font-mono text-[10px] uppercase tracking-widest opacity-0 transition-colors duration-500 will-change-transform",
                  status === "current" && "text-[#4fd1dc] drop-",
                  status === "reached" && "text-[#e9e4d8]/60",
                  status === "future" && "text-[#5b606b]/40",
                )}
              >
                {name}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
