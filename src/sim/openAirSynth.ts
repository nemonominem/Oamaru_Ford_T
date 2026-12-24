// Sounds from beyond the street, computed from numbers (C-153): the sea, the gulls, a dog out of sight, a shepherd's
// whistle. No sound files. Each renderer returns mono samples at VOICE_SAMPLE_RATE: single sounds with a peak of 1, the
// one loop at an RMS of 0.2, repeating without a seam. Which plays when, where and how loud: OPEN_AIR in openAirSounds.ts.
import { mulberry, resonate, scaleToPeak, scaleToRms, VOICE_SAMPLE_RATE as SR, type Resonance } from './soundSynth';

type Rng = () => number;
const count = (s: number) => Math.round(s * SR);
const noise = (random: Rng) => random() * 2 - 1;

/** Noise that follows `level(t)` (t in seconds), coloured by resonances. */
function wash(secs: number, level: (t: number) => number, bands: readonly Resonance[], random: Rng, loop = false): Float32Array {
  const raw = new Float32Array(count(secs));
  for (let i = 0; i < raw.length; i++) raw[i] = noise(random) * level(i / SR);
  return resonate(raw, bands, SR, loop);
}

function mix(length: number, parts: readonly (readonly [Float32Array, number])[]): Float32Array {
  const out = new Float32Array(length);
  for (const [part, level] of parts) for (let i = 0; i < Math.min(length, part.length); i++) out[i] += part[i] * level;
  return out;
}

/** Sounds one after another, `gaps[i]` seconds of silence after sound i (the last gap repeats). */
function inTurn(sounds: readonly Float32Array[], gaps: readonly number[]): Float32Array {
  const gap = (i: number) => count(gaps[Math.min(i, gaps.length - 1)]);
  const out = new Float32Array(sounds.reduce((sum, s, i) => sum + s.length + (i < sounds.length - 1 ? gap(i) : 0), 0));
  let at = 0;
  sounds.forEach((s, i) => {
    out.set(s, at);
    at += s.length + gap(i);
  });
  return out;
}

/** Fade the first and last `s` seconds, so nothing starts or stops with a click. */
function fadeEnds(buf: Float32Array, s: number): Float32Array {
  const n = Math.min(buf.length >> 1, count(s));
  for (let i = 0; i < n; i++) {
    buf[i] *= i / n;
    buf[buf.length - 1 - i] *= i / n;
  }
  return buf;
}

// ------------------------------------------------------------------------------------------------------------- sea

/**
 * One wave breaking on the open shore, heard from some way off: the swell gathers (low), falls (broad), and runs up
 * the shingle and back (high, late). Three layers on one clock, so the order is always that of a real wave.
 */
export function renderBreaker(variant: number): Float32Array {
  const random = mulberry(0x5ea0 + variant);
  const secs = 6.5;
  const fall = 1.3 + 0.6 * random(); // second at which it breaks
  const body = 0.8 + 0.5 * random(); // seconds the rumble lasts after
  const run = 1 + 0.5 * random(); // seconds to the top of the run-up
  const gather = wash(secs, (t) => (t < fall ? (t / fall) ** 2.5 : Math.exp(-(t - fall) / body)), [[70, 0.7, 1], [150, 0.8, 0.9], [320, 0.8, 0.5]], random);
  const crash = wash(
    secs,
    (t) => (t < fall - 0.15 ? 0 : t < fall + 0.1 ? (t - fall + 0.15) / 0.25 : Math.exp(-(t - fall - 0.1) / 0.7)),
    [[500, 0.6, 0.8], [1100, 0.6, 0.7], [2300, 0.7, 0.35]],
    random
  );
  const shingle = wash(
    secs,
    (t) => {
      const u = (t - fall - 0.3) / run;
      return u <= 0 ? 0 : u * Math.exp(1 - u);
    },
    [[1800, 0.7, 0.5], [3400, 0.8, 0.6], [5600, 0.9, 0.35]],
    random
  );
  return scaleToPeak(fadeEnds(mix(count(secs), [[gather, 1], [crash, 0.8], [shingle, 0.4 + 0.2 * random()]]), 0.3));
}

/** Harbour water against the piles and the quay wall: a small slap, then the trickle of it running off. */
export function renderLap(variant: number): Float32Array {
  const random = mulberry(0x1a9 + variant);
  const secs = 1.8;
  const slap = wash(secs, (t) => (t < 0.05 ? t / 0.05 : Math.exp(-(t - 0.05) / (0.1 + 0.05 * random()))), [[260, 1.2, 1], [620, 1.5, 0.8], [1300, 1.5, 0.3]], random);
  // The water running back: over well before the end, so a lap closes by itself and is not cut off.
  const back = wash(secs, (t) => (t / 0.3) * Math.exp(1 - t / 0.3), [[900, 0.8, 0.4], [2200, 0.8, 0.3]], random);
  const trickle = new Float32Array(count(secs));
  for (let b = 0; b < 6 + 2 * (variant % 3); b++) {
    // One bubble: a short note that rises as it closes.
    const at = count(0.15 + 1.25 * random());
    const f = 500 + 1300 * random();
    const level = 0.15 + 0.2 * random();
    let phase = 0;
    for (let i = 0; i < count(0.09) && at + i < trickle.length; i++) {
      phase += (f * (1 + (0.2 * i) / count(0.04))) / SR;
      trickle[at + i] += level * Math.sin(2 * Math.PI * phase) * Math.exp(-i / (0.018 * SR));
    }
  }
  // The filtered parts are small numbers: the trickle is set against the slap's own peak.
  const top = slap.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const out = fadeEnds(mix(count(secs), [[slap, 1], [back, 0.25], [trickle, top * 0.9]]), 0.004);
  const tail = count(0.35);
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
  return scaleToPeak(out);
}

/** The open sea from a distance: one low roar that swells and sinks, never still and never a hiss. */
export function renderSurfBed(): Float32Array {
  const random = mulberry(0x5bed);
  const secs = 11;
  const turn = (2 * Math.PI) / secs;
  return scaleToRms(
    wash(secs, (t) => 0.4 + 0.35 * Math.sin(turn * t) ** 2 + 0.25 * Math.sin(1.5 * turn * t + 0.9) ** 2, [[110, 0.6, 1], [260, 0.7, 0.45], [700, 0.7, 0.12]], random, true),
    0.2
  );
}

// ---------------------------------------------------------------------------------------------------------- voices

interface Cry {
  /** Hz along the cry, evenly spaced in time. */
  pitch: readonly number[];
  secs: number;
  /** What the throat and bill, or muzzle, let through. */
  mouth: readonly Resonance[];
  /** Air beside the note, 0 to 1. */
  breath: number;
  /** How harsh: depth, 0 to 1, of a flutter at `roughHz`. */
  rough: number;
  roughHz: number;
  /** How fast the overtones fall away: 1 = bright and reedy, 2 = round. */
  tilt: number;
}

/** A voiced cry: a note with overtones that follows `pitch`, through the resonances of `mouth`. */
function cry(c: Cry, random: Rng): Float32Array {
  const length = count(c.secs);
  const source = new Float32Array(length);
  let phase = 0;
  for (let i = 0; i < length; i++) {
    const t = i / (length - 1);
    const at = t * (c.pitch.length - 1);
    const k = Math.min(c.pitch.length - 2, Math.floor(at));
    const f = c.pitch[k] * (c.pitch[k + 1] / c.pitch[k]) ** (at - k);
    phase += f / SR;
    let v = 0;
    const overtones = Math.min(12, Math.floor((0.45 * SR) / f));
    for (let h = 1; h <= overtones; h++) v += Math.sin(2 * Math.PI * h * phase) / h ** c.tilt;
    const shape = Math.min(1, t / 0.08, (1 - t) / 0.25);
    const flutter = 1 - c.rough * 0.5 * (1 + Math.sin((2 * Math.PI * c.roughHz * i) / SR));
    source[i] = (v + c.breath * noise(random)) * shape * flutter;
  }
  const out = resonate(source, c.mouth, SR, false);
  for (let i = 0; i < length; i++) out[i] += 0.25 * source[i];
  return scaleToPeak(out);
}

/** The gull calls this file knows, in the order of `renderGull`'s variants. */
export const GULL_CALLS = ['long call', 'long call', 'long call', 'mew', 'mew', 'alarm'] as const;

/**
 * A gull. Variants 0 to 2: the long call, a run of falling notes that quickens and tails off. 3 and 4: one drawn-out
 * mew. 5: the short alarm notes. The lower voice is the big black-backed gull, the higher the red-billed.
 */
export function renderGull(variant: number): Float32Array {
  const random = mulberry(0x6011 + variant);
  const big = variant % 2 === 0;
  const f = (big ? 820 : 1180) * (0.94 + 0.12 * random());
  const voice = { mouth: [[f * 1.7, 4, 1], [f * 2.9, 5, 0.8], [f * 4.3, 5, 0.35]] as Resonance[], breath: 0.15, roughHz: 62 + 30 * random(), tilt: 1.25 };
  const kind = GULL_CALLS[variant % GULL_CALLS.length];
  if (kind === 'mew') {
    return cry({ ...voice, pitch: [f * 0.7, f * 1.25, f * 1.2, f * 0.8], secs: 0.65 + 0.2 * random(), rough: 0.25 }, random);
  }
  if (kind === 'alarm') {
    const notes = Array.from({ length: 4 }, () => cry({ ...voice, pitch: [f * 1.2, f * 1.3, f * 1.1], secs: 0.09 + 0.02 * random(), rough: 0.8 }, random));
    return scaleToPeak(inTurn(notes, [0.07]));
  }
  const notes: Float32Array[] = [];
  const gaps: number[] = [];
  const n = 6 + (variant % 3) + Math.floor(2 * random());
  for (let i = 0; i < n; i++) {
    const through = i / (n - 1); // long notes first, quick in the middle, drawn out again at the end
    const secs = 0.36 - 0.18 * Math.sin(Math.PI * through) + 0.04 * random();
    const note = cry({ ...voice, pitch: [f * 0.8, f * 1.35, f * 1.1, f * 0.75], secs, rough: 0.45 + 0.2 * random() }, random);
    const loud = 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, through * 1.4));
    notes.push(note.map((v) => v * loud));
    gaps.push(0.05 + 0.06 * random());
  }
  return scaleToPeak(inTurn(notes, gaps));
}

/** A dog howling, far off at night: one long note that climbs, holds and sinks. */
export function renderHowl(variant: number): Float32Array {
  const random = mulberry(0x40e1 + variant);
  const f = [410, 350, 470][variant % 3];
  return cry(
    {
      pitch: [f * 0.62, f * 0.98, f * 1.04, f, f * 0.97, f * 0.7],
      secs: 2.2 + 0.8 * random(),
      mouth: [[520, 3, 1], [1000, 3, 0.6], [2200, 3, 0.15]],
      breath: 0.06,
      rough: 0.1,
      roughHz: 5 + 2 * random(),
      tilt: 1.4,
    },
    random
  );
}

/**
 * A coastal steamer's whistle: steam through a brass bell, breathy, the note climbing as the valve opens and sagging as
 * it shuts. 0: one long blast, 1: a long and a short, 2: three short blasts.
 */
export function renderSteamWhistle(variant: number): Float32Array {
  const random = mulberry(0x57ea + variant);
  const f = 330 * (0.97 + 0.06 * random());
  const blast = (secs: number) => {
    const note = cry(
      { pitch: [f * 0.8, f * 0.98, f, f, f, f * 0.99, f * 0.9], secs, mouth: [[f, 3, 1], [f * 2, 3, 0.6], [f * 3, 3, 0.3], [f * 5, 2, 0.12]], breath: 0.5, rough: 0.06, roughHz: 9 + 4 * random(), tilt: 1.6 },
      random
    );
    // The steam itself, loudest as the valve opens.
    const steam = wash(secs, (t) => Math.min(1, t / 0.1, (secs - t) / 0.3) * (0.5 + 0.5 * Math.exp(-t / 0.4)), [[1900, 0.7, 1], [3600, 0.8, 0.7]], random);
    return mix(note.length, [[note, 1], [scaleToPeak(steam), 0.16]]);
  };
  const shapes = [() => blast(3.2), () => inTurn([blast(2.6), blast(0.8)], [0.7]), () => inTurn([blast(0.9), blast(0.9), blast(0.9)], [0.45])];
  return scaleToPeak(shapes[variant % shapes.length]());
}

/** A shepherd's whistle to his dog: nearly a pure note. 0: one rising call, 1: high then low, 2: three short pips. */
export function renderWhistle(variant: number): Float32Array {
  const random = mulberry(0x3157 + variant);
  const note = (pitch: readonly number[], secs: number) =>
    cry({ pitch, secs, mouth: [[pitch[0], 6, 0.3]], breath: 0.04, rough: 0, roughHz: 1, tilt: 3.5 }, random);
  const k = 0.95 + 0.1 * random();
  const shapes = [
    () => note([1700 * k, 2100 * k, 2900 * k, 2950 * k], 0.5),
    () => inTurn([note([2650 * k, 2700 * k, 2600 * k], 0.28), note([2000 * k, 1950 * k, 1700 * k], 0.38)], [0.08]),
    () => inTurn([0, 1, 2].map(() => note([2350 * k, 2450 * k, 2400 * k], 0.11)), [0.09]),
  ];
  return scaleToPeak(shapes[variant % shapes.length]());
}
