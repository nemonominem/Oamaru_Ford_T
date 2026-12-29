// Thames Street's buildings that are measured on photographs (A-031, C-211): one row each, plain data, no three.js. Where a building stands along
// the street is given by its two ends, its front by thamesStreet.ts; how the front looks is in fronts/thamesStreet.ts, by the id.
// Order and sides are those of the street; sizes are the outlines that stand today (OpenStreetMap through Overture Maps, 2025).
import type { RowFront } from './harbourRows';
import { BANK_FORECOURT, THAMES_FRONT_BEHIND_KERB, onThamesFront, type ThamesSide } from './thamesStreet';
import type { BuildingSpec } from './townBuildings';

interface ThamesRow extends Pick<BuildingSpec, 'use' | 'roof' | 'record' | 'title' | 'subtitle' | 'floors'> {
  id: string;
  side: ThamesSide;
  /** North end of its front, and how long the front is, m. */
  from: number;
  front: number;
  /** From the foot of its steps or portico to its back wall. */
  depth: number;
  /** How far behind the line of the fronts it stands, m. */
  setBack?: number;
  basis: RowFront['basis'];
  chimneys?: number;
  stackAt?: NonNullable<BuildingSpec['row']>['stackAt'];
  chimney?: NonNullable<BuildingSpec['row']>['chimney'];
}

const ROWS: readonly ThamesRow[] = [
  {
    // The gap to the bank next door is read off the plate of the 1880s (tools/measure/national-bank.json, view burton). The depth is measured on the same plate, solved through its camera: the upper back corner stands 11.00 m behind the line of fronts (8.07 m behind the wall plane), so the side wall runs 8.07 m; the ground floor reaches 12.25 m (a rear projection at ground level, not modelled). Was a placeholder of 14 m ("ends where the Star and Garter begins"), which Gilles found too deep on 30 December 2026.
    // The plate shows sky behind the front parapet down to its top line, so the roof hides behind it: the pitch is chosen for that, not measured (REF-078, Gilles 30 December 2026). The chimney is measured on the same plate — stack, dentil band, cap cornice, gabled top; its depths and its 2.4 m behind the wall are guesses.
    id: 'national-bank', side: 'east', from: BANK_FORECOURT.zMin - 3.45 - 15, front: 15, depth: 11, floors: 2, use: 'bank', basis: 'stands',
    roof: { kind: 'hip', parapetRound: true, pitch: 12, basis: 'guess' }, title: 'National Bank', subtitle: 'Thames Street · 1871', chimneys: 1,
    chimney: { x: 0.234, behindM: 2.4, stack: [0.7, 0.7, 1.66], band: [0.8, 0.8, 0.22], cap: [0.95, 0.95, 0.19], gable: [0.55, 0.7, 0.22] },
  },
  {
    id: 'bank-nsw', side: BANK_FORECOURT.side, from: BANK_FORECOURT.zMin, front: BANK_FORECOURT.zMax - BANK_FORECOURT.zMin, setBack: BANK_FORECOURT.back, depth: 17, floors: 2, use: 'bank', basis: 'stands',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' }, title: 'Bank of New South Wales', subtitle: 'Thames Street · 1883',
  },
  {
    // It adjoins the National Bank; here it stands across the stable lane from it, where the street has room.
    // 8.1 m wide: the height of the street view camera (2.45 m) and the bank's measure on the Burton plate agree; the outline on the map holds more than the hotel.
    id: 'empire-hotel', side: 'east', from: 43, front: 8.1, depth: 20, floors: 2, use: 'hotel', basis: 'stands',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' }, title: 'Empire Hotel', subtitle: 'Thames Street · Private hotel', chimneys: 2,
  },
  {
    // Its outermost plane stands on the line of the fronts: the wall lies behind it on all sides (fronts/postOffice.ts).
    id: 'post-office', side: 'west', from: -43.4 + 0.83, front: 32.6 - 2 * 0.83, setBack: 0.83, depth: 13.3, floors: 2, use: 'post office', basis: 'stands',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' }, title: 'Chief Post Office', subtitle: 'Oamaru Postal & Telegraph · 1884',
  },
  {
    // Its steps begin at the line of the fronts, the wall stands 4.5 m behind them.
    id: 'opera-house', side: 'west', from: 8, front: 30.3, depth: 17, floors: 2, use: 'opera house', basis: 'stands',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' }, title: 'Oamaru Town Hall & Opera House', subtitle: 'Thames Street · 1907',
  },
  {
    // Its low wall and railing stand on the line of the fronts. It is 25 m deep; here the footpath of Severn Street ends it sooner.
    id: 'courthouse', side: 'west', from: 43, front: 26.2, depth: 17, floors: 1, use: 'court', basis: 'stands',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' }, title: 'Oamaru Courthouse', subtitle: 'Thames Street · 1883',
  },
  {
    // The feet of its columns stand on the line of the fronts.
    id: 'athenaeum', side: 'west', from: 74, front: 20.2, setBack: 0.68, depth: 16.3, floors: 2, use: 'library', basis: 'stands',
    roof: { kind: 'hip', parapetRound: true, basis: 'guess' }, title: 'Oamaru Athenaeum', subtitle: 'Mechanics Institute & Library · Thames Street · 1882',
  },
];

export const thamesRows = (): BuildingSpec[] => ROWS.map(({ id, side, from, front, depth, basis, setBack = 0, chimneys = 0, stackAt, chimney, ...look }) => ({
  x: onThamesFront(side, depth, THAMES_FRONT_BEHIND_KERB + setBack), z: from + front / 2, w: front, d: depth, facing: side === 'east' ? 'west' : 'east', variant: 'row-store', ...look,
  row: { id, front: { basis }, through: false, chimneys, stackAt, chimney },
}));
