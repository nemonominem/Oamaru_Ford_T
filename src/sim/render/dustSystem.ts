// C-120 (plans/visuals/OVERHAUL.md §2.3): what wheels and hooves throw off the road. Walks the player's car and the traffic,
// asks surfaceTable.ts what each throws up here, and adds the puffs to one pool. Reads the simulation, never writes it.
import type { SurfaceType } from '../types';
import { PUFF_LOOKS, type PuffPool, type Vec3 } from './puffPool';
import { ROAD_USERS, roadThrows, type RoadLook, type RoadUser, type RoadWeather } from './surfaceTable';

/** Metres driven per puff. */
const SPACING_M: Record<RoadLook, number> = { dust: 0.6, spray: 0.5, snow: 0.5, grit: 0.4 };
/** Share of the vehicle's speed a puff starts with. */
const CARRIED = 0.16;
/** The player's plume may hold this share of the pool and the traffic the rest, so neither cuts the other short. */
const PLAYER_SHARE = 0.62;
/** A steady plume fills this much of its share; the rest is for stones thrown in a slide. */
const STEADY_SHARE = 0.85;
/** Traffic further than this from the eye raises no dust. */
const DUST_RANGE_M = 110;
const MAX_PUFFS_PER_STEP = 4;

export interface RoadMover {
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  sliding?: boolean;
}
/** The parts of a traffic obstacle (oamaruTraffic.ts DynamicObstacle) that matter here. */
export interface TrafficMover {
  kind: string;
  actorType?: string;
  roadUser?: RoadUser;
  x: number;
  z: number;
  yaw?: number;
  vx?: number;
  vz?: number;
}

/** Which row a traffic obstacle takes: the one it names; else motor cars are marked 'car', and the other moving vehicles are horse drays. */
export function roadUserOf(o: TrafficMover): RoadUser | null {
  if (o.kind !== 'vehicle') return null;
  return o.roadUser ?? (o.actorType === 'car' ? 'motorCar' : 'dray');
}

export interface DustGround {
  surfaceAt: (x: number, z: number) => SurfaceType;
  heightAt: (x: number, z: number) => number;
}

export function createDustSystem(pool: PuffPool, ground: DustGround) {
  /** Metres since the last puff, by vehicle (0 = the player) and look. */
  const since = new Map<string, number>();
  let turn = 0;

  const drive = (id: number, user: RoadUser, m: RoadMover, weather: RoadWeather, dt: number, owner: number, share: number) => {
    const speed = Math.hypot(m.vx, m.vz);
    const row = ROAD_USERS[user];
    if (speed <= row.fromMps) return;
    const sin = Math.sin(m.yaw);
    const cos = Math.cos(m.yaw);
    for (const t of roadThrows(user, ground.surfaceAt(m.x, m.z), weather, speed, m.sliding)) {
      // A faster car leaves its puffs further apart rather than running out of them, each a little thicker.
      const spacing = Math.max(SPACING_M[t.look], (speed * PUFF_LOOKS[t.look].lifeSec) / (share * STEADY_SHARE));
      const thicker = Math.min(1.5, Math.sqrt(spacing / SPACING_M[t.look]));
      const key = `${id}:${t.look}`;
      let run = (since.get(key) ?? spacing) + speed * dt;
      for (let n = 0; run >= spacing && n < MAX_PUFFS_PER_STEP; n++) {
        run -= spacing;
        const [left, ahead] = row.contacts[turn++ % row.contacts.length];
        const x = m.x + left * cos + ahead * sin - (m.vx / speed) * run;
        const z = m.z - left * sin + ahead * cos - (m.vz / speed) * run;
        pool.add(
          { look: t.look, x, y: ground.heightAt(x, z) + 0.08, z, vx: m.vx * CARRIED, vz: m.vz * CARRIED, color: t.color, strength: t.strength * thicker },
          owner,
          share
        );
      }
      since.set(key, Math.min(run, spacing));
    }
  };

  return {
    update: (player: RoadMover | null, traffic: readonly TrafficMover[], weather: RoadWeather, eye: Vec3, dt: number) => {
      const mine = Math.round(pool.size * PLAYER_SHARE);
      if (player) drive(0, 'modelT', player, weather, dt, 0, mine);
      const near: { i: number; user: RoadUser }[] = [];
      traffic.forEach((o, i) => {
        const user = roadUserOf(o);
        if (!user || Math.hypot(o.vx ?? 0, o.vz ?? 0) <= ROAD_USERS[user].fromMps) return;
        if (Math.hypot(o.x - eye.x, o.z - eye.z) <= DUST_RANGE_M) near.push({ i, user });
      });
      const each = Math.max(1, Math.floor((pool.size - mine) / Math.max(1, near.length)));
      for (const { i, user } of near) {
        const o = traffic[i];
        drive(i + 1, user, { x: o.x, z: o.z, yaw: o.yaw ?? 0, vx: o.vx ?? 0, vz: o.vz ?? 0 }, weather, dt, i + 1, each);
      }
    },
    clear: () => since.clear(),
  };
}
