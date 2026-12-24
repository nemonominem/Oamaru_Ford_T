// C-113: smoke from the chimneys the buildings have, by hour, season and kind of building. MOOD.md 2.5 and 4.2: kitchen
// ranges in the morning and at dusk; 4.4: "more chimney smoke" in winter. The fires below are design values: no source gives
// an hour-by-hour picture. C-057's town rhythm table takes over `fireLevel` (it knows the weekday, this does not).
// Pure numbers, no three.js.
import { monthIndex } from './surfaceTable';
import { puffLifeSec, type PuffPool, type Vec3 } from './puffPool';

export type HearthKind = 'house' | 'hotel' | 'shop' | 'store' | 'works';

/** Points of a day's curve, [hour, level], joined by straight lines and closed over midnight. */
type DayCurve = readonly (readonly [hour: number, level: number])[];

export interface HearthRow {
  /** Cooking and work: the same all year. */
  fire: DayCurve;
  /** Heating: times how cold the month is. */
  heating: DayCurve;
  color: number;
}

export const HEARTHS: Record<HearthKind, HearthRow> = {
  house: {
    fire: [[5, 0.05], [7, 0.55], [9, 0.25], [12, 0.4], [14, 0.2], [17.5, 0.7], [19.5, 0.4], [22, 0.05]],
    heating: [[5, 0.05], [7, 0.4], [10, 0.3], [16, 0.5], [18, 0.9], [21.5, 0.8], [23.5, 0.1]],
    color: 0xb9bbbe,
  },
  hotel: {
    fire: [[4.5, 0.1], [6.5, 0.65], [9, 0.45], [12, 0.6], [15, 0.4], [18, 0.75], [20, 0.45], [23, 0.1]],
    heating: [[5, 0.1], [8, 0.4], [16, 0.5], [18, 0.8], [22, 0.7], [23.5, 0.1]],
    color: 0xb3b5b8,
  },
  // Shops, banks and offices: a grate while they are open, and the family upstairs in the evening.
  shop: {
    fire: [[6, 0], [7.5, 0.2], [9, 0.12], [16, 0.12], [18, 0.36], [20, 0.25], [22, 0]],
    heating: [[6.5, 0], [8.5, 0.6], [16, 0.6], [18, 0.75], [21, 0.5], [22.5, 0]],
    color: 0xbdbfc2,
  },
  // Grain, wool and bond stores, and halls between meetings: one stove in working hours.
  store: { fire: [[0, 0]], heating: [[7, 0], [8.5, 0.35], [16.5, 0.35], [18, 0]], color: 0xbdbfc2 },
  // The mill's boiler and the foundry's forge.
  works: { fire: [[5.5, 0], [7, 0.95], [16.5, 0.95], [18, 0.2], [20, 0]], heating: [[0, 0]], color: 0x84858a },
};

/** How cold the month is, January first: 0 no heating, 1 midwinter (climate.ts temperatures). */
export const COLD_BY_MONTH: readonly number[] = [0, 0, 0.1, 0.35, 0.7, 1, 1, 0.95, 0.7, 0.45, 0.25, 0.1];

/** Buildings of oamaruWorld.ts by title. Shops, banks, offices and public rooms are not listed: they count as 'shop'. */
export const HEARTH_BY_TITLE: Readonly<Record<string, HearthKind>> = {
  'COASTAL RESIDENCE': 'house',
  'STONE RESIDENCE': 'house',
  'HILL VILLA': 'house',
  'PRIVATE HOTEL': 'hotel',
  'Criterion Hotel': 'hotel',
  'Queen’s Hotel': 'hotel',
  'Star & Garter': 'hotel',
  'IRON FOUNDRY & FORGE': 'works',
  'STEAM FLOUR MILL': 'works',
  'Loan & Mercantile': 'store',
  'Connell & Clowes': 'store',
  'SEED & PRODUCE STORE': 'store',
  'LIVERY & BAIT STABLES': 'store',
  'WOOL & SKIN STORE': 'store',
  'FELLMONGERY & WOOL': 'store',
  'CUSTOMS BOND STORE': 'store',
  'FLOUR & GRAIN DEPOT': 'store',
  'N.Z. Elevator Company': 'store',
  'STONE HALL': 'store',
  'SPORTS PAVILION': 'store',
};

function onCurve(curve: DayCurve, hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  let i = curve.findIndex(([at]) => at > h);
  if (i < 0) i = curve.length;
  const [h0, v0] = i === 0 ? [curve[curve.length - 1][0] - 24, curve[curve.length - 1][1]] : curve[i - 1];
  const [h1, v1] = i === curve.length ? [curve[0][0] + 24, curve[0][1]] : curve[i];
  return v0 + ((v1 - v0) * (h - h0)) / (h1 - h0);
}

/** 0 (cold hearth) to 1 (every fire lit and stoked). */
export function fireLevel(kind: HearthKind, hour: number, dayOfYear: number): number {
  const row = HEARTHS[kind];
  return Math.min(1, onCurve(row.fire, hour) + onCurve(row.heating, hour) * COLD_BY_MONTH[monthIndex(dayOfYear)]);
}

export interface Chimney extends Vec3 {
  building: string;
  /** 0 is the kitchen flue, lit first; the others are lit as the building's fires go up. */
  flue: number;
}

/** How hard one flue smokes: 0 when its fire is out. */
export function flueSmoke(c: Chimney, hour: number, dayOfYear: number): number {
  const level = fireLevel(HEARTH_BY_TITLE[c.building] ?? 'shop', hour, dayOfYear);
  // Each flue has its own fixed place in the order, so a street never lights up all at once.
  const n = Math.sin(c.x * 12.9898 + c.z * 78.233) * 43758.5453;
  const litAt = 0.16 + 0.25 * (n - Math.floor(n)) + (c.flue > 0 ? 0.3 : 0);
  return level <= litAt ? 0 : Math.min(1, 0.4 + 0.6 * level);
}

/** Chimneys further than this from the eye are left out. */
export const SMOKE_RANGE_M = 220;
/** Live puffs a smoking flue holds: enough for an unbroken trail. */
const PUFFS_PER_FLUE = 12;
const RECHOOSE_SEC = 0.5;
/** 53 degrees off the view's centre: just outside the widest picture (the driver's), so smoke is there before it is seen. */
const IN_VIEW_COS = 0.6;

export function createChimneySmoke(pool: PuffPool, chimneys: readonly Chimney[]) {
  const wait = new Float32Array(chimneys.length);
  const maxFlues = Math.floor(pool.size / PUFFS_PER_FLUE);
  /** Smoking now, by chimney index, with how hard. */
  let chosen = new Map<number, number>();
  let litNear = 0;
  let since = Infinity;

  const puff = (i: number, level: number, agedSec: number, windMps: number) => {
    const c = chimneys[i];
    const color = HEARTHS[HEARTH_BY_TITLE[c.building] ?? 'shop'].color;
    pool.add({ look: 'smoke', x: c.x, y: c.y, z: c.z, color, strength: level, aged: { sec: agedSec, windMps } }, i, PUFFS_PER_FLUE);
  };

  /** The nearest smoking flues, those in or near the picture first: from a street the chimneys overhead are out of sight. */
  const choose = (hour: number, dayOfYear: number, eye: Vec3, forward: Vec3, every: number, windMps: number) => {
    const lit: { i: number; level: number; far: number }[] = [];
    const cold: number[] = [];
    chimneys.forEach((c, i) => {
      const [dx, dy, dz] = [c.x - eye.x, c.y - eye.y, c.z - eye.z];
      const d = Math.hypot(dx, dy, dz) || 1;
      if (d > SMOKE_RANGE_M) return;
      const level = flueSmoke(c, hour, dayOfYear);
      if (level <= 0) {
        cold.push(i);
        return;
      }
      const facing = (dx * forward.x + dy * forward.y + dz * forward.z) / d;
      // One already smoking keeps its place until another is clearly nearer, so trails do not come and go.
      lit.push({ i, level, far: (d + (facing > IN_VIEW_COS ? 0 : 2 * SMOKE_RANGE_M)) * (chosen.has(i) ? 0.8 : 1) });
    });
    litNear = lit.length;
    const next = new Map(lit.sort((a, b) => a.far - b.far).slice(0, maxFlues).map(({ i, level }) => [i, level]));
    // A fire that has gone out lets its last smoke drift off; a flue that only lost its place makes room at once.
    for (const i of chosen.keys()) if (!next.has(i) && !cold.includes(i)) pool.drop(i);
    for (const [i, level] of next) {
      if (chosen.has(i)) continue;
      // Its fire has long been lit: the whole trail is there from the start.
      pool.drop(i);
      wait[i] = every * ((i * 0.37) % 1);
      for (let n = PUFFS_PER_FLUE; n >= 1; n--) puff(i, level, n * every - wait[i], windMps);
    }
    chosen = next;
  };

  return {
    update: (at: { timeHour: number; dayOfYear: number; windMps: number }, eye: Vec3, forward: Vec3, dt: number) => {
      const every = puffLifeSec('smoke', at.windMps) / PUFFS_PER_FLUE;
      pool.step(dt, at.windMps);
      for (const [i, level] of chosen) {
        wait[i] -= dt;
        if (wait[i] > 0) continue;
        puff(i, level, Math.min(-wait[i], every), at.windMps);
        wait[i] = Math.max(0, wait[i] + every);
      }
      since += dt;
      if (since >= RECHOOSE_SEC) {
        since = 0;
        choose(at.timeHour, at.dayOfYear, eye, forward, every, at.windMps);
      }
    },
    /** Flues drawn smoking now, and all those lit within range. */
    flues: () => ({ smoking: chosen.size, lit: litNear }),
    clear: () => {
      chosen = new Map();
      since = Infinity;
    },
  };
}
