/**
 * C-092: how the traffic drives the circuit: picks a lane and speed around whoever is ahead, then moves along
 * it. Works in circuit coordinates (distance along the loop, lane offset). Plain numbers in and out: no DOM, no
 * three.js, so it runs and is tested in Node (tests/circuitDriving.test.mjs).
 */
import { TOTAL_CIRCUIT_LEN, sampleCircuitLoop } from './circuitPath';
import { type LaneKeepOut, ISLAND_SIGHT_M, KEEP_LEFT_SIGHT_M, insideIsland, isBesideAvenue, islandSpeedCap, laneKeepOut, openLane, roadEdgeLane } from './roadIslands';

const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));
/** Same formula as three's MathUtils.damp, kept here so this file does not import it. */
export const damp = (x: number, y: number, lambda: number, dt: number): number => {
  const t = 1 - Math.exp(-lambda * dt);
  return (1 - t) * x + t * y;
};

export function shortestAngleDiff(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** Whether there is no room for him between something that stands still at `stillLane` and the edge of the road he is on the side of. */
export const noWayBetween = (lane: number, stillLane: number, reach: number, progress: number): boolean =>
  (lane - stillLane) * stillLane > 0 && Math.abs(stillLane) + reach > roadEdgeLane(progress);

/** Someone or something on the road ahead, as one driver sees it. */
export interface RoadUserAhead {
  /** Metres ahead along the circuit (negative: behind). */
  fwdArc: number;
  lane: number;
  r: number;
  speed: number;
  /** Lane distance needed to pass clear of it. */
  clearLat: number;
  isPlayer: boolean;
  isYielding: boolean;
  isStatic: boolean;
}

export interface CircuitDriver {
  progress: number;
  curLane: number;
  baseLane: number;
  baseSpeed: number;
  radius: number;
  lookAhead: number;
  maxLaneHalf: number;
  /** Index in its own list: settles who goes left when two meet head on. */
  idx: number;
  lowSpeedSec: number;
  /** In the Race: does not stay behind somebody slower for want of a hand's breadth. */
  racing?: boolean;
}

/** Below this pace a driver keeps to the kerb beside the trees of Thames Street: drays, carts and cyclists. */
const SLOW_MPS = 6;
/** Nearer across the road than this share of what he likes, whoever is ahead holds him up. */
const HELD_UP_WITHIN = 0.94;
/** What a racing driver pays for a lane that leaves him held up: more than moving over by the little that is missing. */
const HELD_UP_COST = 0.6;

/** What it costs to stay on the side of a standing thing where there is no way past it: more than any lane on the other side. */
const NO_WAY_COST = 90;

/** Half the player's car, wheels included, and the least room between two sides when a driver squeezes past it. */
const PLAYER_HALF_WIDTH_M = 0.9;
const SQUEEZE_GAP_M = 0.25;
const SQUEEZE_MPS = 1.2;
/** Half the width of a driver by its round body: a dray or car 0.95 m, a cyclist about half his circle. */
const halfWidthOf = (radius: number): number => (radius > 1 ? 0.95 : radius * 0.55);

/** Within this distance along the road two vehicles count as side by side: half a car, half a dray with its horse, and some room. */
const ALONGSIDE_M = 5.6;
const ALONGSIDE_GAP_M = 0.35;
/**
 * C-217: where everybody has to come over to one side of the street, nobody moves over into somebody beside him. He keeps his lane
 * meanwhile; the one behind drops back and comes in after the other,
 * and whoever is over already lets in the one ahead of him who is not.
 */
function letIn(me: CircuitDriver, users: readonly RoadUserAhead[], k: LaneKeepOut, lane: number, speed: number): { lane: number; speed: number } {
  const way = Math.sign(lane - me.curLane);
  for (const o of users) {
    if (o.isStatic) continue;
    const abreast = halfWidthOf(me.radius) + (o.isPlayer ? PLAYER_HALF_WIDTH_M : halfWidthOf(o.r)) + ALONGSIDE_GAP_M;
    // In my way: nobody pushes through the one before him, who may wait for somebody else.
    if (o.fwdArc > 0 && !o.isPlayer && Math.abs(o.lane - me.curLane) < abreast - ALONGSIDE_GAP_M)
      speed = Math.min(speed, o.speed + Math.sqrt(3.2 * Math.max(0, o.fwdArc - ALONGSIDE_M)));
    if (o.speed <= 0.25) continue; // goes round whoever stands still
    // Ahead and not over yet: he comes in before me.
    if (o.fwdArc > 0 && !o.isPlayer && o.lane > k.lo + 0.1) speed = Math.min(speed, o.speed * (o.fwdArc < ALONGSIDE_M ? 0.7 : 1));
    if (Math.abs(o.fwdArc) > ALONGSIDE_M) continue;
    const away = (o.lane - me.curLane) * way;
    if (away <= 0 || (lane - me.curLane) * way <= away - abreast) continue;
    lane = me.curLane + way * Math.max(0, away - abreast);
    if (o.fwdArc > 0) speed = Math.min(speed, o.speed * 0.7);
  }
  return { lane, speed };
}

/** Adds the user at circuit distance `dist` to `out` when this driver has to mind it. */
export function noteRoadUser(
  out: RoadUserAhead[],
  me: CircuitDriver,
  dist: number,
  lane: number,
  r: number,
  speed: number,
  isPlayer = false,
  isYielding = false,
  isStatic = false
): void {
  let fwdArc = dist - me.progress;
  if (fwdArc > TOTAL_CIRCUIT_LEN * 0.5) fwdArc -= TOTAL_CIRCUIT_LEN;
  if (fwdArc < -TOTAL_CIRCUIT_LEN * 0.5) fwdArc += TOTAL_CIRCUIT_LEN;
  const tailKeepClear = isPlayer ? me.radius + r + 2.4 : Math.min(0.65, (me.radius + r) * 0.35);
  if (fwdArc <= -tailKeepClear || fwdArc >= me.lookAhead) return;
  const clearLat = me.radius + r + (isPlayer ? 1.05 : 0.65);
  out.push({ fwdArc, lane, r, speed, clearLat, isPlayer, isYielding, isStatic });
}

/**
 * Lane and speed to aim for around `users`, and round an island in the road (C-065). `shutSide`: the side of the island
 * (-1 or 1) that someone is coming through the other way; whoever is not beside the island yet takes the other one.
 */
export function chooseLaneAndSpeed(
  me: CircuitDriver,
  users: readonly RoadUserAhead[],
  shutSide = 0
): { targetLane: number; targetSpeed: number } {
  const { curLane, baseSpeed, radius: myRadius, idx: selfIdx, lowSpeedSec: selfLowSpeedSec } = me;
  const beside = isBesideAvenue(me.progress);
  const maxLaneHalf = beside ? Math.max(me.maxLaneHalf, roadEdgeLane(me.progress)) : me.maxLaneHalf;
  const keepOut = laneKeepOut(me.progress, myRadius, me.racing ? ISLAND_SIGHT_M : KEEP_LEFT_SIGHT_M);
  /** Which side of the island may still be taken: -1, 1, or 0 for either. */
  let side = 0;
  if (keepOut) {
    // Once in the open strip on one side he stays there (a car that has passed a dray does not swing back across it),
    // unless someone stands in it.
    const inStrip = curLane <= keepOut.lo + 0.05 || curLane >= keepOut.hi - 0.05;
    const stripBlocked = users.some((o) => o.fwdArc > 0 && o.speed <= 0.25 && Math.abs(o.lane - curLane) < o.clearLat);
    if (keepOut.settled || !users.length || (inStrip && !stripBlocked)) side = Math.sign(curLane - (keepOut.lo + keepOut.hi) / 2) || 1;
    if (shutSide && !keepOut.settled) side = -shutSide;
    if (keepOut.keepLeft && !me.racing) side = -1;
  }
  const open = (v: number): number => {
    if (!keepOut) return v;
    if (side) return side < 0 ? Math.min(v, keepOut.lo) : Math.max(v, keepOut.hi);
    return openLane(v, keepOut);
  };
  const baseLane = beside && baseSpeed < SLOW_MPS ? (open(me.baseLane) < 0 ? -maxLaneHalf : maxLaneHalf) : me.baseLane;
  const roundIsland = (wanted: number, wantedSpeed: number) => {
    const { lane, speed } = keepOut?.keepLeft && !me.racing ? letIn(me, users, keepOut, wanted, wantedSpeed) : { lane: wanted, speed: wantedSpeed };
    return keepOut ? { targetLane: lane, targetSpeed: Math.min(speed, islandSpeedCap(curLane, wanted, keepOut)) } : { targetLane: lane, targetSpeed: speed };
  };
  if (users.length === 0) {
    return roundIsland(open(baseLane), baseSpeed);
  }
  const candidateSet = new Set<number>();
  const addCand = (v: number) => {
    candidateSet.add(Number(open(clamp(v, -maxLaneHalf, maxLaneHalf)).toFixed(3)));
  };
  addCand(baseLane);
  addCand(curLane);
  addCand(0);
  addCand(-maxLaneHalf);
  addCand(maxLaneHalf);
  addCand(-maxLaneHalf * 0.72);
  addCand(maxLaneHalf * 0.72);
  for (let k = 0; k < users.length; k++) {
    const o = users[k];
    addCand(o.lane - o.clearLat);
    addCand(o.lane + o.clearLat);
  }

  let bestLane = open(clamp(baseLane, -maxLaneHalf, maxLaneHalf));
  let bestCost = Infinity;
  for (const cand of candidateSet) {
    let cost = Math.abs(cand - baseLane) * 0.45 + Math.abs(cand - curLane) * 0.85;
    for (let k = 0; k < users.length; k++) {
      const o = users[k];
      const rearScale = o.fwdArc < 0 && !o.isPlayer ? 0.35 : 1.0;
      const timeWeight = ((o.isPlayer ? 4.8 : 2.2) * rearScale) / Math.max(0.6, Math.max(0, o.fwdArc) + 1.2);
      const latGapCand = Math.abs(cand - o.lane);
      /** No way between it and the edge of the road on this side: he has to cross over before it, however near it is (C-233). */
      const shut = (lane: number): boolean => o.isStatic && o.fwdArc > 0 && noWayBetween(lane, o.lane, myRadius + o.r, me.progress);
      if (shut(cand)) cost += NO_WAY_COST * timeWeight;
      if (latGapCand < o.clearLat) {
        const deficit = o.clearLat - latGapCand;
        cost += deficit * deficit * 14.0 * timeWeight;
        if (me.racing && o.fwdArc > 0 && o.speed < baseSpeed && latGapCand < o.clearLat * HELD_UP_WITHIN) cost += HELD_UP_COST;
      }
      if (
        o.fwdArc > -0.6 &&
        o.fwdArc < 10.5 &&
        !shut(curLane) &&
        Math.abs(curLane - o.lane) > 0.25 &&
        (curLane - o.lane) * (cand - o.lane) < 0
      ) {
        cost += (o.isPlayer ? 60.0 : 28.0) * timeWeight;
      }
      // Between the trees and somebody who stands in the lane there may be no way through: the wide side then, not a wait behind him.
      if (keepOut?.keepLeft && o.isPlayer && o.fwdArc > 0 && o.speed <= 0.25 && latGapCand <= PLAYER_HALF_WIDTH_M + halfWidthOf(myRadius) + SQUEEZE_GAP_M)
        cost += 90 * timeWeight;
    }
    if (cost < bestCost) {
      bestCost = cost;
      bestLane = cand;
    }
  }

  let targetSpeed = baseSpeed;
  let blockedByPlayer = false;
  let closestBlockingLane: number | null = null;
  let closestBlockingGap = Infinity;
  for (let k = 0; k < users.length; k++) {
    const o = users[k];
    if (o.fwdArc <= 0) continue;
    if (Math.abs(curLane - o.lane) < o.clearLat * HELD_UP_WITHIN) {
      const gap = o.fwdArc - (myRadius + o.r);
      if (gap < closestBlockingGap) {
        closestBlockingGap = gap;
        closestBlockingLane = o.lane;
      }
      if (o.speed <= 0.25) {
        if (o.isPlayer && Math.abs(curLane - o.lane) > PLAYER_HALF_WIDTH_M + halfWidthOf(myRadius) + SQUEEZE_GAP_M) {
          // Less room than he likes, enough to get by at a walk: a car left at the kerb beside the memorial holds nobody up.
          if (gap < 6.4) targetSpeed = Math.min(targetSpeed, Math.max(SQUEEZE_MPS, (baseSpeed * (gap - 2.2)) / 4.2));
        } else if (o.isPlayer) {
          if (gap < 2.2) {
            targetSpeed = 0;
            blockedByPlayer = true;
          } else if (gap < 6.4) {
            const t = (gap - 2.2) / 4.2;
            targetSpeed = Math.min(targetSpeed, baseSpeed * t);
          }
        } else if (o.isYielding) {
          const passCreep = Math.max(1.8, baseSpeed * 0.42);
          if (gap < 1.8) {
            targetSpeed = Math.min(targetSpeed, passCreep);
          } else if (gap < 5.6) {
            const t = (gap - 1.8) / 3.8;
            targetSpeed = Math.min(targetSpeed, passCreep + (baseSpeed - passCreep) * t);
          }
        } else if (o.isStatic) {
          const steerFloor = Math.max(2.0, baseSpeed * 0.45);
          if (gap < 2.0) {
            targetSpeed = Math.min(targetSpeed, steerFloor);
          } else if (gap < 5.6) {
            const t = (gap - 2.0) / 3.6;
            targetSpeed = Math.min(targetSpeed, steerFloor + (baseSpeed - steerFloor) * t);
          }
        } else {
          const floor = Math.max(1.6, baseSpeed * 0.35);
          if (gap < 1.8) {
            targetSpeed = Math.min(targetSpeed, floor);
          } else if (gap < 5.4) {
            const t = (gap - 1.8) / 3.6;
            targetSpeed = Math.min(targetSpeed, floor + (baseSpeed - floor) * t);
          }
        }
      } else {
        const minPassSpeed = Math.max(1.4, o.speed * 0.88);
        if (gap < 2.4) {
          targetSpeed = Math.min(targetSpeed, minPassSpeed);
        } else if (gap < 6.2) {
          const t = (gap - 2.4) / 3.8;
          targetSpeed = Math.min(targetSpeed, minPassSpeed + (baseSpeed - minPassSpeed) * t);
        }
      }
    }
  }

  // Deterministic deadlock breaker: if slowed for >1.6 s (and not yielding nose-to-tail behind stationary player),
  // nudge lane open and engage steady overtake creep so no AI pair ever stalls out.
  if (!blockedByPlayer && selfLowSpeedSec > 1.6) {
    targetSpeed = Math.max(targetSpeed, Math.max(2.4, baseSpeed * 0.52));
    if (closestBlockingLane !== null && Math.abs(bestLane - closestBlockingLane) < myRadius + 1.8) {
      const tieDir = closestBlockingLane > 0.15 ? -1 : closestBlockingLane < -0.15 ? 1 : selfIdx % 2 === 0 ? -1 : 1;
      bestLane = open(clamp(tieDir * maxLaneHalf * 0.88, -maxLaneHalf, maxLaneHalf));
    }
  }

  return roundIsland(bestLane, targetSpeed);
}

/**
 * C-026: a driver held at a closed level crossing. `holdSpeed` brings him to the stop line; anyone who waits (or
 * moves) ahead in his lane brings him to a stop behind them instead, and he keeps his lane while he stands.
 */
export function holdBehindQueue(
  me: CircuitDriver,
  users: readonly RoadUserAhead[],
  plan: { targetLane: number; targetSpeed: number },
  holdSpeed: number,
  nose: number
): { targetLane: number; targetSpeed: number } {
  let cap = Math.min(holdSpeed, plan.targetSpeed);
  for (const o of users) {
    if (o.isStatic || o.fwdArc <= 0 || Math.abs(o.lane - me.curLane) > o.r + me.radius) continue;
    const tail = o.r > 1 ? 2.6 : o.r;
    cap = Math.min(cap, o.speed + Math.sqrt(3.2 * Math.max(0, o.fwdArc - nose - tail - 0.8)));
  }
  return { targetLane: cap < 0.6 ? me.curLane : plan.targetLane, targetSpeed: cap };
}

/** How fast a driver on the circuit swings round at most, rad/s: quicker than a real vehicle, so that dodging looks prompt. */
const SWING_RADPS = 3.2;
/** The tightest circle of a touring car or a dray, m. */
const TURNING_CIRCLE_M = 4.5;
/**
 * How fast somebody may turn who has just been struck: no faster than the wheels carry them round their tightest circle.
 * The other vehicle is still against the side; at the full swing the nose went 8 cm into it in one tick.
 */
export const swingAfterBlow = (shaken: boolean, speedMps: number): number =>
  shaken ? Math.min(SWING_RADPS, Math.max(1.2, speedMps) / TURNING_CIRCLE_M) : SWING_RADPS;

/** Move one driver on by `dtStep`, easing towards `targetLane`, and turn it the way it goes. */
export function advanceAlongCircuit(
  curProgress: number,
  curLane: number,
  targetLane: number,
  curYaw: number,
  speedMps: number,
  maxLatSpeed: number,
  laneDamp: number,
  dtStep: number,
  swingRadps = SWING_RADPS
): { nextProgress: number; nextLane: number; x: number; z: number; yaw: number } {
  const dampedLane = damp(curLane, targetLane, laneDamp, dtStep);
  const maxDelta = maxLatSpeed * dtStep;
  const nextLane = curLane + clamp(dampedLane - curLane, -maxDelta, maxDelta);
  let nextProgress = (curProgress + speedMps * dtStep) % TOTAL_CIRCUIT_LEN;
  // C-065: whoever is not clear of an island yet moves over before it goes on (a cyclist is 0.7 m wide, a dray 1.9 m).
  if (insideIsland(nextProgress, nextLane, 0.35) && !insideIsland(curProgress, curLane, 0.35)) nextProgress = curProgress;
  const pos = sampleCircuitLoop(nextProgress, nextLane);
  const vFwd = Math.max(1.2, speedMps);
  const rawVLat = (nextLane - curLane) / Math.max(0.005, dtStep);
  const vLat = clamp(rawVLat, -maxLatSpeed * 0.65, maxLatSpeed * 0.65);
  const desiredYaw = Math.atan2(pos.fx * vFwd + pos.nx * vLat, pos.fz * vFwd + pos.nz * vLat);
  const yawDiff = shortestAngleDiff(curYaw, desiredYaw);
  const maxYawStep = swingRadps * Math.max(0.001, dtStep);
  const nextYaw = curYaw + clamp(yawDiff, -maxYawStep, maxYawStep);
  return { nextProgress, nextLane, x: pos.x, z: pos.z, yaw: nextYaw };
}
