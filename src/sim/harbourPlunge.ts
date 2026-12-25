/**
 * U-031: the car leaves the wharf, falls into Oamaru Harbour, floats a moment, sinks nose first, and the drive ends.
 *
 * Pipeline (one owner per step):
 *   terrain.ts        says where water is (surface 'water') and where its surface lies (HARBOUR_WATER_SURFACE_Y).
 *   physics.ts        starts a plunge the step the car's centre crosses onto water, then hands every later step here.
 *   harbourPlunge.ts  (this file, pure, no THREE) owns the fall, splash, float, sink and the game-over test,
 *                     the restart pose on the deck, and the surfacing line.
 *   OamaruViewport    reacts to the plunge record only: splash sound and spray on a new splashSeq, bubbles from
 *                     bubbleRate, the witness camera, and the game-over card once isHarbourGameOver() is true.
 *
 * Nothing here is random: the same entry gives the same fall (QA scenario wharf-edge, tests/harbourPlunge.test.mjs).
 */
import { HARBOUR_WATER_SURFACE_Y, WHARF_DECK_SPEC, getTerrainHeightAndSurface } from './terrain';
import type { PassengerId } from './passengers';
import type { VehicleState } from './types';

export type HarbourPlungePhase = 'falling' | 'floating' | 'sinking' | 'sunk';

export interface HarbourPlungeState {
  phase: HarbourPlungePhase;
  /** Seconds in the current phase. */
  phaseT: number;
  /** Seconds since the car went over. */
  totalT: number;
  /** Last point of the car's centre on land, and the outward (land -> water) edge normal, unit and horizontal. */
  edgeX: number;
  edgeZ: number;
  /** Height of the land at the edge (the deck top for the wharf): the lip the car tips over. */
  edgeY: number;
  normalX: number;
  normalZ: number;
  entrySpeedMps: number;
  /** Tip the car settles into while it falls: positive pitch is nose down, negative roll drops the car's left side. */
  pitchTarget: number;
  rollTarget: number;
  /** Increments once, at the moment the car meets the water; the viewport plays the splash when it changes. */
  splashSeq: number;
  splashStrength: number;
  splashX: number;
  splashZ: number;
  /** 0..1, how hard air is escaping; the viewport turns it into bubbles at the surface above the car. */
  bubbleRate: number;
}

export const HARBOUR_PLUNGE_TUNING = {
  gravity: 9.81,
  /** Nose-down tip rate while falling (rad/s), and the largest tip for a car that crawls off the edge. */
  tipRate: 2.4,
  maxTip: 1.1,
  /** A fast car flies flatter: the tip shrinks by this much per m/s of entry speed. */
  tipPerMps: 0.07,
  minTip: 0.35,
  /** How far below the surface the car's wheel line floats (the body is about half under). */
  floatDraft: 0.55,
  floatSeconds: 1.4,
  floatPitch: 0.22,
  /** Sinking: the engine is the heavy end, so the nose goes down first. */
  sinkPitch: 1.2,
  sinkPitchRate: 0.55,
  sinkSpeedMps: 1.0,
  sinkSeconds: 3.4,
  /** Pause on the empty water before the game-over card. */
  sunkHoldSeconds: 0.6,
  /** Half the car's length and width (carFootprint.ts measures +-0.815 x +-1.74 m). */
  halfLength: 1.74,
  halfWidth: 0.82,
  /** While its tail still rests on the lip, the car keeps sliding out at least this fast (it never balances there). */
  minSlideOffMps: 0.9,
  /** Restart: this far back from the edge, facing inland. */
  restartBackM: 6,
} as const;

const T = HARBOUR_PLUNGE_TUNING;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function approach(current: number, target: number, rate: number, dt: number): number {
  const d = target - current;
  const step = rate * dt;
  return Math.abs(d) <= step ? target : current + Math.sign(d) * step;
}

export function isHarbourWaterAt(x: number, z: number): boolean {
  return getTerrainHeightAndSurface(x, z, true).surface === 'water';
}

/**
 * Outward normal of the water edge the car crossed between (prevX, prevZ) and (x, z).
 * Decided by the terrain itself: if moving along x alone already reaches water, the edge runs along z, and so on.
 * Falls back to the direction of travel for a diagonal corner crossing.
 */
export function waterEdgeNormal(prevX: number, prevZ: number, x: number, z: number): { nx: number; nz: number } {
  const dx = x - prevX;
  const dz = z - prevZ;
  const xAlone = Math.abs(dx) > 1e-6 && isHarbourWaterAt(x, prevZ);
  const zAlone = Math.abs(dz) > 1e-6 && isHarbourWaterAt(prevX, z);
  if (xAlone && !zAlone) return { nx: Math.sign(dx), nz: 0 };
  if (zAlone && !xAlone) return { nx: 0, nz: Math.sign(dz) };
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return { nx: 1, nz: 0 };
  return { nx: dx / len, nz: dz / len };
}

/** Starts the plunge on the step the car's centre first stands over water. Keeps the car's speed: it flies on. */
export function startHarbourPlunge(state: VehicleState, prevX: number, prevZ: number): HarbourPlungeState {
  const { nx, nz } = waterEdgeNormal(prevX, prevZ, state.x, state.z);
  const fwdX = Math.sin(state.yaw);
  const fwdZ = Math.cos(state.yaw);
  const leftX = Math.cos(state.yaw);
  const leftZ = -Math.sin(state.yaw);
  const speed = Math.hypot(state.vx, state.vz);
  const tip = clamp(T.maxTip - speed * T.tipPerMps, T.minTip, T.maxTip);
  // The side over the edge drops: forward off the end tips the nose, sideways off a side rolls the car that way.
  const along = nx * fwdX + nz * fwdZ;
  const across = nx * leftX + nz * leftZ;
  const plunge: HarbourPlungeState = {
    phase: 'falling',
    phaseT: 0,
    totalT: 0,
    edgeX: prevX,
    edgeZ: prevZ,
    edgeY: getTerrainHeightAndSurface(prevX, prevZ, true).height,
    normalX: nx,
    normalZ: nz,
    entrySpeedMps: speed,
    pitchTarget: tip * along,
    rollTarget: -tip * across,
    splashSeq: 0,
    splashStrength: 0,
    splashX: state.x,
    splashZ: state.z,
    bubbleRate: 0,
  };
  state.vy = Math.min(state.vy, 0);
  state.plunge = plunge;
  return plunge;
}

/**
 * Horizontal move while in the harbour. Land is solid from below: the wharf face, pilings and seawall stop the car
 * instead of letting it slide back onto the planks. This keeps the invariant physics.ts relies on: a plunging car's
 * centre is always over water, so a centre found on land means the car was moved there (reset, restore, teleport).
 */
function moveInWater(state: VehicleState, dt: number): void {
  const nx = state.x + state.vx * dt;
  const nz = state.z + state.vz * dt;
  if (isHarbourWaterAt(nx, nz)) {
    state.x = nx;
    state.z = nz;
  } else if (isHarbourWaterAt(nx, state.z)) {
    state.x = nx;
    state.vz = 0;
  } else if (isHarbourWaterAt(state.x, nz)) {
    state.z = nz;
    state.vx = 0;
  } else {
    state.vx = 0;
    state.vz = 0;
  }
}

function enterPhase(p: HarbourPlungeState, phase: HarbourPlungePhase): void {
  p.phase = phase;
  p.phaseT = 0;
}

/** Advances the plunge by dt. Replaces the whole driving step while the car is in the harbour. */
export function stepHarbourPlunge(state: VehicleState, dt: number): void {
  const p = state.plunge;
  if (!p) return;
  p.phaseT += dt;
  p.totalT += dt;

  if (p.phase === 'falling') {
    state.vy -= T.gravity * dt;
    // Pivot on the lip: while the trailing end still overhangs the land, the car rotates about the edge instead of
    // dropping through the planks, and slides out until it is clear.
    const out = (state.x - p.edgeX) * p.normalX + (state.z - p.edgeZ) * p.normalZ;
    const along = Math.abs(p.normalX * Math.sin(state.yaw) + p.normalZ * Math.cos(state.yaw));
    const extent = along * T.halfLength + Math.sqrt(Math.max(0, 1 - along * along)) * T.halfWidth;
    const tilt = Math.min(1.25, Math.hypot(state.pitch, state.roll));
    const restingOnLip = out < extent * Math.cos(tilt);
    if (restingOnLip) {
      const vOut = state.vx * p.normalX + state.vz * p.normalZ;
      if (vOut < T.minSlideOffMps) {
        state.vx += (T.minSlideOffMps - vOut) * p.normalX;
        state.vz += (T.minSlideOffMps - vOut) * p.normalZ;
      }
    }
    moveInWater(state, dt);
    state.y += state.vy * dt;
    if (restingOnLip) {
      const lipY = p.edgeY - Math.max(0, out) * Math.tan(tilt);
      if (state.y < lipY) {
        state.y = lipY;
        state.vy = Math.max(state.vy, -Math.max(0, out) * 2);
      }
    }
    state.pitch = approach(state.pitch, p.pitchTarget, T.tipRate, dt);
    state.roll = approach(state.roll, p.rollTarget, T.tipRate, dt);
    if (state.y <= HARBOUR_WATER_SURFACE_Y) {
      state.y = HARBOUR_WATER_SURFACE_Y;
      p.splashSeq += 1;
      p.splashStrength = clamp(Math.abs(state.vy) / 7 + Math.hypot(state.vx, state.vz) / 12, 0.35, 1);
      p.splashX = state.x;
      p.splashZ = state.z;
      // Water takes most of the speed at once; the engine drowns.
      state.vy *= 0.2;
      state.vx *= 0.4;
      state.vz *= 0.4;
      state.engineRunning = false;
      state.ignitionOn = false;
      state.crankingProgress = 0;
      state.rpm = 0;
      state.impactStrength = Math.max(state.impactStrength, p.splashStrength);
      enterPhase(p, 'floating');
    }
  } else if (p.phase === 'floating') {
    const floatY = HARBOUR_WATER_SURFACE_Y - T.floatDraft + Math.sin(p.totalT * 3.1) * 0.05;
    state.vy += ((floatY - state.y) * 14 - state.vy * 4.5) * dt;
    state.y += state.vy * dt;
    const drag = Math.exp(-1.8 * dt);
    state.vx *= drag;
    state.vz *= drag;
    moveInWater(state, dt);
    state.pitch = approach(state.pitch, T.floatPitch, 1.5, dt);
    state.roll = approach(state.roll, p.rollTarget * 0.4, 1.2, dt);
    p.bubbleRate = 0.3;
    if (p.phaseT >= T.floatSeconds) enterPhase(p, 'sinking');
  } else if (p.phase === 'sinking') {
    const sinkSpeed = T.sinkSpeedMps * clamp(p.phaseT / 0.8, 0, 1);
    state.vy = -sinkSpeed;
    state.y += state.vy * dt;
    const drag = Math.exp(-2.5 * dt);
    state.vx *= drag;
    state.vz *= drag;
    moveInWater(state, dt);
    state.pitch = approach(state.pitch, T.sinkPitch, T.sinkPitchRate, dt);
    state.roll = approach(state.roll, 0, 0.3, dt);
    p.bubbleRate = clamp(1 - (p.phaseT / T.sinkSeconds) * 0.6, 0.4, 1);
    if (p.phaseT >= T.sinkSeconds) {
      state.vx = 0;
      state.vy = 0;
      state.vz = 0;
      enterPhase(p, 'sunk');
    }
  } else {
    p.bubbleRate = Math.max(0, 0.15 - p.phaseT * 0.1);
  }

  state.speedMps = Math.hypot(state.vx, state.vz);
  state.speedMph = state.speedMps * 2.23694;
  state.forwardSpeedMps = 0;
  state.yawRate = 0;
  state.skidIntensity = 0;
  state.rearLockup = false;
  state.currentSurface = 'water';
  for (let i = 0; i < 4; i++) state.wheels[i].grounded = false;
}

/** True once the car has gone down and the water has settled: the drive is over. */
export function isHarbourGameOver(p: HarbourPlungeState | null | undefined): boolean {
  return !!p && p.phase === 'sunk' && p.phaseT >= T.sunkHoldSeconds;
}

export interface HarbourRestartPose {
  x: number;
  z: number;
  yaw: number;
}

/** True when the car's footprint at (x, z) stands wholly on the deck, clear of the edges. */
function footprintOnLand(x: number, z: number, yaw: number): boolean {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const lx = Math.cos(yaw);
  const lz = -Math.sin(yaw);
  for (const [a, b] of [[2.2, 1.2], [2.2, -1.2], [-2.2, 1.2], [-2.2, -1.2], [0, 0]] as const) {
    if (isHarbourWaterAt(x + fx * a + lx * b, z + fz * a + lz * b)) return false;
  }
  return true;
}

/**
 * Restart here: back on the planks, restartBackM from where the car went over, facing inland (U-031 acceptance 2).
 * Walks further inland if that spot is still too near water, and falls back to the middle of the wharf.
 */
export function computeHarbourRestartPose(p: Pick<HarbourPlungeState, 'edgeX' | 'edgeZ' | 'normalX' | 'normalZ'>): HarbourRestartPose {
  const yaw = Math.atan2(-p.normalX, -p.normalZ);
  const zLimit = WHARF_DECK_SPEC.zMax - 1.4;
  for (let back = T.restartBackM; back <= 30; back += 2) {
    const x = p.edgeX - p.normalX * back;
    const z = p.edgeZ - p.normalZ * back;
    const onWharf = x >= WHARF_DECK_SPEC.xMin && x <= WHARF_DECK_SPEC.xMax;
    const cz = onWharf ? clamp(z, -zLimit, zLimit) : z;
    if (footprintOnLand(x, cz, yaw)) return { x, z: cz, yaw };
  }
  return { x: (WHARF_DECK_SPEC.xMin + WHARF_DECK_SPEC.xMax) / 2, z: 0, yaw: -Math.PI / 2 };
}

/** Who climbs out of the harbour with the driver: decides the surfacing line. */
export type HarbourSurfacer = 'alone' | 'companion' | PassengerId;

/**
 * Surfacing lines: nobody drowns, and the tone stays dry (U-031). Varied-lines rule (AGENTS.md 3): each pool holds
 * differently worded takes on one idea, and the same line never plays twice in a row.
 */
export const HARBOUR_SURFACING_LINES: Readonly<Record<HarbourSurfacer, readonly string[]>> = {
  alone: [
    'You surface, spluttering, while a wharf hand coils a rope and says nothing at all.',
    "A boatman hooks you out by the collar. 'Thought she floated, did you?'",
    'You climb the wharf ladder in your socks. The gulls find it very funny.',
  ],
  companion: [
    "Amanda surfaces beside you. 'You did say you would show me the harbour.'",
    "Amanda, wringing out her hem: 'Next time I choose the road.'",
    "Amanda reaches the ladder first and holds out a hand. 'Mind the step. The other one, I mean.'",
  ],
  mechanic: [
    "Arthur surfaces beside you. 'I did say the brake band wanted adjusting. I did say.'",
    "Arthur, dripping: 'Three hours I spent on that timing, and now the fish have it.'",
    "Arthur bobs up, hat still on. 'Right. We'll be wanting a longer crank handle.'",
  ],
  sheep: [
    'Baa-bara paddles ashore with great dignity, shakes herself dry over you, and does not look back.',
    'Baa-bara reaches the slipway first. Wet wool, it turns out, smells exactly as you feared.',
    'Baa-bara floats like a cork. You do not.',
  ],
  lady: [
    "Mrs. Kensington is hauled up the ladder, hat intact. 'I shall be writing to the Harbour Board.'",
    "Mrs. Kensington surfaces. 'This is not the way to the bank, young man.'",
    "Mrs. Kensington, dripping on the planks: 'I asked to be set down, not set adrift.'",
  ],
  schoolboy: [
    "Tommy surfaces whooping. 'Again! Can we do it again?'",
    "Tommy swims ashore faster than you. 'Wait till I tell the whole school.'",
    "Tommy, delighted: 'Best ride ever, mister. Mother will have your hide.'",
  ],
  captain: [
    "Captain Pike treads water, unmoved. 'Forty years at sea and never once sunk alongside. Until today.'",
    "Captain Pike surfaces. 'Abandon ship, I suppose. Bit late for the order.'",
    "Captain Pike, from the water: 'She was never built for the crossing, that one.'",
  ],
};

/**
 * Picks a surfacing line for who was aboard. `roll` is a 0..1 value from the sim's seeded RNG; `lastLine` is the line
 * shown last time, which is never repeated.
 */
export function pickHarbourSurfacingLine(who: HarbourSurfacer, roll: number, lastLine: string | null): string {
  const pool = HARBOUR_SURFACING_LINES[who];
  const candidates = pool.length > 1 ? pool.filter((l) => l !== lastLine) : pool;
  const idx = Math.min(candidates.length - 1, Math.floor(clamp(roll, 0, 0.999999) * candidates.length));
  return candidates[idx];
}

/** The game-over card's headline and result line. */
export function harbourGameOverText(isRace: boolean): { title: string; body: string; result: string | null } {
  return {
    title: 'Game over',
    body: 'Your Model T now rests at the bottom of Oamaru Harbour.',
    result: isRace ? 'Retired (in the harbour)' : null,
  };
}
