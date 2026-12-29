// How the stores of Harbour Street and Tyne Street look (C-196): one row each, plain data, no three.js. Where they stand, how large they
// are and whose they were comes from harbourStreet.ts; render/rowStores.ts draws them. A front that a photograph
// shows is measured, part by part, in frontMeasures.ts; one that is gone is a pattern of doors and windows here.
// Sources: H-128 (the fronts about 1882), H-126 (sizes and roofs), H-127 (use in 1911), H-135 (the fronts that stand today).
import type { BuildingSpec } from './townBuildings';
import type { FrontPattern } from './frontPattern';
import { HARBOUR_SEA_ROW, SIDE_WALLS, TYNE_EAST_ROW, footprint, streetX, type RowBuilding, type SideWall } from './harbourStreet';

export interface RowFront {
  /** Doors and windows of a front that is gone and that no picture shows, from the left as one stands before it. Left out: the front is measured (frontMeasures.ts, by the building's id). */
  bays?: FrontPattern;
  /** A gable stands open to the street, with no parapet before it. */
  gable?: true;
  /** Rough brown stone with dressed stone at the openings and corners; left out, smooth pale stone. */
  stone?: 'rubble';
  /**
   * 'seen' in the photograph of about 1882; 'stands' in the front that stands there today, looked at in street view in July 2025, less
   * what is newer than 1914; 'written' in a record; or 'guess' after the neighbours.
   */
  basis: 'seen' | 'stands' | 'written' | 'guess';
}

/** What marks a building as one of a joined row. */
export interface RowPlace {
  id: string;
  front: RowFront;
  /** Runs through to a second street behind, with a cart door there too. */
  through: boolean;
  /** The doors and windows of that back wall, where they are known. */
  back?: FrontPattern;
  /** A bare side wall towards the wharf road carries a painted advertisement or pasted bills: left and right as seen from the street. */
  bills?: { wall: 'left' | 'right'; kind: 'mural' | 'bill'; u: number }[];
  /** A side wall whose openings are on the plan. */
  side?: SideWall;
  /** From this depth on, m from the street front, the walls are iron sheets on a frame, not stone: the plan draws them with a thin line. */
  ironFrom?: number;
  /** The name once more, painted large on the side wall along the wharf road. */
  sideName?: true;
  /** Fireplaces: offices and works, never a grain store. */
  chimneys: number;
  /** A chimney that a picture shows, without a pot: share of the front's width from its middle, metres behind the wall, metres from the wall's top to its own. */
  stackAt?: readonly [x: number, behindM: number, highM: number];
  /** A chimney measured on a picture, m: share of the front's width from its middle and metres behind the wall face, then stack, dentil band, cap cornice and gabled top, each [width, depth, height above the wall's top]. Replaces the plain stack; depths are guesses. */
  chimney?: {
    x: number;
    behindM: number;
    stack: readonly [w: number, d: number, high: number];
    band: readonly [w: number, d: number, high: number];
    cap: readonly [w: number, d: number, high: number];
    gable: readonly [w: number, d: number, high: number];
  };
}

type Look = Pick<BuildingSpec, 'use' | 'roof' | 'record'> & {
  front: RowFront;
  back?: FrontPattern;
  chimneys?: number;
  ironFrom?: number;
  sideName?: true;
  side?: SideWall;
};
const plain = (...floors: string[]): FrontPattern => ({ floors });
/** Nothing of it is left and no picture shows it. */
const shed = (bays: FrontPattern): RowFront => ({ bays, basis: 'guess' });
/** It stands and was measured. */
const STANDS: RowFront = { basis: 'stands' };

const BILLS: Record<string, RowPlace['bills']> = {
  'national-mortgage-store': [{ wall: 'right', kind: 'mural', u: 8 }],
  'meek-1': [{ wall: 'left', kind: 'bill', u: 9 }],
  familton: [{ wall: 'left', kind: 'bill', u: 0 }, { wall: 'left', kind: 'bill', u: -4.2 }],
};

const GABLE: RowFront = { gable: true, stone: 'rubble', basis: 'stands' };
const LOOKS: Record<string, Look> = {
  'loan-mercantile-1': { use: 'grain store', roof: { kind: 'store', lantern: true, basis: 'guess' }, record: { storeys: 3, source: 'List 354' }, front: STANDS },
  'loan-mercantile-2': { use: 'grain store', roof: { kind: 'double store', lantern: true, basis: 'guess' }, record: { storeys: 3, source: 'List 354' }, front: STANDS },
  'farmers-coop': { use: 'wool store', roof: { kind: 'double store', basis: 'guess' }, front: STANDS },
  'meek-1': { use: 'grain store', roof: { kind: 'store', basis: 'guess' }, front: { basis: 'seen' }, sideName: true },
  'national-mortgage-store': { use: 'grain store', roof: { kind: 'store', lantern: true, basis: 'seen' }, record: { frontM: 22, depthM: 36.6, heightM: 12.8, source: 'List 2283' }, front: { basis: 'seen' } },
  'darling-1': { use: 'grain store', roof: { kind: 'store', lantern: true, basis: 'guess' }, front: STANDS },
  'darling-3': { use: 'case store', roof: { kind: 'open gable', basis: 'written' }, record: { storeys: 1, frontM: 10.05, depthM: 30.5, wallM: 3.7, source: 'List 4691: one half of the double store, which is 20.1 m wide' }, front: GABLE },
  'lane-emulsion': { use: 'case store', roof: { kind: 'open gable', basis: 'written' }, record: { storeys: 1, frontM: 10.05, depthM: 30.5, wallM: 3.7, source: 'List 4691: one half of the double store, which is 20.1 m wide' }, front: GABLE, chimneys: 1 },
  'harbour-board': { use: 'office', roof: { kind: 'hip', parapetRound: true, basis: 'guess' }, record: { storeys: 2, frontM: 8.4, depthM: 9.8, source: 'List 4381; plan size from the outline of today' }, front: STANDS, chimneys: 2 },
  'loan-mercantile-shed': { use: 'case store', roof: { kind: 'store', basis: 'guess' }, front: shed(plain('C s')) },
  // The gable behind it, with two arched cart doors, stands too.
  craig: { use: 'ironmonger', roof: { kind: 'store', lantern: true, basis: 'guess' }, front: STANDS, back: plain('c c') },
  townsend: { use: 'merchant', roof: { kind: 'hip', basis: 'guess' }, front: STANDS, chimneys: 1 },
  mortimer: { use: 'case store', roof: { kind: 'store', basis: 'guess' }, front: shed(plain('C s')) },
  offices: { use: 'office', roof: { kind: 'store', basis: 'guess' }, front: shed(plain('s D s')), chimneys: 1 },
  familton: { use: 'case store', roof: { kind: 'store', basis: 'guess' }, front: STANDS, back: plain('C s'), ironFrom: 12.7 },
  exchange: { use: 'office', roof: { kind: 'hip', basis: 'guess' }, front: STANDS, chimneys: 1 },
  dalgety: { use: 'office', roof: { kind: 'hip', basis: 'guess' }, front: STANDS, chimneys: 1 },
  'oamaru-mail': { use: 'newspaper', roof: { kind: 'store', lantern: true, basis: 'guess' }, record: { storeys: 2, frontM: 13.4, depthM: 30.5, wallM: 11, source: 'List 3365 and List 4380: in the former Smith store from 1906' }, front: STANDS, chimneys: 1 },
  'union-company': { use: 'office', roof: { kind: 'hip', basis: 'guess' }, front: STANDS, chimneys: 1 },
  'criterion-store': { use: 'grain store', roof: { kind: 'store', lantern: true, basis: 'guess' }, front: shed(plain('s C s')) },
};
/** The stores behind the offices of Tyne Street, with their own fronts to Harbour Street. */
const REAR: Record<string, Look> = {
  townsend: { use: 'merchant', roof: { kind: 'open gable', basis: 'seen' }, front: { bays: plain('s C s'), gable: true, basis: 'guess' } },
  exchange: { use: 'grain store', roof: { kind: 'open gable', pitch: 18.6, basis: 'seen' }, front: { gable: true, basis: 'stands' }, side: { ...SIDE_WALLS.exchange, wall: 'left' }, sideName: true },
  dalgety: { use: 'grain store', roof: { kind: 'open gable', pitch: 25.2, lantern: true, basis: 'seen' }, front: STANDS },
};

const spec = (b: RowBuilding, through: boolean, rear = false): BuildingSpec => {
  const { front, back, chimneys = 0, ironFrom, sideName, side = SIDE_WALLS[b.id], ...look } = (rear ? REAR : LOOKS)[b.id];
  const f = { ...footprint(b) };
  if (b.rearFrom !== undefined) f[rear ? 'minX' : 'maxX'] = streetX(b.rearFrom);
  return {
    x: (f.minX + f.maxX) / 2, z: (f.minZ + f.maxZ) / 2, w: f.maxZ - f.minZ, d: f.maxX - f.minX,
    floors: rear ? b.rearStoreys ?? 1 : b.storeys, facing: rear ? 'east' : 'west', variant: 'row-store', title: b.occupant, subtitle: b.trade,
    ...look, row: { id: rear ? `${b.id}-rear` : b.id, front, through, back, chimneys, bills: BILLS[b.id], side, ironFrom, sideName },
  };
};
/** The sea side looks west to Harbour Street, the others to Tyne Street; most of these have a back door or a front of their own on Harbour Street. */
export const harbourRows = (): BuildingSpec[] => [
  ...HARBOUR_SEA_ROW.map((b) => spec(b, false)),
  ...TYNE_EAST_ROW.map((b) => spec(b, b.id !== 'union-company' && b.rearFrom === undefined)),
  ...TYNE_EAST_ROW.filter((b) => b.rearFrom !== undefined).map((b) => spec(b, false, true)),
];
