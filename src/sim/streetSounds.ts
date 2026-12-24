// The street's own sound (C-097 part 2, C-059): hooves, iron tyres, harness, bicycle bells, dogs and a quiet town behind
// them. All generated (streetSoundSynth.ts); audio.ts only creates a StreetSound and calls update() once a frame.
//
//   traffic (StreetEmitter: where, how fast, gait phase) ─┐
//   place (PLACES) + hour and weekday (streetRhythm) ─────┼─> wanted voices ─> chooseVoices() ─> VOICE_LIMIT strips ─> bus
//   STREET_SOUNDS + SURFACE_FEEL + BACKGROUND (tables) ───┘
//
// Three rules: what you see is what you hear (near sounds come from the animals and carts themselves, footfalls from the
// phase that moves their legs, gait.ts); the background follows the hour and the place (MOOD.md 2.1 to 2.8, 4.1, 4.2);
// at most VOICE_LIMIT sounds at once, and when there are more the loudest at the driver's ear win.
import { PIVOT_GAITS, pivotStrideM } from './gait';
import { mulberry, VOICE_SAMPLE_RATE } from './soundSynth';
import {
  GROUNDS, renderBark, renderBicycleBell, renderBleat, renderBlock, renderBuffers, renderDoorbell, renderFarCarts,
  renderHarness, renderHoof, renderNightAir, renderSack, renderSnort, renderTyres, TYRE_LOOP_SPEED, type Ground,
} from './streetSoundSynth';
import type { SurfaceType } from './types';

/** The most street sounds that play at once. */
export const VOICE_LIMIT = 16;

// ---------------------------------------------------------------------------------------------------------- tables

export type StreetSoundId =
  | 'hoof' | 'ironTyre' | 'harness' | 'horseSnort' | 'bicycleBell' | 'dogBark' | 'sheepBleat'
  | 'shopDoorbell' | 'sackThump' | 'blockCreak' | 'bufferClank' | 'farCarts' | 'nightAir';

interface StreetSoundSpec {
  source: string;
  /** One of these is picked at each sounding, never the same twice in a row. A loop has one. */
  variants: number;
  loop: boolean;
  /** One set of buffers for each Ground, or one for all. */
  byGround: boolean;
  render: (ground: Ground, variant: number) => Float32Array;
  /** Gain within NEAR_M of the ear (single sounds peak at 1, loops have an RMS of 0.2). */
  level: number;
  /** Not heard beyond this many metres. */
  reachM: number;
}

const single = (source: string, variants: number, level: number, reachM: number, render: (v: number) => Float32Array): StreetSoundSpec =>
  ({ source, variants, loop: false, byGround: false, level, reachM, render: (_, v) => render(v) });
const bed = (source: string, render: () => Float32Array): StreetSoundSpec =>
  ({ source, variants: 1, loop: true, byGround: false, level: 1, reachM: Infinity, render });

export const STREET_SOUNDS: Readonly<Record<StreetSoundId, StreetSoundSpec>> = {
  // From what is there: level at 4 m, fading to nothing at the reach.
  hoof: { source: 'horse, each footfall', variants: 3, loop: false, byGround: true, level: 0.3, reachM: 60, render: renderHoof },
  ironTyre: { source: 'cart, rolling', variants: 1, loop: true, byGround: true, level: 0.32, reachM: 55, render: renderTyres },
  harness: single('horse, every other step', 3, 0.05, 22, renderHarness),
  horseSnort: single('horse startled by the car', 2, 0.2, 40, renderSnort),
  bicycleBell: single('cyclist coming up to the car', 3, 0.18, 45, renderBicycleBell),
  dogBark: single('dog barking at the car', 4, 0.3, 60, renderBark),
  // From the background only: BACKGROUND gives their level.
  sheepBleat: single('sheep on the hill', 3, 1, Infinity, renderBleat),
  shopDoorbell: single('shop door', 2, 1, Infinity, renderDoorbell),
  sackThump: single('grain sacks in a store', 2, 1, Infinity, renderSack),
  blockCreak: single('block and tackle at a hoist', 2, 1, Infinity, renderBlock),
  bufferClank: single('wagons on the harbour sidings', 2, 1, Infinity, renderBuffers),
  farCarts: bed('carts streets away', renderFarCarts),
  nightAir: bed('the bay, heard at night', renderNightAir),
};

/** What each road surface does to a shoe and a tyre: which set of sounds, and how loud. */
export const SURFACE_FEEL: Readonly<Record<SurfaceType, { ground: Ground; hoof: number; tyre: number }>> = {
  macadam: { ground: 'shingle', hoof: 0.8, tyre: 0.75 },
  gravel: { ground: 'shingle', hoof: 0.9, tyre: 1 },
  cobbles: { ground: 'stone', hoof: 1, tyre: 1 },
  wharf: { ground: 'timber', hoof: 1, tyre: 0.85 },
  mud: { ground: 'soft', hoof: 0.5, tyre: 0.45 },
  grass: { ground: 'soft', hoof: 0.35, tyre: 0.3 },
  water: { ground: 'soft', hoof: 0, tyre: 0 },
};

export type Place = 'thames' | 'stores' | 'harbour' | 'homes' | 'hill';
/** The zones of MOOD.md section 2 as street centre lines [x1, z1, x2, z2] (streets: terrain.ts). */
const PLACES: Readonly<Record<Place, readonly (readonly [number, number, number, number])[]>> = {
  thames: [[-104, -156, -104, 70], [-150, -148, -104, -148]],
  stores: [[-90, 0, 70, 0], [-24, -90, -24, 60], [-90, -68, 80, -68]],
  harbour: [[95, -90, 95, 45], [103, 0, 168, 0]],
  homes: [[-152, -130, -152, 100]],
  hill: [[95, 110, 95, 200], [-150, 118, 95, 118], [-150, 196, 95, 196]],
};
const PLACE_REACH_M = 60;

/** How much the driver is in each place, 0 to 1 (several at a corner). */
export function placeWeights(x: number, z: number): Record<Place, number> {
  const out = {} as Record<Place, number>;
  for (const place of Object.keys(PLACES) as Place[]) {
    let best = Infinity;
    for (const [x1, z1, x2, z2] of PLACES[place]) {
      const len2 = (x2 - x1) ** 2 + (z2 - z1) ** 2;
      const t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (z - z1) * (z2 - z1)) / len2));
      best = Math.min(best, Math.hypot(x - x1 - t * (x2 - x1), z - z1 - t * (z2 - z1)));
    }
    out[place] = Math.max(0, 1 - best / PLACE_REACH_M);
  }
  return out;
}

export interface StreetRhythm {
  /** Horse traffic about the town. */
  carts: number;
  /** Shops open. */
  shops: number;
  /** Stores, hoists and sidings at work. */
  work: number;
  /** People in the streets. */
  people: number;
  daylight: number;
  /** The town asleep. */
  night: number;
}

type Curve = readonly (readonly [number, number])[];
const HOURS: Readonly<Record<keyof StreetRhythm, Curve>> = {
  carts: [[4.5, 0], [6, 0.35], [8, 0.6], [9, 1], [12, 1], [12.5, 0.55], [13.25, 0.9], [17, 0.8], [18.5, 0.25], [20, 0.08], [22, 0]],
  shops: [[8, 0], [8.5, 1], [17.5, 1], [18, 0]],
  work: [[6.5, 0], [7.5, 1], [12, 1], [12.2, 0.15], [12.9, 0.15], [13.1, 1], [17, 1], [17.5, 0]],
  people: [[5.5, 0], [7, 0.5], [9, 1], [17, 1], [18.5, 0.45], [21, 0.15], [23, 0]],
  daylight: [[5, 0], [7, 1], [18, 1], [20.5, 0]],
  night: [[0, 1], [4.5, 1], [7, 0], [18.5, 0], [21.5, 1], [24, 1]],
};

function at(curve: Curve, hour: number): number {
  if (hour <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [h, v] = curve[i];
    if (hour <= h) return curve[i - 1][1] + ((v - curve[i - 1][1]) * (hour - curve[i - 1][0])) / (h - curve[i - 1][0]);
  }
  return curve[curve.length - 1][1];
}

/** The day of MOOD.md 4.1 and 4.2: Sunday still, Thursday afternoon shut, Saturday open and about until 10 p.m. */
export function streetRhythm(hour: number, weekday: string): StreetRhythm {
  const h = ((hour % 24) + 24) % 24;
  const r = Object.fromEntries(Object.entries(HOURS).map(([k, curve]) => [k, at(curve, h)])) as unknown as StreetRhythm;
  if (weekday === 'Sunday') {
    r.carts *= 0.1;
    r.shops = 0;
    r.work = 0;
    r.people *= 0.4;
  } else if (weekday === 'Thursday' && h >= 13) {
    r.shops = 0;
    r.carts *= 0.6;
    r.people *= 0.6;
  } else if (weekday === 'Saturday' && h >= 17.5 && h < 22.5) {
    const late = Math.min(1, (22.5 - h) * 2);
    r.shops = h < 22 ? 1 : 0;
    r.people = Math.max(r.people, late);
    r.carts = Math.max(r.carts, 0.4 * late);
    r.night *= 1 - late;
  }
  return r;
}

interface BackgroundSpec {
  sound: StreetSoundId;
  /** Share of the level in each place; a place left out has none. */
  places: Partial<Record<Place, number>>;
  /** Share of the level (loops) or of the soundings (single sounds) at this hour. */
  when: (r: StreetRhythm) => number;
  level: number;
  /** Seconds from one sounding to the next, least and most. Loops leave it out. */
  every?: readonly [number, number];
  /** How far off it seems, metres: sets how dull it is. */
  farM: number;
}

export const BACKGROUND: readonly BackgroundSpec[] = [
  { sound: 'farCarts', places: { thames: 1, stores: 0.8, harbour: 0.6, homes: 0.35, hill: 0.12 }, when: (r) => r.carts, level: 0.075, farM: 75 },
  { sound: 'nightAir', places: { thames: 0.7, stores: 0.9, harbour: 0.6, homes: 0.7, hill: 1 }, when: (r) => r.night, level: 0.05, farM: 90 },
  { sound: 'bicycleBell', places: { thames: 1, stores: 0.4, homes: 0.4 }, when: (r) => r.people, level: 0.022, every: [14, 40], farM: 45 },
  { sound: 'shopDoorbell', places: { thames: 1, stores: 0.15 }, when: (r) => r.shops, level: 0.02, every: [12, 36], farM: 25 },
  { sound: 'sackThump', places: { stores: 1, harbour: 0.9 }, when: (r) => r.work, level: 0.08, every: [5, 17], farM: 30 },
  { sound: 'blockCreak', places: { stores: 1, harbour: 0.8 }, when: (r) => r.work, level: 0.03, every: [11, 32], farM: 30 },
  { sound: 'bufferClank', places: { harbour: 1, stores: 0.5, thames: 0.15 }, when: (r) => r.work, level: 0.05, every: [28, 75], farM: 60 },
  { sound: 'dogBark', places: { homes: 1, thames: 0.5, stores: 0.5, hill: 0.6, harbour: 0.3 }, when: (r) => 0.35 + 0.4 * r.people - 0.2 * r.night, level: 0.035, every: [18, 60], farM: 70 },
  { sound: 'sheepBleat', places: { hill: 1, homes: 0.15 }, when: (r) => 0.15 + 0.85 * r.daylight, level: 0.035, every: [9, 30], farM: 60 },
];

// ----------------------------------------------------------------------------------------------------------- rules

const NEAR_M = 4;
/** How loud a sound is at `d` metres, 1 within NEAR_M, 0 from `reach` on. */
export function distanceGain(d: number, reach: number): number {
  if (d >= reach) return 0;
  return (NEAR_M / Math.max(NEAR_M, d)) * (1 - (d / reach) ** 2);
}
/** Air, walls and damp ground take the brightness first. */
const cutoffHz = (d: number, damp: number) => Math.max(600, 9500 * Math.exp(-d / 38) * (1 - 0.5 * damp));

interface HorseGait {
  upToMps: number;
  /** Footfalls as shares of one stride. Legs swing as sin(phase): a diagonal pair is down at 1/4, the other at 3/4. */
  beats: readonly number[];
  /** Metres a stride, for a horse that brings no phase of its own. */
  strideM: number;
}
const DRAUGHT_STRIDE_M = pivotStrideM(PIVOT_GAITS.draughtHorse);
export const HORSE_GAITS: readonly HorseGait[] = [
  { upToMps: 1.9, beats: [0, 0.25, 0.5, 0.75], strideM: DRAUGHT_STRIDE_M }, // walk: four even beats
  { upToMps: 5.2, beats: [0.25, 0.285, 0.75, 0.785], strideM: 2.4 }, // trot: two pairs, each nearly together
  { upToMps: Infinity, beats: [0.1, 0.27, 0.45], strideM: 4.2 }, // canter: three beats and a gap
];

/** Footfalls between two gait phases (in strides): each beat's place (0 to 1) in the interval and its number in the stride. */
export function footfalls(from: number, to: number, speedMps: number): { part: number; beat: number }[] {
  const { beats } = HORSE_GAITS.find((g) => speedMps <= g.upToMps)!;
  const out: { part: number; beat: number }[] = [];
  if (!(to > from) || to - from > 1) return out; // standing, or moved by a jump to a scene
  beats.forEach((b, beat) => {
    for (let k = Math.floor(from - b) + 1; k + b <= to; k++) out.push({ part: (k + b - from) / (to - from), beat });
  });
  return out.sort((a, b) => a.part - b.part);
}

/**
 * The one rule for what plays when there is too much: the loudest `limit` voices, playing or wanted. A playing voice
 * counts a quarter louder than it is, so two of a loudness do not cut each other off in turn.
 */
export function chooseVoices<P extends { loud: number }, W extends { loud: number }>(
  playing: readonly P[], wanted: readonly W[], limit = VOICE_LIMIT
): { stop: P[]; start: W[] } {
  if (playing.length + wanted.length <= limit) return { stop: [], start: [...wanted] };
  const all = [
    ...playing.map((p) => ({ loud: p.loud * 1.25, p, w: null as W | null })),
    ...wanted.map((w) => ({ loud: w.loud, p: null as P | null, w })),
  ].sort((a, b) => b.loud - a.loud);
  return {
    stop: all.slice(limit).flatMap((v) => (v.p ? [v.p] : [])),
    start: all.slice(0, limit).flatMap((v) => (v.w ? [v.w] : [])),
  };
}

// ----------------------------------------------------------------------------------------------------------- graph

/** One thing in the street that makes a sound by moving. The traffic fills these (getSpatialAudioHints). */
export interface StreetEmitter {
  /** Whose sound it is; the same object every frame. */
  key: object;
  kind: 'cart' | 'horse' | 'bicycle';
  x: number;
  z: number;
  speedMps: number;
  /** Radians, the phase that moves the horse's legs (gait.ts); left out, strides are counted from the speed. */
  phase?: number;
  /** Weight of the load, 1 = an ordinary cart. */
  load?: number;
}

export interface StreetSoundInput {
  emitters: readonly StreetEmitter[];
  listener: { x: number; z: number; yaw: number };
  hour: number;
  weekday: string;
  /** 0 to 1. */
  wetness: number;
  snowCover: number;
  surfaceAt: (x: number, z: number) => SurfaceType;
  /** Animals answering the car, as the traffic reports them: how strongly (distance included), and from which side. */
  dog?: { strength: number; pan: number };
  snort?: { strength: number; pan: number };
}

interface Wanted {
  id: StreetSoundId;
  ground: Ground;
  /** Loops: whose loop it is. */
  loopKey: object | null;
  loud: number;
  pan: number;
  cutoff: number;
  rate: number;
  /** Seconds from now. */
  delay: number;
}
interface Voice {
  id: StreetSoundId;
  loopKey: object | null;
  ground: Ground;
  loud: number;
  until: number;
  strip: Strip;
  source: AudioBufferSourceNode;
  level: GainNode;
}
interface Strip {
  filter: BiquadFilterNode;
  panner: StereoPannerNode | null;
}
interface EmitterState {
  strides: number;
  phase: number | undefined;
  x: number;
  z: number;
  surface: SurfaceType;
  surfaceUntil: number;
  nextRingAt: number;
}

const FADE_S = 0.012;

export class StreetSound {
  /** Everything the street plays goes through here; ducked under speech. */
  readonly bus: GainNode;
  private readonly ctx: BaseAudioContext;
  private readonly buffers = new Map<string, AudioBuffer[]>();
  private readonly freeStrips: Strip[] = [];
  private voices: Voice[] = [];
  private readonly states = new WeakMap<object, EmitterState>();
  private readonly lastVariant = new Map<string, number>();
  private readonly nextCallAt: number[];
  private nextBarkAt = 0;
  private nextSnortAt = 0;
  private lastNow = -1;
  private readonly random = mulberry(0x57e7);

  constructor(ctx: BaseAudioContext, output: AudioNode) {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = 1;
    this.bus.connect(output);
    for (let i = 0; i < VOICE_LIMIT; i++) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 0.5;
      const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      if (panner) filter.connect(panner);
      (panner ?? filter).connect(this.bus);
      this.freeStrips.push({ filter, panner });
    }
    for (const [id, spec] of Object.entries(STREET_SOUNDS) as [StreetSoundId, StreetSoundSpec][]) {
      for (const ground of spec.byGround ? GROUNDS : GROUNDS.slice(0, 1)) {
        const set = Array.from({ length: spec.variants }, (_, v) => {
          const samples = spec.render(ground, v);
          const buffer = ctx.createBuffer(1, samples.length, VOICE_SAMPLE_RATE);
          buffer.getChannelData(0).set(samples);
          return buffer;
        });
        this.buffers.set(this.setName(id, ground), set);
      }
    }
    this.nextCallAt = BACKGROUND.map((b) => ctx.currentTime + (b.every ? this.random() * b.every[1] : 0));
  }

  private setName(id: StreetSoundId, ground: Ground): string {
    return STREET_SOUNDS[id].byGround ? `${id}/${ground}` : id;
  }

  /** What plays now: for telemetry and tests. */
  playing(): { id: StreetSoundId; ground: Ground; loud: number }[] {
    const now = this.ctx.currentTime;
    return this.voices.filter((v) => v.until > now).map(({ id, ground, loud }) => ({ id, ground, loud }));
  }

  /** Once a frame. `duck` scales the whole street under speech, `duckTau` is how fast it gets there (seconds). */
  update(input: StreetSoundInput, duck = 1, duckTau = 0.14): void {
    const now = this.ctx.currentTime;
    if (now <= this.lastNow) return; // the audio clock stands (paused, or not allowed to start yet)
    const dt = this.lastNow < 0 ? 0 : Math.min(0.1, now - this.lastNow);
    // Back from a hidden tab: the calls that fell due meanwhile are let go, not rung all at once.
    if (now - this.lastNow > 1) BACKGROUND.forEach((b, i) => { if (b.every) this.nextCallAt[i] = Math.max(this.nextCallAt[i], now + this.random() * b.every[1]); });
    this.lastNow = now;
    this.bus.gain.setTargetAtTime(duck, now, duckTau);

    const wanted: Wanted[] = [];
    this.wantFromTraffic(input, now, dt, wanted);
    this.wantFromAnimals(input, now, wanted);
    this.wantFromBackground(input, now, wanted);
    this.play(wanted, now);
  }

  private wantFromTraffic(input: StreetSoundInput, now: number, dt: number, wanted: Wanted[]): void {
    const { listener } = input;
    const rightX = -Math.cos(listener.yaw);
    const rightZ = Math.sin(listener.yaw);
    for (const e of input.emitters) {
      const dx = e.x - listener.x;
      const dz = e.z - listener.z;
      const d = Math.hypot(dx, dz);
      let s = this.states.get(e.key);
      if (!s) {
        // Strides start where the legs are, so the beats of the gait table fall on the drawn footfalls.
        s = { strides: (e.phase ?? 0) / (2 * Math.PI), phase: e.phase, x: e.x, z: e.z, surface: 'macadam', surfaceUntil: 0, nextRingAt: 0 };
        this.states.set(e.key, s);
      }
      const comingUp = (e.x - s.x) * dx + (e.z - s.z) * dz < 0; // by its own movement, not the car's
      s.x = e.x;
      s.z = e.z;
      const speed = Math.abs(e.speedMps);
      // Strides are counted out of earshot too, so a horse comes into hearing in step.
      const from = s.strides;
      if (e.phase !== undefined && s.phase !== undefined) {
        const turned = (e.phase - s.phase) / (2 * Math.PI);
        s.strides = turned >= 0 ? s.strides + turned : e.phase / (2 * Math.PI);
      } else {
        s.strides += (speed * dt) / HORSE_GAITS.find((g) => speed <= g.upToMps)!.strideM;
      }
      s.phase = e.phase;
      if (d > STREET_SOUNDS.hoof.reachM) continue;
      if (now >= s.surfaceUntil) {
        s.surface = input.surfaceAt(e.x, e.z);
        s.surfaceUntil = now + 0.25;
      }
      const feel = SURFACE_FEEL[s.surface];
      const snowed = input.snowCover > 0.5 && feel.ground !== 'timber';
      const ground = snowed ? 'soft' : feel.ground;
      const hush = snowed ? 0.5 : 1;
      const pan = d < 0.5 ? 0 : Math.max(-0.95, Math.min(0.95, (dx * rightX + dz * rightZ) / Math.max(5, d)));
      const want = (id: StreetSoundId, share: number, more: Partial<Wanted> = {}) => {
        const loud = STREET_SOUNDS[id].level * distanceGain(d, STREET_SOUNDS[id].reachM) * share;
        if (loud > 0.002) {
          wanted.push({ id, ground, loopKey: null, loud, pan, cutoff: cutoffHz(d, input.wetness), rate: 1, delay: 0, ...more });
        }
      };

      if (e.kind === 'bicycle') {
        // A cyclist rings on coming up to the car, then leaves it be for a while.
        if (speed > 0.6 && d < 16 && comingUp && now >= s.nextRingAt) {
          want('bicycleBell', 1);
          s.nextRingAt = now + 9 + 8 * this.random();
        }
        continue;
      }
      const heavy = e.load ?? 1;
      for (const { part, beat } of footfalls(from, s.strides, speed)) {
        want('hoof', feel.hoof * hush * Math.min(1.2, 0.75 + speed * 0.1) * (beat % 2 ? 0.7 : 1), { delay: part * dt });
        if (beat === 0) want('harness', 1, { delay: part * dt });
      }
      if (e.kind === 'cart' && speed > 0.15) {
        want('ironTyre', feel.tyre * hush * heavy * Math.min(1.2, (speed / TYRE_LOOP_SPEED) ** 0.8), {
          loopKey: e.key,
          rate: Math.max(0.5, Math.min(1.5, (speed / TYRE_LOOP_SPEED) ** 0.6)),
        });
      }
    }
  }

  private wantFromAnimals({ dog, snort }: StreetSoundInput, now: number, wanted: Wanted[]): void {
    const one = (id: StreetSoundId, share: number, pan: number) =>
      wanted.push({ id, ground: 'shingle', loopKey: null, loud: STREET_SOUNDS[id].level * share, pan, cutoff: 9500, rate: 1, delay: 0 });
    if (dog && dog.strength > 0.08 && now >= this.nextBarkAt) {
      this.nextBarkAt = now + Math.max(0.4, 0.9 - dog.strength * 0.42) + this.random() * 0.3;
      one('dogBark', 0.25 + 0.75 * Math.min(1, dog.strength), dog.pan);
    }
    if (snort && snort.strength > 0.25 && now >= this.nextSnortAt) {
      this.nextSnortAt = now + 2.8 + this.random() * 1.4;
      one('horseSnort', 0.3 + 0.7 * Math.min(1, snort.strength), snort.pan);
    }
  }

  private wantFromBackground(input: StreetSoundInput, now: number, wanted: Wanted[]): void {
    const rhythm = streetRhythm(input.hour, input.weekday);
    const here = placeWeights(input.listener.x, input.listener.z);
    BACKGROUND.forEach((b, i) => {
      if (now < this.nextCallAt[i]) return;
      let place = 0;
      for (const [p, share] of Object.entries(b.places) as [Place, number][]) place = Math.max(place, share * here[p]);
      const when = Math.max(0, Math.min(1, b.when(rhythm)));
      if (b.every) {
        this.nextCallAt[i] = now + b.every[0] + this.random() * (b.every[1] - b.every[0]);
        if (this.random() > when) return; // fewer soundings at a quiet hour, not fainter ones
      }
      const loud = b.level * place * (b.every ? 0.6 + 0.4 * this.random() : when);
      if (loud < 0.002) return;
      wanted.push({
        id: b.sound, ground: 'shingle', loopKey: b.every ? null : b, loud, delay: 0, rate: 1,
        pan: b.every ? (this.random() * 2 - 1) * 0.8 : 0,
        cutoff: cutoffHz(b.farM, input.wetness),
      });
    });
  }

  private play(wanted: Wanted[], now: number): void {
    // Sounds that have ended give their strip back.
    this.voices = this.voices.filter((v) => {
      if (v.until > now) return true;
      this.freeStrips.push(v.strip);
      return false;
    });
    // Loops already playing follow their cart; one no longer wanted fades.
    const fresh = wanted.filter((w) => {
      const v = w.loopKey && this.voices.find((p) => p.loopKey === w.loopKey && p.ground === w.ground);
      if (!v) return true;
      v.loud = w.loud;
      v.level.gain.setTargetAtTime(w.loud, now, 0.08);
      v.source.playbackRate.setTargetAtTime(w.rate, now, 0.1);
      v.strip.filter.frequency.setTargetAtTime(w.cutoff, now, 0.1);
      v.strip.panner?.pan.setTargetAtTime(w.pan, now, 0.08);
      return false;
    });
    for (const v of [...this.voices]) {
      if (v.loopKey && !wanted.some((w) => w.loopKey === v.loopKey && w.ground === v.ground)) {
        // It keeps its strip until it has faded, and is the first to go if the strip is needed.
        this.fade(v, now, 0.15);
        Object.assign(v, { loopKey: null, loud: 0, until: now + 0.15 });
      }
    }
    const { stop, start } = chooseVoices(this.voices, fresh);
    for (const v of stop) {
      this.fade(v, now, FADE_S);
      this.voices.splice(this.voices.indexOf(v), 1);
      this.freeStrips.push(v.strip);
    }
    for (const w of start) this.start(w, now, stop.length > 0);
  }

  private fade(v: Voice, now: number, seconds: number): void {
    const g = v.level.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(0, now, seconds / 4);
    v.source.stop(now + seconds);
  }

  private start(w: Wanted, now: number, afterCut: boolean): void {
    const strip = this.freeStrips.shift();
    if (!strip) return;
    const name = this.setName(w.id, w.ground);
    const set = this.buffers.get(name)!;
    const last = this.lastVariant.get(name) ?? -1;
    const pick = set.length < 2 ? 0 : last < 0 ? Math.floor(this.random() * set.length) : (last + 1 + Math.floor(this.random() * (set.length - 1))) % set.length;
    this.lastVariant.set(name, pick);

    const { loop } = STREET_SOUNDS[w.id];
    const t = now + Math.max(w.delay, afterCut ? FADE_S : 0);
    const source = this.ctx.createBufferSource();
    source.buffer = set[pick];
    source.loop = loop;
    source.playbackRate.value = w.rate;
    const level = this.ctx.createGain();
    level.gain.value = loop ? 0 : w.loud;
    if (loop) level.gain.setTargetAtTime(w.loud, t, 0.12);
    source.connect(level);
    level.connect(strip.filter);
    for (const [param, value] of [[strip.filter.frequency, w.cutoff], [strip.panner?.pan, w.pan]] as const) {
      param?.cancelScheduledValues(now);
      param?.setValueAtTime(value, t);
    }
    const seconds = set[pick].length / VOICE_SAMPLE_RATE;
    source.onended = () => level.disconnect();
    // Two carts on one loop start at different places in it, or they would sound as one.
    source.start(t, loop ? this.random() * seconds : 0);
    this.voices.push({
      id: w.id, ground: w.ground, loopKey: w.loopKey, loud: w.loud, strip, source, level,
      until: loop ? Infinity : t + seconds / w.rate,
    });
  }

  dispose(): void {
    for (const v of this.voices) v.source.stop();
    this.voices = [];
  }
}

export interface StreetScene extends Omit<StreetSoundInput, 'emitters' | 'surfaceAt'> {
  surface: SurfaceType;
  /** Carts and cyclists keeping their place beside the driver, `dx` and `dz` metres off. */
  street: { kind: StreetEmitter['kind']; dx: number; dz: number; speedMps: number }[];
  duck?: number;
}

/**
 * Render a street scene through the real audio graph, off line, a frame at a time: samples at VOICE_SAMPLE_RATE, before
 * the master bus. For checks (`__oamaruQa.renderStreet`, tests/smoke.mjs).
 */
export async function renderStreetOffline(scene: StreetScene, seconds = 4): Promise<{ left: number[]; right: number[]; most: number; heard: string[] }> {
  const ctx = new OfflineAudioContext(2, Math.round(seconds * VOICE_SAMPLE_RATE), VOICE_SAMPLE_RATE);
  const sound = new StreetSound(ctx, ctx.destination);
  const emitters: StreetEmitter[] = scene.street.map((e) => ({
    key: e, kind: e.kind, x: scene.listener.x + e.dx, z: scene.listener.z + e.dz, speedMps: e.speedMps,
  }));
  const heard = new Set<string>();
  let most = 0;
  const frame = () => {
    sound.update({ ...scene, emitters, surfaceAt: () => scene.surface }, scene.duck);
    const playing = sound.playing();
    most = Math.max(most, playing.length);
    for (const v of playing) heard.add(v.id);
  };
  frame();
  for (let t = 1 / 60; t < seconds - 0.05; t += 1 / 60) void ctx.suspend(t).then(() => { frame(); return ctx.resume(); });
  const out = await ctx.startRendering();
  return { left: Array.from(out.getChannelData(0)), right: Array.from(out.getChannelData(1)), most, heard: [...heard] };
}
