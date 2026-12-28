/**
 * Roads, footpaths and the circuit of the town in its layout of 1911, made from the plan (townPlan.ts). The old town south of Itchen Street
 * keeps its roads; what the game calls Thames Street there is Tees Street. Read by terrain.ts when TOWN is '1911'.
 */
import { streetFrame, type FramedGround } from './streetFrame';
import { PLAN_STREETS, TOWN_PLACE, toGame, type TownPart } from './townPlan';

interface Road extends FramedGround { id: string; segsX: number; segsZ: number; materialKind: 'macadam' | 'cobbles'; yLift: number }
interface Walk extends FramedGround { kerbEdge: 'north' | 'south' | 'east' | 'west' }

const CORNER = TOWN_PLACE.corner;
export const THAMES_FRAME = streetFrame(CORNER, TOWN_PLACE.thamesLeanDeg);
/** From the middle of Thames Street to its kerbs, and from there to the fronts, m (thamesStreet.ts). */
const KERB = 15.5;
const WALK = 4.8;
/** The end of the drawn street, metres north of the corner: past the memorial. */
const THAMES_LONG = 560;
/** Carriageway of a cross street whose width the plan does not give, m. A guess. */
const CROSS_WIDE = 10;

/** One straight piece of a street between two points of the plan. */
function piece(id: string, part: TownPart, a: readonly [number, number], b: readonly [number, number], wide: number): Road {
  const [from, to] = [toGame(part, ...a), toGame(part, ...b)];
  const long = Math.hypot(to.x - from.x, to.z - from.z);
  const frame = streetFrame(from, (Math.atan2(to.x - from.x, from.z - to.z) * 180) / Math.PI);
  return { id, frame, xMin: from.x - wide / 2, xMax: from.x + wide / 2, zMin: from.z - long, zMax: from.z, segsX: 6, segsZ: Math.max(2, Math.ceil(long / 4)), materialKind: 'macadam', yLift: 0.028 };
}

export function roads1911<R extends Road>(now: readonly R[]): Road[] {
  const old = now.filter((r) => r.id !== 'thames' && r.id !== 'north-civic').map((r) => (r.id === 'severn' ? { ...r, zMin: -74.8 } : r));
  const thames = now.find((r) => r.id === 'thames')!;
  const cross = PLAN_STREETS.filter((s) => s.part === 'thames' && s.id !== 'thames').flatMap((s) =>
    s.line.slice(1).map((to, i) => piece(`${s.id}-${i + 1}`, s.part, s.line[i], to, s.wide ? s.wide - 5 : CROSS_WIDE)));
  return [
    ...old,
    { ...thames, id: 'tees', zMin: -61.2 },
    { id: 'thames', frame: THAMES_FRAME, xMin: CORNER.x - KERB, xMax: CORNER.x + KERB, zMin: CORNER.z - THAMES_LONG, zMax: CORNER.z, segsX: 6, segsZ: 140, materialKind: 'macadam', yLift: 0.026 },
    ...cross,
  ];
}

/** Along Thames Street, metres north of the corner, where its footpaths lie: open at the railway, the creek and the cross streets. */
const WALKS: Readonly<Record<'west' | 'east', readonly (readonly [number, number])[]>> = {
  west: [[10, 36], [50, 240], [254, 500]],
  east: [[10, 36], [68, 396], [415, 520]],
};

export function walks1911<W extends Walk>(now: readonly W[]): Walk[] {
  const old = now.filter((w) => w.zMax > -76);
  const at = (side: 'west' | 'east') => WALKS[side].map(([from, to]): Walk => ({
    frame: THAMES_FRAME, zMin: CORNER.z - to, zMax: CORNER.z - from,
    ...(side === 'west' ? { xMin: CORNER.x - KERB - WALK, xMax: CORNER.x - KERB, kerbEdge: 'east' } : { xMin: CORNER.x + KERB, xMax: CORNER.x + KERB + WALK, kerbEdge: 'west' }),
  }));
  return [...old, ...at('west'), ...at('east')];
}

/** Until step 3f takes it up Thames Street: round the old town by Wharfe, Itchen and Tees Streets, with the same six legs. */
export const CIRCUIT_1911: readonly [number, number][] = [[-104, 0], [95, 0], [95, 196], [-152, 196], [-152, -68], [-104, -68]];
