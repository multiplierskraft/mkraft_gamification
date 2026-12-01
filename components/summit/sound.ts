/**
 * Procedural sound design for AAROHAN — everything is synthesised with Web Audio,
 * so there are no asset files to ship. Restrained: soft ticks, low drones, glassy chimes.
 */

import type { WorldId } from "@/engine/summit/types";

export type Sfx =
  | "click"
  | "hover"
  | "draw"
  | "play"
  | "rise"
  | "fall"
  | "alert"
  | "critical"
  | "camp"
  | "echo"
  | "deny"
  | "open"
  | "summit";

const SETTINGS_KEY = "aarohan.settings.v1";

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambient: {
    world: WorldId;
    gain: GainNode;
    filter: BiquadFilterNode;
    sources: AudioScheduledSourceNode[];
    timer?: ReturnType<typeof setInterval>;
  } | null = null;
  private scene: WorldId | null = null;
  private weather = 0.3;
  private lastHover = 0;
  muted = false;
  ambientOn = true;
  private listeners = new Set<() => void>();

  constructor() {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(SETTINGS_KEY) : null;
      if (raw) {
        const s = JSON.parse(raw) as { muted?: boolean; ambient?: boolean };
        this.muted = Boolean(s.muted);
        this.ambientOn = s.ambient !== false;
      }
    } catch {
      /* ignore */
    }
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private persist() {
    try {
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({ muted: this.muted, ambient: this.ambientOn }),
      );
    } catch {
      /* ignore */
    }
    this.listeners.forEach((l) => l());
  }

  private ensure(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx)
      this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.05);
    this.persist();
  }

  setAmbient(on: boolean) {
    this.ambientOn = on;
    if (on) this.startAmbient();
    else this.stopAmbient();
    this.persist();
  }

  private tone(
    freq: number,
    dur: number,
    opts: {
      type?: OscillatorType;
      gain?: number;
      delay?: number;
      slideTo?: number;
      attack?: number;
    } = {},
  ) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type ?? "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(opts.slideTo, t0 + dur);
    const peak = opts.gain ?? 0.15;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + (opts.attack ?? 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  private noiseBuffer(ctx: AudioContext, seconds: number) {
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      // brown-ish noise: softer than white
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
    return buf;
  }

  private whoosh(dur: number, from: number, to: number, gain = 0.25, delay = 0) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, dur + 0.1);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(from, t0);
    f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.1);
  }

  play(s: Sfx) {
    if (this.muted) return;
    switch (s) {
      case "hover": {
        const now = performance.now();
        if (now - this.lastHover < 60) return;
        this.lastHover = now;
        this.tone(1800, 0.05, { type: "sine", gain: 0.025 });
        return;
      }
      case "click":
        this.tone(900, 0.06, { type: "triangle", gain: 0.07 });
        this.tone(1350, 0.05, { type: "sine", gain: 0.03, delay: 0.015 });
        return;
      case "open":
        this.whoosh(0.35, 400, 1600, 0.12);
        this.tone(660, 0.25, { gain: 0.05, delay: 0.08 });
        return;
      case "draw":
        [0, 0.07, 0.14].forEach((d, i) => this.whoosh(0.18, 1200 + i * 300, 3000, 0.08, d));
        return;
      case "play":
        this.tone(110, 0.25, { type: "sine", gain: 0.25, slideTo: 60 });
        this.whoosh(0.25, 2400, 500, 0.12);
        this.tone(880, 0.5, { gain: 0.05, delay: 0.1 });
        this.tone(1320, 0.6, { gain: 0.035, delay: 0.14 });
        return;
      case "rise":
        this.tone(523, 0.22, { gain: 0.07 });
        this.tone(784, 0.35, { gain: 0.06, delay: 0.09 });
        return;
      case "fall":
        this.tone(392, 0.25, { type: "triangle", gain: 0.07 });
        this.tone(262, 0.45, { type: "triangle", gain: 0.06, delay: 0.1 });
        return;
      case "deny":
        this.tone(180, 0.12, { type: "square", gain: 0.04 });
        this.tone(150, 0.16, { type: "square", gain: 0.04, delay: 0.1 });
        return;
      case "alert":
        this.tone(740, 0.18, { gain: 0.07 });
        this.tone(740, 0.18, { gain: 0.07, delay: 0.22 });
        return;
      case "echo":
        [0, 0.18, 0.36].forEach((d, i) => this.tone(620, 0.4, { gain: 0.07 / (i + 1), delay: d }));
        return;
      case "critical":
        this.tone(70, 1.2, { type: "sawtooth", gain: 0.06, attack: 0.2 });
        this.tone(466, 0.35, { type: "triangle", gain: 0.08 });
        this.tone(349, 0.5, { type: "triangle", gain: 0.08, delay: 0.3 });
        return;
      case "camp":
        [392, 494, 587, 784].forEach((f, i) =>
          this.tone(f, 1.4, { gain: 0.07, delay: i * 0.12, attack: 0.02 }),
        );
        this.tone(98, 2, { gain: 0.12, attack: 0.3 });
        return;
      case "summit":
        [262, 330, 392, 523, 659, 784].forEach((f, i) =>
          this.tone(f, 2.4, { gain: 0.06, delay: i * 0.14, attack: 0.03 }),
        );
        this.tone(65, 3, { gain: 0.15, attack: 0.5 });
        return;
    }
  }

  /**
   * The world whose soundscape should play, or null for none (the mission library is silent).
   * Set by the game as the player moves between screens.
   */
  setScene(world: WorldId | null, weather = this.weather) {
    this.weather = weather;
    if (world === this.scene) {
      this.setWeather(weather);
      return;
    }
    this.scene = world;
    this.stopAmbient();
    if (world) this.startAmbient(weather);
  }

  startAmbient(weather = this.weather) {
    this.weather = weather;
    if (!this.ambientOn || !this.scene) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    if (this.ambient) {
      this.setWeather(weather);
      return;
    }
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.master);
    const build = {
      expedition: this.windscape,
      workplace: this.officescape,
      space: this.voidscape,
    }[this.scene];
    this.ambient = { world: this.scene, gain, ...build.call(this, ctx, gain) };
    this.setWeather(weather);
  }

  /** The Summit Window: gusting high-altitude wind. */
  private windscape(ctx: AudioContext, out: GainNode) {
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, 6);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 400;
    filter.Q.value = 3;
    // Slow LFO makes the wind gust.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 220;
    lfo.connect(lfoGain).connect(filter.frequency);
    src.connect(filter).connect(out);
    lfo.start();
    src.start();
    return { filter, sources: [src, lfo] as AudioScheduledSourceNode[] };
  }

  /**
   * The Aurevia Launch: a soft, warm pad, like a quiet office after hours. Pitches never
   * move (gliding pitch reads as a siren); the two chords simply fade into each other.
   */
  private officescape(ctx: AudioContext, out: GainNode) {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 500;
    filter.Q.value = 0.5;
    filter.connect(out);
    // Amaj9 and F#m11: two calm, related chords that share most of their notes.
    const chords = [
      [110, 164.81, 207.65, 246.94, 277.18],
      [92.5, 138.59, 220, 246.94, 329.63],
    ];
    const sources: AudioScheduledSourceNode[] = [];
    const layers = chords.map((notes, layer) => {
      const g = ctx.createGain();
      g.gain.value = layer === 0 ? 1 : 0;
      g.connect(filter);
      for (const [i, f] of notes.entries()) {
        // A pair of slightly detuned sines per note gives warmth without any edge.
        for (const cents of [-4, 4]) {
          const osc = ctx.createOscillator();
          osc.frequency.value = f;
          osc.detune.value = cents;
          const v = ctx.createGain();
          v.gain.value = i === 0 ? 0.32 : 0.14;
          osc.connect(v).connect(g);
          osc.start();
          sources.push(osc);
        }
      }
      return g;
    });
    let n = 0;
    const timer = setInterval(() => {
      n = (n + 1) % layers.length;
      const t = ctx.currentTime;
      layers.forEach((g, i) => g.gain.setTargetAtTime(i === n ? 1 : 0, t, 2.5));
    }, 12000);
    return { filter, sources, timer };
  }

  /** Orbital Horizon: a deep hull hum with a faint, drifting high shimmer. */
  private voidscape(ctx: AudioContext, out: GainNode) {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 180;
    filter.Q.value = 6;
    filter.connect(out);
    const hum = [55, 55.4, 82.5].map((f) => {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = 0.35;
      osc.connect(g).connect(filter);
      osc.start();
      return osc;
    });
    // The shimmer bypasses the hum's filter so it stays airy.
    const shimmer = ctx.createOscillator();
    shimmer.frequency.value = 1318.5;
    const shimmerGain = ctx.createGain();
    shimmerGain.gain.value = 0;
    const trem = ctx.createOscillator();
    trem.frequency.value = 0.09;
    const tremGain = ctx.createGain();
    tremGain.gain.value = 0.025;
    trem.connect(tremGain).connect(shimmerGain.gain);
    shimmer.connect(shimmerGain).connect(out);
    shimmer.start();
    trem.start();
    return { filter, sources: [...hum, shimmer, trem] as AudioScheduledSourceNode[] };
  }

  setWeather(w: number) {
    this.weather = w;
    if (!this.ambient || !this.ctx) return;
    const t = this.ctx.currentTime;
    const { gain, filter, world } = this.ambient;
    // Pressure makes every world louder and brighter, each in its own range.
    const [g0, g1, f0, f1] =
      world === "expedition"
        ? [0.05, 0.22, 300, 700]
        : world === "workplace"
          ? [0.06, 0.04, 450, 350]
          : [0.07, 0.08, 140, 320];
    gain.gain.setTargetAtTime(g0 + w * g1, t, 1.5);
    filter.frequency.setTargetAtTime(f0 + w * f1, t, 1.5);
  }

  stopAmbient() {
    if (!this.ambient || !this.ctx) return;
    const a = this.ambient;
    a.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
    if (a.timer) clearInterval(a.timer);
    setTimeout(() => {
      a.sources.forEach((s) => s.stop());
      a.gain.disconnect();
    }, 1500);
    this.ambient = null;
  }
}

let engine: SoundEngine | null = null;

export function sound(): SoundEngine {
  if (!engine) engine = new SoundEngine();
  return engine;
}

export function sfx(s: Sfx) {
  if (typeof window === "undefined") return;
  sound().play(s);
}
