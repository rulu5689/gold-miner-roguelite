import { barNotes, midiToHz, STEP_SECONDS, STEPS_PER_BAR } from "./music";

/**
 * All the game's sound, synthesised with Web Audio (no audio files, like the art). Effects are short
 * oscillator and noise envelopes; music is scheduled from music.ts. Uses the AudioContext Phaser
 * already unlocks on the first click or key press (attach it in BootScene). Without one (tests,
 * old browsers) every call does nothing.
 */

export interface Volumes {
  /** 0..1 each. */
  master: number;
  music: number;
  sfx: number;
}

type Bus = "sfx" | "music";
/** How loud music sits under the effects at the same slider value. */
const MUSIC_LEVEL = 0.32;
const LOOKAHEAD = 0.25;

class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noiseBuffer!: AudioBuffer;
  private volumes: Volumes = { master: 0.8, music: 0.5, sfx: 0.8 };
  private ducked = false;
  // Music state
  private songSeed = 0;
  private intensity: 0 | 1 = 0;
  private nextBarTime = 0;
  private bar = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  /** Use this AudioContext (Phaser's). Safe to call more than once. */
  attach(ctx: AudioContext | undefined | null): void {
    if (!ctx || this.ctx === ctx) return;
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.applyVolumes();
  }

  setVolumes(v: Volumes): void {
    this.volumes = { ...v };
    this.applyVolumes();
  }

  /** Quieter music behind menus. */
  duck(on: boolean): void {
    this.ducked = on;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.volumes.master, t, 0.03);
    this.sfxBus.gain.setTargetAtTime(this.volumes.sfx, t, 0.03);
    this.musicBus.gain.setTargetAtTime(this.volumes.music * MUSIC_LEVEL * (this.ducked ? 0.35 : 1), t, 0.08);
  }

  private get ready(): boolean {
    return this.ctx !== null && this.ctx.state === "running";
  }

  // --- Building blocks ---------------------------------------------------------------------------

  /** One oscillator note with a quick attack and exponential decay; `to` slides the pitch. */
  private tone(
    freq: number,
    dur: number,
    opts: { type?: OscillatorType; gain?: number; to?: number; at?: number; attack?: number; bus?: Bus; filter?: number } = {},
  ): void {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const start = ctx.currentTime + (opts.at ?? 0);
    const osc = ctx.createOscillator();
    osc.type = opts.type ?? "sine";
    osc.frequency.setValueAtTime(freq, start);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, start + dur);
    const env = ctx.createGain();
    const peak = opts.gain ?? 0.3;
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(peak, start + (opts.attack ?? 0.005));
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    let node: AudioNode = osc;
    if (opts.filter) {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = opts.filter;
      osc.connect(lp);
      node = lp;
    }
    node.connect(env).connect(opts.bus === "music" ? this.musicBus : this.sfxBus);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  /** A burst of filtered noise; `to` sweeps the filter. */
  private noise(
    dur: number,
    opts: { type?: BiquadFilterType; freq?: number; to?: number; q?: number; gain?: number; at?: number; bus?: Bus; attack?: number } = {},
  ): void {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const start = ctx.currentTime + (opts.at ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.type ?? "bandpass";
    filter.frequency.setValueAtTime(opts.freq ?? 1000, start);
    if (opts.to) filter.frequency.exponentialRampToValueAtTime(opts.to, start + dur);
    filter.Q.value = opts.q ?? 1;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(opts.gain ?? 0.3, start + (opts.attack ?? 0.005));
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter).connect(env).connect(opts.bus === "music" ? this.musicBus : this.sfxBus);
    src.start(start, Math.random() * 0.5);
    src.stop(start + dur + 0.05);
  }

  // --- Effects -----------------------------------------------------------------------------------

  /** The hook flies out: a whoosh. */
  throwHook(): void {
    this.noise(0.28, { freq: 600, to: 2400, q: 1.5, gain: 0.16, attack: 0.04 });
    this.tone(320, 0.12, { type: "triangle", gain: 0.06, to: 520 });
  }

  /** Harpoon Gun: it slides in and locks. */
  loadHarpoon(): void {
    this.noise(0.16, { freq: 1500, to: 3400, q: 3, gain: 0.12, attack: 0.03 });
    this.tone(190, 0.09, { type: "square", gain: 0.14, to: 120, at: 0.15, filter: 1400 });
    this.noise(0.05, { freq: 3200, q: 5, gain: 0.2, at: 0.15 });
    this.tone(1250, 0.14, { type: "triangle", gain: 0.06, to: 1180, at: 0.16 });
  }

  /** ... and off it goes: a dull crack, and the steel sings on its way. */
  shootHarpoon(): void {
    this.noise(0.12, { type: "lowpass", freq: 2600, to: 300, q: 0.7, gain: 0.5 });
    this.tone(150, 0.2, { type: "triangle", gain: 0.32, to: 46 });
    this.noise(0.34, { freq: 1800, to: 5200, q: 2.4, gain: 0.13, at: 0.02, attack: 0.03 });
    this.tone(2100, 0.42, { type: "sine", gain: 0.035, to: 2600, at: 0.03, attack: 0.02 });
  }

  /** One click of the winch while reeling; heavier loads click lower and louder. */
  reelTick(strain: number): void {
    this.noise(0.03, { freq: 2600 - 1500 * strain, q: 6, gain: 0.05 + 0.06 * strain });
  }

  /** The hook catches something. */
  grab(kind: "treasure" | "rock" | "creature"): void {
    if (kind === "rock") {
      this.tone(110, 0.16, { type: "triangle", gain: 0.3, to: 70 });
      this.noise(0.1, { type: "lowpass", freq: 700, gain: 0.18 });
    } else {
      this.tone(180, 0.1, { type: "triangle", gain: 0.25, to: 120 });
      this.tone(kind === "creature" ? 900 : 1320, 0.12, { type: "sine", gain: 0.08, at: 0.02 });
      if (kind === "creature") this.tone(700, 0.12, { type: "square", gain: 0.04, to: 1100, at: 0.04, filter: 2000 });
    }
  }

  /** Money in: a coin ding, brighter for bigger hauls. */
  coin(value: number): void {
    const lift = Math.min(1, value / 800);
    this.tone(1568 + 400 * lift, 0.09, { type: "square", gain: 0.06, filter: 4000 });
    this.tone(2093 + 500 * lift, 0.2, { type: "square", gain: 0.05, at: 0.07, filter: 4500 });
  }

  /** Something bought: the till's bell and drawer. */
  sold(): void {
    this.noise(0.05, { type: "highpass", freq: 3000, gain: 0.12 });
    this.tone(2349, 0.5, { type: "triangle", gain: 0.14, at: 0.05 });
    this.tone(3136, 0.55, { type: "triangle", gain: 0.1, at: 0.09 });
    this.noise(0.12, { type: "bandpass", freq: 700, q: 2, gain: 0.2, at: 0.16 });
  }

  /** Not possible. */
  nope(): void {
    this.tone(196, 0.1, { type: "square", gain: 0.07, filter: 900 });
    this.tone(155, 0.16, { type: "square", gain: 0.07, at: 0.1, filter: 900 });
  }

  /** A big haul or jackpot: a quick rising arpeggio. */
  fanfare(notes = [72, 76, 79, 84]): void {
    notes.forEach((m, i) => this.tone(midiToHz(m), 0.22, { type: "square", gain: 0.07, at: i * 0.07, filter: 3500 }));
  }

  /** One more thing on the same throw: a note higher each time. */
  combo(count: number): void {
    const scale = [0, 2, 4, 7, 9, 12, 14, 16];
    this.tone(midiToHz(74 + scale[Math.min(scale.length - 1, Math.max(0, count - 2))]), 0.16, { type: "triangle", gain: 0.12 });
  }

  /** Time's up: the bell at the mine. */
  bell(): void {
    for (const at of [0, 0.24]) for (const [f, gain] of [[1180, 0.1], [2360, 0.05], [3190, 0.035]]) this.tone(f, 0.7, { gain, at, attack: 0.002 });
  }

  crit(): void {
    this.tone(2637, 0.3, { type: "sine", gain: 0.1 });
    this.tone(3520, 0.35, { type: "sine", gain: 0.07, at: 0.05 });
  }

  /** Old Camera: click, and the shutter falls. */
  shutter(): void {
    this.noise(0.05, { type: "highpass", freq: 3500, gain: 0.3, attack: 0.001 });
    this.tone(1400, 0.04, { type: "square", gain: 0.06, to: 700 });
    this.noise(0.09, { type: "bandpass", freq: 1800, gain: 0.25, attack: 0.001, at: 0.09 });
  }

  /** The Sandworm swallows a whole haul: down it goes, and a burp. */
  gulp(): void {
    this.tone(260, 0.2, { type: "sine", gain: 0.34, to: 70 });
    this.tone(330, 0.16, { type: "sine", gain: 0.24, to: 85, at: 0.16 });
    this.tone(96, 0.42, { type: "sawtooth", gain: 0.17, to: 62, at: 0.62, attack: 0.03, filter: 520 });
    this.noise(0.36, { type: "bandpass", freq: 420, to: 210, q: 2.5, gain: 0.16, attack: 0.03, at: 0.64 });
  }

  explosion(): void {
    this.noise(0.9, { type: "lowpass", freq: 1800, to: 120, gain: 0.55, attack: 0.002 });
    this.tone(90, 0.6, { type: "sine", gain: 0.5, to: 35 });
  }

  /** A small, short pop (Blasting Cap's blast on every grab). */
  pop(): void {
    this.noise(0.25, { type: "lowpass", freq: 1600, to: 300, gain: 0.18, attack: 0.002 });
    this.tone(140, 0.18, { type: "sine", gain: 0.16, to: 60 });
  }

  /** Snake bite: a hiss and a sharp drop. */
  bite(): void {
    this.noise(0.35, { type: "highpass", freq: 4000, gain: 0.18, attack: 0.02 });
    this.tone(700, 0.25, { type: "sawtooth", gain: 0.08, to: 180, filter: 1800 });
  }

  /** The Rock Snake is about to dash. */
  hiss(): void {
    this.noise(0.5, { type: "bandpass", freq: 3200, to: 5200, q: 1.4, gain: 0.14, attack: 0.12 });
    this.noise(0.18, { type: "bandpass", freq: 900, to: 500, q: 2, gain: 0.08 });
  }

  /** The Nugget Burglar looks out of his burrow: a sneaky little cackle. */
  cackle(): void {
    [620, 700, 590, 680, 560].forEach((f, i) => this.tone(f, 0.09, { type: "sawtooth", gain: 0.05, to: f * 0.8, at: i * 0.085, filter: 1900 }));
  }

  /** ... and gets hit: a yelp, and loot clinking on the ground. */
  yelp(): void {
    this.tone(520, 0.22, { type: "sawtooth", gain: 0.09, to: 980, filter: 2400 });
    for (let i = 0; i < 4; i++) this.tone(2300 + Math.random() * 1200, 0.12, { gain: 0.05, at: 0.1 + i * 0.06 });
  }

  /** King Rex roars: he's about to do something. */
  roar(): void {
    this.noise(0.95, { type: "lowpass", freq: 1300, to: 240, q: 1.6, gain: 0.34, attack: 0.09 });
    this.tone(128, 0.9, { type: "sawtooth", gain: 0.2, to: 58, attack: 0.07, filter: 720 });
    this.tone(191, 0.7, { type: "sawtooth", gain: 0.08, to: 84, attack: 0.05, filter: 900 });
  }

  /** King Rex as a frog: a croak that was a roar once. */
  croak(): void {
    for (const [at, hz] of [[0, 118], [0.2, 156]]) {
      for (let k = 0; k < 6; k++) this.tone(hz + k * 5, 0.045, { type: "sawtooth", gain: 0.17, to: hz * 0.8, at: at + k * 0.024, attack: 0.002, filter: 1050 });
    }
  }

  /** ...as a crab: his claw clacks. */
  clack(times = 2): void {
    for (let k = 0; k < times; k++) {
      this.noise(0.04, { type: "bandpass", freq: 2300, q: 2.2, gain: 0.3, attack: 0.001, at: k * 0.13 });
      this.tone(980, 0.05, { type: "triangle", gain: 0.14, to: 520, at: k * 0.13, attack: 0.001 });
    }
  }

  /** ...and as a dragon: a gong, and the drums of a dragon dance. */
  gong(): void {
    for (const [hz, gain] of [[146, 0.16], [221, 0.08], [369, 0.05], [553, 0.025]]) this.tone(hz, 1.7, { gain, to: hz * 0.985, attack: 0.012 });
    [0.12, 0.3, 0.48, 0.57, 0.66].forEach((at, i) => this.tone(i === 4 ? 128 : 96, 0.16, { type: "triangle", gain: 0.24, to: 52, at, attack: 0.002 }));
  }

  /** ...its claws scratch along the ground. */
  scuttle(): void {
    for (let k = 0; k < 6; k++) this.noise(0.028, { type: "bandpass", freq: 1500 + Math.random() * 1200, q: 2, gain: 0.09, attack: 0.001, at: k * 0.075 });
  }

  /** A bone is about to tear off: the rope creaks for this long. */
  creak(seconds: number): void {
    for (let at = 0; at < seconds; at += 0.09) this.tone(90 + 90 * (at / seconds) + Math.random() * 20, 0.08, { type: "sawtooth", gain: 0.06, to: 150, at, filter: 900 });
  }

  /** His jaws snap shut. */
  snap(): void {
    this.noise(0.07, { type: "bandpass", freq: 1900, q: 1.2, gain: 0.34, attack: 0.001 });
    this.tone(210, 0.12, { type: "square", gain: 0.13, to: 80, filter: 900 });
  }

  /** Old bones knocking against each other. */
  bones(count = 5): void {
    for (let i = 0; i < count; i++) this.tone(620 + Math.random() * 760, 0.07, { type: "triangle", gain: 0.13, to: 420, at: i * 0.055 + Math.random() * 0.02, attack: 0.002 });
  }

  /** One more rock, on the way up: your heart, louder and harder the more is at stake (0..1). */
  heartbeat(stake: number): void {
    for (const [at, hz] of [[0, 62], [0.16, 52]] as const) this.tone(hz, 0.17, { type: "sine", gain: 0.3 + 0.3 * stake, to: hz * 0.62, at, attack: 0.008 });
  }

  /** The roof gives a little: timber creaks, and something trickles down. */
  groan(stake: number): void {
    this.tone(74 + Math.random() * 26, 0.55, { type: "sawtooth", gain: 0.05 + 0.05 * stake, to: 58, attack: 0.12, filter: 420 });
    this.noise(0.4, { type: "bandpass", freq: 2600, to: 1200, q: 1.5, gain: 0.03 + 0.05 * stake, attack: 0.05, at: 0.2 });
    if (Math.random() < 0.4 + stake) this.crack();
  }

  /** It all comes down. */
  collapse(): void {
    this.noise(2.2, { type: "lowpass", freq: 900, to: 90, gain: 0.7, attack: 0.03 });
    this.tone(56, 1.9, { type: "sine", gain: 0.5, to: 28, attack: 0.02 });
    for (let k = 0; k < 20; k++) this.noise(0.09 + Math.random() * 0.08, { type: "lowpass", freq: 500 + 900 * Math.random(), to: 120, gain: 0.22 + 0.2 * Math.random(), attack: 0.002, at: 0.08 + k * 0.07 + Math.random() * 0.05 });
    for (let k = 0; k < 7; k++) this.noise(0.05, { type: "bandpass", freq: 1500 + Math.random() * 1200, q: 2, gain: 0.1, attack: 0.001, at: 1.5 + k * 0.13 + Math.random() * 0.06 }); // the last pebbles
  }

  /** The pot is yours: coins pour out of it. */
  cashOut(): void {
    for (let k = 0; k < 12; k++) this.tone(1400 + Math.random() * 1300, 0.09, { type: "triangle", gain: 0.1, at: k * 0.05 + Math.random() * 0.02, attack: 0.002 });
    [72, 76, 79, 84].forEach((m, i) => this.tone(midiToHz(m), 0.3, { type: "square", gain: 0.06, at: 0.1 + i * 0.1, filter: 2400 }));
  }

  /** The ending: on the way home in the evening sun. */
  homeward(): void {
    const beat = 0.34;
    const tune: [at: number, midi: number, beats: number][] = [
      [0, 67, 1], [1, 72, 1.5], [2.5, 74, 0.5], [3, 76, 2], [5, 74, 1], [6, 72, 1], [7, 69, 2], [9, 67, 1], [10, 69, 1], [11, 72, 2], [13, 76, 1], [14, 74, 1.5], [15.5, 72, 0.5], [16, 74, 3],
      [20, 76, 1.5], [21.5, 77, 0.5], [22, 79, 2], [24, 76, 1], [25, 72, 1], [26, 81, 2], [28, 79, 1], [29, 76, 1], [30, 74, 1.5], [31.5, 71, 0.5], [32, 72, 4],
    ];
    const chords = [[48, 55, 64], [45, 52, 60], [41, 53, 60], [43, 55, 62], [43, 55, 59], [48, 55, 64], [41, 53, 60], [43, 55, 62], [48, 55, 64]];
    for (const [at, midi, beats] of tune) {
      this.tone(midiToHz(midi), beats * beat * 1.05, { type: "triangle", gain: 0.34, at: at * beat, attack: 0.02, bus: "music" });
      this.tone(midiToHz(midi + 12), beats * beat * 0.8, { type: "sine", gain: 0.07, at: at * beat, attack: 0.03, bus: "music" });
    }
    chords.forEach((notes, bar) => notes.forEach((midi, k) => [0, 2].forEach((half) => this.tone(midiToHz(midi), 2 * beat, { type: "triangle", gain: 0.13, at: (1 + bar * 4 + half + k * 0.34) * beat, attack: 0.01, bus: "music", filter: 1400 }))));
  }

  /** Good night. */
  lullaby(): void {
    [[0, 76], [0.5, 72], [1, 67], [1.9, 74], [2.4, 71], [2.9, 67], [3.9, 72], [3.9, 64], [3.9, 48]].forEach(([at, midi]) => this.tone(midiToHz(midi), 1.5, { type: "sine", gain: 0.2, at, attack: 0.03, bus: "music" }));
  }

  /** A cart on its rails goes by, for so many seconds. */
  rolling(seconds: number): void {
    this.noise(seconds, { type: "lowpass", freq: 420, to: 160, gain: 0.3, attack: 0.25 });
    for (let at = 0.1, gap = 0.11; at < seconds - 0.1; at += gap, gap *= 1.07) for (const late of [0, 0.045]) this.noise(0.05, { type: "bandpass", freq: 1700, q: 3, gain: 0.13, attack: 0.001, at: at + late });
  }

  /** A door creaks, and falls shut. */
  door(): void {
    this.tone(210, 0.5, { type: "sawtooth", gain: 0.05, to: 330, attack: 0.08, filter: 900 });
    this.noise(0.12, { type: "lowpass", freq: 500, to: 120, gain: 0.5, attack: 0.002, at: 0.72 });
  }

  /** Rock Hammer: stone cracks. */
  crack(): void {
    for (const at of [0, 0.07, 0.11]) this.noise(0.05, { type: "bandpass", freq: 1500 + Math.random() * 900, q: 1.5, gain: 0.3, attack: 0.001, at });
    this.tone(170, 0.14, { type: "triangle", gain: 0.12, to: 90 });
  }

  /** The golem's inner plates slide round its heart: stone on stone. */
  grind(): void {
    this.noise(0.34, { type: "bandpass", freq: 420, to: 260, q: 1.3, gain: 0.2, attack: 0.05 });
    this.tone(84, 0.3, { type: "sawtooth", gain: 0.05, to: 66, attack: 0.04, filter: 400 });
    this.noise(0.05, { type: "bandpass", freq: 900, q: 1.6, gain: 0.22, attack: 0.001, at: 0.33 }); // and they knock together
  }

  /** Orbiting Pebbles: stone knocks on something small. */
  pebble(): void {
    this.noise(0.04, { type: "bandpass", freq: 2600, q: 2, gain: 0.26, attack: 0.001 });
    this.tone(940, 0.07, { type: "triangle", gain: 0.16, to: 520, attack: 0.002 });
    this.tone(1320, 0.09, { type: "triangle", gain: 0.1, to: 760, at: 0.055, attack: 0.002 });
  }

  /** Phoenix: a rock goes up in flames. The bigger it is, the deeper the whoosh. */
  melt(radius: number): void {
    const deep = Math.min(1, radius / 50);
    this.noise(0.34 + 0.2 * deep, { type: "lowpass", freq: 2600 - 1200 * deep, to: 260, q: 0.9, gain: 0.26 + 0.1 * deep, attack: 0.012 });
    this.noise(0.55, { type: "highpass", freq: 5200, gain: 0.05, attack: 0.05, at: 0.08 }); // it hisses as it runs
    this.tone(240 - 110 * deep, 0.22, { type: "sine", gain: 0.12, to: 60 });
  }

  /** Snake Charmer: a few notes on the flute. */
  charm(): void {
    const tune: [freq: number, at: number, seconds: number][] = [[659, 0, 0.18], [698, 0.15, 0.13], [831, 0.26, 0.34], [698, 0.56, 0.14], [659, 0.68, 0.5]];
    for (const [freq, at, seconds] of tune) {
      this.tone(freq, seconds, { type: "triangle", gain: 0.15, at, attack: 0.035 });
      this.tone(freq * 2, seconds, { type: "sine", gain: 0.035, at, attack: 0.05 });
      this.noise(seconds, { type: "bandpass", freq: freq * 2, q: 3, gain: 0.025, attack: 0.03, at });
    }
  }

  /** Snake Boots: a big boot comes down, and the ground cracks. */
  stomp(): void {
    this.noise(0.05, { type: "highpass", freq: 1800, gain: 0.22, attack: 0.001 });
    this.noise(0.28, { type: "lowpass", freq: 900, to: 90, gain: 0.55, attack: 0.002 });
    this.tone(125, 0.42, { type: "sine", gain: 0.5, to: 34 });
    [0.05, 0.09, 0.15].forEach((at) => this.noise(0.05, { type: "bandpass", freq: 1100 + 900 * Math.random(), q: 2.5, gain: 0.12, attack: 0.001, at }));
  }

  /** Something big stood on a snake's tail: a squeak, and an angry hiss after it. */
  squeal(): void {
    this.tone(620, 0.11, { type: "triangle", gain: 0.15, to: 1500 });
    this.tone(1500, 0.2, { type: "triangle", gain: 0.13, to: 700, at: 0.1 });
    this.noise(0.4, { type: "bandpass", freq: 4200, to: 3000, q: 1.4, gain: 0.1, attack: 0.05, at: 0.2 });
  }

  /** Rubber Band: the rope snaps back. */
  twang(): void {
    this.tone(190, 0.55, { type: "sawtooth", gain: 0.14, to: 330, filter: 1700 });
    this.tone(196, 0.5, { type: "triangle", gain: 0.16, to: 150, at: 0.05 });
    this.noise(0.05, { type: "bandpass", freq: 2600, q: 1.2, gain: 0.3, attack: 0.001 });
  }

  /** The mule takes the rope: hee-haw! */
  heehaw(): void {
    this.tone(430, 0.24, { type: "sawtooth", gain: 0.11, to: 760, attack: 0.03, filter: 1700 });
    this.noise(0.2, { type: "bandpass", freq: 1500, q: 2, gain: 0.05, attack: 0.03 });
    this.tone(330, 0.36, { type: "sawtooth", gain: 0.15, to: 170, at: 0.25, attack: 0.03, filter: 1100 });
  }

  /** The magpie has seen something: chak-chak-chak. */
  chatter(): void {
    for (let i = 0; i < 4; i++) this.noise(0.045, { type: "bandpass", freq: 2500 - i * 130, q: 5, gain: 0.5, attack: 0.004, at: i * 0.075 });
    for (let i = 0; i < 4; i++) this.tone(1250 - i * 60, 0.04, { type: "square", gain: 0.035, to: 900, at: i * 0.075, filter: 3000 });
  }

  /** Gambler's Coin: off the thumb it goes... */
  flip(): void {
    this.tone(2950, 0.35, { gain: 0.07, to: 3300, attack: 0.002 });
    this.tone(4420, 0.22, { gain: 0.03, attack: 0.002 });
  }

  /** ...and comes down on heads or tails. */
  landed(heads: boolean): void {
    if (heads) [1568, 2093].forEach((f, i) => this.tone(f, 0.2, { type: "triangle", gain: 0.1, at: i * 0.08 }));
    else [523, 392].forEach((f, i) => this.tone(f, 0.18, { type: "triangle", gain: 0.12, at: i * 0.1 }));
  }

  /** Handbrake: iron on iron, and the drum slows down. */
  brake(): void {
    this.tone(1650, 0.42, { type: "sawtooth", gain: 0.05, to: 640, attack: 0.02, filter: 3800 });
    this.tone(1720, 0.4, { type: "square", gain: 0.025, to: 700, attack: 0.02, filter: 3200 });
    this.noise(0.4, { type: "bandpass", freq: 3600, to: 1400, q: 3, gain: 0.12, attack: 0.02 });
    this.tone(120, 0.12, { type: "square", gain: 0.12, to: 70, at: 0.38, filter: 700 });
  }

  /** Big Gus pulls his lever: a clank, and the belt whirs up. */
  lever(): void {
    this.noise(0.06, { type: "bandpass", freq: 1500, q: 1.4, gain: 0.3, attack: 0.001 });
    this.tone(190, 0.12, { type: "square", gain: 0.1, to: 120, filter: 900 });
    this.tone(120, 0.7, { type: "sawtooth", gain: 0.06, to: 330, at: 0.08, attack: 0.1, filter: 900 });
  }

  /** Rock in the works: the belt grinds to a halt. */
  jam(): void {
    this.noise(0.45, { type: "bandpass", freq: 900, to: 260, q: 2, gain: 0.26, attack: 0.01 });
    this.tone(300, 0.5, { type: "sawtooth", gain: 0.07, to: 60, filter: 1000 });
    this.tone(85, 0.14, { type: "square", gain: 0.14, to: 55, at: 0.44, filter: 500 });
  }

  /** Big Gus gets a bite: it drops in with a clang, and he chews. */
  munch(): void {
    this.tone(150, 0.28, { type: "triangle", gain: 0.2, to: 95 });
    this.noise(0.5, { type: "lowpass", freq: 900, to: 260, gain: 0.16, attack: 0.05 });
    for (const at of [0.22, 0.44, 0.66]) this.noise(0.09, { type: "bandpass", freq: 520, q: 1.8, gain: 0.2, attack: 0.004, at });
  }

  /** He coughs into his stovepipe. */
  cough(): void {
    for (const [at, gain] of [[0, 0.26], [0.2, 0.36]]) {
      this.noise(0.16, { type: "bandpass", freq: 480, to: 260, q: 1.3, gain, attack: 0.008, at });
      this.tone(120, 0.15, { type: "sawtooth", gain: gain * 0.4, to: 74, at, filter: 600 });
    }
  }

  /** Three or more alike burst on his belt; `chain`: the how many-th time in a row. */
  burst(chain: number): void {
    const up = 1.19 ** Math.min(5, chain - 1);
    [523, 659, 784].forEach((f, i) => this.tone(f * up, 0.16, { type: "triangle", gain: 0.13, at: i * 0.035 }));
    this.noise(0.14, { type: "highpass", freq: 3200, gain: 0.12, attack: 0.002 });
  }

  /** Safety Net: nothing on it, so it springs back. */
  boing(): void {
    this.tone(210, 0.32, { type: "triangle", gain: 0.13, to: 620, attack: 0.004 });
    this.tone(420, 0.2, { type: "sine", gain: 0.06, to: 980, at: 0.05 });
  }

  /** A crystal shatters: a shower of glassy pings. */
  shatter(): void {
    for (let i = 0; i < 6; i++) this.tone(2200 + Math.random() * 2600, 0.25, { gain: 0.05, at: i * 0.035 });
    this.noise(0.15, { type: "highpass", freq: 5000, gain: 0.1 });
  }

  tooHeavy(): void {
    this.tone(140, 0.25, { type: "square", gain: 0.08, to: 90, filter: 600 });
  }

  /** Bounces off a wall or rock: a little boing. */
  bounce(): void {
    this.tone(300, 0.18, { type: "sine", gain: 0.14, to: 620 });
  }

  /** Lightning: a crackling zap. */
  zap(): void {
    this.tone(1800, 0.22, { type: "sawtooth", gain: 0.07, to: 200, filter: 5000 });
    this.noise(0.25, { type: "bandpass", freq: 3000, q: 0.7, gain: 0.14 });
  }

  /** A bolt from the sky: a crack, then the thunder rolls off. */
  thunder(): void {
    this.noise(0.12, { type: "highpass", freq: 2200, gain: 0.3, attack: 0.001 });
    this.tone(1500, 0.16, { type: "sawtooth", gain: 0.08, to: 130, filter: 4200 });
    this.noise(0.5, { type: "lowpass", freq: 900, to: 160, gain: 0.3, at: 0.05, attack: 0.02 });
    this.noise(0.9, { type: "lowpass", freq: 260, to: 70, gain: 0.26, at: 0.3, attack: 0.12 });
  }

  /** The storm cloud is about to. */
  rumble(): void {
    this.noise(0.8, { type: "lowpass", freq: 90, to: 240, gain: 0.2, attack: 0.35 });
  }

  /** A magnet snatches something: a rising hum with a click, fuller for Magnetron. */
  magnet(strong: boolean): void {
    this.tone(strong ? 90 : 140, 0.18, { type: "sawtooth", gain: strong ? 0.09 : 0.05, to: strong ? 420 : 380, filter: 1800 });
    this.noise(0.05, { type: "bandpass", freq: 4200, q: 2, gain: strong ? 0.1 : 0.05, at: 0.13 });
  }

  /** Something appears (fountain, rain, echo). */
  sparkle(): void {
    this.tone(1760, 0.12, { gain: 0.05 });
    this.tone(2637, 0.16, { gain: 0.04, at: 0.06 });
  }

  /** Golden Soil: a nugget swells and rings. */
  grow(): void {
    this.tone(196, 0.55, { type: "triangle", gain: 0.13, to: 392, attack: 0.05 });
    [72, 76, 79, 84].forEach((m, i) => this.tone(midiToHz(m), 0.3, { type: "sine", gain: 0.07, at: 0.18 + i * 0.07 }));
  }

  /** Buzzer Beater: the horn of a sports hall. */
  buzzer(): void {
    for (const hz of [233, 294, 349]) this.tone(hz, 0.62, { type: "sawtooth", gain: 0.055, attack: 0.02, filter: 1500 });
  }

  /** Seismograph: the ground rolls, and everything in it rattles. */
  quake(): void {
    this.noise(1.7, { type: "lowpass", freq: 70, to: 260, gain: 0.6, attack: 0.12 });
    this.tone(48, 1.5, { type: "sine", gain: 0.42, to: 31, attack: 0.08 });
    for (let k = 0; k < 13; k++) this.noise(0.05, { type: "bandpass", freq: 500 + 1500 * Math.random(), q: 3, gain: 0.05 + 0.05 * Math.random(), attack: 0.002, at: 0.12 + k * 0.1 });
    for (let k = 0; k < 9; k++) this.noise(0.035, { type: "highpass", freq: 3400, gain: 0.05, attack: 0.001, at: 0.05 + k * 0.075 }); // the needle, scratching away
  }

  /** Lucky Dip: the light jumps to the next one. `far`: how far along the draw is, 0..1. */
  jump(far: number): void {
    this.tone(620 + 420 * far, 0.07, { type: "square", gain: 0.045, attack: 0.002, filter: 2600 });
    this.tone(1240 + 840 * far, 0.05, { gain: 0.04, attack: 0.002 });
  }

  /** ...and stops: at something good, or at a rock. */
  drawn(good: boolean): void {
    if (good) [72, 76, 79, 84, 88].forEach((m, i) => this.tone(midiToHz(m), 0.34, { type: "triangle", gain: 0.12, at: i * 0.06 }));
    else [311, 294, 277, 196].forEach((hz, i) => this.tone(hz, i === 3 ? 0.42 : 0.15, { type: "sawtooth", gain: 0.06, at: i * 0.13, attack: 0.02, filter: 1100 }));
  }

  /** The Mole Sapper heaves: the shovel bites, earth slides, and up it goes. */
  heave(): void {
    this.noise(0.09, { type: "bandpass", freq: 2100, to: 900, q: 1.4, gain: 0.16, attack: 0.003 });
    this.noise(0.42, { type: "lowpass", freq: 260, to: 900, gain: 0.2, attack: 0.12, at: 0.12 });
    this.tone(120, 0.3, { type: "triangle", gain: 0.12, to: 235, attack: 0.05, at: 0.16 });
  }

  /** A keg lands: wood on earth, and something in it rolls. */
  thud(): void {
    this.noise(0.12, { type: "lowpass", freq: 700, to: 140, gain: 0.36, attack: 0.002 });
    this.tone(150, 0.14, { type: "triangle", gain: 0.2, to: 70 });
  }

  /** Pact of Echoes: a card, and its echo. */
  echo(): void {
    for (const [k, gain] of [0.075, 0.04, 0.02].entries()) {
      this.tone(740, 0.5, { type: "triangle", gain, at: k * 0.17, attack: 0.02, to: 1109 });
      this.tone(1480, 0.4, { gain: gain * 0.4, at: k * 0.17, attack: 0.03 });
    }
  }

  /** Active enhancement used. */
  power(): void {
    this.tone(440, 0.25, { type: "triangle", gain: 0.12, to: 880 });
  }

  /** Momentum lost: the winch runs down. */
  windDown(): void {
    this.tone(392, 0.36, { type: "triangle", gain: 0.1, to: 150 });
    this.noise(0.3, { type: "bandpass", freq: 1500, to: 300, q: 1, gain: 0.05 });
  }

  transformation(): void {
    [60, 64, 67, 72, 76].forEach((m, i) => this.tone(midiToHz(m), 0.6, { type: "triangle", gain: 0.09, at: i * 0.06 }));
    this.noise(0.8, { type: "bandpass", freq: 800, to: 6000, q: 0.8, gain: 0.06, attack: 0.3 });
  }

  achievement(): void {
    this.fanfare([76, 79, 84]);
    this.tone(midiToHz(88), 0.5, { type: "sine", gain: 0.06, at: 0.22 });
  }

  /** Last seconds of the level: a wooden tick (higher in the last 5). */
  tick(urgent: boolean): void {
    this.tone(urgent ? 1400 : 1000, 0.05, { type: "square", gain: 0.05, filter: 3000 });
  }

  levelStart(): void {
    this.tone(midiToHz(64), 0.15, { type: "triangle", gain: 0.12 });
    this.tone(midiToHz(71), 0.3, { type: "triangle", gain: 0.12, at: 0.12 });
  }

  levelPassed(): void {
    this.fanfare([67, 72, 76, 79, 84]);
  }

  gameOver(): void {
    [64, 60, 57, 52].forEach((m, i) => this.tone(midiToHz(m), 0.35, { type: "triangle", gain: 0.12, at: i * 0.16 }));
  }

  click(): void {
    this.tone(880, 0.05, { type: "triangle", gain: 0.08 });
  }

  hover(): void {
    this.tone(1200, 0.03, { type: "sine", gain: 0.025 });
  }

  // --- Music -------------------------------------------------------------------------------------

  startMusic(seed: number): void {
    this.stopMusic();
    this.songSeed = seed;
    this.intensity = 0;
    this.bar = 0;
    if (!this.ctx) return;
    this.nextBarTime = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 60);
  }

  setIntensity(level: 0 | 1): void {
    this.intensity = level;
  }

  stopMusic(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    if (!this.ctx || this.ctx.state !== "running") return;
    while (this.nextBarTime < this.ctx.currentTime + LOOKAHEAD) {
      const at = this.nextBarTime - this.ctx.currentTime;
      const { bass, lead, hats } = barNotes(this.songSeed, this.bar, this.intensity);
      for (const n of bass) this.tone(midiToHz(n.midi), n.len * STEP_SECONDS, { type: "triangle", gain: 0.5, at: at + n.step * STEP_SECONDS, bus: "music", filter: 900 });
      for (const n of lead) this.tone(midiToHz(n.midi), n.len * STEP_SECONDS * 0.9, { type: "square", gain: 0.12, at: at + n.step * STEP_SECONDS, bus: "music", filter: 2200 });
      for (const h of hats) this.noise(0.035, { type: "highpass", freq: 7000, gain: 0.12, at: at + h * STEP_SECONDS, bus: "music" });
      this.nextBarTime += STEPS_PER_BAR * STEP_SECONDS;
      this.bar++;
    }
  }
}

/** The game's one sound engine. */
export const sound = new Sound();
