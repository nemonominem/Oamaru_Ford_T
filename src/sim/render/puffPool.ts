// C-120, C-113: soft puffs that hang, grow and drift, shared by road dust and chimney smoke. One pool is one draw call
// (puffMesh.ts draws it). How a puff behaves is a row of PUFF_LOOKS; who makes puffs, where and when is up to the emitters
// (dustSystem.ts, chimneySmoke.ts). Plain numbers, no three.js, so the rules run in Node tests.
import { createSeededRng } from '../seededRng';
import { windVelocity } from './wind';

export interface PuffLook {
  lifeSec: number;
  /** Width when born and when gone, metres. */
  from: number;
  to: number;
  /** Peak opacity of one puff at full strength. */
  alpha: number;
  /** Upward speed at birth and the speed it settles to, m/s (negative: it falls back). */
  rise: number;
  settle: number;
  /** How fast it takes up the wind (per second), and what share of the wind it feels. */
  drag: number;
  windShare: number;
  /** Random sideways push at birth, m/s. */
  scatter: number;
  /** How much faster it is torn apart per m/s of wind. */
  windWear: number;
  /** Puffs too small to blind anybody may be seen from nearer: the share of NEAR_FADE_M that holds for them (1 where it is not given). */
  near?: number;
}

export const PUFF_LOOKS = {
  /** Hangs and drifts off downwind. */
  dust: { lifeSec: 7, from: 0.8, to: 5.2, alpha: 0.55, rise: 1.3, settle: 0.12, drag: 1.4, windShare: 0.5, scatter: 0.5, windWear: 0.06 },
  /** Thrown stones and clods: up and straight back down. */
  grit: { lifeSec: 0.7, from: 0.16, to: 0.45, alpha: 0.6, rise: 2.4, settle: -3.2, drag: 3, windShare: 0, scatter: 0.9, windWear: 0 },
  spray: { lifeSec: 0.9, from: 0.3, to: 1.5, alpha: 0.6, rise: 1.3, settle: -0.9, drag: 2.4, windShare: 0.25, scatter: 0.45, windWear: 0.03 },
  snow: { lifeSec: 1.6, from: 0.3, to: 1.7, alpha: 0.32, rise: 0.9, settle: -0.3, drag: 1.8, windShare: 0.4, scatter: 0.45, windWear: 0.03 },
  /** Off the bowl of a tobacco pipe: a thread that a breath of wind takes away. */
  pipe: { lifeSec: 2.4, from: 0.025, to: 0.26, alpha: 0.42, rise: 0.2, settle: 0.13, drag: 1.6, windShare: 0.14, scatter: 0.02, windWear: 0.06, near: 0.25 },
  smoke: { lifeSec: 10, from: 1, to: 6, alpha: 0.85, rise: 1.6, settle: 0.5, drag: 0.7, windShare: 0.6, scatter: 0.16, windWear: 0.15 },
} as const satisfies Record<string, PuffLook>;
export type PuffLookId = keyof typeof PUFF_LOOKS;

/** Puffs per pool by machine (OVERHAUL.md §2.4). */
export const PUFF_BUDGET = { softwareGl: 64, mobile: 160, desktop: 256 } as const;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The most of the view that puffs may hide, whatever is stirring the road: on the road ahead, and out to 30 degrees either side. */
export const MAX_VIEW_COVER = { ahead: 0.35, aside: 0.5 } as const;
/**
 * The rule holds on a grid of sight lines two degrees apart: 30 degrees either side, and from 4 above the horizon (a road
 * going uphill) to 8 below it (the road some 10 m off). Nearer than that lies the player's own dust, which may be thick.
 */
const LINE_STEP = 0.035;
const LINES_ASIDE = 15;
const LINES_UP = 2;
const LINES_DOWN = 4;
const LINES_HIGH = LINES_UP + LINES_DOWN + 1;
const LINES_WIDE = 2 * LINES_ASIDE + 1;
/** The limit as a sum of logarithms, aimed a little low for the gaps between the lines. */
const LINE_LIMIT = Array.from({ length: LINES_WIDE }, (_, c) =>
  -Math.log(1 - (Math.abs(c - LINES_ASIDE) * LINE_STEP < 0.18 ? MAX_VIEW_COVER.ahead : MAX_VIEW_COVER.aside) * 0.92)
);
/** Dust counts in full within the first distance and not at all beyond the second (metres): a far plume hides no danger. */
const COUNTS_WITHIN_M = [30, 50] as const;
const counts = (far: number) => 1 - smooth(COUNTS_WITHIN_M[0], COUNTS_WITHIN_M[1], far);
/** A puff begins to thin this far (radians) before it reaches a crowded sight line. */
const THIN_EARLY = 0.1;
/** Puffs this near the eye are clear, and fade in to full by the second figure (metres). */
export const NEAR_FADE_M = [1, 4.5] as const;

export interface Puff {
  look: PuffLookId;
  x: number;
  y: number;
  z: number;
  vx?: number;
  vz?: number;
  /** sRGB hex. */
  color: number;
  strength: number;
  /** Seconds it has already been in the air, in this wind. */
  aged?: { sec: number; windMps: number };
}

export interface PuffPool {
  readonly size: number;
  /** For drawing: x, y, z, width and r, g, b (linear), alpha of puffs 0..alive()-1, plus their spin. */
  readonly place: Float32Array;
  readonly tint: Float32Array;
  readonly spin: Float32Array;
  /** Share of NEAR_FADE_M, by puff. */
  readonly near: Float32Array;
  alive: () => number;
  /** `share` caps how many live puffs one owner may hold; false when there is no room (nothing is cut short). */
  add: (puff: Puff, owner?: number, share?: number) => boolean;
  step: (dt: number, windMps: number) => void;
  /** Remove one owner's puffs at once. */
  drop: (owner: number) => void;
  /** Thins the puffs in the driver's view until they hide no more than MAX_VIEW_COVER of it. Call after step, before drawing. */
  keepViewClear: (eye: Vec3, forward: Vec3, dt: number) => void;
  clear: (seed?: number) => void;
}
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** The eye, and which way it faces along the ground. */
interface View {
  eye: Vec3;
  f: { x: number; z: number };
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** Seconds a puff lasts in this wind. */
export function puffLifeSec(look: PuffLookId, windMps: number): number {
  const l: PuffLook = PUFF_LOOKS[look];
  return l.lifeSec / (1 + l.windWear * Math.max(0, windMps));
}

/** Opacity over a puff's life: quick to show, slow to go. */
export function puffFade(age01: number): number {
  return Math.min(1, age01 / 0.04) * (1 - age01) ** 1.5;
}

/** Opacity across a puff, 1 at the centre and 0 at the rim; the shader draws the same curve. `r01`: 0 centre, 1 rim. */
export function puffProfile(r01: number): number {
  const t = Math.max(0, 1 - r01 * r01);
  return t * t;
}

// Per puff: velocity, birth height, age, strength, owner. Dead puffs are swapped out, so 0..count-1 are alive.
export function createPuffPool(size: number, seed = 0x1914): PuffPool {
  const place = new Float32Array(size * 4);
  const tint = new Float32Array(size * 4);
  const spin = new Float32Array(size);
  const near = new Float32Array(size);
  const vel = new Float32Array(size * 3);
  const age = new Float32Array(size);
  const ground = new Float32Array(size);
  const strength = new Float32Array(size);
  const spinRate = new Float32Array(size);
  const owner = new Int16Array(size);
  const look: PuffLookId[] = new Array(size).fill('dust');
  const held = new Map<number, number>();
  let rng = createSeededRng(seed);
  let count = 0;
  /** How far each sight line's puffs are thinned now, 1 not at all. */
  const thin = new Float32Array(LINES_WIDE * LINES_HIGH).fill(1);
  const depth = new Float32Array(thin.length);

  const copy = (from: number, to: number) => {
    place.copyWithin(to * 4, from * 4, from * 4 + 4);
    tint.copyWithin(to * 4, from * 4, from * 4 + 4);
    vel.copyWithin(to * 3, from * 3, from * 3 + 3);
    for (const a of [spin, near, age, ground, strength, spinRate, owner]) a[to] = a[from];
    look[to] = look[from];
  };

  const remove = (i: number) => {
    held.set(owner[i], (held.get(owner[i]) ?? 1) - 1);
    count--;
    if (i < count) copy(count, i);
  };

  /** Moves puff i on by dt; false when its time is up. */
  const advance = (i: number, dt: number, windMps: number): boolean => {
    const l: PuffLook = PUFF_LOOKS[look[i]];
    age[i] += dt / puffLifeSec(look[i], windMps);
    if (age[i] >= 1) return false;
    const wind = windVelocity(windMps, l.windShare);
    const pull = 1 - Math.exp(-l.drag * dt);
    vel[i * 3] += (wind.x - vel[i * 3]) * pull;
    vel[i * 3 + 1] += (l.settle - vel[i * 3 + 1]) * pull;
    vel[i * 3 + 2] += (wind.z - vel[i * 3 + 2]) * pull;
    const width = l.from + (l.to - l.from) * Math.sqrt(age[i]);
    place[i * 4] += vel[i * 3] * dt;
    // A puff grows upward off the road rather than into it.
    place[i * 4 + 1] = Math.max(place[i * 4 + 1] + vel[i * 3 + 1] * dt, ground[i] + width * 0.3);
    place[i * 4 + 2] += vel[i * 3 + 2] * dt;
    place[i * 4 + 3] = width;
    tint[i * 4 + 3] = l.alpha * strength[i] * puffFade(age[i]);
    spin[i] += spinRate[i] * dt;
    return true;
  };

  /** Visits the sight lines within `reach` (radians) of puff i's edge: line index, and distance from its centre. */
  const eachLine = (i: number, view: View, reach: number, visit: (line: number, off: number, radius: number, far: number) => void) => {
    const dx = place[i * 4] - view.eye.x;
    const dy = place[i * 4 + 1] - view.eye.y;
    const dz = place[i * 4 + 2] - view.eye.z;
    const far = dx * view.f.x + dz * view.f.z;
    if (far <= NEAR_FADE_M[0] * near[i]) return;
    const d = Math.hypot(dx, dy, dz);
    const aside = Math.atan2(dx * view.f.z - dz * view.f.x, far);
    const down = -Math.asin(dy / d);
    const radius = Math.asin(Math.min(1, place[i * 4 + 3] / 2 / d));
    const span = radius + reach;
    const c1 = Math.min(LINES_ASIDE, Math.floor((aside + span) / LINE_STEP));
    const r1 = Math.min(LINES_DOWN, Math.floor((down + span) / LINE_STEP));
    for (let c = Math.max(-LINES_ASIDE, Math.ceil((aside - span) / LINE_STEP)); c <= c1; c++) {
      for (let r = Math.max(-LINES_UP, Math.ceil((down - span) / LINE_STEP)); r <= r1; r++) {
        const off = Math.hypot(c * LINE_STEP - aside, r * LINE_STEP - down);
        if (off < span) visit((r + LINES_UP) * LINES_WIDE + c + LINES_ASIDE, off, radius, far);
      }
    }
  };

  return {
    size,
    place,
    tint,
    spin,
    near,
    alive: () => count,
    add: (p, by = 0, share = size) => {
      const mine = held.get(by) ?? 0;
      if (count >= size || mine >= share) return false;
      const l: PuffLook = PUFF_LOOKS[p.look];
      const i = count++;
      held.set(by, mine + 1);
      place.set([p.x, p.y, p.z, l.from], i * 4);
      tint.set([toLinear(((p.color >> 16) & 255) / 255), toLinear(((p.color >> 8) & 255) / 255), toLinear((p.color & 255) / 255), 0], i * 4);
      vel[i * 3] = (p.vx ?? 0) + (rng.next() - 0.5) * 2 * l.scatter;
      vel[i * 3 + 1] = l.rise * (0.7 + rng.next() * 0.6);
      vel[i * 3 + 2] = (p.vz ?? 0) + (rng.next() - 0.5) * 2 * l.scatter;
      ground[i] = p.y;
      age[i] = 0;
      strength[i] = p.strength;
      near[i] = l.near ?? 1;
      spin[i] = rng.next() * Math.PI * 2;
      spinRate[i] = (rng.next() - 0.5) * 0.5;
      owner[i] = by;
      look[i] = p.look;
      if (p.aged) {
        const steps = Math.ceil(p.aged.sec / 0.15);
        for (let n = 0; n < steps; n++) {
          if (advance(i, p.aged.sec / steps, p.aged.windMps)) continue;
          remove(i);
          return false;
        }
      }
      return true;
    },
    step: (dt, windMps) => {
      for (let i = count - 1; i >= 0; i--) if (!advance(i, dt, windMps)) remove(i);
    },
    drop: (by) => {
      for (let i = count - 1; i >= 0; i--) if (owner[i] === by) remove(i);
    },
    keepViewClear: (eye, forward, dt) => {
      const flat = Math.hypot(forward.x, forward.z) || 1;
      const view = { eye, f: { x: forward.x / flat, z: forward.z / flat } };
      // What each puff hides multiplies, so the logarithms add.
      depth.fill(0);
      for (let i = 0; i < count; i++) {
        const alpha = tint[i * 4 + 3];
        eachLine(i, view, 0, (line, off, radius, far) => {
          depth[line] -= Math.log(1 - Math.min(0.98, alpha * puffProfile(off / radius) * smooth(NEAR_FADE_M[0] * near[i], NEAR_FADE_M[1] * near[i], far) * counts(far)));
        });
      }
      let crowded = false;
      for (let k = 0; k < thin.length; k++) {
        const limit = LINE_LIMIT[k % LINES_WIDE];
        // Thins at once and thickens again slowly, so a passing puff does not make the rest flicker.
        thin[k] = Math.min(depth[k] > limit ? limit / depth[k] : 1, thin[k] + dt * 0.5);
        if (thin[k] < 1) crowded = true;
      }
      if (!crowded) return;
      for (let i = 0; i < count; i++) {
        let keep = 1;
        eachLine(i, view, THIN_EARLY, (line, off, radius, far) => {
          if (thin[line] < 1) keep = Math.min(keep, 1 + (thin[line] - 1) * (1 - smooth(0, THIN_EARLY, off - radius)) * counts(far));
        });
        tint[i * 4 + 3] *= keep;
      }
    },
    clear: (nextSeed = seed) => {
      count = 0;
      thin.fill(1);
      held.clear();
      rng = createSeededRng(nextSeed);
    },
  };
}
