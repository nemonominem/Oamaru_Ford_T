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
}

export const PUFF_LOOKS = {
  /** Hangs and drifts off downwind. */
  dust: { lifeSec: 7, from: 0.8, to: 5.2, alpha: 0.42, rise: 1.3, settle: 0.12, drag: 1.4, windShare: 0.5, scatter: 0.5, windWear: 0.06 },
  /** Thrown stones and clods: up and straight back down. */
  grit: { lifeSec: 0.7, from: 0.16, to: 0.45, alpha: 0.6, rise: 2.4, settle: -3.2, drag: 3, windShare: 0, scatter: 0.9, windWear: 0 },
  spray: { lifeSec: 0.9, from: 0.3, to: 1.5, alpha: 0.42, rise: 1.3, settle: -0.9, drag: 2.4, windShare: 0.25, scatter: 0.45, windWear: 0.03 },
  snow: { lifeSec: 1.6, from: 0.3, to: 1.7, alpha: 0.32, rise: 0.9, settle: -0.3, drag: 1.8, windShare: 0.4, scatter: 0.45, windWear: 0.03 },
  smoke: { lifeSec: 10, from: 1, to: 6, alpha: 0.75, rise: 1.6, settle: 0.5, drag: 0.7, windShare: 0.6, scatter: 0.16, windWear: 0.15 },
} as const satisfies Record<string, PuffLook>;
export type PuffLookId = keyof typeof PUFF_LOOKS;

/** Puffs per pool by machine (OVERHAUL.md §2.4). */
export const PUFF_BUDGET = { softwareGl: 64, mobile: 160, desktop: 256 } as const;

/** The most of the view straight ahead that puffs may hide, whatever is stirring the road. */
export const MAX_VIEW_COVER = 0.35;
/** Radians off the view's centre: puffs that reach inside the first are thinned in full, outside the second not at all. */
const CLEAR_CONE = [0.19, 0.4] as const;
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
}

export interface PuffPool {
  readonly size: number;
  /** For drawing: x, y, z, width and r, g, b (linear), alpha of puffs 0..alive()-1, plus their spin. */
  readonly place: Float32Array;
  readonly tint: Float32Array;
  readonly spin: Float32Array;
  alive: () => number;
  /** `share` caps how many live puffs one owner may hold; false when there is no room (nothing is cut short). */
  add: (puff: Puff, owner?: number, share?: number) => boolean;
  step: (dt: number, windMps: number) => void;
  /** Thins the puffs in the middle of the view until they hide no more than MAX_VIEW_COVER of it. Call after step, before drawing. */
  keepViewClear: (eye: Vec3, forward: Vec3, dt: number) => void;
  clear: (seed?: number) => void;
}
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Seconds a puff lasts in this wind. */
export function puffLifeSec(look: PuffLookId, windMps: number): number {
  const l: PuffLook = PUFF_LOOKS[look];
  return l.lifeSec / (1 + l.windWear * Math.max(0, windMps));
}

/** Opacity over a puff's life: quick to show, slow to go. */
export function puffFade(age01: number): number {
  return Math.min(1, age01 / 0.07) * (1 - age01) ** 1.5;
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
  let thin = 1;

  const copy = (from: number, to: number) => {
    place.copyWithin(to * 4, from * 4, from * 4 + 4);
    tint.copyWithin(to * 4, from * 4, from * 4 + 4);
    vel.copyWithin(to * 3, from * 3, from * 3 + 3);
    for (const a of [spin, age, ground, strength, spinRate, owner]) a[to] = a[from];
    look[to] = look[from];
  };

  /** Share of a sight line that puff i hides, at its own opacity `alpha`. */
  const hides = (i: number, eye: Vec3, dir: Vec3, alpha: number) => {
    const dx = place[i * 4] - eye.x;
    const dy = place[i * 4 + 1] - eye.y;
    const dz = place[i * 4 + 2] - eye.z;
    const along = dx * dir.x + dy * dir.y + dz * dir.z;
    if (along <= NEAR_FADE_M[0]) return 0;
    const off2 = dx * dx + dy * dy + dz * dz - along * along;
    const radius = place[i * 4 + 3] / 2;
    return off2 >= radius * radius ? 0 : alpha * puffProfile(Math.sqrt(off2) / radius) * smooth(NEAR_FADE_M[0], NEAR_FADE_M[1], along);
  };

  return {
    size,
    place,
    tint,
    spin,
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
      spin[i] = rng.next() * Math.PI * 2;
      spinRate[i] = (rng.next() - 0.5) * 0.5;
      owner[i] = by;
      look[i] = p.look;
      return true;
    },
    step: (dt, windMps) => {
      for (let i = 0; i < count; i++) {
        const l: PuffLook = PUFF_LOOKS[look[i]];
        age[i] += dt / puffLifeSec(look[i], windMps);
        if (age[i] >= 1) {
          held.set(owner[i], (held.get(owner[i]) ?? 1) - 1);
          count--;
          if (i < count) copy(count, i);
          i--;
          continue;
        }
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
      }
    },
    keepViewClear: (eye, forward, dt) => {
      const flat = Math.hypot(forward.x, forward.z) || 1;
      let worst = 0;
      // Nine sight lines: ahead and 6 degrees to either side, level and 4 and 8 degrees down onto the road. What
      // each puff hides multiplies, so the logarithms add.
      for (const side of [-0.105, 0, 0.105]) {
        for (const down of [0, 0.07, 0.14]) {
          const dir = { x: forward.x + (forward.z / flat) * side, y: forward.y - down, z: forward.z - (forward.x / flat) * side };
          const n = 1 / Math.hypot(dir.x, dir.y, dir.z);
          dir.x *= n;
          dir.y *= n;
          dir.z *= n;
          let depth = 0;
          for (let i = 0; i < count; i++) depth -= Math.log(1 - Math.min(0.98, hides(i, eye, dir, tint[i * 4 + 3])));
          worst = Math.max(worst, depth);
        }
      }
      const limit = -Math.log(1 - MAX_VIEW_COVER);
      const need = worst > limit ? limit / worst : 1;
      // Thins at once and thickens again slowly, so a passing puff does not make the rest flicker.
      thin = Math.min(need, thin + dt * 0.5);
      if (thin >= 1) return;
      for (let i = 0; i < count; i++) {
        const dx = place[i * 4] - eye.x;
        const dy = place[i * 4 + 1] - eye.y;
        const dz = place[i * 4 + 2] - eye.z;
        const d = Math.hypot(dx, dy, dz) || 1;
        const off = Math.acos(Math.min(1, Math.max(-1, (dx * forward.x + dy * forward.y + dz * forward.z) / d)));
        // Angle from the view's centre to the puff's near edge: all of the thinning inside the sight lines, none well off them.
        const edge = off - Math.asin(Math.min(1, place[i * 4 + 3] / 2 / d));
        tint[i * 4 + 3] *= 1 + (thin - 1) * (1 - smooth(CLEAR_CONE[0], CLEAR_CONE[1], edge));
      }
    },
    clear: (nextSeed = seed) => {
      count = 0;
      thin = 1;
      held.clear();
      rng = createSeededRng(nextSeed);
    },
  };
}
