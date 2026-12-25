/**
 * How a harnessed horse moves its legs (U-062). Plain numbers, no three.js: src/sim/harnessedHorse.ts puts the result on
 * the bones of the generated horse, tests/harnessedHorse.test.mjs measures it on the shipped model.
 *
 * Rule: a hoof on the ground is a point of the street, not of the horse. It stays where it landed while the body moves
 * over it, whatever the speed does, and the leg is solved to reach it. A gait only decides when each hoof lifts and
 * where it comes down again, so a hoof does not slide when the cart speeds up, turns or stops, and a horse that stops
 * finishes its step and then squares up. When a crash shoves the horse further than its legs reach, the hooves left behind
 * lift at once and step after it: the body never sinks more than `deepestSinkM`.
 *
 * Frame: metres, +Y up, +Z the way the horse faces, +X its left side; angles in radians. "Side angle" is a segment's
 * direction in the Y-Z plane, atan2(y, z); a turn by +a about X lowers it by a.
 */
export type Vec3 = readonly [number, number, number];
export type Quat = readonly [number, number, number, number];

export const LEG_BONES = ['upper', 'lower', 'cannon', 'pastern'] as const;
export const LEG_KEYS = ['hind_L', 'front_L', 'hind_R', 'front_R'] as const;
export type LegKey = (typeof LEG_KEYS)[number];

/** Order of the hooves as shares of the cycle (LEG_KEYS order), share of it on the ground, travel per cycle. */
export interface GaitTable {
  offsets: readonly [number, number, number, number];
  duty: number;
  strideM: number;
  /** Hoof clearance at mid swing, front and hind (m). */
  lift: readonly [number, number];
  /** Bend at mid swing: front knee (folds the cannon back), hind hock (folds it forward). */
  flex: readonly [number, number];
  /** The pastern trails in swing (fetlock bend), front and hind. */
  trail: readonly [number, number];
  /** Rise and fall of the body (m), twice a cycle. */
  bob: number;
  /** Nod of the neck, twice a cycle. */
  nod: number;
}

const D = Math.PI / 180;

/**
 * Two gaits, one skeleton. A cart horse walks at about 1 to 1.7 m/s and jogs above that; the drays of this town travel at 2.45 to
 * 3.1 m/s, which is a slow trot (a walk at that speed needs 2.6 strides a second and looks like a wind-up toy).
 * Both strides keep the ground travel under the body (stride x duty) near 0.7 m, about the most this skeleton reaches without
 * the body sinking visibly.
 */
export const HORSE_GAITS = {
  /** Four beats: near hind, near fore, off hind, off fore. */
  walk: { offsets: [0, 0.25, 0.5, 0.75], duty: 0.62, strideM: 1.2, lift: [0.13, 0.1], flex: [-62 * D, 34 * D], trail: [-46 * D, -34 * D], bob: 0.006, nod: 3 * D },
  /** Two beats: diagonal pairs, with a moment when all four are off the ground. */
  trot: { offsets: [0, 0.5, 0.5, 1], duty: 0.36, strideM: 1.9, lift: [0.2, 0.15], flex: [-78 * D, 46 * D], trail: [-52 * D, -40 * D], bob: 0.02, nod: 0.8 * D },
  /**
   * Four beats and a leap (C-168), for a horse that is let run (`gallops`): near hind, off hind, near fore, off fore, all gathered under
   * the body. The stride below is for 8 m/s; it grows with the speed, and the ground travel under the body stays the same.
   */
  gallop: { offsets: [1, 0.64, 0.86, 0.5], duty: 0.2, strideM: 3.6, lift: [0.34, 0.24], flex: [-96 * D, 52 * D], trail: [-60 * D, -44 * D], bob: 0, nod: 5 * D },
} as const satisfies Record<string, GaitTable>;

/** A galloping body rocks (radians, forehand up as the hind hooves land) and leaps (m) once a stride. */
export const GALLOP_BODY = { rock: 3.6 * D, rockAt: 0.02, leapM: 0.09, leapAt: 0.86 } as const;

export const HORSE_PACE = {
  /** Trot above the first speed, back to a walk below the second. */
  trotFromMps: 1.9,
  walkBelowMps: 1.6,
  /** Gallop above the first speed, back to a trot below the second; metres of stride for each m/s more or less than 8. */
  gallopFromMps: 4.6,
  trotBelowMps: 3.8,
  gallopStridePerMps: 0.2,
  /** Time to change from one gait to the other. */
  changeSec: 0.8,
  /** Below this the horse stands. */
  standBelowMps: 0.08,
  /** One step taken on the spot (finishing a stride, squaring up). */
  stepSec: 0.42,
  /** No leg swings faster than this, even one that starts late. */
  quickestSwingSec: 0.22,
  /** A standing horse moves a hoof that is further than this from its place. */
  squareUpM: 0.07,
  /** A planted hoof this far past the end of its path is lifted early, and so is one this far to the side: a tight turn or a shove. */
  overstretchM: 0.01,
  asideM: 0.16,
  /** The body never sinks further than this for a hoof; a hoof that would need more lifts instead, as when a crash shoves the horse. */
  deepestSinkM: 0.09,
  /** Further than this the horse was put somewhere else: all four hooves go to their places. */
  relocatedM: 1.6,
} as const;

/** Rest pose of one leg: shoulder or hip, elbow or stifle, knee or hock, fetlock, middle of the hoof on the ground. */
export interface LegRest {
  key: LegKey;
  joints: readonly [Vec3, Vec3, Vec3, Vec3, Vec3];
  lengths: readonly number[];
  angles: readonly number[];
  /** Middle of the hoof's path under the body: where the leg reaches as far forward as back. */
  centreZ: number;
}

export function legRest(key: LegKey, joints: LegRest['joints']): LegRest {
  const lengths: number[] = [];
  const angles: number[] = [];
  for (let i = 0; i < 4; i++) {
    const dy = joints[i + 1][1] - joints[i][1];
    const dz = joints[i + 1][2] - joints[i][2];
    lengths.push(Math.hypot(dy, dz));
    angles.push(Math.atan2(dy, dz));
  }
  return { key, joints, lengths, angles, centreZ: joints[0][2] + joints[4][2] - joints[3][2] };
}

/** A pulling horse keeps its hind legs under it: the middle of their path lies this far ahead of the middle of their reach. */
const HIND_UNDER_M = 0.06;

/** A pair of legs shares one path, or the gait limps. */
export function pairLegs(legs: LegRest[]): LegRest[] {
  return legs.map((l) => {
    const pair = legs.filter((o) => o.key.slice(0, 4) === l.key.slice(0, 4));
    const middle = pair.reduce((s, o) => s + o.centreZ, 0) / pair.length;
    return { ...l, centreZ: middle + (l.key.startsWith('hind') ? HIND_UNDER_M : 0) };
  });
}

export interface LegPose {
  /** Turn of each bone away from its rest direction in the side plane (absolute, about +X). */
  turn: [number, number, number, number];
  /** Swing of the whole leg sideways, about +Z at the top joint. */
  sideways: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const frac = (v: number) => v - Math.floor(v);

/** Furthest a knee or hock opens to reach a hoof at the ends of its path. */
const OPEN_LIMIT = 30 * D;

/** Lower bone and cannon as one piece, the joint between them bent by `flex` from rest: its length and its direction from the lower bone. */
function lowerPiece(leg: LegRest, flex: number): [length: number, lean: number] {
  const rel = leg.angles[2] - leg.angles[1] + flex;
  const y = Math.sin(rel) * leg.lengths[2];
  const z = leg.lengths[1] + Math.cos(rel) * leg.lengths[2];
  return [Math.hypot(y, z), Math.atan2(y, z)];
}

/** The turn that opens a joint bent by `flex` as far as it goes: to straight, never past it. */
function straighten(leg: LegRest, flex: number): number {
  const rel = leg.angles[2] - leg.angles[1] + flex;
  return -clamp(rel, -OPEN_LIMIT - Math.abs(flex), OPEN_LIMIT + Math.abs(flex));
}

/** How far the body must sink (m of leg length missing) for this leg to reach `hoof`, joint opened as far as it goes. */
export function reachShortfall(leg: LegRest, hoof: Vec3, trail: number, sink: number): number {
  const t = leg.joints[0];
  const a = leg.angles[3] + trail;
  const across = leg.joints[4][0] - t[0];
  const down = Math.sqrt(Math.max(1e-6, (hoof[0] - t[0]) ** 2 + (hoof[1] - t[1] + sink) ** 2 - across * across));
  const fy = -down - Math.sin(a) * leg.lengths[3];
  const fz = hoof[2] - Math.cos(a) * leg.lengths[3] - t[2];
  return Math.hypot(fy, fz) - (leg.lengths[0] + lowerPiece(leg, straighten(leg, 0))[0]) * 0.985;
}

/** The leg's joints for a hoof at `hoof` (horse frame), the body sunk by `sink`. */
export function solveLeg(leg: LegRest, hoof: Vec3, flex: number, trail: number, sink: number): LegPose {
  const [tx, ty0, tz] = leg.joints[0];
  const ty = ty0 - sink;
  // Sideways: turn the leg's own plane about the top joint until the hoof lies in it. The bones only turn about X inside the
  // plane, so the hoof's offset across it stays the rest offset.
  const across = leg.joints[4][0] - tx;
  const r = Math.hypot(hoof[0] - tx, hoof[1] - ty);
  const sideways = Math.atan2(hoof[0] - tx, ty - hoof[1]) - Math.asin(clamp(across / r, -1, 1));
  const down = Math.sqrt(Math.max(1e-6, r * r - across * across));

  const aPastern = leg.angles[3] + trail;
  const fy = -down - Math.sin(aPastern) * leg.lengths[3];
  const fz = hoof[2] - tz - Math.cos(aPastern) * leg.lengths[3];
  const need = Math.hypot(fy, fz);
  const upper = leg.lengths[0];
  // Knee or hock: bent by `flex`, opened a little where the hoof is out of reach, as at the start and end of a step.
  let bend = flex;
  let [len, lean] = lowerPiece(leg, bend);
  if (upper + len < need * 1.002) {
    let lo = 0;
    let hi = 1;
    const all = straighten(leg, flex);
    if (upper + lowerPiece(leg, flex + all)[0] >= need * 1.002) {
      for (let k = 0; k < 14; k++) {
        const m = (lo + hi) / 2;
        if (upper + lowerPiece(leg, flex + all * m)[0] >= need * 1.002) hi = m;
        else lo = m;
      }
    }
    bend = flex + all * hi;
    [len, lean] = lowerPiece(leg, bend);
  }
  const dist = clamp(need, Math.abs(upper - len) + 1e-4, (upper + len) * 0.9999);
  const at = Math.atan2(fy, fz);
  const corner = Math.acos(clamp((upper * upper + dist * dist - len * len) / (2 * upper * dist), -1, 1));
  // A horse's elbow is behind the line of its leg and its stifle ahead of it, always: choosing the nearer solution instead lets the
  // joint snap through when the leg is almost straight.
  const aUpper = at + (leg.key.startsWith('hind') ? corner : -corner);
  const aLower = Math.atan2(fy - Math.sin(aUpper) * upper, fz - Math.cos(aUpper) * upper) - lean;
  const aCannon = aLower + leg.angles[2] - leg.angles[1] + bend;
  return {
    turn: [
      -wrap(aUpper - leg.angles[0]),
      -wrap(aLower - leg.angles[1]),
      -wrap(aCannon - leg.angles[2]),
      -wrap(aPastern - leg.angles[3]),
    ],
    sideways,
  };
}

interface Hoof {
  /** Where it stands on the street, or where it left it. */
  x: number;
  y: number;
  z: number;
  /** -1 on the ground, else progress of the swing 0..1. */
  swing: number;
  /** A step on the spot goes by the clock, a stride by distance. */
  onTheSpot: boolean;
  /** How long a step on the spot takes. */
  stepSec: number;
  /** Where the swing is heading (horse frame, along Z) and how much it lags the body at each end; eased when the pace changes. */
  aim: number;
  back: number;
  /** Where it left the ground (horse frame, along Z). */
  from: number;
  /** How far the horse went since then (m): a galloping horse is metres on before the hoof lands. */
  gone: number;
}

export interface HorsePose {
  /** How far the body has sunk below its rest height (m). */
  sink: number;
  legs: [LegPose, LegPose, LegPose, LegPose];
  /** Share of the cycle, and 0 walk .. 1 trot. */
  phase: number;
  /** Strides made, a number that only grows; its fraction is `phase`. Setting off starts it lower: no hoof fell then. */
  strides: number;
  trot: number;
  /** 0 .. 1, for a horse that may gallop. */
  gallop: number;
  /** How the body rocks (nose down is plus) and how high it leaps: the caller moves the horse so before the next update. */
  rock: number;
  leap: number;
  /** Extra neck lowering from the gait's nod. */
  nod: number;
  standingSec: number;
}

/** Column-major rigid transform, as THREE.Matrix4.elements. */
type Rigid = ArrayLike<number>;

export interface HorseMover {
  /**
   * Move on by `dt` with the horse at `world`, going forward at `speedMps`. `groundY` gives the street's height (default: the
   * horse's own ground plane).
   */
  update: (dt: number, world: Rigid, speedMps: number, groundY?: (x: number, z: number) => number) => HorsePose;
  readonly pose: HorsePose;
  /** Horse frame, for tests and debugging: hoof on the ground or not, and its place. */
  hooves: () => { key: LegKey; planted: boolean; world: Vec3 }[];
}

export function createHorseMover(legsIn: LegRest[], seed = 0, gallops = false): HorseMover {
  const legs = LEG_KEYS.map((k) => legsIn.find((l) => l.key === k)!);
  const hooves: Hoof[] = legs.map(() => ({ x: 0, y: 0, z: 0, swing: -1, onTheSpot: false, stepSec: HORSE_PACE.stepSec, aim: 0, back: 0, from: 0, gone: 0 }));
  let started = false;
  let phase = frac(seed);
  let trot = 0;
  let wantsTrot = false;
  let run = 0;
  let wantsRun = false;
  let sink = 0;
  let stood = true;
  const pose: HorsePose = {
    sink: 0,
    legs: legs.map(() => ({ turn: [0, 0, 0, 0], sideways: 0 })) as unknown as HorsePose['legs'],
    phase,
    strides: phase,
    trot,
    gallop: 0,
    rock: 0,
    leap: 0,
    nod: 0,
    standingSec: 0,
  };

  const update: HorseMover['update'] = (dt, w, speedMps, groundY) => {
    const toWorld = (x: number, y: number, z: number): Vec3 => [
      w[0] * x + w[4] * y + w[8] * z + w[12],
      w[1] * x + w[5] * y + w[9] * z + w[13],
      w[2] * x + w[6] * y + w[10] * z + w[14],
    ];
    const toLocal = (x: number, y: number, z: number): Vec3 => {
      const [dx, dy, dz] = [x - w[12], y - w[13], z - w[14]];
      return [w[0] * dx + w[1] * dy + w[2] * dz, w[4] * dx + w[5] * dy + w[6] * dz, w[8] * dx + w[9] * dy + w[10] * dz];
    };
    /** The street under a point of the horse's own ground plane, no further off than a kerb. */
    const onStreet = (x: number, z: number): Vec3 => {
      const p = toWorld(x, 0, z);
      if (!groundY) return p;
      return [p[0], p[1] + clamp(groundY(p[0], p[2]) - p[1], -0.12, 0.12), p[2]];
    };
    const plant = (h: Hoof, x: number, z: number) => {
      [h.x, h.y, h.z] = onStreet(x, z);
      h.swing = -1;
      h.onTheSpot = false;
    };
    const homeX = (l: LegRest) => l.joints[4][0];
    const homeZ = (l: LegRest) => l.joints[4][2];

    const lost = started && hooves.some((h, i) => {
      const p = toLocal(h.x, h.y, h.z);
      return Math.hypot(p[0] - homeX(legs[i]), p[2] - legs[i].centreZ) > HORSE_PACE.relocatedM * (h.swing < 0 ? 1 : 2) + run * h.gone;
    });
    if (!started || lost) {
      started = true;
      legs.forEach((l, i) => plant(hooves[i], homeX(l), homeZ(l)));
      sink = 0;
    }

    const v = Math.max(0, speedMps);
    const standing = v < HORSE_PACE.standBelowMps;
    if (v > HORSE_PACE.trotFromMps) wantsTrot = true;
    else if (v < HORSE_PACE.walkBelowMps) wantsTrot = false;
    trot = clamp(trot + ((wantsTrot ? 1 : -1) * dt) / HORSE_PACE.changeSec, 0, 1);
    const g = trot * trot * (3 - 2 * trot);
    if (v > HORSE_PACE.gallopFromMps) wantsRun = gallops;
    else if (v < HORSE_PACE.trotBelowMps) wantsRun = false;
    run = clamp(run + ((wantsRun ? 1 : -1) * dt) / HORSE_PACE.changeSec, 0, 1);
    const r = run * run * (3 - 2 * run);
    const { walk: W, trot: T, gallop: G } = HORSE_GAITS;
    const gait = (walk: number, trotting: number, galloping: number) => mix(mix(walk, trotting, g), galloping, r);
    const longStride = Math.max(2.4, G.strideM + HORSE_PACE.gallopStridePerMps * (v - 8));
    const duty = gait(W.duty, T.duty, (G.duty * G.strideM) / longStride);
    // A slow walk is a short one.
    const stride = gait(W.strideM * clamp(0.55 + 0.45 * (v / 1.1), 0.55, 1), T.strideM, longStride);
    const reach = (stride * duty) / 2;
    const offsets = W.offsets.map((o, i) => gait(o, T.offsets[i], G.offsets[i]));
    if (!standing && stood) {
      // Setting off: begin where the hooves already stand, or the first strides are out of reach.
      let best = Infinity;
      const from = hooves.map((h) => toLocal(h.x, h.y, h.z)[2]);
      const seedPhase = phase;
      for (let k = 0; k < 48; k++) {
        const ph = frac(seedPhase + k / 48);
        let miss = 0;
        legs.forEach((l, i) => {
          const p = frac(ph + offsets[i]);
          miss += p < duty ? (from[i] - (l.centreZ + reach - p * stride)) ** 2 : (from[i] - (l.centreZ - reach)) ** 2 * 0.3;
        });
        if (miss < best - 1e-9) [best, phase] = [miss, ph];
      }
      pose.strides = phase < pose.strides ? phase : phase - 1;
    }
    stood = standing;
    const cycles = standing ? 0 : (v * dt) / stride;
    phase = frac(phase + cycles);
    pose.strides += cycles;
    pose.standingSec = standing ? pose.standingSec + dt : 0;

    // 1. Which hooves lift, land and step.
    const stepping = hooves.some((h) => h.swing >= 0);
    let furthest = -1;
    if (standing && !stepping) {
      let worst: number = HORSE_PACE.squareUpM;
      hooves.forEach((h, i) => {
        const p = toLocal(h.x, h.y, h.z);
        const off = Math.hypot(p[0] - homeX(legs[i]), p[2] - homeZ(legs[i]));
        if (off > worst) [worst, furthest] = [off, i];
      });
    }
    const local: Vec3[] = [];
    const landing: Vec3[] = [];
    let sinkWanted = 0;
    hooves.forEach((h, i) => {
      const leg = legs[i];
      const front = leg.key.startsWith('front') ? 0 : 1;
      const p = frac(phase + offsets[i]);
      const inSwing = !standing && p >= duty;
      let at = toLocal(h.x, h.y, h.z);
      const wasDown = h.swing < 0;
      if (wasDown) {
        // A tight turn, a shove or a change of pace can leave a hoof behind: it is lifted before the leg runs out.
        const dz = at[2] - leg.centreZ;
        const stretched = !standing && (dz < -reach - HORSE_PACE.overstretchM || Math.hypot(at[0] - homeX(leg), Math.max(0, dz - reach)) > HORSE_PACE.asideM);
        if (inSwing) Object.assign(h, { swing: 0, onTheSpot: false });
        else if (reachShortfall(leg, at, 0, HORSE_PACE.deepestSinkM) > 0) Object.assign(h, { swing: 0, onTheSpot: true, stepSec: HORSE_PACE.quickestSwingSec });
        else if (i === furthest || stretched) Object.assign(h, { swing: 0, onTheSpot: true, stepSec: HORSE_PACE.stepSec });
      }
      const lifted = wasDown && h.swing >= 0;
      if (h.swing >= 0) {
        h.gone += v * dt;
        if (standing) h.onTheSpot = true;
        const fastest = dt / HORSE_PACE.quickestSwingSec;
        if (h.onTheSpot) h.swing += dt / h.stepSec;
        // By distance: the rest of the swing is spread over the rest of its share, so it lands on the beat.
        else if (inSwing) h.swing += Math.min(fastest, (1 - h.swing) * (cycles / (1 - p + cycles)));
        else h.swing += fastest;
        if (h.swing > 0.995) h.swing = 1;
        const targetZ = standing ? homeZ(leg) : leg.centreZ + reach - (inSwing ? 0 : p * stride);
        const back = standing || h.onTheSpot ? 0 : -0.45 * stride * (1 - duty);
        if (lifted) Object.assign(h, { aim: targetZ, back, from: at[2], gone: 0 });
        const ease = 1 - Math.exp(-14 * dt);
        h.aim += (targetZ - h.aim) * ease;
        h.back += (back - h.back) * ease;
        if (h.swing >= 1) {
          plant(h, homeX(leg), h.aim);
          at = toLocal(h.x, h.y, h.z);
        } else {
          // Leaves and meets the ground going back under the body, as the street does; carried forward in between.
          const u = h.swing;
          const u2 = u * u;
          const u3 = u2 * u;
          const s = 3 * u2 - 2 * u3;
          // At a gallop the street runs metres away under a hoof in the air: it swings from where it left the body, or the leg would
          // be pulled out straight behind and snap forward.
          const from = mix(at[2], h.from, r);
          const z = from + (h.aim - from) * s + h.back * (2 * u3 - 3 * u2 + u);
          const lift = (h.onTheSpot ? 0.6 : 1) * gait(W.lift[front], T.lift[front], G.lift[front]) * Math.sin(Math.PI * Math.pow(u, 0.85));
          const [, landY] = toLocal(...onStreet(homeX(leg), h.aim));
          at = [mix(at[0], homeX(leg), s), mix(at[1], landY, s) + lift, z];
          landing[i] = [homeX(leg), landY, h.aim];
        }
      }
      local[i] = at;
      // The body sinks a little for a leg at the end of its reach; a hoof about to land asks for it in time.
      const ask = h.swing < 0 ? 1 : clamp((h.swing - 0.5) / 0.5, 0, 1);
      if (ask > 0) {
        const to = h.swing < 0 ? at : landing[i];
        let need = 0;
        for (let k = 0; k < 3; k++) {
          const short = reachShortfall(leg, to, 0, need);
          if (short <= 0) break;
          need += short * 1.25;
        }
        sinkWanted = Math.max(sinkWanted, Math.min(need, HORSE_PACE.deepestSinkM) * ask);
      }
    });

    // 2. The body: rise and fall of the gait, and the sink above; quick down, slower up.
    const moving = clamp(v / 0.8, 0, 1);
    const beat = Math.cos(4 * Math.PI * phase);
    // Trot: lowest at mid stance, a quarter of the way into each half cycle's support.
    const bob = moving * gait(W.bob * beat, T.bob * Math.cos(4 * Math.PI * (phase - duty / 2)), G.bob);
    const target = Math.max(sinkWanted, sinkWanted + bob);
    sink = target > sink ? target : Math.max(target, sink - 0.35 * dt);

    // 3. The legs.
    hooves.forEach((h, i) => {
      const leg = legs[i];
      const front = leg.key.startsWith('front') ? 0 : 1;
      const u = h.swing;
      // The bend sets in and lets go gently, and is over before the hoof lands.
      const k = u < 0 ? 0 : Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.15)), 1.5) * (h.onTheSpot ? 0.6 : 1);
      const flex = gait(W.flex[front], T.flex[front], G.flex[front]) * k;
      let trail = gait(W.trail[front], T.trail[front], G.trail[front]) * k;
      if (u < 0) trail = 0;
      pose.legs[i] = solveLeg(leg, local[i], flex, trail, sink);
    });
    pose.sink = sink;
    pose.phase = phase;
    pose.trot = g;
    pose.gallop = r;
    pose.rock = -r * GALLOP_BODY.rock * Math.cos(2 * Math.PI * (phase - GALLOP_BODY.rockAt));
    pose.leap = r * GALLOP_BODY.leapM * (0.5 + 0.5 * Math.cos(2 * Math.PI * (phase - GALLOP_BODY.leapAt))) ** 2;
    // Twice a stride at a walk and a trot; once at a gallop, down as the forehand lands.
    pose.nod = moving * mix(mix(W.nod, T.nod, g) * Math.sin(4 * Math.PI * phase + 0.6), -G.nod * Math.cos(2 * Math.PI * (phase - 0.04)), r);
    return pose;
  };

  return {
    update,
    pose,
    hooves: () => hooves.map((h, i) => ({ key: legs[i].key, planted: h.swing < 0, world: [h.x, h.y, h.z] })),
  };
}
