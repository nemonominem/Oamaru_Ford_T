// How the stores of Harbour Street and Tyne Street look (C-196): one row each, plain data, no three.js. Where they stand, how large they
// are and whose they were comes from harbourStreet.ts; render/rowStores.ts draws them. A front is a choice of parts, never code for one store.
// Sources: H-128 (the fronts about 1882), H-126 (sizes and roofs), H-127 (use in 1911), H-135 (the fronts that stand today).
import type { BuildingSpec } from './townBuildings';
import type { FrontPattern } from './frontPattern';
import { HARBOUR_SEA_ROW, SIDE_WALLS, TYNE_EAST_ROW, footprint, streetX, type RowBuilding, type SideWall } from './harbourStreet';

export interface RowFront {
  /** Doors, windows and piers, from the left as one stands before it. */
  bays: FrontPattern;
  /** Channelled courses across the ground floor, round-headed openings cut through them; the piers begin on the floor above. */
  bands?: true;
  /** What stands on the cornice: 'low' is a plain course a hand high. An open gable has neither cornice nor parapet. */
  top: 'balustrade' | 'parapet' | 'low' | 'gable';
  /** In the middle of the parapet. */
  crown?: 'round' | 'triangle' | 'raised' | 'attic';
  /** Carved scrolls from the crown down to the balustrade. */
  scrolls?: true;
  urns?: true;
  /** How far the cornice stands out: the merchants' fronts are heavy, the sheds plain. */
  cornice: 'heavy' | 'plain';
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
  /** Lettering of the front where it is not the occupant's. */
  letters?: readonly [title: string, subtitle: string];
  /** The name once more, painted large on the side wall along the wharf road. */
  sideName?: true;
  /** Fireplaces: offices and works, never a grain store. */
  chimneys: number;
}

type Look = Pick<BuildingSpec, 'use' | 'roof' | 'record'> & {
  front: RowFront;
  /** Letters cut or painted on the front that name somebody else than the occupant of 1911: they stay up when a tenant changes. */
  letters?: readonly [title: string, subtitle: string];
  back?: FrontPattern;
  chimneys?: number;
  ironFrom?: number;
  sideName?: true;
  side?: SideWall;
};
const flat = (...floors: string[]): FrontPattern => ({ floors, piers: 'flat' });
const quoined = (...floors: string[]): FrontPattern => ({ floors, piers: 'quoined' });
const plain = (...floors: string[]): FrontPattern => ({ floors, piers: 'none' });
/** Nothing of it is left and no picture shows it. */
const shed = (bays: FrontPattern): RowFront => ({ bays, top: 'parapet', cornice: 'plain', basis: 'guess' });

const BILLS: Record<string, RowPlace['bills']> = {
  'national-mortgage-store': [{ wall: 'right', kind: 'mural', u: 8 }],
  'meek-1': [{ wall: 'left', kind: 'bill', u: 9 }],
  familton: [{ wall: 'left', kind: 'bill', u: 0 }, { wall: 'left', kind: 'bill', u: -4.2 }],
};

const LOAN: Omit<RowFront, 'bays'> = { bands: true, top: 'low', cornice: 'heavy', basis: 'stands' };
const GABLE: RowFront = { bays: plain('s c s'), top: 'gable', cornice: 'plain', stone: 'rubble', basis: 'stands' };
const LOOKS: Record<string, Look> = {
  'loan-mercantile-1': { use: 'grain store', roof: { kind: 'store', lantern: true, basis: 'guess' }, record: { storeys: 3, source: 'List 354' }, front: { ...LOAN, bays: flat('w c w', 'w l w') } },
  'loan-mercantile-2': { use: 'grain store', roof: { kind: 'double store', lantern: true, basis: 'guess' }, record: { storeys: 3, source: 'List 354' }, front: { ...LOAN, bays: flat('w c w|w c w', 'w l w|w l w') }, letters: ['Wool and Grain Warehouses', 'N.Z. Loan & Mercantile Agency Co.'] },
  'farmers-coop': { use: 'wool store', roof: { kind: 'double store', basis: 'guess' }, front: { bays: quoined('s s s|C|s D s'), top: 'parapet', crown: 'round', cornice: 'heavy', basis: 'stands' }, letters: ['Grain & Seed Merchants', 'Store'] },
  'meek-1': { use: 'grain store', roof: { kind: 'store', basis: 'guess' }, front: { bays: plain('w d w c w d w'), bands: true, top: 'balustrade', crown: 'round', scrolls: true, urns: true, cornice: 'heavy', basis: 'seen' }, sideName: true },
  'national-mortgage-store': { use: 'grain store', roof: { kind: 'store', lantern: true, basis: 'seen' }, record: { frontM: 22, depthM: 36.6, heightM: 12.8, source: 'List 2283' }, front: { bays: flat('d|w c w|w', 'w|w w w w|w'), bands: true, top: 'parapet', urns: true, cornice: 'heavy', basis: 'seen' } },
  'darling-1': { use: 'grain store', roof: { kind: 'store', lantern: true, basis: 'guess' }, front: { bays: quoined('w d w|c|w w w'), top: 'balustrade', crown: 'attic', scrolls: true, cornice: 'heavy', basis: 'stands' }, letters: ['J. & T. Meek', 'Millers & Grain Merchants'] },
  'darling-3': { use: 'case store', roof: { kind: 'open gable', basis: 'written' }, record: { storeys: 1, frontM: 20.1, depthM: 30.5, wallM: 3.7, source: 'List 4691: one half of the double store' }, front: GABLE },
  'lane-emulsion': { use: 'case store', roof: { kind: 'open gable', basis: 'written' }, record: { storeys: 1, frontM: 20.1, depthM: 30.5, wallM: 3.7, source: 'List 4691: one half of the double store' }, front: GABLE, chimneys: 1 },
  'harbour-board': { use: 'office', roof: { kind: 'hip', parapetRound: true, basis: 'guess' }, record: { storeys: 2, frontM: 8.4, depthM: 9.8, source: 'List 4381; plan size from the outline of today' }, front: { bays: plain('d w w', 'w w w'), top: 'balustrade', crown: 'round', urns: true, cornice: 'heavy', basis: 'stands' }, chimneys: 2 },
  'loan-mercantile-shed': { use: 'case store', roof: { kind: 'store', basis: 'guess' }, front: shed(plain('C s')) },
  // The gable behind it, with two arched cart doors, stands too.
  craig: { use: 'ironmonger', roof: { kind: 'store', lantern: true, basis: 'guess' }, front: { bays: quoined('p|c|p'), top: 'parapet', crown: 'raised', cornice: 'plain', basis: 'stands' }, back: plain('c c') },
  townsend: { use: 'merchant', roof: { kind: 'hip', basis: 'guess' }, front: { bays: plain('s D s s', 's s s s'), top: 'parapet', crown: 'raised', cornice: 'plain', basis: 'stands' }, chimneys: 1 },
  mortimer: { use: 'case store', roof: { kind: 'store', basis: 'guess' }, front: shed(plain('C s')) },
  offices: { use: 'office', roof: { kind: 'store', basis: 'guess' }, front: shed(plain('s D s')), chimneys: 1 },
  familton: { use: 'case store', roof: { kind: 'store', basis: 'guess' }, front: { bays: quoined('w w d|C'), top: 'parapet', cornice: 'plain', basis: 'stands' }, back: plain('C s'), ironFrom: 12.7 },
  exchange: { use: 'office', roof: { kind: 'hip', basis: 'guess' }, front: { bays: flat('s D|s s', 's s|s s'), top: 'balustrade', crown: 'raised', cornice: 'heavy', basis: 'stands' }, letters: ['Exchange Chambers', ''], chimneys: 1 },
  dalgety: { use: 'office', roof: { kind: 'hip', basis: 'guess' }, front: { bays: flat('s s|D s'), top: 'parapet', crown: 'triangle', cornice: 'heavy', basis: 'stands' }, chimneys: 1 },
  'oamaru-mail': { use: 'newspaper', roof: { kind: 'store', lantern: true, basis: 'guess' }, record: { storeys: 2, frontM: 13.4, depthM: 30.5, wallM: 11, source: 'List 3365 and List 4380: in the former Smith store from 1906' }, front: { bays: quoined('p|c|p', 'p|p|p'), top: 'balustrade', crown: 'raised', urns: true, cornice: 'heavy', basis: 'stands' }, back: plain('s c s', 's l s'), chimneys: 1 },
  'union-company': { use: 'office', roof: { kind: 'hip', basis: 'guess' }, front: { bays: plain('w d w', 's s s'), top: 'balustrade', cornice: 'heavy', basis: 'stands' }, chimneys: 1 },
  'criterion-store': { use: 'grain store', roof: { kind: 'store', lantern: true, basis: 'guess' }, front: shed(plain('s C s')) },
};
/** The stores behind the offices of Tyne Street, with their own fronts to Harbour Street. */
const REAR: Record<string, Look> = {
  townsend: { use: 'merchant', roof: { kind: 'open gable', basis: 'seen' }, front: { bays: plain('s C s'), top: 'gable', cornice: 'plain', basis: 'guess' } },
  exchange: { use: 'grain store', roof: { kind: 'store', basis: 'guess' }, front: shed(plain('s C s')), side: { ...SIDE_WALLS.exchange, wall: 'left' }, sideName: true },
  dalgety: { use: 'grain store', roof: { kind: 'store', lantern: true, basis: 'guess' }, front: { bays: plain('w w c w w'), top: 'low', cornice: 'heavy', basis: 'stands' } },
};

const spec = (b: RowBuilding, through: boolean, rear = false): BuildingSpec => {
  const { front, back, chimneys = 0, ironFrom, sideName, side = SIDE_WALLS[b.id], letters, ...look } = (rear ? REAR : LOOKS)[b.id];
  const f = { ...footprint(b) };
  if (b.rearFrom !== undefined) f[rear ? 'minX' : 'maxX'] = streetX(b.rearFrom);
  return {
    x: (f.minX + f.maxX) / 2, z: (f.minZ + f.maxZ) / 2, w: f.maxZ - f.minZ, d: f.maxX - f.minX,
    floors: rear ? b.rearStoreys ?? 1 : b.storeys, facing: rear ? 'east' : 'west', variant: 'row-store', title: b.occupant, subtitle: b.trade,
    ...look, row: { id: rear ? `${b.id}-rear` : b.id, front, letters, through, back, chimneys, bills: BILLS[b.id], side, ironFrom, sideName },
  };
};
/** The sea side looks west to Harbour Street, the others to Tyne Street; most of these have a back door or a front of their own on Harbour Street. */
export const harbourRows = (): BuildingSpec[] => [
  ...HARBOUR_SEA_ROW.map((b) => spec(b, false)),
  ...TYNE_EAST_ROW.map((b) => spec(b, b.id !== 'union-company' && b.rearFrom === undefined)),
  ...TYNE_EAST_ROW.filter((b) => b.rearFrom !== undefined).map((b) => spec(b, false, true)),
];
