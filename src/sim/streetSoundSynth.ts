// The street's sounds computed from numbers (C-097 part 2, C-059): no sound files. Each renderer returns mono samples at
// VOICE_SAMPLE_RATE: single sounds with a peak of 1, loops at an RMS of 0.2 that repeat without a seam.
// Which sound plays when, how loud and how far it carries: STREET_SOUNDS and BACKGROUND in streetSounds.ts.
import { mulberry, resonate, scaleToPeak, scaleToRms, VOICE_SAMPLE_RATE as SR, type Resonance } from './soundSynth';

/** What a shoe or a tyre meets. SURFACE_FEEL (streetSounds.ts) maps the game's surfaces onto these four. */
export type Ground = 'shingle' | 'stone' | 'timber' | 'soft';
export const GROUNDS: readonly Ground[] = ['shingle', 'stone', 'timber', 'soft'];

type Rng = () => number;
const seconds = (s: number) => Math.round(s * SR);
const noise = (random: Rng) => random() * 2 - 1;

/** Add a burst of noise that dies away with time constant `tau`; with `wrap` it runs over the end into the start. */
function burst(buf: Float32Array, at: number, level: number, tau: number, random: Rng, wrap = false): void {
  const n = seconds(tau * 5);
  for (let i = 0; i < n; i++) {
    const j = wrap ? (at + i) % buf.length : at + i;
    if (j >= buf.length) return;
    buf[j] += level * noise(random) * Math.exp(-i / (tau * SR));
  }
}

/** Round off the tallest peaks of a loop, so one jolt does not stand far above the roll; RMS 0.2 again after. */
function evenOut(loop: Float32Array): Float32Array {
  return scaleToRms(scaleToRms(loop, 0.2).map((v) => 0.6 * Math.tanh(v / 0.6)), 0.2);
}

/** Fade the last `s` seconds to nothing, so a cut-off tail does not click. */
function fadeEnd(buf: Float32Array, s: number): Float32Array {
  const n = Math.min(buf.length, seconds(s));
  for (let i = 0; i < n; i++) buf[buf.length - 1 - i] *= i / n;
  return buf;
}

const scaleHz = (bands: readonly Resonance[], k: number): Resonance[] => bands.map(([hz, q, level]) => [hz * k, q, level]);

interface GroundSound {
  /** Iron shoe: what rings or thuds. */
  shoe: readonly Resonance[];
  /** Seconds the blow lasts: a hard road answers at once, a soft one gives. */
  blow: number;
  /** Loose stuff thrown or crushed under it, 0 to 1. */
  grit: number;
  /** Iron tyre: what it shakes. */
  tyre: readonly Resonance[];
  /** Metres between the joints the tyre drops into (setts, planks); 0 = none. */
  joint: number;
  /** Stones crushed per metre rolled. */
  crush: number;
}

const GROUND_SOUND: Record<Ground, GroundSound> = {
  // Unsealed shingle and macadam (MOOD.md 2.1): a dull crunch, no ring.
  shingle: {
    shoe: [[150, 2, 0.8], [330, 2.5, 1], [900, 1.5, 0.5], [2100, 1.2, 0.14]],
    blow: 0.0012,
    grit: 0.8,
    tyre: [[130, 1, 0.5], [480, 1, 0.8], [1250, 1.1, 1], [2700, 1.2, 0.5]],
    joint: 0,
    crush: 260,
  },
  // Bluestone setts: iron on stone, the clip-clop.
  stone: {
    shoe: [[420, 5, 1], [1150, 12, 1.4], [1900, 14, 0.9], [3100, 10, 0.3]],
    blow: 0.0008,
    grit: 0.06,
    tyre: [[190, 2, 0.7], [560, 3, 1], [1350, 4, 0.8], [2400, 4, 0.35]],
    joint: 0.13,
    crush: 30,
  },
  // Wharf planks over water: a hollow knock.
  timber: {
    shoe: [[125, 6, 0.6], [265, 6, 1], [540, 5, 0.8], [1100, 5, 0.15]],
    blow: 0.0018,
    grit: 0.02,
    tyre: [[95, 3, 0.9], [210, 3, 1], [430, 3, 0.6], [950, 2, 0.08]],
    joint: 0.22,
    crush: 120,
  },
  // Mud and grass: a thud and a little suck.
  soft: {
    shoe: [[85, 1.5, 0.7], [190, 1.5, 1], [420, 1, 0.4]],
    blow: 0.005,
    grit: 0.15,
    tyre: [[90, 1, 1], [240, 1, 0.6], [620, 1, 0.06]],
    joint: 0,
    crush: 90,
  },
};

/** One iron-shod hoof coming down. */
export function renderHoof(ground: Ground, variant: number): Float32Array {
  const random = mulberry(0x400f + variant * 97 + GROUNDS.indexOf(ground) * 1009);
  const { shoe, blow, grit } = GROUND_SOUND[ground];
  const hit = new Float32Array(seconds(0.2));
  // Heel, then toe: a push as long as the ground gives, with a scrape of iron on top.
  for (const [at, level] of [[0, 1], [seconds(0.008 + random() * 0.007), 0.55]]) {
    const n = seconds(2 * blow);
    for (let i = 0; i < n; i++) hit[at + i] += 0.22 * level * Math.sin((Math.PI * i) / n);
    burst(hit, at, Math.min(1.2, 0.0025 / blow) * level, 0.0008, random);
  }
  for (let k = 0; k < grit * 60; k++) burst(hit, seconds(0.004 + 0.06 * random() ** 2), 0.35 * random(), blow / 2, random);
  return scaleToPeak(fadeEnd(resonate(hit, scaleHz(shoe, 0.94 + variant * 0.055), SR, false), 0.05));
}

/** The road speed (m/s) at which a tyre loop plays at its own pitch. */
export const TYRE_LOOP_SPEED = 2.8;

/** The iron tyres and wooden body of a cart rolling at TYRE_LOOP_SPEED. */
export function renderTyres(ground: Ground): Float32Array {
  const random = mulberry(0x7e5 + GROUNDS.indexOf(ground) * 131);
  const { tyre, joint, crush } = GROUND_SOUND[ground];
  const secs = 3;
  const metres = secs * TYRE_LOOP_SPEED;
  const shake = new Float32Array(seconds(secs));
  const at = (metre: number) => Math.floor((((metre % metres) + metres) % metres) / metres * shake.length);
  for (let k = 0; k < crush * metres; k++) shake[at(random() * metres)] += noise(random) * random() ** 3;
  if (joint > 0) {
    // Two wheels to a side, never quite together.
    const joints = Math.round(metres / joint);
    for (const axle of [0, 0.41]) {
      for (let k = 0; k < joints; k++) {
        const where = ((k + axle + (random() - 0.5) * 0.35) * metres) / joints;
        burst(shake, at(where), 0.35 + 0.65 * random(), 0.0012, random, true);
      }
    }
  }
  // Loose boards and tailboard chains answer the bigger jolts.
  for (let k = 0; k < 7; k++) burst(shake, at(random() * metres), 0.3 + random() * 0.3, 0.003, random, true);
  return evenOut(resonate(shake, tyre, SR, true));
}

/** Bright partials struck and left to ring: [Hz, level, seconds to die away]. */
type Partial3 = readonly [number, number, number];
function ring(buf: Float32Array, at: number, level: number, partials: readonly Partial3[], pitch: number): void {
  for (const [hz, amount, tau] of partials) {
    // A decaying sine, each sample from the two before it.
    const n = Math.min(buf.length - at, seconds(tau * 5));
    const w = (2 * Math.PI * hz * pitch) / SR;
    const fall = Math.exp(-1 / (tau * SR));
    const k = 2 * fall * Math.cos(w);
    let before = 0;
    let now = level * amount * fall * Math.sin(w);
    for (let i = 1; i < n; i++) {
      buf[at + i] += now;
      [before, now] = [now, k * now - fall * fall * before];
    }
  }
}

/** Trace chains and buckles shaken by a step. */
export function renderHarness(variant: number): Float32Array {
  const random = mulberry(0x4a2 + variant);
  const out = new Float32Array(seconds(0.3));
  for (let k = 0; k < 6; k++) {
    ring(out, seconds(0.12 * random()), 0.3 + 0.7 * random(), [[2900, 1, 0.02], [4100, 0.8, 0.025], [5700, 0.5, 0.015]], 0.85 + random() * 0.35);
  }
  return scaleToPeak(fadeEnd(out, 0.05));
}

/** A thumb lever pushed once or twice: the little hammers trill against the dome. */
export function renderBicycleBell(variant: number): Float32Array {
  const random = mulberry(0xbe11 + variant);
  const pushes = variant === 1 ? 1 : 2;
  const out = new Float32Array(seconds(0.7 + 0.32 * pushes));
  const pitch = 0.94 + variant * 0.07;
  for (let p = 0; p < pushes; p++) {
    for (let k = 0; k < 7; k++) {
      const at = seconds(p * 0.32 + k * 0.034 + random() * 0.004);
      ring(out, at, (1 - k * 0.09) * (0.8 + 0.2 * random()), [[2060, 1, 0.16], [2078, 0.6, 0.16], [4310, 0.45, 0.07], [6900, 0.15, 0.03]], pitch);
    }
  }
  return scaleToPeak(fadeEnd(out, 0.2));
}

/** The bell on a spring over a shop door. */
export function renderDoorbell(variant: number): Float32Array {
  const random = mulberry(0xd00b + variant);
  const out = new Float32Array(seconds(1.2));
  let t = 0;
  for (let k = 0; k < 6; k++) {
    ring(out, seconds(t), 0.8 ** k * (0.7 + 0.3 * random()), [[2650, 1, 0.11], [3980, 0.6, 0.08], [6200, 0.25, 0.04]], 0.95 + variant * 0.08);
    t += 0.09 + random() * 0.05;
  }
  return scaleToPeak(fadeEnd(out, 0.2));
}

interface Cry {
  /** Pitch at the start, the top and the end, Hz. */
  pitch: readonly [number, number, number];
  secs: number;
  /** Throat and mouth. */
  mouth: readonly Resonance[];
  /** Breath in the voice, 0 to 1. */
  breath: number;
  /** Bleating flutter: depth (0 to 1) and rate. */
  flutter: readonly [number, number];
}

function cry(c: Cry, random: Rng): Float32Array {
  const throat = new Float32Array(seconds(c.secs + 0.06));
  const n = seconds(c.secs);
  let phase = random();
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const [a, b, d] = c.pitch;
    const wobble = Math.sin((2 * Math.PI * c.flutter[1] * i) / SR);
    phase += ((t < 0.2 ? a + (b - a) * (t / 0.2) : b + (d - b) * ((t - 0.2) / 0.8)) * (1 + 0.05 * c.flutter[0] * wobble)) / SR;
    const env = Math.min(1, t / 0.08) * Math.min(1, (1 - t) / 0.45) * (1 - c.flutter[0] * 0.5 * (1 + wobble));
    throat[i] = env * ((phase % 1) * 2 - 1 + c.breath * noise(random));
  }
  return resonate(throat, c.mouth, SR, false);
}

const append = (parts: readonly Float32Array[], gap: number): Float32Array => {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length + seconds(gap), 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length + seconds(gap);
  }
  return out;
};

/** One or two barks; the variant is a different dog. */
export function renderBark(variant: number): Float32Array {
  const random = mulberry(0xd06 + variant);
  const size = [1, 0.8, 1.25, 0.92][variant % 4]; // over 1 = a smaller dog
  const bark = () =>
    cry(
      {
        pitch: [330 * size, (520 + 60 * random()) * size, 190 * size],
        secs: 0.13 + 0.04 * random(),
        mouth: scaleHz([[560, 2.5, 1], [1150, 3, 0.9], [2300, 3, 0.35]], size),
        breath: 0.6,
        flutter: [0, 0],
      },
      random
    );
  return scaleToPeak(fadeEnd(append(variant % 2 === 0 ? [bark(), bark()] : [bark()], 0.05), 0.02));
}

/** A ewe on the hill. */
export function renderBleat(variant: number): Float32Array {
  const random = mulberry(0xbaa + variant);
  const f = 215 + variant * 32;
  return scaleToPeak(
    cry(
      { pitch: [f * 0.92, f * 1.06, f * 0.86], secs: 0.55 + 0.25 * random(), mouth: [[760, 3, 1], [1500, 4, 0.6], [2600, 4, 0.2]], breath: 0.12, flutter: [0.55, 20 + variant * 3] },
      random
    )
  );
}

/** A horse blowing through loose lips. */
export function renderSnort(variant: number): Float32Array {
  const random = mulberry(0x5e0 + variant);
  const secs = 0.5 + variant * 0.12;
  const air = new Float32Array(seconds(secs));
  for (let i = 0; i < air.length; i++) {
    const t = i / air.length;
    const lips = 0.35 + 0.65 * Math.max(0, Math.sin(2 * Math.PI * (26 - 8 * t) * (i / SR)));
    air[i] = noise(random) * lips * Math.min(1, t / 0.06) * (1 - t) ** 1.4;
  }
  return scaleToPeak(resonate(air, [[330, 1.2, 1], [820, 1.4, 0.7], [1900, 1.2, 0.25]], SR, false));
}

/** A sack of grain dropped on a stone or board floor. */
export function renderSack(variant: number): Float32Array {
  const random = mulberry(0x5ac + variant);
  const out = new Float32Array(seconds(0.45));
  burst(out, 0, 1, 0.006, random);
  burst(out, seconds(0.03), 0.25, 0.035, random);
  return scaleToPeak(fadeEnd(resonate(out, scaleHz([[72, 2.5, 1], [150, 2, 0.7], [600, 0.8, 0.08]], 0.9 + variant * 0.1), SR, false), 0.1));
}

/** A block and tackle taking the load: the sheave sticks and slips. */
export function renderBlock(variant: number): Float32Array {
  const random = mulberry(0xb10c + variant);
  const out = new Float32Array(seconds(0.9));
  let t = 0.02;
  while (t < 0.75) {
    const push = Math.sin((Math.PI * t) / 0.78);
    burst(out, seconds(t), push * (0.6 + 0.4 * random()), 0.0007, random);
    t += (1 / (70 + 60 * push + variant * 14)) * (0.85 + 0.3 * random());
  }
  return scaleToPeak(fadeEnd(resonate(out, scaleHz([[640, 9, 1], [1180, 9, 0.8], [1950, 8, 0.4]], 0.9 + variant * 0.12), SR, false), 0.1));
}

/** Wagons closing up on a siding: buffer after buffer. */
export function renderBuffers(variant: number): Float32Array {
  const random = mulberry(0xbf + variant);
  const wagons = 3 + variant;
  const out = new Float32Array(seconds(0.6 + wagons * 0.26));
  let t = 0;
  for (let k = 0; k < wagons; k++) {
    burst(out, seconds(t), 0.75 ** k, 0.002, random);
    burst(out, seconds(t + 0.02), 0.4 * 0.75 ** k, 0.002, random);
    t += 0.17 + random() * 0.09;
  }
  return scaleToPeak(fadeEnd(resonate(out, [[180, 4, 0.6], [410, 18, 1], [890, 22, 0.8], [1520, 22, 0.4]], SR, false), 0.25));
}

/** Carts streets away: two teams, blurred by the buildings, coming and going. */
export function renderFarCarts(): Float32Array {
  const secs = 9;
  const out = new Float32Array(seconds(secs));
  const tyres = renderTyres('shingle');
  const hooves = [0, 1, 2].map((v) => renderHoof('shingle', v));
  for (const team of [{ beats: 24, at: 0.25, level: 1 }, { beats: 20, at: 0.75, level: 0.8 }]) {
    const near = (t: number) => team.level * (0.3 + 0.7 * Math.sin(Math.PI * (t - team.at + 0.5)) ** 2);
    for (let i = 0; i < out.length; i++) out[i] += near(i / out.length) * 0.5 * tyres[(i + Math.round(team.at * 9000)) % tyres.length];
    for (let k = 0; k < team.beats; k++) {
      const start = Math.round((k / team.beats) * out.length);
      const hoof = hooves[(k * 2 + (k >> 2)) % 3];
      const level = near(k / team.beats) * (k % 2 ? 0.75 : 1) * 0.8;
      for (let i = 0; i < hoof.length; i++) out[(start + i) % out.length] += level * hoof[i];
    }
  }
  return evenOut(resonate(out, [[170, 0.8, 1], [420, 0.9, 0.8], [900, 1, 0.25]], SR, true));
}

/** The bay heard from the town at night: slow swells far off. */
export function renderNightAir(): Float32Array {
  const random = mulberry(0x5ea);
  const secs = 9;
  const out = new Float32Array(seconds(secs));
  for (let i = 0; i < out.length; i++) {
    const t = i / out.length;
    const swell = 0.35 + 0.4 * Math.sin(Math.PI * 2 * t) ** 2 + 0.25 * Math.sin(Math.PI * 3 * t + 0.6) ** 2;
    out[i] = noise(random) * swell;
  }
  return scaleToRms(resonate(out, [[160, 0.6, 1], [420, 0.7, 0.2]], SR, true), 0.2);
}
