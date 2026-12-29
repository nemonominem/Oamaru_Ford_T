/**
 * Roads, footpaths and the circuit of the town in its layout of 1911, made from the plan (townPlan.ts). Since step 3a-2 slice 2
 * the old town south of Itchen Street is made from PLAN_STREETS at its true places too (TOWN_PLACE.southScale 1); its street
 * widths are kept exactly as the town of now draws them except Itchen Street east, measured on the insurers' sheets (H-176,
 * REF-096) and turned into a road ribbon by the conversion Gilles chose on 30 Dec 2026. What the game called
 * Thames Street south of Itchen Street is Tees Street. Read by terrain.ts when TOWN is '1911'.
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
/** Footpath each side of a measured south street, m. A guess at the Thames Street pattern (4.6-4.9 m, thamesStreet.ts); the conversion of a measured front-to-front width to a road ribbon was Gilles's choice of 30 Dec 2026 (H-176). */
const SOUTH_WALK = 4.6;

/** One straight piece of a street between two points of the plan. */
function piece(id: string, part: TownPart, a: readonly [number, number], b: readonly [number, number], wide: number): Road {
  const [from, to] = [toGame(part, ...a), toGame(part, ...b)];
  const long = Math.hypot(to.x - from.x, to.z - from.z);
  const frame = streetFrame(from, (Math.atan2(to.x - from.x, from.z - to.z) * 180) / Math.PI);
  return { id, frame, xMin: from.x - wide / 2, xMax: from.x + wide / 2, zMin: from.z - long, zMax: from.z, segsX: 6, segsZ: Math.max(2, Math.ceil(long / 4)), materialKind: 'macadam', yLift: 0.028 };
}

/** The now-town road each street south of Itchen Street continues, whose width the new pieces keep until the street is measured on the insurers' sheets; Itchen Street east is measured (H-176) and takes its plan width instead. */
const SOUTH_CONTINUES: Readonly<Record<string, string>> = {
  tees: 'thames',
  tyne: 'tyne',
  harbour: 'harbour-street-south',
  wharfe: 'severn',
  wansbeck: 'wansbeck',
  'itchen-east': 'itchen',
  'itchen-west': 'itchen',
};

/** Now-town roads south of Itchen Street that PLAN_STREETS replaces: they are made from the plan instead, at their true places. */
const SOUTH_REPLACED: readonly string[] = ['thames', 'tyne', 'itchen', 'severn', 'wansbeck', 'harbour-street-north', 'harbour-street-south', 'harbour-street-corner'];

export function roads1911<R extends Road>(now: readonly R[]): Road[] {
  const kept = now.filter((r) => r.id !== 'north-civic' && !SOUTH_REPLACED.includes(r.id));
  /** The width a now-town road carries: its shorter side, so a street running either way gives its width. */
  const widthOf = (nowId: string | undefined): number => {
    const r = nowId ? now.find((q) => q.id === nowId) : undefined;
    if (!r) throw new Error(`roads1911: no now-town road '${nowId}' to keep the width from`);
    return Math.min(r.xMax - r.xMin, r.zMax - r.zMin);
  };
  const cross = PLAN_STREETS.filter((s) => s.part === 'thames' && s.id !== 'thames').flatMap((s) =>
    s.line.slice(1).map((to, i) => piece(`${s.id}-${i + 1}`, s.part, s.line[i], to, s.wide ? s.wide - 5 : CROSS_WIDE)));
  const south = PLAN_STREETS.filter((s) => s.part === 'old').flatMap((s) =>
    s.line.slice(1).map((to, i) => piece(`${s.id}-${i + 1}`, s.part, s.line[i], to, s.wide ? s.wide - 2 * SOUTH_WALK : widthOf(SOUTH_CONTINUES[s.id]))));
  return [
    ...kept,
    { id: 'thames', frame: THAMES_FRAME, xMin: CORNER.x - KERB, xMax: CORNER.x + KERB, zMin: CORNER.z - THAMES_LONG, zMax: CORNER.z, segsX: 6, segsZ: 140, materialKind: 'macadam', yLift: 0.026 },
    ...cross,
    ...south,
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
