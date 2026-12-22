import { barNotes, midiToHz, STEP_SECONDS, STEPS_PER_BAR } from "./music";

/**
 * All the game's sound, synthesised with Web Audio (no audio files, like the art), in a sci-fi style:
 * laser pews, servo blips, metal clangs, digital chimes and zaps. Effects are short oscillator and
 * noise envelopes; music (synth bass, echoing lead, soft pad) is scheduled from music.ts. Uses the AudioContext Phaser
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
    // Space echo on the music: a feedback delay mixed in quietly
    const delay = ctx.createDelay(1);
    delay.delayTime.value = STEP_SECONDS * 3;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    const wet = ctx.createGain();
    wet.gain.value = 0.3;
    this.musicBus.connect(delay);
    delay.connect(feedback).connect(delay);
    delay.connect(wet).connect(this.master);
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
    opts: {
      type?: OscillatorType;
      gain?: number;
      to?: number;
      at?: number;
      attack?: number;
      bus?: Bus;
      filter?: number;
      /** Sweep the lowpass filter to this frequency over the note. */
      filterTo?: number;
      /** Wobble the pitch: rate in Hz, depth in Hz. */
      vibrato?: [number, number];
      /** Detune in cents (for chorus-like shimmer when layered). */
      detune?: number;
    } = {},
  ): void {
    if (!this.ready) return;
    const ctx = this.ctx!;
    const start = ctx.currentTime + (opts.at ?? 0);
    const osc = ctx.createOscillator();
    osc.type = opts.type ?? "sine";
    osc.frequency.setValueAtTime(freq, start);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, start + dur);
    if (opts.detune) osc.detune.value = opts.detune;
    if (opts.vibrato) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = opts.vibrato[0];
      depth.gain.value = opts.vibrato[1];
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(start);
      lfo.stop(start + dur + 0.05);
    }
    const env = ctx.createGain();
    const peak = opts.gain ?? 0.3;
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(peak, start + (opts.attack ?? 0.005));
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    let node: AudioNode = osc;
    if (opts.filter) {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(opts.filter, start);
      if (opts.filterTo) lp.frequency.exponentialRampToValueAtTime(opts.filterTo, start + dur);
      lp.Q.value = opts.filterTo ? 6 : 0.7;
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

  // --- Effects (sci-fi) -------------------------------------------------------------------------

  /** A struck metal plate: a few inharmonic partials that ring briefly. */
  private clang(base: number, gain: number): void {
    for (const [ratio, decay] of [[1, 0.35], [1.58, 0.25], [2.32, 0.18], [3.17, 0.12]]) {
      this.tone(base * ratio, decay, { type: "sine", gain: gain / ratio });
    }
    this.noise(0.05, { type: "highpass", freq: 3000, gain: gain * 0.5 });
  }

  /** The grapple launches: a pneumatic puff and a falling laser "pew". */
  throwHook(): void {
    this.noise(0.12, { type: "highpass", freq: 1800, to: 600, gain: 0.09, attack: 0.003 });
    this.tone(1400, 0.18, { type: "sawtooth", gain: 0.05, to: 320, filter: 3000 });
    this.tone(700, 0.08, { type: "sine", gain: 0.06, to: 1200 });
  }

  /** One blip of the winch servo while reeling; heavier loads blip lower and louder. */
  reelTick(strain: number): void {
    this.tone(900 - 450 * strain, 0.035, { type: "square", gain: 0.035 + 0.04 * strain, filter: 2400 });
  }

  /** The claw grabs something: treasure locks on, junk clangs, drones chirp. */
  grab(kind: "treasure" | "rock" | "creature"): void {
    if (kind === "rock") {
      this.clang(240, 0.36);
      return;
    }
    this.tone(120, 0.12, { type: "sine", gain: 0.28, to: 70 }); // magnetic clamp
    if (kind === "creature") {
      this.tone(900, 0.09, { type: "square", gain: 0.08, to: 1800, filter: 3000, at: 0.03 });
      this.tone(1600, 0.09, { type: "square", gain: 0.075, to: 700, filter: 3000, at: 0.11 });
    } else {
      this.tone(880, 0.07, { type: "sine", gain: 0.08, at: 0.03 });
      this.tone(1320, 0.12, { type: "sine", gain: 0.08, at: 0.09 });
    }
  }

  /** Credits in: a shimmering digital chime, brighter for bigger hauls. */
  coin(value: number): void {
    const lift = Math.min(1, value / 800);
    const f1 = 1318 + 300 * lift;
    for (const d of [-8, 8]) {
      this.tone(f1, 0.12, { type: "triangle", gain: 0.036, detune: d });
      this.tone(f1 * 1.5, 0.3, { type: "sine", gain: 0.032, at: 0.07, detune: d });
    }
  }

  /** A big haul or jackpot: a quick synth arpeggio. */
  fanfare(notes = [72, 76, 79, 84]): void {
    notes.forEach((m, i) => this.tone(midiToHz(m), 0.26, { type: "sawtooth", gain: 0.06, at: i * 0.07, filter: 2600, filterTo: 900 }));
  }

  /** Critical hit: a laser sparkle rising up. */
  crit(): void {
    this.tone(1800, 0.25, { type: "sine", gain: 0.09, to: 4200 });
    this.tone(2700, 0.3, { type: "triangle", gain: 0.05, to: 5200, at: 0.04 });
  }

  explosion(): void {
    this.noise(0.9, { type: "lowpass", freq: 2400, to: 90, gain: 0.36, attack: 0.002 });
    this.tone(80, 0.7, { type: "sine", gain: 0.36, to: 28 });
    this.noise(0.4, { type: "bandpass", freq: 5000, to: 1500, q: 0.5, gain: 0.12, at: 0.05 }); // crackle
  }

  /** Void eel: an electric zap. */
  bite(): void {
    this.tone(160, 0.35, { type: "sawtooth", gain: 0.24, filter: 2400, vibrato: [38, 70] });
    this.noise(0.3, { type: "bandpass", freq: 3200, q: 1.2, gain: 0.3 });
    this.tone(1200, 0.2, { type: "square", gain: 0.08, to: 200, filter: 3000 });
  }

  /** A geode cracks: a shower of glassy pings. */
  shatter(): void {
    for (let i = 0; i < 6; i++) this.tone(2200 + Math.random() * 2600, 0.3, { gain: 0.05, at: i * 0.035 });
    this.noise(0.15, { type: "highpass", freq: 5000, gain: 0.1 });
  }

  /** Too heavy: a "denied" double buzz. */
  tooHeavy(): void {
    this.tone(150, 0.09, { type: "square", gain: 0.18, filter: 900 });
    this.tone(150, 0.12, { type: "square", gain: 0.18, filter: 900, at: 0.12 });
  }

  /** Bounces off a wall or junk: a forcefield "bwong". */
  bounce(): void {
    this.tone(260, 0.22, { type: "sine", gain: 0.26, to: 720, vibrato: [18, 25] });
    this.noise(0.12, { type: "bandpass", freq: 1500, to: 3500, q: 3, gain: 0.12 });
  }

  /** Chain lightning: a crackling zap. */
  zap(): void {
    this.tone(1800, 0.22, { type: "sawtooth", gain: 0.1, to: 200, filter: 5000, vibrato: [60, 120] });
    this.noise(0.25, { type: "bandpass", freq: 3000, q: 0.7, gain: 0.2 });
  }

  /** Something appears (fountain, meteor shower, echo). */
  sparkle(): void {
    this.tone(1760, 0.14, { gain: 0.05, to: 2350 });
    this.tone(2637, 0.18, { gain: 0.04, at: 0.06 });
  }

  /** Active enhancement used: a power-up sweep. */
  power(): void {
    this.tone(180, 0.32, { type: "sawtooth", gain: 0.08, to: 900, filter: 600, filterTo: 4000 });
  }

  transformation(): void {
    [60, 64, 67, 72, 76].forEach((m, i) => this.tone(midiToHz(m), 0.7, { type: "sawtooth", gain: 0.05, at: i * 0.06, filter: 800, filterTo: 3500 }));
    this.noise(0.9, { type: "bandpass", freq: 600, to: 7000, q: 0.8, gain: 0.06, attack: 0.35 });
  }

  achievement(): void {
    this.fanfare([76, 79, 84]);
    this.tone(midiToHz(88), 0.6, { type: "sine", gain: 0.06, at: 0.22, vibrato: [6, 8] });
  }

  /** Last seconds of the level: a digital countdown beep (higher in the last 5). */
  tick(urgent: boolean): void {
    this.tone(urgent ? 1500 : 1000, 0.06, { type: "sine", gain: 0.24 });
  }

  /** Level start: the station computer boots. */
  levelStart(): void {
    this.tone(midiToHz(67), 0.12, { type: "sine", gain: 0.1 });
    this.tone(midiToHz(74), 0.12, { type: "sine", gain: 0.1, at: 0.1 });
    this.tone(midiToHz(79), 0.35, { type: "triangle", gain: 0.1, at: 0.2, vibrato: [5, 4] });
  }

  levelPassed(): void {
    this.fanfare([67, 72, 76, 79, 84]);
  }

  /** Game over: everything powers down. */
  gameOver(): void {
    this.tone(660, 1.1, { type: "sawtooth", gain: 0.1, to: 55, filter: 2400, filterTo: 200 });
    this.tone(440, 1.1, { type: "sine", gain: 0.06, to: 40 });
  }

  click(): void {
    this.tone(1200, 0.04, { type: "sine", gain: 0.07, to: 1500 });
  }

  hover(): void {
    this.tone(1800, 0.025, { type: "sine", gain: 0.02 });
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
      const t = (step: number) => at + step * STEP_SECONDS;
      // Synth bass: a filtered saw that opens a little on each note
      for (const n of bass) this.tone(midiToHz(n.midi), n.len * STEP_SECONDS, { type: "sawtooth", gain: 0.32, at: t(n.step), bus: "music", filter: 500, filterTo: 260 });
      // Lead: a soft triangle with a touch of vibrato (the music bus echoes it)
      for (const n of lead) this.tone(midiToHz(n.midi), n.len * STEP_SECONDS * 0.9, { type: "triangle", gain: 0.16, at: t(n.step), bus: "music", vibrato: [5, 3] });
      // Pad: the bar's root and fifth, held quietly, two octaves up
      const root = bass[0]?.midi ?? 45;
      for (const m of [root + 24, root + 31]) {
        this.tone(midiToHz(m), STEPS_PER_BAR * STEP_SECONDS, { type: "sine", gain: 0.035, at: t(0), attack: 0.6, bus: "music" });
      }
      for (const h of hats) this.noise(0.035, { type: "highpass", freq: 7000, gain: 0.12, at: at + h * STEP_SECONDS, bus: "music" });
      this.nextBarTime += STEPS_PER_BAR * STEP_SECONDS;
      this.bar++;
    }
  }
}

/** The game's one sound engine. */
export const sound = new Sound();
