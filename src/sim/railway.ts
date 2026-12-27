/**
 * C-026 part 2: the main line through the town, its level crossings, the timetable and the train on it.
 *
 * History: the Main South Line crossed lower Thames Street on the level at the Itchen Street corner, with a
 * crossing keeper (H-014, 1911 photograph; keepers until 1963); a Severn Street railway crossing is named in the
 * August 1914 school notices (H-043). Trains came from the Humber Street station, north of the town (H-015), and
 * left for Dunedin in the south. No gates or signals: none is documented (H-014).
 * Licence: the game's street grid leaves no room at the kerb of Itchen Street, so the line crosses Thames Street
 * behind the Itchen Street terrace, 29 m north of that corner. The 1914 track plan is not known (H-018).
 *
 * World axes: east is +x (harbour), north is -z. Pure data and maths: no three.js, no DOM, no terrain import.
 */
import { THAMES_CENTRE_X, THAMES_FRONT_BEHIND_KERB, THAMES_KERB_HALF, behindKerb, fromFront } from './thamesStreet';
import { NZR_HALF_GAUGE, QUAY_JOIN_Z, QUAY_TRACK_X, harbourRailPoints, makeRailPath, type HarbourRailSegment, type RailPoint } from './harbourRail';
import { harbourWork } from './harbour1914';
import { carPenetration } from './carFootprint';
import type { VehicleId } from './vehicles/vehicleSpecs';
import { SHUNTER_BOXES, SHUNTER_OFFSETS, SHUNTER_REAR_REACH } from './railStock';

// ---------------------------------------------------------------- track

/** z of the line where it runs behind the Itchen Street terrace and over Thames and Severn Streets. */
export const MAIN_LINE_Z = -104;

/** From the station side (north-east, behind the shelter belt) to the south end (west, behind the other belt). */
export const MAIN_LINE_SEGMENTS: readonly HarbourRailSegment[] = [
  { kind: 'line', x0: 30, z0: -198, x1: 75, z1: -198 },
  { kind: 'arc', cx: 75, cz: -178, r: 20, a0: -Math.PI / 2, a1: 0 },
  // Along the reclaimed land by the seawall.
  { kind: 'line', x0: 95, z0: -178, x1: 95, z1: -129 },
  { kind: 'arc', cx: 70, cz: -129, r: 25, a0: 0, a1: Math.PI / 2 },
  // Behind the terrace, over Thames Street (x -104) and Severn Street (x -152).
  { kind: 'line', x0: 70, z0: MAIN_LINE_Z, x1: -196, z1: MAIN_LINE_Z },
  { kind: 'arc', cx: -196, cz: MAIN_LINE_Z + 30, r: 30, a0: -Math.PI / 2, a1: -Math.PI },
  { kind: 'line', x0: -226, z0: MAIN_LINE_Z + 30, x1: -226, z1: -20 },
];

const LINK_PHI = Math.acos(1 - (QUAY_TRACK_X - 95) / 80);
const LINK_DZ = 40 * Math.sin(LINK_PHI);
/** The harbour line's junction: leaves the main line at (95, -140) and joins the quay rails of harbourRail.ts. */
export const HARBOUR_LINK_SEGMENTS: readonly HarbourRailSegment[] = [
  { kind: 'arc', cx: 135, cz: -140, r: 40, a0: Math.PI, a1: Math.PI - LINK_PHI },
  { kind: 'arc', cx: QUAY_TRACK_X - 40, cz: -140 + 2 * LINK_DZ, r: 40, a0: -LINK_PHI, a1: 0 },
  { kind: 'line', x0: QUAY_TRACK_X, z0: -140 + 2 * LINK_DZ, x1: QUAY_TRACK_X, z1: QUAY_JOIN_Z },
];

/**
 * C-192: the track to Holmes Wharf leaves the harbour line half-way round its curve and runs out on the north mole
 * (H-116; the place of the junction is a guess). Nothing runs on it. The last point is the root of the mole (harbour1914.ts).
 */
const MOLE_TRACK_R = 7;
const [MOLE_ROOT, MOLE_END] = harbourWork('north-mole').line;
/** Headings, measured from due south towards the east. */
const MOLE_FROM = LINK_PHI;
const MOLE_TO = Math.atan2(MOLE_END[0] - MOLE_ROOT[0], MOLE_END[1] - MOLE_ROOT[1]);
const MOLE_ARC = {
  cx: 95 + 40 * (1 - Math.cos(LINK_PHI)) + MOLE_TRACK_R * Math.cos(MOLE_FROM),
  cz: -140 + LINK_DZ - MOLE_TRACK_R * Math.sin(MOLE_FROM),
};
export const MOLE_LINK_SEGMENTS: readonly HarbourRailSegment[] = [
  { kind: 'arc', ...MOLE_ARC, r: MOLE_TRACK_R, a0: Math.PI - MOLE_FROM, a1: Math.PI - MOLE_TO },
  {
    kind: 'line',
    x0: MOLE_ARC.cx - MOLE_TRACK_R * Math.cos(MOLE_TO),
    z0: MOLE_ARC.cz + MOLE_TRACK_R * Math.sin(MOLE_TO),
    x1: MOLE_ROOT[0],
    z1: MOLE_ROOT[1],
  },
];
export const MOLE_LINK = makeRailPath(MOLE_LINK_SEGMENTS);

export const MAIN_LINE = makeRailPath(MAIN_LINE_SEGMENTS);
export const HARBOUR_LINK = makeRailPath(HARBOUR_LINK_SEGMENTS);
const TRACK_POINTS: readonly RailPoint[] = [...MAIN_LINE.points(1), ...HARBOUR_LINK.points(1), ...MOLE_LINK.points(1)];

/** True within `margin` metres of the centre of the main line or the link (keeps grass and trees off the track). */
export function isNearRailway(x: number, z: number, margin = 1.7): boolean {
  if (z > -20 + margin || (x > -190 && x < 60 && Math.abs(z - MAIN_LINE_Z) > margin && z > -190)) return false;
  return TRACK_POINTS.some((p) => (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < margin * margin + 0.25);
}

const HARBOUR_POINTS: readonly RailPoint[] = harbourRailPoints(0.5);
/** Half the widest rail vehicle (the wagons, 1.08 m, railStock.ts), and 7 cm to spare. */
export const TRAIN_HALF_WIDTH = 1.15;
/**
 * C-156: true within `margin` metres of the centre of any track a train runs on (main line, link, harbour line).
 * The one question for whatever is put down near the rails: a parked cart, its horse, a bystander.
 */
export function isNearAnyTrack(x: number, z: number, margin = TRAIN_HALF_WIDTH + 0.85): boolean {
  return isNearRailway(x, z, margin) || HARBOUR_POINTS.some((p) => (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < margin * margin);
}

/** Every point of every track, by the square of this many metres it lies in: most of the ground is near none. */
const WEAR_REACH_M = 5;
const TRACK_SQUARES = new Map<string, RailPoint[]>();
for (const p of [...TRACK_POINTS, ...HARBOUR_POINTS]) {
  const key = `${Math.floor(p.x / WEAR_REACH_M)},${Math.floor(p.z / WEAR_REACH_M)}`;
  TRACK_SQUARES.set(key, [...(TRACK_SQUARES.get(key) ?? []), p]);
}

/** U-088: how far the grass is worn off beside a track, 1 (bare earth) to 0: trodden by the gangers, dusted with ash and grit. */
export function trackWear(x: number, z: number): number {
  const [i, k] = [Math.floor(x / WEAR_REACH_M), Math.floor(z / WEAR_REACH_M)];
  let near = WEAR_REACH_M * WEAR_REACH_M;
  for (let di = -1; di <= 1; di++) {
    for (let dk = -1; dk <= 1; dk++) {
      for (const p of TRACK_SQUARES.get(`${i + di},${k + dk}`) ?? []) near = Math.min(near, (p.x - x) ** 2 + (p.z - z) ** 2);
    }
  }
  return Math.min(1, Math.max(0, 0.8 * (4 - Math.sqrt(near)) / 1.8));
}

// ---------------------------------------------------------------- level crossings

export interface LevelCrossing {
  id: 'thames' | 'severn';
  /** Where the track crosses the middle of the road. Both roads run north-south. */
  x: number;
  z: number;
  /** Road and footpaths, each side of the middle. */
  halfWidth: number;
  /** Arc length on the main line. */
  s: number;
  /** Road traffic must wait: a train is near or on the crossing. */
  closed: boolean;
  /** The train is in the road or about two seconds from it: nobody drives on, not even with his nose over the rails. */
  trainHere: boolean;
  /** How far the engine's nose is past the middle of the road, along +x or -x as it runs; null without a train here. */
  trainPast: { alongX: 1 | -1; byM: number } | null;
}

const crossing = (id: LevelCrossing['id'], x: number, halfWidth: number): LevelCrossing => ({
  id, x, z: MAIN_LINE_Z, halfWidth, s: MAIN_LINE.starts[4] + (70 - x), closed: false, trainHere: false, trainPast: null,
});

/** The two roads the main line crosses on the level: middle of the road, half carriageway, half width with footpaths. */
export const LEVEL_CROSSING_ROADS = [
  { id: 'thames', x: THAMES_CENTRE_X, carriagewayHalf: THAMES_KERB_HALF, halfWidth: THAMES_KERB_HALF + THAMES_FRONT_BEHIND_KERB + 1 },
  { id: 'severn', x: -152, carriagewayHalf: 7.2, halfWidth: 9.5 },
] as const;

/** The keeper's hut, on the east side of Thames Street just north of the track (form unverified, H-014). */
export const KEEPER_HUT = { x: fromFront('east', 0.4), z: -108.7, half: 1.0 } as const;
/** Where the keeper waits, and where he stands with the flag (or the lamp after dark) to hold the road. */
export const KEEPER_REST = { x: behindKerb('east', 1.6), z: -107.4 } as const;
export const KEEPER_POST = { x: behindKerb('east', -0.4), z: -107.4 } as const;

/** Road traffic waits this far from the middle of the track. */
export const CROSSING_STOP_M = 6;
/** Nose this far from the middle of the track is still clear of a passing train (half its width and a hand's breadth or two). */
export const CROSSING_CLEAR_NOSE_M = 2;
/** How fast a motor car held too near the wagons backs off. */
const BACK_OFF_MPS = 1;
/** The keeper closes the road when the engine is this far off: about 14 s, enough for a dray to clear the rails. */
export const CROSSING_CLOSE_M = 84;
/** ... and opens it when the last wagon is this far past the middle of the road. */
export const CROSSING_CLEAR_M = 9;

/**
 * Highest speed at which a road user can still stop short of a closed crossing, or null when nothing holds it:
 * the road is open, it is on the rails already, or it is too close to stop and must clear them. One that was pushed over
 * the stop line while it waited (a car rammed from behind, C-098) stands where it is until
 * the train has gone, instead of driving into its side.
 */
export function crossingHoldSpeed(
  crossings: readonly LevelCrossing[],
  x: number,
  z: number,
  /** Which way along the road: +1 south (+z), -1 north. 0 (turning or crossing) is never held. */
  dirZ: number,
  speed: number,
  /** From the road user's centre to its nose. */
  nose: number,
  /** Has a reverse gear: held with its nose too near the wagons, it backs off (a speed below 0). A horse with a cart stands. */
  backs = false
): number | null {
  if (!dirZ) return null;
  for (const c of crossings) {
    if (!c.closed || Math.abs(x - c.x) > c.halfWidth) continue;
    const room = (c.z - z) * dirZ - CROSSING_STOP_M - nose;
    if (room < -0.8) {
      const toRails = room + CROSSING_STOP_M - CROSSING_CLEAR_NOSE_M;
      const halts = toRails > 0 && (speed * speed) / 6 <= toRails;
      const toMiddle = (c.z - z) * dirZ;
      // With the train already abreast of it there is no clearing the rails: one pushed right up against the wagons waits too.
      const abreast = c.trainPast && c.trainPast.byM > (x - c.x) * c.trainPast.alongX;
      if (halts || (c.trainHere && toMiddle > (abreast ? TRAIN_HALF_WIDTH : CROSSING_CLEAR_NOSE_M))) return backs && c.trainHere && toRails < 0 ? -BACK_OFF_MPS : 0;
      continue;
    }
    if (room > 40 || (speed * speed) / 6 > room + 1.2) continue;
    return Math.sqrt(3.2 * Math.max(0, room));
  }
  return null;
}

/**
 * Highest speed at which a road user that keeps its line (the brewery dray) still stops behind whoever stands or
 * moves ahead of it in its own strip of a north-south road, so a queue at a closed crossing is not driven into.
 */
export function roadQueueSpeed(
  others: readonly { x: number; z: number; radius: number; vz?: number; yaw?: number; box?: { front: number; rear: number } }[],
  self: object,
  x: number,
  z: number,
  dirZ: number,
  nose: number,
  halfWidth: number
): number {
  let cap = Infinity;
  for (const o of others) {
    const ahead = (o.z - z) * dirZ;
    if (o === self || o.radius <= 0 || ahead <= 0 || ahead > 30 || Math.abs(o.x - x) > halfWidth + Math.min(o.radius, 1)) continue;
    const tail = !o.box ? o.radius : Math.cos(o.yaw ?? 0) * dirZ >= 0 ? o.box.rear : o.box.front;
    cap = Math.min(cap, Math.max(0, (o.vz ?? 0) * dirZ) + Math.sqrt(3.2 * Math.max(0, ahead - nose - tail - 0.8)));
  }
  return cap;
}

/** Direction for crossingHoldSpeed from a heading's z part: north-south travel only. */
export const roadDirZ = (fz: number): number => (Math.abs(fz) > 0.85 ? Math.sign(fz) : 0);

/** Wheel bump (m) over the rails where they lie flush in Thames, Severn and Quay Streets. */
export function railwayBumpAt(x: number, z: number): number {
  const onMain = Math.abs(z - MAIN_LINE_Z) < 0.7 && (Math.abs(x + 104) < 7.6 || Math.abs(x + 152) < 7.3);
  const onLink = Math.abs(x - QUAY_TRACK_X) < 0.7 && z > -95 && z < -35.5;
  if (!onMain && !onLink) return 0;
  const across = onMain ? Math.abs(z - MAIN_LINE_Z) : Math.abs(x - QUAY_TRACK_X);
  return Math.abs(across - NZR_HALF_GAUGE) < 0.09 ? 0.02 : 0;
}

// ---------------------------------------------------------------- timetable

export type TrainType = 'express' | 'passenger' | 'branch' | 'goods' | 'yard';

export interface TrainMovement {
  id: string;
  /** Hour it passes lower Thames Street (or leaves the station, for trains that go north). */
  hour: number;
  type: TrainType;
  to: string;
  /** Over the crossing towards the south or the north; 'none': north of the station, never at the crossing. */
  over: 'south' | 'north' | 'none';
  saturday: boolean;
}

/**
 * The one timetable. No exact 1914 Oamaru table has been found (H-037), so every time here is an ESTIMATE laid on
 * the documented pattern: 12 to 16 weekday movements, busier in the afternoon; expresses each way at about 2 to
 * 3 p.m.; Timaru 3.45 and Kurow 4.10 p.m. (North Otago Times, 13 Nov 1916); an evening Ngapara train; goods and
 * yard trips to the old station, by then the goods office (H-015). Saturday lighter, Sunday none (A-023).
 * Replace the hours when a 1914 table turns up; nothing else needs to change.
 */
export const TIMETABLE_1914: readonly TrainMovement[] = [
  { id: 'goods-early', hour: 6.67, type: 'goods', to: 'Palmerston', over: 'south', saturday: false },
  { id: 'timaru-am', hour: 7.83, type: 'passenger', to: 'Timaru', over: 'none', saturday: true },
  { id: 'ngapara-am', hour: 8.5, type: 'branch', to: 'Ngapara', over: 'south', saturday: true },
  { id: 'yard-out-am', hour: 9.33, type: 'yard', to: 'Goods office', over: 'south', saturday: false },
  { id: 'palmerston-in', hour: 10.83, type: 'passenger', to: 'Oamaru', over: 'north', saturday: true },
  { id: 'goods-up', hour: 12.67, type: 'goods', to: 'Timaru', over: 'north', saturday: false },
  { id: 'yard-out-pm', hour: 13.5, type: 'yard', to: 'Goods office', over: 'south', saturday: true },
  { id: 'express-south', hour: 14.25, type: 'express', to: 'Dunedin', over: 'south', saturday: true },
  { id: 'express-north', hour: 14.75, type: 'express', to: 'Christchurch', over: 'north', saturday: true },
  { id: 'yard-in-pm', hour: 15.25, type: 'yard', to: 'Station yard', over: 'north', saturday: true },
  { id: 'timaru-pm', hour: 15.75, type: 'passenger', to: 'Timaru', over: 'none', saturday: true },
  { id: 'kurow-pm', hour: 16.17, type: 'branch', to: 'Kurow', over: 'none', saturday: true },
  { id: 'goods-pm', hour: 16.83, type: 'goods', to: 'Dunedin', over: 'south', saturday: false },
  { id: 'palmerston-pm', hour: 17.67, type: 'passenger', to: 'Palmerston', over: 'south', saturday: true },
  { id: 'ngapara-pm', hour: 19.5, type: 'branch', to: 'Oamaru', over: 'north', saturday: false },
];

/** Types the game has rolling stock for: the F class engine and L class wagons (railStock.ts). The passenger
 *  trains run once their engine and carriages are modelled; until then they are in the table but not on the line. */
export const TRAIN_TYPES_WITH_STOCK: readonly TrainType[] = ['goods', 'yard'];

export function movementsOn(weekday: string): readonly TrainMovement[] {
  if (weekday === 'Sunday') return [];
  return weekday === 'Saturday' ? TIMETABLE_1914.filter((m) => m.saturday) : TIMETABLE_1914;
}

/**
 * Compressed railway time: one timetable hour takes 150 s of play. The game's clock usually stands still at the
 * hour the player chose, so the railway keeps to the trains of that part of the day: it runs through the hours
 * from one before to two after the shown hour, then through them again.
 */
export const TIMETABLE_HOURS_PER_SEC = 1 / 150;
export const TIMETABLE_WINDOW = { before: 1, after: 2 } as const;
const WINDOW_H = TIMETABLE_WINDOW.before + TIMETABLE_WINDOW.after;

// ---------------------------------------------------------------- the train

export const TRAIN_SPEED_MPS = 6;
/** The driver brakes to this when the player's car stands on the rails ahead: he shoves it along, he does not stop ... */
const TRAIN_CREEP_MPS = 1.5;
/**
 * ... unless the car is jammed between his engine and something that will not give (the terrace, the edge of the town):
 * engine and car overlapping this deep for this many ticks. He sets back clear of it and waits; if the car has not gone
 * after `waitSec` he backs his train off the line, so that not even a jammed car blocks the road or the Race.
 */
const JAM = { depthM: 0.02, ticks: 3, goneM: 0.5, waitSec: 12, backMps: 4 } as const;
const TRAIN_FRONT = SHUNTER_BOXES[0].front;
const S_START = SHUNTER_REAR_REACH + 0.5;
const S_END = MAIN_LINE.length - S_START;

export interface RunningTrain {
  movement: TrainMovement;
  /** +1 towards the south end of the line (s rising), -1 towards the station. */
  dir: 1 | -1;
  /** Arc length of the engine's centre. */
  s: number;
  speed: number;
  /** The whistle for the crossing has been sounded. */
  whistled: boolean;
}

export interface RailwayInput {
  hour: number;
  weekday: string;
  /** The player's car. Without a yaw and a vehicle it is only seen on the rails, never felt. */
  car: { x: number; z: number; yaw?: number; vehicle?: VehicleId };
}

export interface Railway {
  crossings: readonly LevelCrossing[];
  train: () => RunningTrain | null;
  /** Timetable hour the railway has reached. */
  clock: () => number;
  step: (dt: number, input: RailwayInput) => void;
  /** Pose and velocity of each vehicle, engine first (empty when the line is clear). */
  vehicles: () => { x: number; z: number; yaw: number; vx: number; vz: number; s: number; box: (typeof SHUNTER_BOXES)[number] }[];
  /** A new scene: clear line, open road, clock at the shown hour. */
  reset: () => void;
  /** QA: put a timetable movement on the line, its engine `metres` before the Thames Street crossing. */
  runForQa: (id: string, metres: number) => boolean;
}

export function createRailway(): Railway {
  const crossings = LEVEL_CROSSING_ROADS.map((r) => crossing(r.id, r.x, r.halfWidth));
  let train: RunningTrain | null = null;
  let playSec = 0;
  let lastHour: number | null = null;
  let clock = 0;
  let jamTicks = 0;
  let jammed = false;
  let jammedSec = 0;

  const railHour = (hour: number, sec: number): number =>
    hour - TIMETABLE_WINDOW.before + ((TIMETABLE_WINDOW.before + sec * TIMETABLE_HOURS_PER_SEC) % WINDOW_H);
  const start = (m: TrainMovement): RunningTrain => {
    const dir = m.over === 'south' ? 1 : -1;
    return { movement: m, dir, s: dir > 0 ? S_START : S_END, speed: TRAIN_SPEED_MPS, whistled: false };
  };
  /** Timetable hours a train needs from its end of the line to Thames Street, so it passes there on time. */
  const leadHours = (m: TrainMovement): number =>
    (Math.abs(crossings[0].s - (m.over === 'south' ? S_START : S_END)) / TRAIN_SPEED_MPS) * TIMETABLE_HOURS_PER_SEC;

  const updateCrossings = () => {
    for (const c of crossings) {
      const front = train ? (c.s - train.s) * train.dir - TRAIN_FRONT : Infinity;
      c.closed = front < CROSSING_CLOSE_M && front > -(TRAIN_FRONT + SHUNTER_REAR_REACH + CROSSING_CLEAR_M);
      c.trainHere = c.closed && front < 16;
      c.trainPast = train && c.trainHere ? { alongX: train.dir > 0 ? -1 : 1, byM: -front } : null;
    }
  };

  return {
    crossings,
    train: () => train,
    clock: () => clock,
    step: (dt, { hour, weekday, car }) => {
      if (!(dt > 0)) return;
      // While the day clock runs, the railway follows it. When the hour is set in the menu, it starts again from
      // the shown hour and launches nothing for the hours skipped.
      const moved = lastHour === null ? 0 : hour - lastHour;
      if (moved !== 0) playSec = 0;
      const before = moved > 0 && moved < 0.2 ? hour - moved : railHour(hour, playSec);
      lastHour = hour;
      playSec += dt;
      clock = railHour(hour, playSec);
      // One train at a time on the single track: a movement that falls due while the line is taken is left out.
      if (!train) {
        const due = movementsOn(weekday).find((m) => {
          if (m.over === 'none' || !TRAIN_TYPES_WITH_STOCK.includes(m.type)) return false;
          const depart = m.hour - leadHours(m);
          return before < depart && depart <= clock;
        });
        if (due) train = start(due);
      }
      if (train) {
        const t = train;
        // The whole track from the engine's front to 22 m ahead: a car being pushed stands right at the front.
        let blocked = false;
        for (let ahead = 0; ahead <= 22 && !blocked; ahead += 2) {
          const p = MAIN_LINE.at(t.s + t.dir * (TRAIN_FRONT + ahead));
          blocked = Math.hypot(p.x - car.x, p.z - car.z) < 3.2;
        }
        const want = blocked ? TRAIN_CREEP_MPS : TRAIN_SPEED_MPS;
        const front = MAIN_LINE.at(t.s);
        /** How deep the car stands in the engine, or in a box `ahead` m longer. */
        const inEngine = (ahead: number): number =>
          car.yaw === undefined || !car.vehicle ? 0 : carPenetration({ x: car.x, z: car.z, yaw: car.yaw, vehicle: car.vehicle }, {
            kind: 'box', x: front.x, z: front.z, yaw: Math.atan2(front.tx * t.dir, front.tz * t.dir),
            shape: { ...SHUNTER_BOXES[0], front: TRAIN_FRONT + ahead },
          }).depth;
        const deep = inEngine(0);
        jamTicks = deep > JAM.depthM ? jamTicks + 1 : 0;
        const givenUp = jammedSec > JAM.waitSec;
        if (jamTicks >= JAM.ticks && !givenUp) {
          jammed = true;
          t.s -= t.dir * deep;
        } else if (jammed && !givenUp && inEngine(JAM.goneM) === 0) jammed = false;
        jammedSec = jammed ? jammedSec + dt : 0;
        if (givenUp) t.speed = Math.max(-JAM.backMps, t.speed - 0.6 * dt);
        else t.speed = jammed ? 0 : t.speed + Math.max(-1.6 * dt, Math.min(0.6 * dt, want - t.speed));
        t.s += t.dir * t.speed * dt;
        if (t.s < S_START || t.s > S_END) {
          train = null;
          jammed = false;
          jammedSec = 0;
        }
      }
      updateCrossings();
    },
    vehicles: () => {
      const t = train;
      if (!t) return [];
      return SHUNTER_OFFSETS.map((offset, i) => {
        const s = t.s - t.dir * offset;
        const p = MAIN_LINE.at(s);
        const tx = p.tx * t.dir;
        const tz = p.tz * t.dir;
        return { x: p.x, z: p.z, yaw: Math.atan2(tx, tz), vx: tx * t.speed, vz: tz * t.speed, s, box: SHUNTER_BOXES[i] };
      });
    },
    reset: () => {
      train = null;
      jammed = false;
      jammedSec = 0;
      jamTicks = 0;
      playSec = 0;
      lastHour = null;
      updateCrossings();
    },
    runForQa: (id, metres) => {
      const m = TIMETABLE_1914.find((t) => t.id === id && t.over !== 'none');
      if (!m) return false;
      train = start(m);
      train.s = crossings[0].s - train.dir * (metres + TRAIN_FRONT);
      jammed = false;
      jammedSec = 0;
      updateCrossings();
      return true;
    },
  };
}
