/**
 * C-092: what happens when the player's car meets a vehicle, a loose prop, a person or an animal. Runs on the
 * fixed tick, straight after the car and the traffic have moved, so a crash does not depend on the frame rate.
 * No DOM, no three.js. The contact engine trial (C-098) replaces the inside of this function.
 */
import { carPenetration } from './carFootprint';
import type { DynamicObstacle } from './oamaruTraffic';
import { softContactCarPush } from './pedestrianContact';
import type { VehicleState } from './types';

export type ContactCarState = Pick<
  VehicleState,
  'vehicle' | 'x' | 'z' | 'yaw' | 'vx' | 'vz' | 'yawRate' | 'speedMps' | 'impactStrength'
>;

export interface TrafficContactHooks {
  /** Every touch, `inbound` being the closing speed in m/s (0 when they part). */
  onTouch?: (obs: DynamicObstacle, index: number, inbound: number) => void;
  /** Tell the traffic that one of its actors was struck, and which way it is thrown. */
  strikeActor: (obs: DynamicObstacle, dirX: number, dirZ: number, speed: number) => void;
  /** The car drove into a person, cyclist or animal hard enough to cost courtesy. */
  onLivingHit?: (obs: DynamicObstacle) => void;
}

/** People, cyclists and animals give way; a standing horse (tethered, or in a dray's shafts) is met as a solid. */
export const isLivingActor = (obs: Pick<DynamicObstacle, 'kind' | 'actorType'>): boolean =>
  obs.kind === 'pedestrian' || obs.kind === 'cyclist' || (obs.kind === 'animal' && obs.actorType !== 'horse');

/**
 * C-123: every obstacle meets the car's full body (carFootprint.ts): people, animals and posts as circles,
 * drays, cars and horses as boxes that follow their heading. With `only: 'living'` the solid ones are left to the
 * contact world (contacts/contactWorld.ts).
 */
export function resolveTrafficContacts(
  state: ContactCarState,
  obstacles: readonly DynamicObstacle[],
  hooks: TrafficContactHooks,
  only: 'all' | 'living' = 'all'
): void {
  const pose = { x: state.x, z: state.z, yaw: state.yaw, vehicle: state.vehicle };
  const carSin = Math.sin(state.yaw);
  const carCos = Math.cos(state.yaw);
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (obs.radius <= 0) continue;
    if (Math.abs(obs.x - state.x) > 6 || Math.abs(obs.z - state.z) > 6) continue;
    const isSoftActor = isLivingActor(obs);
    if (only === 'living' && !isSoftActor) continue;
    pose.x = state.x;
    pose.z = state.z;
    const pen = obs.box
      ? carPenetration(pose, { kind: 'box', x: obs.x, z: obs.z, yaw: obs.yaw ?? 0, shape: obs.box })
      : carPenetration(pose, { kind: 'circle', x: obs.x, z: obs.z, r: obs.radius });
    if (pen.depth <= 0) continue;
    const nx = pen.nx;
    const nz = pen.nz;
    const relVn = (state.vx - (obs.vx ?? 0)) * nx + (state.vz - (obs.vz ?? 0)) * nz;
    const inbound = Math.max(0, -relVn);
    hooks.onTouch?.(obs, i, inbound);

    if (!isSoftActor) {
      const push = Math.min(pen.depth, 1.35);
      state.x += nx * push;
      state.z += nz * push;
      if (relVn < 0) {
        if (inbound > (obs.kind === 'vehicle' ? 0.35 : 0.85)) {
          state.impactStrength = Math.max(state.impactStrength, Math.min(1, Math.max(0.38, inbound / 3.1)));
        }
        const e = inbound < 0.45 ? 0.0 : (obs.restitution ?? 0.42);
        state.vx -= (1 + e) * relVn * nx;
        state.vz -= (1 + e) * relVn * nz;
        if (obs.actorType === 'barrel') {
          // Heavy oak casks scrub the car's speed and jolt its steering.
          state.vx *= 0.42;
          state.vz *= 0.42;
          state.yawRate += (nx * carCos - nz * carSin) * 0.55;
          state.impactStrength = Math.max(state.impactStrength, 0.72);
        } else if (inbound > 1.65) {
          const keep = inbound > 4.2 ? 0.46 : 0.62;
          state.vx *= keep;
          state.vz *= keep;
          state.yawRate *= 0.55;
        }
      }
      if (obs.actorType) hooks.strikeActor(obs, -nx, -nz, Math.max(2.0, Math.abs(relVn)));
      continue;
    }

    // U-054: a person on foot moves the car only while the car drives into them.
    const carPush = softContactCarPush(obs.kind, relVn, state.speedMps);
    state.x += nx * pen.depth * carPush;
    state.z += nz * pen.depth * carPush;
    if (obs.kind === 'pedestrian' && carPush === 0 && obs.actorType === 'walker') {
      // They walked into a slow or stopped car: they stagger back, the car stays put.
      hooks.strikeActor(obs, -nx, -nz, 0);
    } else if (relVn < 0) {
      const e = obs.restitution ?? 0.9;
      const massBounce = obs.kind === 'cyclist' ? 0.46 : obs.kind === 'animal' ? 0.24 : 0.3;
      state.vx -= (1 + e) * massBounce * relVn * nx;
      state.vz -= (1 + e) * massBounce * relVn * nz;
      if (inbound > 1.2) {
        state.vx *= 0.88;
        state.vz *= 0.88;
        state.yawRate *= 0.78;
      }
      if (inbound > 0.75) {
        state.impactStrength = Math.max(state.impactStrength, Math.min(1, Math.max(0.32, inbound / 4.2)));
      }
      hooks.strikeActor(obs, -nx, -nz, Math.max(inbound, state.speedMps));
      if (obs.actorType !== 'piper' && inbound > 0.65) hooks.onLivingHit?.(obs);
    }
  }
}
