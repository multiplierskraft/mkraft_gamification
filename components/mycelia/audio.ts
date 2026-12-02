/**
 * Mycelia's sound: forest ambience, a gentle generative theme for every screen and level, and
 * soft effects. Everything is synthesised with Web Audio — no files to ship — and kept quiet:
 * the forest should feel alive, never noisy.
 */
import { useSyncExternalStore } from "react";

export type ThemeId = "menu" | "l1" | "l2" | "l3" | "l4" | "l5" | "bloom" | "dark";

export type Cue =
  | "click"
  | "hover"
  | "open"
  | "page"
  | "choose"
  | "begin"
  | "good"
  | "bad"
  | "glow"
  | "hurt"
  | "discover"
  | "invite"
  | "wake"
  | "dusk"
  | "badge"
  | "jump"
  | "spore"
  | "bump"
  | "finish"
  | "tick";

type Settings = { muted: boolean; music: number; ambience: boolean; effects: boolean };

const KEY = "mycelia.audio.v1";
const DEFAULTS: Settings = { muted: false, music: 0.6, ambience: true, effects: true };

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** A theme: key, chords (root + intervals, in semitones), tempo and how busy the melody is. */
type Theme = {
  bpm: number;
  chords: [number, number[]][];
  /** Melody notes, as semitones above the key's root. */
  scale: number[];
  root: number;
  density: number;
  bass?: boolean;
  arp?: boolean;
  drum?: boolean;
  sparkle?: boolean;
  /** 0–1: how open (bright) the pad sounds. */
  bright: number;
};

const PENTA = [0, 2, 4, 7, 9];
const MINOR = [0, 2, 3, 5, 7, 10];
const DORIAN = [0, 2, 3, 7, 9, 10];
const maj9 = [0, 4, 7, 11, 14];
const m7 = [0, 3, 7, 10];
const maj7 = [0, 4, 7, 11];
const sus2 = [0, 2, 7, 9];
const minor = [0, 3, 7, 12];
const major = [0, 4, 7, 12];

const THEMES: Record<ThemeId, Theme> = {
  // D major: home, calm and warm.
  menu: {
    bpm: 66,
    root: 62,
    scale: PENTA,
    density: 0.26,
    bright: 0.55,
    chords: [
      [50, maj9],
      [47, m7],
      [43, maj7],
      [45, sus2],
    ],
  },
  l1: {
    bpm: 72,
    root: 62,
    scale: PENTA,
    density: 0.3,
    bass: true,
    bright: 0.6,
    chords: [
      [50, maj9],
      [43, maj7],
      [47, m7],
      [45, sus2],
    ],
  },
  // E major, a little quicker, with a soft running arpeggio: messages on the move.
  l2: {
    bpm: 84,
    root: 64,
    scale: PENTA,
    density: 0.22,
    arp: true,
    bright: 0.7,
    chords: [
      [52, maj9],
      [49, m7],
      [45, maj7],
      [47, sus2],
    ],
  },
  // B minor, slower: two sides pulling against each other.
  l3: {
    bpm: 64,
    root: 59,
    scale: MINOR,
    density: 0.2,
    bass: true,
    bright: 0.4,
    chords: [
      [47, m7],
      [43, maj7],
      [40, m7],
      [42, sus2],
    ],
  },
  // D dorian, sparse and glinting: a mystery to work out.
  l4: {
    bpm: 60,
    root: 62,
    scale: DORIAN,
    density: 0.16,
    sparkle: true,
    bright: 0.45,
    chords: [
      [50, m7],
      [52, m7],
      [48, maj7],
      [45, m7],
    ],
  },
  // A minor to C, with a pulse: everything at once, against the dark.
  l5: {
    bpm: 92,
    root: 57,
    scale: MINOR,
    density: 0.32,
    bass: true,
    drum: true,
    bright: 0.65,
    chords: [
      [45, minor],
      [41, major],
      [48, major],
      [43, major],
    ],
  },
  bloom: {
    bpm: 76,
    root: 62,
    scale: PENTA,
    density: 0.38,
    sparkle: true,
    bass: true,
    bright: 0.8,
    chords: [
      [50, maj9],
      [55, maj7],
      [47, m7],
      [45, sus2],
    ],
  },
  dark: {
    bpm: 52,
    root: 57,
    scale: MINOR,
    density: 0.1,
    bright: 0.25,
    chords: [
      [45, minor],
      [41, maj7],
      [45, minor],
      [40, m7],
    ],
  },
};

class ForestAudio {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private musicBus!: GainNode;
  private ambBus!: GainNode;
  private fxBus!: GainNode;
  private verb!: ConvolverNode;
  settings: Settings = { ...DEFAULTS };
  private listeners = new Set<() => void>();
  private theme: ThemeId | null = null;
  private wantTheme: ThemeId | null = null;
  private seq = {
    timer: 0 as ReturnType<typeof setInterval> | 0,
    next: 0,
    step: 0,
    bar: 0,
    last: 0,
  };
  private ambience: { stop: () => void } | null = null;
  private hold: { stop: () => void } | null = null;
  private lastHover = 0;

  constructor() {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
      if (raw) this.settings = { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) };
    } catch {
      /* private mode: defaults */
    }
  }

  // ——— Settings ———
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  snapshot = () => this.settings;
  set(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...patch };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.settings));
    } catch {
      /* ignore */
    }
    this.applyLevels();
    if (patch.ambience !== undefined) this.scene(this.wantTheme);
    this.listeners.forEach((l) => l());
  }

  // ——— Setup ———
  /** Browsers only allow sound after a tap or key press; the first one starts everything. */
  unlock() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC());
      this.out = ctx.createGain();
      this.out.connect(ctx.destination);
      this.musicBus = ctx.createGain();
      this.ambBus = ctx.createGain();
      this.fxBus = ctx.createGain();
      this.verb = ctx.createConvolver();
      this.verb.buffer = this.impulse(2.8);
      const wet = ctx.createGain();
      wet.gain.value = 0.32;
      this.verb.connect(wet).connect(this.out);
      for (const bus of [this.musicBus, this.ambBus, this.fxBus]) bus.connect(this.out);
      this.applyLevels();
      this.scene(this.wantTheme);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  private applyLevels() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = this.settings;
    this.out.gain.setTargetAtTime(s.muted ? 0 : 0.7, t, 0.08);
    this.musicBus.gain.setTargetAtTime(s.music * 0.42, t, 0.3);
    this.ambBus.gain.setTargetAtTime(s.ambience ? 0.32 : 0, t, 0.5);
    this.fxBus.gain.setTargetAtTime(s.effects ? 0.6 : 0, t, 0.05);
  }

  /** A soft cathedral-of-trees reverb: decaying noise. */
  private impulse(seconds: number) {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return buf;
  }

  private noise(seconds: number, brown = true) {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      last = brown ? (last + 0.02 * w) / 1.02 : w;
      d[i] = brown ? last * 3.5 : w;
    }
    return buf;
  }

  // ——— Instruments ———
  /** A note with a soft envelope; `bell` adds a glassy overtone. */
  private note(
    f: number,
    at: number,
    dur: number,
    o: {
      bus?: GainNode;
      gain?: number;
      type?: OscillatorType;
      attack?: number;
      bell?: boolean;
      wet?: number;
      pan?: number;
      slide?: number;
    } = {},
  ) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const peak = o.gain ?? 0.1;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + (o.attack ?? 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    const p = ctx.createStereoPanner();
    p.pan.value = o.pan ?? 0;
    g.connect(p).connect(o.bus ?? this.fxBus);
    if (o.wet) {
      const w = ctx.createGain();
      w.gain.value = o.wet;
      p.connect(w).connect(this.verb);
    }
    const parts: [number, number][] = o.bell
      ? [
          [1, 1],
          [4.02, 0.18],
          [2.01, 0.12],
        ]
      : [[1, 1]];
    for (const [mult, level] of parts) {
      const osc = ctx.createOscillator();
      osc.type = mult === 1 ? (o.type ?? "sine") : "sine";
      osc.frequency.setValueAtTime(f * mult, at);
      if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide * mult, at + dur);
      const v = ctx.createGain();
      v.gain.value = level;
      osc.connect(v).connect(g);
      osc.start(at);
      osc.stop(at + dur + 0.05);
    }
  }

  /** A filtered breath of noise: leaves, a page, a whoosh. */
  private breath(
    at: number,
    dur: number,
    from: number,
    to: number,
    gain: number,
    bus = this.fxBus,
    pan = 0,
  ) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise(dur + 0.1, false);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 0.9;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(f).connect(g).connect(p).connect(bus);
    src.start(at);
    src.stop(at + dur + 0.1);
  }

  /** What's on screen: its theme plays and the forest is heard; null for silence. */
  scene(id: ThemeId | null) {
    this.wantTheme = id;
    if (!this.ctx) return;
    this.setTheme(id);
    if (id && this.settings.ambience) this.startAmbience();
    else this.stopAmbience();
  }

  // ——— Music ———
  /** Switches the theme; the old one fades as the new one comes in. */
  private setTheme(id: ThemeId | null) {
    this.wantTheme = id;
    if (!this.ctx || id === this.theme) return;
    this.theme = id;
    if (this.seq.timer) clearInterval(this.seq.timer);
    this.seq.timer = 0;
    if (!id) return;
    const theme = THEMES[id];
    this.seq.next = this.ctx.currentTime + 0.3;
    this.seq.step = 0;
    this.seq.bar = 0;
    this.seq.last = 2;
    // A seeded melody, so each theme has its own recognisable shape.
    let seed = id.split("").reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
    const eighth = 60 / theme.bpm / 2;
    this.seq.timer = setInterval(() => {
      const ctx = this.ctx!;
      while (this.seq.next < ctx.currentTime + 0.4) {
        this.playStep(theme, this.seq.next, eighth, rnd);
        this.seq.next += eighth;
        this.seq.step = (this.seq.step + 1) % 8;
        if (this.seq.step === 0) this.seq.bar++;
      }
    }, 120);
  }

  private playStep(th: Theme, at: number, eighth: number, rnd: () => number) {
    const { step, bar } = this.seq;
    const [root, shape] = th.chords[Math.floor(bar / 2) % th.chords.length];
    const bus = this.musicBus;
    // A pad holds each chord for two bars.
    if (step === 0 && bar % 2 === 0) {
      const len = eighth * 16;
      const ctx = this.ctx!;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 500 + th.bright * 1300;
      lp.connect(bus);
      const verb = ctx.createGain();
      verb.gain.value = 0.5;
      lp.connect(verb).connect(this.verb);
      for (const iv of shape) {
        for (const cents of [-6, 6]) {
          const osc = ctx.createOscillator();
          osc.type = "triangle";
          osc.frequency.value = hz(root + 12 + iv);
          osc.detune.value = cents;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, at);
          g.gain.exponentialRampToValueAtTime(0.022, at + 1.6);
          g.gain.setValueAtTime(0.022, at + len - 1.2);
          g.gain.exponentialRampToValueAtTime(0.0001, at + len + 1.2);
          osc.connect(g).connect(lp);
          osc.start(at);
          osc.stop(at + len + 1.3);
        }
      }
    }
    if (th.bass && (step === 0 || step === 4))
      this.note(hz(root - 12 + (step === 4 ? 7 : 0)), at, eighth * 3.5, {
        bus,
        gain: 0.09,
        type: "triangle",
        attack: 0.02,
      });
    if (th.drum && (step === 0 || step === 4))
      this.note(70, at, 0.35, { bus, gain: 0.16, slide: 38 });
    if (th.arp && step % 2 === 1) {
      const iv = shape[(bar * 3 + step) % shape.length];
      this.note(hz(root + 24 + iv), at, eighth * 2.5, {
        bus,
        gain: 0.018,
        bell: true,
        wet: 0.5,
        pan: step % 4 === 1 ? -0.4 : 0.4,
      });
    }
    // The melody: a gentle random walk on the scale, landing on chord notes on the beat.
    if (rnd() < th.density * (step % 2 === 0 ? 1.4 : 0.6)) {
      const n = th.scale.length;
      const move = Math.round((rnd() - 0.5) * 3.2);
      this.seq.last = Math.max(0, Math.min(n * 2 - 1, this.seq.last + move));
      const deg = this.seq.last;
      const semis = th.scale[deg % n] + 12 * Math.floor(deg / n);
      this.note(hz(th.root + semis), at, eighth * (3 + rnd() * 4), {
        bus,
        gain: 0.05,
        bell: true,
        wet: 0.6,
        pan: (rnd() - 0.5) * 0.5,
      });
    }
    if (th.sparkle && rnd() < 0.08)
      this.note(hz(th.root + 24 + th.scale[Math.floor(rnd() * th.scale.length)]), at, 1.6, {
        bus,
        gain: 0.015,
        bell: true,
        wet: 0.9,
        pan: rnd() * 2 - 1,
      });
  }

  // ——— Ambience ———
  private startAmbience() {
    if (!this.ctx || this.ambience) return;
    const ctx = this.ctx;
    const bus = this.ambBus;
    // A still night: only the faintest low hush of air under the canopy, barely moving.
    const wind = ctx.createBufferSource();
    wind.buffer = this.noise(8);
    wind.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 240;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.03;
    const depth = ctx.createGain();
    depth.gain.value = 50;
    lfo.connect(depth).connect(lp.frequency);
    const wg = ctx.createGain();
    wg.gain.value = 0.12;
    wind.connect(lp).connect(wg).connect(bus);
    wind.start();
    lfo.start();
    // Crickets, leaves, an owl now and then, and the glow-mushrooms' faint chimes.
    const timers: ReturnType<typeof setTimeout>[] = [];
    const every = (min: number, max: number, fn: () => void) => {
      const go = () => {
        fn();
        timers.push(setTimeout(go, (min + Math.random() * (max - min)) * 1000));
      };
      timers.push(setTimeout(go, Math.random() * max * 1000));
    };
    every(0.6, 2.2, () => {
      const at = ctx.currentTime;
      const f = 4300 + Math.random() * 900;
      const pan = Math.random() * 2 - 1;
      for (let i = 0; i < 3; i++)
        this.note(f, at + i * 0.045, 0.035, { bus, gain: 0.012, pan, attack: 0.004 });
    });
    every(10, 20, () =>
      this.breath(
        ctx.currentTime,
        1.2 + Math.random(),
        1800,
        3500,
        0.012,
        bus,
        Math.random() * 2 - 1,
      ),
    );
    every(22, 45, () => {
      const at = ctx.currentTime;
      const pan = Math.random() * 1.6 - 0.8;
      this.note(392, at, 0.45, { bus, gain: 0.04, attack: 0.08, slide: 360, pan, wet: 0.6 });
      this.note(370, at + 0.55, 0.7, { bus, gain: 0.035, attack: 0.1, slide: 330, pan, wet: 0.6 });
    });
    every(6, 14, () => {
      const notes = [74, 76, 79, 81, 83, 86];
      this.note(hz(notes[Math.floor(Math.random() * notes.length)]), ctx.currentTime, 2.2, {
        bus,
        gain: 0.012,
        bell: true,
        wet: 1,
        pan: Math.random() * 2 - 1,
      });
    });
    this.ambience = {
      stop: () => {
        timers.forEach(clearTimeout);
        wind.stop();
        lfo.stop();
      },
    };
  }

  private stopAmbience() {
    this.ambience?.stop();
    this.ambience = null;
  }

  // ——— Effects ———
  play(cue: Cue) {
    if (!this.ctx || this.settings.muted || !this.settings.effects) return;
    const t = this.ctx.currentTime;
    const n = (f: number, d: number, o: Parameters<ForestAudio["note"]>[3] = {}) =>
      this.note(f, t, d, o);
    const at = (s: number) => t + s;
    switch (cue) {
      case "hover": {
        const now = performance.now();
        if (now - this.lastHover < 80) return;
        this.lastHover = now;
        n(2100, 0.05, { gain: 0.012 });
        return;
      }
      case "click":
        n(680, 0.07, { gain: 0.05, type: "triangle" });
        this.note(1020, at(0.012), 0.06, { gain: 0.02 });
        return;
      case "open":
        this.breath(t, 0.4, 600, 2400, 0.06);
        this.note(hz(74), at(0.08), 0.6, { gain: 0.03, bell: true, wet: 0.5 });
        return;
      case "page":
        this.breath(t, 0.32, 2500, 900, 0.07);
        return;
      case "choose":
        n(hz(69), 0.5, { gain: 0.06, bell: true, wet: 0.3 });
        return;
      case "begin":
        [62, 66, 69, 74].forEach((m, i) =>
          this.note(hz(m), at(i * 0.09), 1.4, { gain: 0.05, bell: true, wet: 0.6 }),
        );
        return;
      case "good":
        this.note(hz(76), t, 0.7, { gain: 0.045, bell: true, wet: 0.5 });
        this.note(hz(81), at(0.08), 0.9, { gain: 0.04, bell: true, wet: 0.5 });
        return;
      case "bad":
        this.note(hz(57), t, 0.5, { gain: 0.05, type: "triangle", slide: hz(55) });
        this.note(hz(52), at(0.14), 0.7, { gain: 0.045, type: "triangle" });
        return;
      case "glow":
        [74, 78, 81, 86, 90].forEach((m, i) =>
          this.note(hz(m), at(i * 0.06), 1.6, {
            gain: 0.035,
            bell: true,
            wet: 0.8,
            pan: (i - 2) * 0.2,
          }),
        );
        return;
      case "hurt":
        this.note(hz(55), t, 1.1, { gain: 0.05, slide: hz(50), attack: 0.03, wet: 0.4 });
        return;
      case "discover":
        this.breath(t, 0.5, 900, 3200, 0.05);
        [79, 83, 86].forEach((m, i) =>
          this.note(hz(m), at(0.1 + i * 0.08), 1.2, { gain: 0.035, bell: true, wet: 0.7 }),
        );
        return;
      case "invite":
        this.note(hz(67), t, 1, { gain: 0.05, bell: true, wet: 0.5 });
        this.note(hz(74), at(0.1), 1.2, { gain: 0.04, bell: true, wet: 0.5 });
        return;
      case "wake":
        [50, 57, 62, 66, 69, 74, 78, 81].forEach((m, i) =>
          this.note(hz(m), at(i * 0.16), 4, { gain: 0.05, bell: i > 2, attack: 0.2, wet: 0.8 }),
        );
        this.note(hz(38), t, 5, { gain: 0.12, attack: 0.8, type: "triangle" });
        return;
      case "dusk":
        [57, 53, 50, 45].forEach((m, i) =>
          this.note(hz(m), at(i * 0.35), 3, {
            gain: 0.05,
            attack: 0.3,
            type: "triangle",
            wet: 0.7,
          }),
        );
        return;
      case "badge":
        [74, 79, 83, 86].forEach((m, i) =>
          this.note(hz(m), at(i * 0.1), 2, { gain: 0.045, bell: true, wet: 0.8 }),
        );
        return;
      case "jump":
        n(320, 0.18, { gain: 0.05, slide: 620, type: "triangle" });
        return;
      case "spore": {
        const m = [74, 76, 79, 81, 83, 86][Math.floor(Math.random() * 6)];
        n(hz(m), 0.5, { gain: 0.05, bell: true, wet: 0.4 });
        return;
      }
      case "bump":
        n(140, 0.25, { gain: 0.09, slide: 70 });
        this.breath(t, 0.15, 400, 200, 0.06);
        return;
      case "finish":
        [62, 66, 69, 74, 78].forEach((m, i) =>
          this.note(hz(m), at(i * 0.11), 2, { gain: 0.05, bell: true, wet: 0.7 }),
        );
        return;
      case "tick":
        // The clock nudging: four dry clock ticks, tick-tock.
        [0, 1, 2, 3].forEach((i) =>
          this.note(i % 2 ? 1250 : 1650, at(i * 0.5), 0.05, { gain: 0.07, attack: 0.002, type: "square" }),
        );
        return;
    }
  }

  /** While you hold a mushroom: a soft shimmer that rises until you let go. */
  holdStart(seconds: number) {
    if (!this.ctx || this.settings.muted || !this.settings.effects) return;
    this.holdStop();
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(hz(62), t);
    osc.frequency.exponentialRampToValueAtTime(hz(74), t + seconds);
    const trem = ctx.createOscillator();
    trem.frequency.value = 9;
    const tremDepth = ctx.createGain();
    tremDepth.gain.value = 0.012;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.03, t + 0.2);
    trem.connect(tremDepth).connect(g.gain);
    osc.connect(g).connect(this.fxBus);
    osc.start(t);
    trem.start(t);
    this.hold = {
      stop: () => {
        const now = ctx.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0.0001, now, 0.05);
        osc.stop(now + 0.3);
        trem.stop(now + 0.3);
      },
    };
  }

  holdStop() {
    this.hold?.stop();
    this.hold = null;
  }
}

let engine: ForestAudio | null = null;

/** The one forest audio engine (browser only). */
export function forest() {
  if (!engine) {
    engine = new ForestAudio();
    // Development only: lets a tester check the sound from the console.
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined")
      (window as unknown as Record<string, unknown>).__forest = { engine, cue };
  }
  return engine;
}

/** Plays a cue if sound is available; safe to call anywhere, any time. */
export function cue(c: Cue) {
  if (typeof window === "undefined") return;
  forest().play(c);
}

/** The sound settings, live, for the settings page and mute button. */
export function useAudioSettings() {
  const a = forest();
  return useSyncExternalStore(a.subscribe, a.snapshot, () => DEFAULTS);
}

/** Starts sound on the first tap or key press anywhere on the page. */
export function unlockOnGesture() {
  if (typeof window === "undefined") return () => {};
  const go = () => forest().unlock();
  window.addEventListener("pointerdown", go);
  window.addEventListener("keydown", go);
  return () => {
    window.removeEventListener("pointerdown", go);
    window.removeEventListener("keydown", go);
  };
}
