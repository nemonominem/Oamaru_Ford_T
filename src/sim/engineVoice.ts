// The Model T's engine and bulb horn as generated sound (C-097 part 1). No sound files: short loops are computed once
// from the numbers below and played by the audio graph.
//
// Data in: rpm, throttle and gear from the simulation (VehicleState). Data out: one mono node per voice.
//
//   ENGINE_LAYERS -> renderEngineLayer() -> one looped stereo buffer per reference rpm
//       channel 0 = exhaust (firing pulses through the pipe's resonances), channel 1 = mechanism (tappets, coil
//       tremblers, timing gears, hood rattle; the 500-2000 Hz band)
//   EngineVoice: every loop runs at playbackRate = rpm / its own reference rpm, so all loops stay in step with the
//       crankshaft; the two nearest rpm are cross-faded. Load (throttle) opens the exhaust filter and lifts the
//       exhaust; the mechanism follows rpm. The planetary gears whine only while a band holds a drum (Low, Reverse).
//   BULB_HORN_SQUEEZES -> renderBulbHorn() -> one buffer per squeeze; playHorn() in audio.ts picks one, never the same
//       twice in a row.
//
// Target (MOOD.md section 2.0, "Sound target", measured from Gilles's reference videos): main tone near 120 Hz at
// cruise, about 40% of the energy in 500-2000 Hz, a soft firing pulse. tests/engineVoice.test.mjs holds the numbers.

import { mulberry, resonate, scaleToRms, VOICE_SAMPLE_RATE, type Resonance } from './soundSynth';
import { TRIUMPH } from './vehicles/triumphTable';

export { VOICE_SAMPLE_RATE };

/** What makes one kind of engine sound as it does. */
export interface EngineKind {
  /** How hard each cylinder pushes, in firing order; one entry per cylinder, each of which fires once in two turns. */
  cylinders: readonly number[];
  /** The puff of gas when the exhaust valve opens: at most so long, s, and at most that share of the gap between firings. */
  puffSec: number;
  puffShare: number;
  /** Contacts of a trembler coil that buzz before each firing; a magneto has none. */
  tremblers: number;
  exhaust: readonly Resonance[];
  mechanism: readonly Resonance[];
}

export interface EngineLayerSpec {
  /** The rpm this loop is rendered at; other rpm play it faster or slower. */
  rpm: number;
  /** Engine cycles before the loop repeats. */
  cycles: number;
  /** Uneven running, 0 to 1: how much firing strength and timing wander from cycle to cycle (the idle lope). */
  lope: number;
  /** Mechanism level against the exhaust in this loop. */
  mechanism: number;
}

/** Idle, cruise and flat out. The loops overlap by cross-fade, so each one's resonances stay near their true pitch. */
export const ENGINE_LAYERS: readonly EngineLayerSpec[] = [
  { rpm: 520, cycles: 16, lope: 1, mechanism: 1.05 },
  { rpm: 950, cycles: 20, lope: 0.45, mechanism: 1.3 },
  { rpm: 1700, cycles: 32, lope: 0.2, mechanism: 1.4 },
];

/** The Ford's four, firing 1-2-4-3: no two cylinders of a splash-oiled, single-carburettor engine are alike. */
export const FORD_FOUR: EngineKind = {
  cylinders: [1.0, 0.86, 1.08, 0.92],
  puffSec: 0.009,
  puffShare: 0.34,
  tremblers: 4,
  // Exhaust pipe and muffler: the body of the note sits at 120 Hz.
  exhaust: [[62, 1.6, 0.12], [122, 4, 0.75], [243, 2, 1.3], [410, 2, 1.1]],
  // Hood, pan and tappets: the clatter band.
  mechanism: [[640, 3, 0.8], [980, 4, 1], [1560, 5, 0.6], [2700, 3, 0.04]],
};

/**
 * One big cylinder of 550 cc with a magneto and a short pipe (the Triumph): one bang in two turns, so at 1,300 rpm about eleven a second, each
 * heard by itself. Its make-up is known, its sound is a guess: no recording has been measured.
 */
export const BIG_SINGLE: EngineKind = {
  cylinders: [1],
  puffSec: 0.012,
  puffShare: 0.34,
  tremblers: 0,
  exhaust: [[92, 1.8, 0.9], [185, 1.8, 1.1], [390, 1.6, 0.75], [820, 1.6, 0.25]],
  mechanism: [[1150, 4, 1], [2100, 4, 0.7], [3300, 3, 0.2]],
};

/**
 * Teeth of the drum gear each band holds (slow speed 21, reverse 30). The triple gears ride round on the flywheel, so
 * they mesh with a held drum gear this many times per crankshaft turn; in High the clutch locks the set and nothing
 * meshes. (21 against 33 gives the 2.75:1 low gear, 30 against 24 the 4:1 reverse.)
 */
export const HELD_DRUM_TEETH: Readonly<Record<string, number>> = { LOW: 21, REV: 30 };

/** One loop of the engine at the layer's rpm: [exhaust, mechanism], each at the same RMS before the layer's balance. */
export function renderEngineLayer(spec: EngineLayerSpec, sampleRate = VOICE_SAMPLE_RATE, kind = FORD_FOUR): [Float32Array, Float32Array] {
  const random = mulberry(0x1914 + spec.rpm);
  const firingGap = (120 / kind.cylinders.length / spec.rpm) * sampleRate; // samples between firings
  const firings = spec.cycles * kind.cylinders.length;
  const length = Math.round(firings * firingGap);
  const push = new Float32Array(length);
  const strike = new Float32Array(length);
  const add = (buf: Float32Array, at: number, v: number) => {
    buf[((at % length) + length) % length] += v;
  };

  let drift = 0;
  for (let k = 0; k < firings; k++) {
    // The mixture hunts: strength wanders slowly over the cycles, and now and then a weak one.
    drift = drift * 0.82 + (random() - 0.5) * 0.5;
    const weak = random() < 0.05 * spec.lope ? 0.45 : 1;
    const strength = kind.cylinders[k % kind.cylinders.length] * weak * (1 + spec.lope * drift);
    const at = Math.round((k + spec.lope * (random() - 0.5) * 0.1) * firingGap);
    // Exhaust: the valve opens on a puff of gas, soft-edged, a little ragged.
    const puff = Math.round(Math.min(firingGap * kind.puffShare, kind.puffSec * sampleRate));
    for (let i = 0; i < puff; i++) {
      const env = Math.sin((Math.PI * i) / puff) ** 2 * (1 - (0.6 * i) / puff);
      add(push, at + i, strength * env * (1 + (random() - 0.5) * 0.3));
    }
    // Mechanism: a trembler coil sparks (a short buzz of contacts), then an exhaust and an inlet tappet close.
    for (let s = 0; s < kind.tremblers; s++) add(strike, at - Math.round((0.004 - s * 0.0011) * sampleRate), 0.5 + random() * 0.3);
    for (const [phase, level] of [[0.31, 1], [0.72, 0.8]] as const) {
      const tap = at + Math.round((phase + (random() - 0.5) * 0.05) * firingGap);
      const hit = level * (0.7 + random() * 0.6);
      for (let i = 0; i < 0.004 * sampleRate; i++) add(strike, tap + i, hit * (random() * 2 - 1) * Math.exp(-i / (0.0011 * sampleRate)));
    }
  }
  // Timing gears, fan belt and hood sheet: a steady rustle that swells with every firing.
  for (let i = 0; i < length; i++) {
    const swell = 0.55 + 0.45 * Math.cos((2 * Math.PI * (i / firingGap - 0.15)) % (2 * Math.PI));
    strike[i] += (random() * 2 - 1) * 0.16 * swell;
  }
  // What is heard outside the pipe is the change of flow, not the flow: difference the puffs.
  const flowChange = push.map((v, i) => v - push[(i + length - 1) % length]);
  return [
    scaleToRms(resonate(flowChange, kind.exhaust, sampleRate, true), 0.2),
    scaleToRms(resonate(strike, kind.mechanism, sampleRate, true), 0.2 * spec.mechanism),
  ];
}

/** Cross-fade weight of each layer at an rpm (they add up to 1; the loops are in step, so amplitudes add). */
export function layerWeights(rpm: number, layers: readonly EngineLayerSpec[] = ENGINE_LAYERS): number[] {
  const last = layers.length - 1;
  return layers.map((layer, i) => {
    if (rpm <= layer.rpm) {
      if (i === 0) return 1;
      const below = layers[i - 1].rpm;
      return rpm <= below ? 0 : Math.log(rpm / below) / Math.log(layer.rpm / below);
    }
    if (i === last) return 1;
    const above = layers[i + 1].rpm;
    return rpm >= above ? 0 : Math.log(above / rpm) / Math.log(above / layer.rpm);
  });
}

export interface EngineVoiceInput {
  rpm: number;
  /** 0 to 1. */
  throttle: number;
  gear: string;
}

/** Everything the graph is set to for one state of the engine; pure, so tests can read it. */
export function engineVoiceTargets({ rpm, throttle, gear }: EngineVoiceInput) {
  const load = Math.max(0, Math.min(1, throttle));
  const teeth = HELD_DRUM_TEETH[gear] ?? 0;
  const turns = Math.max(0, rpm) / 60;
  return {
    /** Overall engine level (the gain telemetry reports as `engine`). */
    level: 0.22 + load * 0.2,
    weights: layerWeights(rpm),
    rates: ENGINE_LAYERS.map((l) => Math.max(120, rpm) / l.rpm), // same rpm for all, so they stay in step
    /** Exhaust: muffled on a closed throttle, open under load. */
    exhaustCutoffHz: 380 + load * 1100,
    exhaust: 1.05 + load * 0.45,
    mechanism: 0.62 + 0.3 * Math.min(1, rpm / 1800),
    whineHz: teeth > 0 ? teeth * turns : 0,
    whine: teeth > 0 ? Math.min(0.07, 0.012 + (rpm / 1800) * 0.045) : 0,
  };
}

/** The running engine in an audio context (live or offline). */
export class EngineVoice {
  readonly engineGain: GainNode;
  readonly whineGain: GainNode;
  private readonly ctx: BaseAudioContext;
  private readonly loops: { source: AudioBufferSourceNode; gain: GainNode }[];
  private readonly exhaustFilter: BiquadFilterNode;
  private readonly exhaustGain: GainNode;
  private readonly mechanismGain: GainNode;
  private readonly whine: OscillatorNode;
  private running = false;
  private silentFrom = 0;

  constructor(ctx: BaseAudioContext, output: AudioNode) {
    this.ctx = ctx;
    const gain = (value: number) => {
      const g = ctx.createGain();
      g.gain.value = value;
      return g;
    };
    this.engineGain = gain(0);
    this.engineGain.connect(output);
    this.exhaustFilter = ctx.createBiquadFilter();
    this.exhaustFilter.type = 'lowpass';
    this.exhaustFilter.frequency.value = 380;
    this.exhaustFilter.Q.value = 0.7;
    this.exhaustGain = gain(1.05);
    this.mechanismGain = gain(0.62);
    const split = ctx.createChannelSplitter(2);
    split.connect(this.exhaustFilter, 0);
    split.connect(this.mechanismGain, 1);
    this.exhaustFilter.connect(this.exhaustGain);
    this.exhaustGain.connect(this.engineGain);
    this.mechanismGain.connect(this.engineGain);

    this.loops = ENGINE_LAYERS.map((layer, i) => {
      const [exhaust, mechanism] = renderEngineLayer(layer);
      const buffer = ctx.createBuffer(2, exhaust.length, VOICE_SAMPLE_RATE);
      buffer.getChannelData(0).set(exhaust);
      buffer.getChannelData(1).set(mechanism);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = ENGINE_LAYERS[0].rpm / layer.rpm;
      const g = gain(i === 0 ? 1 : 0);
      source.connect(g);
      g.connect(split);
      return { source, gain: g };
    });
    // All loops start on the same crank position and are always given rates in the same ratio, so they stay in step.
    for (const { source } of this.loops) source.start(ctx.currentTime);

    this.whineGain = gain(0);
    this.whineGain.connect(output);
    this.whine = ctx.createOscillator();
    this.whine.type = 'triangle';
    this.whine.frequency.value = 210;
    this.whine.connect(this.whineGain);
    this.whine.start();
  }

  /** Follow the engine. `duck` scales the level under speech, `duckTau` is how fast it gets there (seconds). */
  update(input: EngineVoiceInput, duck = 1, duckTau = 0.12): void {
    const now = this.ctx.currentTime;
    const t = engineVoiceTargets(input);
    this.running = true;
    this.loops.forEach(({ source, gain }, i) => {
      source.playbackRate.setTargetAtTime(t.rates[i], now, 0.04);
      gain.gain.setTargetAtTime(t.weights[i], now, 0.05);
    });
    this.exhaustFilter.frequency.setTargetAtTime(t.exhaustCutoffHz, now, 0.05);
    this.exhaustGain.gain.setTargetAtTime(t.exhaust, now, 0.05);
    this.mechanismGain.gain.setTargetAtTime(t.mechanism, now, 0.05);
    this.engineGain.gain.setTargetAtTime(t.level * duck, now, duckTau);
    if (t.whineHz > 0) {
      this.whine.frequency.setTargetAtTime(t.whineHz, now, 0.05);
      this.whineGain.gain.setTargetAtTime(t.whine * duck, now, duckTau);
    } else {
      this.whineGain.gain.setTargetAtTime(0, now, 0.06);
    }
  }

  /** Engine off: run down and reach exact silence 0.12 s later; safe to call every frame. */
  stop(): void {
    const now = this.ctx.currentTime;
    const level = this.engineGain.gain;
    if (this.running) {
      this.running = false;
      this.silentFrom = now + 0.12;
      holdAt(level, now);
      level.linearRampToValueAtTime(0, this.silentFrom);
      level.setValueAtTime(0, this.silentFrom + 0.01);
      for (const { source } of this.loops) {
        const rate = source.playbackRate;
        const from = rate.value;
        holdAt(rate, now);
        rate.linearRampToValueAtTime(from * 0.25, this.silentFrom); // same factor for all: the loops stay in step
      }
      this.whineGain.gain.cancelScheduledValues(now);
      this.whineGain.gain.setValueAtTime(0, now);
    } else if (now >= this.silentFrom) {
      for (const g of [level, this.whineGain.gain]) {
        g.cancelScheduledValues(now);
        g.setValueAtTime(0, now);
      }
    }
  }

  dispose(): void {
    for (const { source } of this.loops) source.stop();
    this.whine.stop();
  }
}

/** One machine heard going by: a single loop, faster with its speed. Numbers for the Triumph in the Race. */
export const PASSING_SINGLE = {
  layer: { rpm: 1300, cycles: 24, lope: 0.45, mechanism: 0.35 },
  /** Turns of the crankshaft for one of the back wheel in top gear (a guess for a three-speed machine), and the wheel's radius, m. */
  gearing: 4.6,
  wheelRadius: TRIUMPH.wheel.radius,
  idleRpm: 620,
  /** Heard from so far, m; how loud beside it; and how fast it fades between (1 = in a straight line). */
  hearM: 42,
  level: 0.3,
  fade: 2.2,
} as const;

/** Pure, so that a test can read it: what the loop is set to for a machine `distM` away at `speedMps`. */
export function passingSingleTargets(distM: number, speedMps: number): { rate: number; level: number; cutoffHz: number } {
  const P = PASSING_SINGLE;
  const rpm = Math.max(P.idleRpm, (speedMps / (2 * Math.PI * P.wheelRadius)) * 60 * P.gearing);
  const near = Math.max(0, Math.min(1, 1 - (distM - 2) / (P.hearM - 2)));
  return { rate: rpm / P.layer.rpm, level: P.level * near ** P.fade, cutoffHz: 700 + 2600 * near };
}

/** The Triumph going by, in an audio context. */
export class PassingSingle {
  private readonly source: AudioBufferSourceNode;
  private readonly gain: GainNode;
  private readonly filter: BiquadFilterNode;
  private readonly panner: StereoPannerNode | null;

  constructor(private readonly ctx: BaseAudioContext, output: AudioNode) {
    const [exhaust, mechanism] = renderEngineLayer(PASSING_SINGLE.layer, VOICE_SAMPLE_RATE, BIG_SINGLE);
    const buffer = ctx.createBuffer(1, exhaust.length, VOICE_SAMPLE_RATE);
    buffer.getChannelData(0).set(exhaust.map((v, i) => v + mechanism[i]));
    this.source = ctx.createBufferSource();
    this.source.buffer = buffer;
    this.source.loop = true;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    this.source.connect(this.filter);
    this.filter.connect(this.gain);
    if (this.panner) {
      this.gain.connect(this.panner);
      this.panner.connect(output);
    } else this.gain.connect(output);
    this.source.start();
  }

  /** `at` is null when it is not out. */
  update(at: { distM: number; speedMps: number; pan: number } | null, duck = 1): void {
    const now = this.ctx.currentTime;
    const t = at && passingSingleTargets(at.distM, at.speedMps);
    this.gain.gain.setTargetAtTime(t ? t.level * duck : 0, now, 0.08);
    if (!at || !t) return;
    this.source.playbackRate.setTargetAtTime(t.rate, now, 0.12);
    this.filter.frequency.setTargetAtTime(t.cutoffHz, now, 0.1);
    this.panner?.pan.setTargetAtTime(at.pan, now, 0.1);
  }

  dispose(): void {
    this.source.stop();
  }
}

/** Freeze a parameter where its current ramp has got to. */
function holdAt(p: AudioParam, now: number): void {
  if (typeof p.cancelAndHoldAtTime === 'function') p.cancelAndHoldAtTime(now);
  else {
    const v = p.value;
    p.cancelScheduledValues(now);
    p.setValueAtTime(v, now);
  }
}

export interface HornSqueeze {
  /** Pitch of the reed once the bulb is pressed home, Hz. */
  hz: number;
  /** Seconds the hand presses. */
  press: number;
  /** How hard: brightness and how far the note jumps up at the start. */
  force: number;
}

/** Three ways a hand squeezes the rubber bulb: a plain honk, a short sharp one, a long one that sags at the end. */
export const BULB_HORN_SQUEEZES: readonly HornSqueeze[] = [
  { hz: 318, press: 0.3, force: 0.75 },
  { hz: 330, press: 0.2, force: 1 },
  { hz: 306, press: 0.42, force: 0.6 },
];

/** Resonances of the coiled brass tube and bell. */
const HORN_RESONANCES: readonly Resonance[] = [
  [330, 1.5, 0.16],
  [760, 2.5, 1],
  [1320, 4, 1],
  [2250, 4, 0.7],
];

/** One squeeze: a brass reed blown by the bulb, then the bulb sucking its air back. Peak 1. */
export function renderBulbHorn(squeeze: HornSqueeze, sampleRate = VOICE_SAMPLE_RATE): Float32Array {
  const random = mulberry(Math.round(squeeze.hz * 100));
  const { hz, press, force } = squeeze;
  const refill = 0.12;
  const reed = new Float32Array(Math.ceil((press + refill + 0.05) * sampleRate));
  let phase = 0;
  for (let i = 0; i < reed.length; i++) {
    const t = i / sampleRate;
    // Pressure: up in 25 ms, held, falling as the bulb empties.
    const up = Math.min(1, t / 0.025);
    const fall = t < press ? 1 - 0.35 * (t / press) ** 2 : Math.max(0, 0.65 * (1 - (t - press) / 0.045));
    const pressure = up * fall;
    // A reed speaks a little flat, jumps up to pitch, and sags with the pressure.
    phase += (hz * (0.84 + 0.16 * pressure + 0.03 * force * Math.exp(-t / 0.05))) / sampleRate;
    const s = Math.sin(2 * Math.PI * phase);
    const buzz = Math.tanh((2 + 4 * force) * (s - 0.35)) + 0.35; // the reed closes for part of each beat: rich, asymmetric
    const breath = (random() * 2 - 1) * (0.05 * pressure + (t > press && t < press + refill ? 0.035 : 0));
    reed[i] = pressure * buzz + breath;
  }
  const out = resonate(reed, HORN_RESONANCES, sampleRate, false);
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < out.length; i++) out[i] /= peak || 1;
  return out;
}

/**
 * Render a voice through the real audio graph, off line, to mono samples at VOICE_SAMPLE_RATE: an engine state held
 * for `seconds`, or one of the horn squeezes. For checks (`__oamaruQa.renderVoice`); levels are before the master bus.
 */
export async function renderVoiceOffline(what: EngineVoiceInput | { horn: number }, seconds = 2): Promise<number[]> {
  if ('horn' in what) return Array.from(renderBulbHorn(BULB_HORN_SQUEEZES[what.horn]));
  const settle = 1; // the parameters start at idle and glide to the asked state
  const ctx = new OfflineAudioContext(1, Math.round((settle + seconds) * VOICE_SAMPLE_RATE), VOICE_SAMPLE_RATE);
  new EngineVoice(ctx, ctx.destination).update(what);
  const rendered = await ctx.startRendering();
  return Array.from(rendered.getChannelData(0).subarray(settle * VOICE_SAMPLE_RATE));
}
