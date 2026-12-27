// Thames Street's buildings that are measured on photographs (A-031, C-211): one row each, plain data, no three.js. Where a building stands along
// the street is given by its two ends, its front by thamesStreet.ts; how the front looks is in fronts/thamesStreet.ts, by the id.
// Order and sides are those of the street; sizes are the outlines that stand today (OpenStreetMap through Overture Maps, 2025).
import type { RowFront } from './harbourRows';
import { onThamesFront, type ThamesSide } from './thamesStreet';
import type { BuildingSpec } from './townBuildings';

interface ThamesRow extends Pick<BuildingSpec, 'use' | 'roof' | 'record' | 'title' | 'subtitle' | 'floors'> {
  id: string;
  side: ThamesSide;
  /** North end of its front, and how long the front is, m. */
  from: number;
  front: number;
  /** From the foot of its steps or portico to its back wall. */
  depth: number;
  basis: RowFront['basis'];
  chimneys?: number;
}

const ROWS: readonly ThamesRow[] = [
  {
    id: 'bank-nsw', side: 'east', from: -37, front: 17.36, depth: 17, floors: 2, use: 'bank', basis: 'stands',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' }, title: 'Bank of New South Wales', subtitle: 'Thames Street · 1883',
  },
];

export const thamesRows = (): BuildingSpec[] => ROWS.map(({ id, side, from, front, depth, basis, chimneys = 0, ...look }) => ({
  x: onThamesFront(side, depth), z: from + front / 2, w: front, d: depth, facing: side === 'east' ? 'west' : 'east', variant: 'row-store', ...look,
  row: { id, front: { basis }, through: false, chimneys },
}));
