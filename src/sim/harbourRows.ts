// How the stores of Harbour Street and Tyne Street look (C-196): one row each, plain data, no three.js. Where they stand, how large they
// are and whose they were comes from harbourStreet.ts; render/rowStores.ts draws them. A front is a choice of parts, never code for one store.
// Sources: H-128 (the fronts about 1882), H-126 (sizes and roofs), H-127 (use in 1911).
import type { BuildingSpec } from './townBuildings';
import { HARBOUR_SEA_ROW, SIDE_WALLS, TYNE_EAST_ROW, footprint, type RowBuilding, type SideWall } from './harbourStreet';

export interface RowFront {
  /** Flat pilasters between the bays, floor to cornice. */
  pilasters?: true;
  /** Channelled courses across the ground floor, round-headed openings; pilasters, if any, stand on the floor above. */
  bands?: true;
  /** What stands on the cornice. An open gable has neither cornice nor parapet. */
  top: 'balustrade' | 'parapet' | 'gable';
  /** In the middle of the parapet. */
  crown?: 'round' | 'triangle' | 'raised';
  urns?: true;
  /** How far the cornice stands out: the merchants' fronts are heavy, the sheds plain. */
  cornice: 'heavy' | 'plain';
  /** 'seen' in the photograph of about 1882, 'written' in a record, or 'guess' after the neighbours. */
  basis: 'seen' | 'written' | 'guess';
}

/** What marks a building as one of a joined row. */
export interface RowPlace {
  id: string;
  front: RowFront;
  /** Runs through to a second street behind, with a cart door there too. */
  through: boolean;
  /** A bare side wall towards the wharf road carries a painted advertisement or pasted bills: left is north, right is south. */
  bills?: { wall: 'left' | 'right'; kind: 'mural' | 'bill'; u: number }[];
  /** A side wall whose openings are on the plan. */
  side?: SideWall;
  /** From this depth on, m from the street front, the walls are iron sheets on a frame, not stone: the plan draws them with a thin line. */
  ironFrom?: number;
  /** The name once more, painted large on the side wall along the wharf road. */
  sideName?: true;
  /** Fireplaces: offices and works, never a grain store. */
  chimneys: number;
}

type Look = Pick<BuildingSpec, 'use' | 'roof' | 'record'> & { front: RowFront; chimneys?: number; ironFrom?: number; sideName?: true };
const SHED: RowFront = { top: 'parapet', cornice: 'plain', basis: 'guess' };

const BILLS: Record<string, RowPlace['bills']> = {
  'national-mortgage-store': [{ wall: 'right', kind: 'mural', u: 8 }],
  'meek-1': [{ wall: 'left', kind: 'bill', u: 9 }],
  familton: [{ wall: 'left', kind: 'bill', u: 0 }, { wall: 'left', kind: 'bill', u: -4.2 }],
};

const LOOKS: Record<string, Look> = {
  'loan-mercantile-1': { use: 'grain store', roof: { kind: 'store', lantern: true, basis: 'guess' }, record: { storeys: 3, source: 'List 354' }, front: { pilasters: true, top: 'balustrade', crown: 'triangle', urns: true, cornice: 'heavy', basis: 'guess' } },
  'loan-mercantile-2': { use: 'grain store', roof: { kind: 'double store', lantern: true, basis: 'guess' }, record: { storeys: 3, source: 'List 354' }, front: { pilasters: true, top: 'parapet', cornice: 'heavy', basis: 'guess' } },
  'farmers-coop': { use: 'wool store', roof: { kind: 'double store', basis: 'guess' }, front: { pilasters: true, top: 'parapet', cornice: 'plain', basis: 'guess' } },
  'meek-1': { use: 'grain store', roof: { kind: 'store', basis: 'guess' }, front: { bands: true, top: 'balustrade', crown: 'round', urns: true, cornice: 'heavy', basis: 'seen' }, sideName: true },
  'national-mortgage-store': { use: 'grain store', roof: { kind: 'store', lantern: true, basis: 'seen' }, record: { frontM: 22, depthM: 36.6, heightM: 12.8, source: 'List 2283' }, front: { pilasters: true, bands: true, top: 'parapet', crown: 'raised', urns: true, cornice: 'heavy', basis: 'seen' } },
  'darling-1': { use: 'grain store', roof: { kind: 'store', lantern: true, basis: 'guess' }, front: { bands: true, top: 'parapet', crown: 'raised', cornice: 'heavy', basis: 'seen' } },
  'darling-3': { use: 'case store', roof: { kind: 'open gable', basis: 'written' }, record: { storeys: 1, frontM: 20.1, depthM: 30.5, wallM: 3.7, source: 'List 4691: one half of the double store' }, front: { top: 'gable', cornice: 'plain', basis: 'seen' } },
  'lane-emulsion': { use: 'case store', roof: { kind: 'open gable', basis: 'written' }, record: { storeys: 1, frontM: 20.1, depthM: 30.5, wallM: 3.7, source: 'List 4691: one half of the double store' }, front: { top: 'gable', cornice: 'plain', basis: 'seen' }, chimneys: 1 },
  'harbour-board': { use: 'office', roof: { kind: 'hip', parapetRound: true, basis: 'guess' }, record: { storeys: 2, frontM: 8.4, depthM: 9.8, source: 'List 4381; plan size from the outline of today' }, front: { pilasters: true, top: 'parapet', crown: 'round', urns: true, cornice: 'heavy', basis: 'seen' }, chimneys: 2 },
  'loan-mercantile-shed': { use: 'case store', roof: { kind: 'store', basis: 'guess' }, front: SHED },
  craig: { use: 'ironmonger', roof: { kind: 'store', lantern: true, basis: 'guess' }, front: SHED },
  townsend: { use: 'merchant', roof: { kind: 'store', basis: 'guess' }, front: { ...SHED, crown: 'raised' } },
  mortimer: { use: 'case store', roof: { kind: 'store', basis: 'guess' }, front: SHED },
  offices: { use: 'office', roof: { kind: 'store', basis: 'guess' }, front: { ...SHED, pilasters: true }, chimneys: 1 },
  familton: { use: 'case store', roof: { kind: 'store', basis: 'guess' }, front: { ...SHED, crown: 'triangle' }, ironFrom: 12.7 },
  exchange: { use: 'grain store', roof: { kind: 'store', basis: 'guess' }, front: { pilasters: true, top: 'parapet', crown: 'triangle', cornice: 'heavy', basis: 'guess' }, sideName: true },
  dalgety: { use: 'grain store', roof: { kind: 'store', lantern: true, basis: 'guess' }, front: { ...SHED, crown: 'raised' } },
  'oamaru-mail': { use: 'newspaper', roof: { kind: 'store', lantern: true, basis: 'guess' }, record: { storeys: 2, frontM: 13.4, depthM: 30.5, wallM: 11, source: 'List 3365 and List 4380: in the former Smith store from 1906' }, front: { pilasters: true, top: 'balustrade', crown: 'triangle', urns: true, cornice: 'heavy', basis: 'guess' }, chimneys: 1 },
  'union-company': { use: 'office', roof: { kind: 'hip', basis: 'guess' }, front: SHED, chimneys: 1 },
  'criterion-store': { use: 'grain store', roof: { kind: 'store', lantern: true, basis: 'guess' }, front: SHED },
};

const spec = (b: RowBuilding, through: boolean): BuildingSpec => {
  const { front, chimneys = 0, ironFrom, sideName, ...look } = LOOKS[b.id];
  const f = footprint(b);
  return {
    x: (f.minX + f.maxX) / 2, z: (f.minZ + f.maxZ) / 2, w: f.maxZ - f.minZ, d: f.maxX - f.minX,
    floors: b.storeys, facing: 'west', variant: 'row-store', title: b.occupant, subtitle: b.trade,
    ...look, row: { id: b.id, front, through, chimneys, bills: BILLS[b.id], side: SIDE_WALLS[b.id], ironFrom, sideName },
  };
};
/** Every front looks west: the sea side to Harbour Street, the others to Tyne Street, most of these with a back door to Harbour Street. */
export const harbourRows = (): BuildingSpec[] => [
  ...HARBOUR_SEA_ROW.map((b) => spec(b, false)),
  ...TYNE_EAST_ROW.map((b) => spec(b, b.id !== 'union-company')),
];
