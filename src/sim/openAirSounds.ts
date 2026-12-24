// Sounds from beyond the street (C-153): the sea, the gulls over it, and dogs out of sight. All generated
// (openAirSynth.ts); audio.ts only creates an OpenAir and calls update() once a frame. The street itself (hooves, iron
// tyres, bells, the dog that barks at the car) is streetSounds.ts; this file starts where that one stops.
//
//   where the water is (findWater over the terrain) ─┐
//   wind and rain (the weather of the day) ──────────┼─> Air (one set of numbers) ─> OPEN_AIR (table) ─> bus
//   hour, weekday and place (streetSounds.ts) ───────┘
//
// Three rules. The sea is heard where the sea is: its level, its side and its dullness come from the distance and the
// bearing to the nearest water, never from a zone drawn by hand. A wave is an event with a beginning and an end, not a
// level: near water laps (short, often), the open shore breaks (long, every several seconds), and a low roar joins
// them. And nothing here repeats itself twice running: each sounding takes another variant than the last.
import { renderBreaker, renderGull, renderHowl, renderLap, renderSteamWhistle, renderSurfBed, renderWhistle } from './openAirSynth';
import { mulberry, VOICE_SAMPLE_RATE } from './soundSynth';
import { placeWeights, streetRhythm, type Place, type StreetRhythm } from './streetSounds';
import { renderBark, renderBlock } from './streetSoundSynth';
import { MOORED_STEAMER_SPEC } from './terrain';
import type { SurfaceType } from './types';

/** The most single sounds from here at once (the loop is not counted). */
export const OPEN_AIR_LIMIT = 8;

// ---------------------------------------------------------------------------------------------------------- tables

export type OpenAirSoundId = 'breaker' | 'lap' | 'surfBed' | 'gull' | 'creak' | 'steamWhistle' | 'farBark' | 'howl' | 'whistle';

interface OpenAirSoundSpec {
  source: string;
  /** One is picked at each sounding, never the same twice in a row. A loop has one. */
  variants: number;
  loop: boolean;
  render: (variant: number) => Float32Array;
}

export const OPEN_AIR_SOUNDS: Readonly<Record<OpenAirSoundId, OpenAirSoundSpec>> = {
  breaker: { source: 'a wave breaking on the open shore', variants: 4, loop: false, render: renderBreaker },
  lap: { source: 'harbour water on piles and quay wall', variants: 4, loop: false, render: renderLap },
  surfBed: { source: 'the open sea, far', variants: 1, loop: true, render: renderSurfBed },
  gull: { source: 'a gull: long call, mew or alarm', variants: 6, loop: false, render: renderGull },
  // The street's block and tackle (streetSoundSynth.ts) played slow: the same sticking and slipping, on a thicker rope.
  creak: { source: "the moored steamer's hawsers", variants: 2, loop: false, render: renderBlock },
  steamWhistle: { source: "the steamer's whistle", variants: 3, loop: false, render: renderSteamWhistle },
  // The street's own bark (streetSoundSynth.ts), so a far dog is the same animal as a near one, only duller.
  farBark: { source: 'a dog out of sight', variants: 4, loop: false, render: renderBark },
  howl: { source: 'a dog howling at night', variants: 3, loop: false, render: renderHowl },
  whistle: { source: "a shepherd's whistle to his dog", variants: 3, loop: false, render: renderWhistle },
};

const rendered = new Map<string, Float32Array>();
/** The samples of one variant: computed once, however many audio graphs ask (the game's, and each offline check). */
function samplesOf(id: OpenAirSoundId, variant: number): Float32Array {
  const name = `${id}/${variant}`;
  let samples = rendered.get(name);
  if (!samples) {
    samples = OPEN_AIR_SOUNDS[id].render(variant);
    rendered.set(name, samples);
  }
  return samples;
}

/** Everything a call may depend on, worked out once a frame. */
export interface Air {
  sea: {
    /** Metres to the nearest water; Infinity with none in reach. */
    distM: number;
    /** Which side it lies on, -1 left to 1 right; 0 with water all round. */
    pan: number;
    /** Share of the compass with water within WATER_AROUND_M: over 0.6 on a wharf. */
    around: number;
  };
  /** The steamer moored at Sumpter Wharf (terrain.ts): metres to her, and her side. */
  ship: { distM: number; pan: number };
  /** How rough the sea is: 0.45 in a flat calm, 1 in a fresh breeze, 1.3 in a gale. */
  seaState: number;
  rain: boolean;
  /** Daylight, 0 to 1: the sun of the day and season where the weather gives it, the clock's otherwise. */
  light: number;
  rhythm: StreetRhythm;
  here: Record<Place, number>;
  /** The dog barking at the car, as the traffic reports it. */
  dog: { strength: number; pan: number };
}

type Range = readonly [number, number];

interface CallSpec {
  name: string;
  sound: OpenAirSoundId;
  /** Seconds from one sounding to the next, least and most. A loop and a call that only follows another have none. */
  every?: Range;
  /** Sounds in answer to this, and then rests for `every`. */
  on?: 'dogAtTheCar';
  /** Share of the soundings that happen, 0 to 1: fewer at a quiet hour, not fainter ones. */
  chance: (a: Air) => number;
  /** Gain; under 0.002 it does not sound. */
  level: (a: Air) => number;
  /** How far off it seems: everything above this many Hz is lost on the way. */
  cutoffHz: (a: Air) => number;
  /** -1 left to 1 right; `side` is a fresh number from -1 to 1. */
  pan: (a: Air, side: number) => number;
  /** Speed it is played at, least and most: another gull, another dog. */
  rate?: Range;
  /** Seconds before it sounds: an answer takes its time. */
  wait?: Range;
  /** Several in one go: how many, and the seconds between them. */
  run?: { count: Range; gap: Range };
  /** The call that follows it, from the same side. */
  then?: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** 1 at the thing itself, 0 from `reach` metres on. */
export const near = (d: number, reach: number): number => Math.max(0, 1 - d / reach) ** 2;

const SEA_REACH_M = 320;
const LAP_REACH_M = 45;

/** Sea state from the wind (m/s). */
export const seaStateFor = (windMps: number): number => clamp(0.45 + windMps / 14, 0.45, 1.3);

export const OPEN_AIR: readonly CallSpec[] = [
  // The sea: MOOD.md 2.3 "swell against the piles", 2.6 "sea noise from below", 2.7 "distant surf toward the coast".
  {
    name: 'the sea, far',
    sound: 'surfBed',
    chance: () => 1,
    level: (a) => 0.09 * a.seaState * near(a.sea.distM, SEA_REACH_M),
    cutoffHz: (a) => 450 + 1800 * near(a.sea.distM, 150),
    pan: (a) => 0.5 * a.sea.pan,
  },
  {
    // The breakwater takes the open sea, so a breaker is never close: it stays dull even from the quay.
    name: 'a wave breaking',
    sound: 'breaker',
    every: [6.5, 10.5],
    chance: (a) => 0.55 + 0.45 * a.seaState,
    level: (a) => 0.2 * a.seaState * near(a.sea.distM, SEA_REACH_M),
    cutoffHz: (a) => 600 + 1900 * near(a.sea.distM, 200),
    pan: (a, side) => 0.7 * a.sea.pan + 0.25 * side,
  },
  {
    name: 'water on the piles',
    sound: 'lap',
    every: [2.2, 4.8],
    chance: () => 0.9,
    // Only where there are piles and a quay wall to lap against: the hill road hears the sea from below, as breakers.
    level: (a) => 0.12 * (0.6 + 0.4 * Math.min(1, a.seaState)) * near(a.sea.distM, LAP_REACH_M) * a.here.harbour,
    cutoffHz: () => 6500,
    pan: (a, side) => (a.sea.around > 0.6 ? 0.8 * side : a.sea.pan + 0.3 * side),
    rate: [0.9, 1.12],
  },
  // Gulls: MOOD.md 2.1 "gulls carried up from the harbour", 2.2 "the sea and gulls closer", 2.3 "gulls in numbers".
  {
    name: 'a gull',
    sound: 'gull',
    every: [4, 13],
    chance: (a) => a.light * (a.rain ? 0.35 : 1) * (0.2 + 0.8 * near(a.sea.distM, 260)),
    level: (a) => 0.02 + 0.07 * near(a.sea.distM, 140),
    cutoffHz: (a) => 2200 + 6000 * near(a.sea.distM, 140),
    pan: (a, side) => 0.5 * a.sea.pan + 0.7 * side,
    rate: [0.94, 1.07],
  },
  // The moored steamer: MOOD.md 2.3 "hawsers creaking, a steamer's whistle".
  {
    // She works at her ropes with the swell: only heard alongside.
    name: 'hawsers creaking',
    sound: 'creak',
    every: [5, 14],
    chance: (a) => 0.45 + 0.45 * Math.min(1, a.seaState),
    level: (a) => 0.07 * near(a.ship.distM, 45),
    cutoffHz: () => 5000,
    pan: (a, side) => a.ship.pan + 0.2 * side,
    rate: [0.6, 0.8],
  },
  {
    // Now and then, not on a timer of half a minute: a ship whistles when she has reason to. Heard over the whole town.
    name: "the steamer's whistle",
    sound: 'steamWhistle',
    every: [150, 420],
    chance: (a) => 0.35 + 0.65 * a.light,
    level: (a) => 0.11 * near(a.ship.distM, 900),
    cutoffHz: (a) => 900 + 3000 * near(a.ship.distM, 300),
    pan: (a) => a.ship.pan,
  },
  // Dogs out of sight: MOOD.md 2.1 "a dog barking", 2.5 "a dog in the street", 2.7 "a dog's whistle and bark".
  {
    // One dog barks at the car; another, streets away on the other side, takes it up.
    name: 'a dog answering',
    sound: 'farBark',
    on: 'dogAtTheCar',
    every: [10, 22],
    chance: () => 0.75,
    level: () => 0.04,
    cutoffHz: () => 1700,
    pan: (a, side) => -Math.sign(a.dog.pan || side) * (0.4 + 0.5 * Math.abs(side)),
    rate: [0.82, 1.18],
    wait: [1.1, 2.6],
    run: { count: [2, 4], gap: [0.32, 0.6] },
  },
  {
    name: 'a dog howling',
    sound: 'howl',
    every: [45, 130],
    chance: (a) => a.rhythm.night * Math.max(a.here.homes, 0.8 * a.here.hill, 0.3 * a.here.stores),
    level: () => 0.028,
    cutoffHz: () => 1500,
    pan: (_, side) => 0.8 * side,
    rate: [0.92, 1.08],
  },
  {
    // A man working a dog on the hill paddocks: the whistle carries, the dog answers it.
    name: "a shepherd's whistle",
    sound: 'whistle',
    every: [35, 95],
    chance: (a) => a.here.hill * Math.min(a.light, Math.max(a.rhythm.work, 0.25)),
    level: () => 0.03,
    cutoffHz: () => 4200,
    pan: (_, side) => 0.8 * side,
    then: 'his dog',
  },
  {
    name: 'his dog',
    sound: 'farBark',
    chance: () => 0.8,
    level: () => 0.04,
    cutoffHz: () => 2000,
    pan: (_, side) => 0.8 * side,
    rate: [0.95, 1.15],
    wait: [0.8, 1.7],
    run: { count: [1, 3], gap: [0.3, 0.55] },
  },
];

// ----------------------------------------------------------------------------------------------------------- rules

const WATER_RINGS_M = [3, 8, 15, 25, 38, 55, 80, 115, 160, 220, 300] as const;
const WATER_BEARINGS = 16;
const WATER_AROUND_M = 25;

export interface Water {
  distM: number;
  /** Unit vector toward it (0, 0 with none). */
  dirX: number;
  dirZ: number;
  around: number;
}

/** The nearest water to a point: looked for along WATER_BEARINGS bearings, ring by ring out to the last of WATER_RINGS_M. */
export function findWater(x: number, z: number, surfaceAt: (x: number, z: number) => SurfaceType): Water {
  let distM = Infinity;
  let close = 0;
  const reached: { d: number; ux: number; uz: number }[] = [];
  for (let b = 0; b < WATER_BEARINGS; b++) {
    const angle = (2 * Math.PI * b) / WATER_BEARINGS;
    const ux = Math.cos(angle);
    const uz = Math.sin(angle);
    const wet = (r: number) => surfaceAt(x + ux * r, z + uz * r) === 'water';
    const ring = WATER_RINGS_M.findIndex(wet);
    if (ring < 0) continue;
    // Between the last dry ring and the first wet one, halved until the shore is known to within a few metres.
    let dry = ring > 0 ? WATER_RINGS_M[ring - 1] : 0;
    let d: number = WATER_RINGS_M[ring];
    for (let step = 0; step < 5; step++) {
      const mid = (dry + d) / 2;
      if (wet(mid)) d = mid;
      else dry = mid;
    }
    reached.push({ d, ux, uz });
    distM = Math.min(distM, d);
    if (d <= WATER_AROUND_M) close++;
  }
  // The bearing is the middle of every bearing about as near as the nearest, so it does not jump from one to the next.
  let dirX = 0;
  let dirZ = 0;
  for (const r of reached) {
    if (r.d <= distM * 1.5) {
      dirX += r.ux;
      dirZ += r.uz;
    }
  }
  const length = Math.hypot(dirX, dirZ);
  return { distM, dirX: length > 1e-6 ? dirX / length : 0, dirZ: length > 1e-6 ? dirZ / length : 0, around: close / WATER_BEARINGS };
}

export interface OpenAirInput {
  listener: { x: number; z: number; yaw: number };
  hour: number;
  weekday: string;
  windMps: number;
  raining: boolean;
  /** Daylight from the sun of this day and season, 0 to 1; left out, the clock's daylight is used. */
  sun?: number;
  surfaceAt: (x: number, z: number) => SurfaceType;
  /** The dog barking at the car, as the traffic reports it: how strongly (distance included), and from which side. */
  dog?: { strength: number; pan: number };
}

/** The numbers every call reads. `water` is found by findWater. */
export function airFor(input: Omit<OpenAirInput, 'surfaceAt'>, water: Water): Air {
  const { x, z, yaw } = input.listener;
  // The driver's right, as streetSounds.ts has it.
  const side = water.dirX * -Math.cos(yaw) + water.dirZ * Math.sin(yaw);
  const rhythm = streetRhythm(input.hour, input.weekday);
  const shipX = MOORED_STEAMER_SPEC.x - x;
  const shipZ = MOORED_STEAMER_SPEC.z - z;
  const shipM = Math.hypot(shipX, shipZ);
  return {
    ship: { distM: shipM, pan: clamp((shipX * -Math.cos(yaw) + shipZ * Math.sin(yaw)) / Math.max(5, shipM), -0.95, 0.95) },
    sea: { distM: water.distM, pan: side * (1 - Math.max(0, 2 * water.around - 1)), around: water.around },
    seaState: seaStateFor(input.windMps),
    rain: input.raining,
    light: input.sun ?? rhythm.daylight,
    rhythm,
    here: placeWeights(x, z),
    dog: input.dog ?? { strength: 0, pan: 0 },
  };
}

// ----------------------------------------------------------------------------------------------------------- graph

interface Live {
  call: string;
  id: OpenAirSoundId;
  loud: number;
  from: number;
  until: number;
  source: AudioBufferSourceNode;
}
interface Bed {
  source: AudioBufferSourceNode;
  level: GainNode;
  filter: BiquadFilterNode;
  panner: StereoPannerNode | null;
  loud: number;
}

const PROBE_AGAIN_M = 4;
const DOG_HEARD = 0.08;

export class OpenAir {
  /** Everything from here goes through this; ducked under speech. */
  readonly bus: GainNode;
  private readonly ctx: BaseAudioContext;
  private readonly buffers = new Map<OpenAirSoundId, AudioBuffer[]>();
  private readonly lastVariant = new Map<OpenAirSoundId, number>();
  private readonly beds = new Map<CallSpec, Bed>();
  private live: Live[] = [];
  private readonly nextAt: number[];
  private lastNow = -1;
  private probe: { x: number; z: number; water: Water } | null = null;
  private readonly random = mulberry(0x0a12);

  constructor(ctx: BaseAudioContext, output: AudioNode) {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = 1;
    this.bus.connect(output);
    for (const [id, spec] of Object.entries(OPEN_AIR_SOUNDS) as [OpenAirSoundId, OpenAirSoundSpec][]) {
      this.buffers.set(
        id,
        Array.from({ length: spec.variants }, (_, v) => {
          const samples = samplesOf(id, v);
          const buffer = ctx.createBuffer(1, samples.length, VOICE_SAMPLE_RATE);
          buffer.getChannelData(0).set(samples);
          return buffer;
        })
      );
    }
    // The first of each comes soon, so a place is itself within seconds of arriving.
    this.nextAt = OPEN_AIR.map((c) => ctx.currentTime + (c.every && !c.on ? this.random() * c.every[0] : 0));
  }

  /** What sounds now: for telemetry and tests. */
  playing(): { call: string; id: OpenAirSoundId; loud: number }[] {
    const now = this.ctx.currentTime;
    return [
      ...[...this.beds].filter(([, b]) => b.loud >= 0.002).map(([c, b]) => ({ call: c.name, id: c.sound, loud: b.loud })),
      ...this.live.filter((v) => v.from <= now && v.until > now).map(({ call, id, loud }) => ({ call, id, loud })),
    ];
  }

  /** Once a frame. `duck` scales it all under speech, `duckTau` is how fast it gets there (seconds). */
  update(input: OpenAirInput, duck = 1, duckTau = 0.14): void {
    const now = this.ctx.currentTime;
    if (now <= this.lastNow) return; // the audio clock stands (paused, or not allowed to start yet)
    // Back from a hidden tab: what fell due meanwhile is let go, not sounded all at once.
    if (this.lastNow >= 0 && now - this.lastNow > 1) {
      OPEN_AIR.forEach((c, i) => {
        if (c.every && !c.on) this.nextAt[i] = Math.max(this.nextAt[i], now + this.random() * c.every[1]);
      });
    }
    this.lastNow = now;
    this.bus.gain.setTargetAtTime(duck, now, duckTau);
    this.live = this.live.filter((v) => v.until > now);

    const { x, z } = input.listener;
    if (!this.probe || Math.hypot(x - this.probe.x, z - this.probe.z) > PROBE_AGAIN_M) {
      this.probe = { x, z, water: findWater(x, z, input.surfaceAt) };
    }
    const air = airFor(input, this.probe.water);

    OPEN_AIR.forEach((call, i) => {
      if (OPEN_AIR_SOUNDS[call.sound].loop) {
        this.follow(call, air, now);
        return;
      }
      if (!call.every || now < this.nextAt[i]) return; // a call without `every` only follows another
      if (call.on === 'dogAtTheCar' && air.dog.strength <= DOG_HEARD) return;
      this.nextAt[i] = now + this.between(call.every);
      this.sound(call, air, now, null);
    });
  }

  private between([least, most]: Range): number {
    return least + this.random() * (most - least);
  }

  /** A loop keeps playing and follows the air. */
  private follow(call: CallSpec, air: Air, now: number): void {
    const loud = call.level(air);
    let bed = this.beds.get(call);
    if (!bed) {
      if (loud < 0.002) return;
      const buffer = this.buffers.get(call.sound)![0];
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const level = this.ctx.createGain();
      level.gain.value = 0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 0.5;
      filter.frequency.value = call.cutoffHz(air);
      const panner = typeof this.ctx.createStereoPanner === 'function' ? this.ctx.createStereoPanner() : null;
      source.connect(level);
      level.connect(filter);
      if (panner) filter.connect(panner);
      (panner ?? filter).connect(this.bus);
      source.start(now, (this.random() * buffer.length) / VOICE_SAMPLE_RATE);
      bed = { source, level, filter, panner, loud: 0 };
      this.beds.set(call, bed);
    }
    bed.loud = loud;
    bed.level.gain.setTargetAtTime(loud, now, 0.5);
    bed.filter.frequency.setTargetAtTime(call.cutoffHz(air), now, 0.5);
    bed.panner?.pan.setTargetAtTime(clamp(call.pan(air, 0), -0.95, 0.95), now, 0.3);
  }

  /** One call: its chance, its wait, its run, and whatever follows it. `from` is the side of the call it follows. */
  private sound(call: CallSpec, air: Air, at: number, from: number | null): void {
    if (this.random() > call.chance(air)) return;
    const level = call.level(air);
    if (level < 0.002) return;
    const pan = clamp(from ?? call.pan(air, this.random() * 2 - 1), -0.95, 0.95);
    const rate = call.rate ? this.between(call.rate) : 1;
    const cutoff = call.cutoffHz(air);
    const times = call.run ? Math.round(this.between(call.run.count)) : 1;
    let t = at + (call.wait ? this.between(call.wait) : 0);
    for (let k = 0; k < times; k++) {
      const secs = this.start(call, level * (0.7 + 0.3 * this.random()), cutoff, pan, rate, t);
      if (secs === 0) return; // no room: the rest of the run, and what follows, is dropped with it
      t += secs + (call.run ? this.between(call.run.gap) : 0);
    }
    const next = call.then && OPEN_AIR.find((c) => c.name === call.then);
    if (next) this.sound(next, air, t, pan);
  }

  /** Start one sound at `at`; returns the seconds it lasts, 0 if there was no room for it. */
  private start(call: CallSpec, loud: number, cutoff: number, pan: number, rate: number, at: number): number {
    if (this.live.length >= OPEN_AIR_LIMIT) return 0;
    const set = this.buffers.get(call.sound)!;
    const last = this.lastVariant.get(call.sound) ?? -1;
    const pick = set.length < 2 ? 0 : last < 0 ? Math.floor(this.random() * set.length) : (last + 1 + Math.floor(this.random() * (set.length - 1))) % set.length;
    this.lastVariant.set(call.sound, pick);

    const source = this.ctx.createBufferSource();
    source.buffer = set[pick];
    source.playbackRate.value = rate;
    const level = this.ctx.createGain();
    level.gain.value = loud;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.5;
    filter.frequency.value = cutoff;
    const panner = typeof this.ctx.createStereoPanner === 'function' ? this.ctx.createStereoPanner() : null;
    if (panner) panner.pan.value = pan;
    source.connect(level);
    level.connect(filter);
    if (panner) filter.connect(panner);
    const end = panner ?? filter;
    end.connect(this.bus);
    source.onended = () => end.disconnect();
    source.start(at);
    const secs = set[pick].length / VOICE_SAMPLE_RATE / rate;
    this.live.push({ call: call.name, id: call.sound, loud, from: at, until: at + secs, source });
    return secs;
  }

  dispose(): void {
    for (const v of this.live) v.source.stop();
    for (const bed of this.beds.values()) bed.source.stop();
    this.live = [];
    this.beds.clear();
  }
}

export interface OpenAirScene extends Omit<OpenAirInput, 'surfaceAt'> {
  duck?: number;
}

/**
 * Render a place through the real audio graph, off line, a frame at a time, and measure it: level of each side in dBFS
 * (before the master bus), the peak, and every call heard. For checks (`__oamaruQa.renderOpenAir`, tests/smoke.mjs).
 */
export async function renderOpenAirOffline(
  scene: OpenAirScene,
  surfaceAt: (x: number, z: number) => SurfaceType,
  seconds = 20
): Promise<{ leftDb: number; rightDb: number; peak: number; most: number; heard: string[] }> {
  const ctx = new OfflineAudioContext(2, Math.round(seconds * VOICE_SAMPLE_RATE), VOICE_SAMPLE_RATE);
  const air = new OpenAir(ctx, ctx.destination);
  const heard = new Set<string>();
  let most = 0;
  const frame = () => {
    air.update({ ...scene, surfaceAt }, scene.duck);
    const playing = air.playing();
    most = Math.max(most, playing.length);
    for (const v of playing) heard.add(v.call);
  };
  frame();
  for (let t = 1 / 30; t < seconds - 0.05; t += 1 / 30) void ctx.suspend(t).then(() => { frame(); return ctx.resume(); });
  const out = await ctx.startRendering();
  let peak = 0;
  const db = (channel: number) => {
    const data = out.getChannelData(channel);
    let sum = 0;
    for (const v of data) {
      sum += v * v;
      peak = Math.max(peak, Math.abs(v));
    }
    return 10 * Math.log10(sum / data.length + 1e-12);
  };
  return { leftDb: db(0), rightDb: db(1), peak, most, heard: [...heard].sort() };
}
