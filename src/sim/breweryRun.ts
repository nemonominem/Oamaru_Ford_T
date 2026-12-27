/**
 * C-092: the North Otago Brewery's dray and its casks (H-010, H-011) as plain numbers: the two rounds it drives, where it waits,
 * how it speeds up and slows down, when a cask jumps off in the Race and how the cask rolls. No DOM, no three.js, so it runs and is
 * tested in Node (tests/breweryRun.test.mjs). `oamaruTraffic.ts` draws what stands here and tells it who is in the way.
 */
import { damp } from './circuitDriving';
import { simRng } from './seededRng';
import { THAMES_CENTRE_X } from './thamesStreet';
import { TROOPERS_MEMORIAL } from './troopersMemorial';
import type { TrialMode } from './types';

/** Smooth closed rounds, no sharp turn back. */
type RoundPiece =
  | { kind: 'straight'; x1: number; z1: number; x2: number; z2: number; len: number; yaw: number }
  /** Along z, easing sideways from x1 to x2. */
  | { kind: 'ease'; x1: number; z1: number; x2: number; z2: number; len: number }
  | { kind: 'arc'; cx: number; cz: number; r: number; ang0: number; dAng: number; turnDir: 1 | -1; len: number };

export interface RoundPlace {
  x: number;
  z: number;
  yaw: number;
}
export interface BreweryRound {
  totalLen: number;
  sample: (distanceM: number) => RoundPlace;
}

function buildRound(pieces: RoundPiece[]): BreweryRound {
  const totalLen = pieces.reduce((acc, p) => acc + p.len, 0);
  return {
    totalLen,
    sample: (s) => {
      let d = ((s % totalLen) + totalLen) % totalLen;
      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];
        if (d <= p.len || i === pieces.length - 1) {
          const u = Math.min(1, Math.max(0, d / p.len));
          if (p.kind === 'straight') {
            return { x: p.x1 + (p.x2 - p.x1) * u, z: p.z1 + (p.z2 - p.z1) * u, yaw: p.yaw };
          }
          if (p.kind === 'ease') {
            const dz = p.z2 - p.z1;
            const slope = ((p.x2 - p.x1) * 6 * u * (1 - u)) / Math.abs(dz);
            return { x: p.x1 + (p.x2 - p.x1) * u * u * (3 - 2 * u), z: p.z1 + dz * u, yaw: Math.atan2(slope, Math.sign(dz)) };
          }
          const ang = p.ang0 + p.dAng * u;
          const x = p.cx + Math.cos(ang) * p.r;
          const z = p.cz + Math.sin(ang) * p.r;
          const tx = -Math.sin(ang) * p.turnDir;
          const tz = Math.cos(ang) * p.turnDir;
          return { x, z, yaw: Math.atan2(tx, tz) };
        }
        d -= p.len;
      }
      return { x: THAMES_CENTRE_X, z: -122, yaw: 0 };
    },
  };
}

/** Where it drives in Thames Street, from the middle: beside the trees (THAMES_AVENUE), and 1.8 m off the memorial's lowest step. */
const [BESIDE_TREES, BESIDE_MEMORIAL] = [5.6, TROOPERS_MEMORIAL.half + 1.8];
const [EAST, WEST] = [THAMES_CENTRE_X + BESIDE_TREES, THAMES_CENTRE_X - BESIDE_TREES];
const HALF_TURN = BESIDE_TREES * Math.PI;
/** Middles of the two bends at the north corner, coming round it (11 m) and going back (5 m). */
const [CORNER_IN, CORNER_OUT] = [THAMES_CENTRE_X + BESIDE_MEMORIAL - 11, THAMES_CENTRE_X - BESIDE_MEMORIAL - 5];
/** The dray keeps left on both rounds: 3 m from the middle in the other streets. */
export const BREWERY_ROUNDS: Record<TrialMode, BreweryRound> = {
  // Thames Street north (z -122), its corner with Itchen Street (z -68), the railway yards (70, -68). C-065: it turns round
  // south of the Troopers' Memorial (z -134), clear of the queue at the level crossing.
  'pre-race': buildRound([
    { kind: 'straight', x1: EAST, z1: -122, x2: EAST, z2: -76, len: 46, yaw: 0 },
    { kind: 'arc', cx: EAST + 5, cz: -76, r: 5.0, ang0: Math.PI, dAng: -Math.PI / 2, turnDir: -1, len: 5.0 * (Math.PI / 2) },
    { kind: 'straight', x1: EAST + 5, z1: -71, x2: 70, z2: -71, len: 65 - EAST, yaw: Math.PI / 2 },
    { kind: 'arc', cx: 70, cz: -68, r: 3.0, ang0: -Math.PI / 2, dAng: Math.PI, turnDir: 1, len: 3.0 * Math.PI },
    { kind: 'straight', x1: 70, z1: -65, x2: WEST + 11, z2: -65, len: 59 - WEST, yaw: -Math.PI / 2 },
    { kind: 'arc', cx: WEST + 11, cz: -76, r: 11.0, ang0: Math.PI / 2, dAng: Math.PI / 2, turnDir: 1, len: 11.0 * (Math.PI / 2) },
    { kind: 'straight', x1: WEST, z1: -76, x2: WEST, z2: -122, len: 46, yaw: Math.PI },
    { kind: 'arc', cx: THAMES_CENTRE_X, cz: -122, r: BESIDE_TREES, ang0: Math.PI, dAng: Math.PI, turnDir: 1, len: HALF_TURN },
  ]),
  // Severn Street (-146, -148), the corner (-104, -148), Thames Street (-104, -78): clear of the Itchen Street barricade. C-065: close
  // beside the memorial, easing out to the trees before the level crossing.
  race: buildRound([
    { kind: 'straight', x1: -146, z1: -151, x2: CORNER_IN, z2: -151, len: CORNER_IN + 146, yaw: Math.PI / 2 },
    { kind: 'arc', cx: CORNER_IN, cz: -140, r: 11.0, ang0: -Math.PI / 2, dAng: Math.PI / 2, turnDir: 1, len: 11.0 * (Math.PI / 2) },
    { kind: 'straight', x1: THAMES_CENTRE_X + BESIDE_MEMORIAL, z1: -140, x2: THAMES_CENTRE_X + BESIDE_MEMORIAL, z2: -132, len: 8, yaw: 0 },
    { kind: 'ease', x1: THAMES_CENTRE_X + BESIDE_MEMORIAL, z1: -132, x2: EAST, z2: -121, len: 11 },
    { kind: 'straight', x1: EAST, z1: -121, x2: EAST, z2: -78, len: 43, yaw: 0 },
    { kind: 'arc', cx: THAMES_CENTRE_X, cz: -78, r: BESIDE_TREES, ang0: 0, dAng: Math.PI, turnDir: 1, len: HALF_TURN },
    { kind: 'straight', x1: WEST, z1: -78, x2: WEST, z2: -121, len: 43, yaw: Math.PI },
    { kind: 'ease', x1: WEST, z1: -121, x2: THAMES_CENTRE_X - BESIDE_MEMORIAL, z2: -132, len: 11 },
    { kind: 'straight', x1: THAMES_CENTRE_X - BESIDE_MEMORIAL, z1: -132, x2: THAMES_CENTRE_X - BESIDE_MEMORIAL, z2: -140, len: 8, yaw: Math.PI },
    { kind: 'arc', cx: CORNER_OUT, cz: -140, r: 5.0, ang0: 0, dAng: -Math.PI / 2, turnDir: -1, len: 5.0 * (Math.PI / 2) },
    { kind: 'straight', x1: CORNER_OUT, z1: -145, x2: -146, z2: -145, len: CORNER_OUT + 146, yaw: -Math.PI / 2 },
    { kind: 'arc', cx: -146, cz: -148, r: 3.0, ang0: Math.PI / 2, dAng: Math.PI, turnDir: 1, len: 3.0 * Math.PI },
  ]),
};

export const BREWERY = {
  /** Where the dray starts on its round: just south of the memorial in Pre-Race, at the Severn Street end in the Race. */
  startM: 4,
  /** Where it stands when the race grid is set. */
  gridM: 28,
  /** C-065: the strip beside the memorial holds one vehicle. Going north in the Race the dray waits here until it is free. */
  waitZ: -113,
  walkMps: 3.1,
  /** Its pace with the player's car close ahead. */
  yieldMps: 1.15,
  /** Seconds until the first cask may fall: after a reset, and after the grid is set. */
  firstCaskSec: 2.8,
  firstCaskOnGridSec: 3.2,
  casks: 5,
  /** The player's distance in which a cask may fall, m. */
  caskWithin: [9, 36],
  caskRadiusM: 0.52,
} as const;

export interface BreweryDrayState extends RoundPlace {
  /** Metres along its round. */
  shuttleDist: number;
  speedMps: number;
  curSpeedMps: number;
  dropCooldown: number;
}

export interface CaskState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  age: number;
}

type HeightAt = (x: number, z: number) => number;

export function createBreweryDray(mode: TrialMode): BreweryDrayState {
  const dray = { shuttleDist: BREWERY.startM, speedMps: BREWERY.walkMps, curSpeedMps: BREWERY.walkMps, dropCooldown: BREWERY.firstCaskSec, x: 0, z: 0, yaw: 0 };
  putOnRound(dray, mode, BREWERY.startM);
  return dray;
}

/** Puts the dray at a distance along its round. Its pace and its next cask stay as they are. */
export function putOnRound(dray: BreweryDrayState, mode: TrialMode, distanceM: number): void {
  dray.shuttleDist = distanceM;
  Object.assign(dray, BREWERY_ROUNDS[mode].sample(distanceM));
}

/** Going north in the Race it meets the circuit's traffic head on in the strip west of the memorial. */
const goesNorth = (dray: RoundPlace, mode: TrialMode): boolean => mode === 'race' && dray.x < TROOPERS_MEMORIAL.x && Math.cos(dray.yaw) < -0.2;
export const isPassingNorth = (dray: RoundPlace, mode: TrialMode): boolean => goesNorth(dray, mode) && dray.z < BREWERY.waitZ - 1 && dray.z > -146;
/** On its way to that strip, near enough to have to know whether it is free. */
export const comesToStrip = (dray: RoundPlace, mode: TrialMode): boolean =>
  goesNorth(dray, mode) && !isPassingNorth(dray, mode) && dray.z < BREWERY.waitZ + 14;

/** The pace it would like with the player's car at px, pz and nothing else in the way. */
export function paceNearPlayer(dray: BreweryDrayState, px: number, pz: number): number {
  const near = Math.hypot(px - dray.x, pz - dray.z) < 8.5;
  const ahead = Math.sin(dray.yaw) * (px - dray.x) + Math.cos(dray.yaw) * (pz - dray.z) > 1.2;
  return near && ahead ? BREWERY.yieldMps : dray.speedMps;
}
/** The pace that brings it to a stand at the waiting place. */
export const paceToWaitingPlace = (dray: RoundPlace): number => Math.sqrt(3.2 * Math.max(0, dray.z - BREWERY.waitZ));

export function driveDray(dray: BreweryDrayState, mode: TrialMode, desiredMps: number, dt: number): void {
  const round = BREWERY_ROUNDS[mode];
  dray.curSpeedMps = damp(dray.curSpeedMps, desiredMps, 4.5, dt);
  dray.shuttleDist = (dray.shuttleDist + dray.curSpeedMps * dt) % round.totalLen;
  Object.assign(dray, round.sample(dray.shuttleDist));
}

export function createCasks(): CaskState[] {
  return Array.from({ length: BREWERY.casks }, () => ({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, age: 0 }));
}

/** In the Race: a cask not lashed down jumps off now and then while the player is near. Returns the cask that fell, or null. */
export function dropCask<C extends CaskState>(dray: BreweryDrayState, casks: readonly C[], px: number, pz: number, dt: number, heightAt: HeightAt): C | null {
  dray.dropCooldown -= dt;
  const away = Math.hypot(dray.x - px, dray.z - pz);
  if (!(dray.dropCooldown <= 0 && away > BREWERY.caskWithin[0] && away < BREWERY.caskWithin[1])) return null;
  dray.dropCooldown = 3.2 + simRng.next() * 1.4;
  const cask = casks.find((c) => !c.active);
  if (!cask) return null;
  const sin = Math.sin(dray.yaw);
  const cos = Math.cos(dray.yaw);
  const x = dray.x - sin * 2.55;
  const z = dray.z - cos * 2.55;
  const toX = px - x;
  const toZ = pz - z;
  const to = Math.hypot(toX, toZ) || 1;
  const roll = 2.4 + simRng.next() * 0.8;
  cask.active = true;
  cask.age = 0;
  cask.x = x;
  cask.z = z;
  cask.y = heightAt(x, z) + 0.96;
  cask.vy = 1.05;
  cask.vx = (toX / to) * roll * 0.55 - sin * 1.45;
  cask.vz = (toZ / to) * roll * 0.55 - cos * 1.45;
  cask.yaw = dray.yaw + (simRng.next() - 0.5) * 0.35;
  return cask;
}

/** One tick of a rolling cask. Returns how far it rolled round, in radians. It bounces on the road and slows down. */
export function rollCask(cask: CaskState, dt: number, heightAt: HeightAt): number {
  cask.age += dt;
  cask.x += cask.vx * dt;
  cask.z += cask.vz * dt;
  cask.vx = damp(cask.vx, 0, 0.45, dt);
  cask.vz = damp(cask.vz, 0, 0.45, dt);
  cask.vy -= 14.5 * dt;
  cask.y += cask.vy * dt;
  const ground = heightAt(cask.x, cask.z) + 0.35;
  if (cask.y < ground) {
    cask.y = ground;
    cask.vy = Math.abs(cask.vy) > 1.2 ? -cask.vy * 0.45 : 0;
  }
  return (Math.hypot(cask.vx, cask.vz) / 0.35) * dt;
}

/** Whether a cask has lain about long enough: 11.5 s late in a race with the player among the first three, 3.5 s otherwise, or 55 m away. */
export const isSpent = (cask: CaskState, lateRacePressure: boolean, awayM: number): boolean =>
  cask.age > 11.5 || (!lateRacePressure && cask.age > 3.5) || awayM > 55;

/** Struck by the car: it flies off that way. */
export function strikeCask(cask: CaskState, dirX: number, dirZ: number, bounceMps: number): void {
  cask.vx = dirX * bounceMps * 1.45;
  cask.vz = dirZ * bounceMps * 1.45;
  cask.vy = 2.6;
}
