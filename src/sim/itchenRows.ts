// The measured buildings of Itchen Street (C-216): one row each, plain data, no three.js. Their fronts: fronts/elevator.ts, starAndGarter.ts and bankOfNewZealand.ts;
// drawn by render/rowStores.ts like the rows of the other streets.
import type { BuildingSpec } from './townBuildings';

/** The bank's corner: its Thames Street wall on that street's line of fronts, its Itchen Street wall along the kerb of the terrace. */
const BANK = { x: -83.9, z: -77 } as const;

export const itchenRows = (): BuildingSpec[] => [
  {
    x: BANK.x + 13.35 / 2, z: BANK.z - 7, w: 14, d: 13.35, floors: 2, facing: 'west', variant: 'row-store', use: 'bank',
    roof: { kind: 'hip', parapetRound: true, basis: 'written' },
    record: { storeys: 2, frontM: 14, depthM: 15.2, source: 'List 2279; Oamaru Mail, 27 November 1877: 46 ft to Thames Street, 50 ft to Itchen Street, 44 ft high, architect T. Forrester' },
    title: 'Bank of New Zealand', subtitle: 'Thames Street',
    row: { id: 'bank-nz', front: { basis: 'stands' }, through: false, chimneys: 2 },
  },
  {
    // One storey, a wedge between the corner and the railway.
    x: BANK.x + 9.8 / 2, z: BANK.z - 14 - 2.6, w: 5.2, d: 9.8, floors: 1, facing: 'west', variant: 'row-store', use: 'bank',
    roof: { kind: 'lean', basis: 'guess' },
    title: 'Bank of New Zealand, strong room', subtitle: 'Thames Street',
    row: { id: 'bank-nz-wing', front: { basis: 'stands' }, through: false, chimneys: 0 },
  },
  {
    // The offices of 1881; in 1911 Newton & Borton, solicitors, the Union Steam Ship Company and Dodson had them.
    x: BANK.x + 13.35 + 26.35 / 2, z: BANK.z - 14.3 / 2, w: 26.35, d: 14.3, floors: 1, facing: 'south', variant: 'row-store', use: 'bank',
    roof: { kind: 'lean', basis: 'guess' },
    title: 'Newton & Borton', subtitle: 'Itchen Street',
    row: { id: 'bank-nz-row', front: { basis: 'stands' }, through: false, chimneys: 0 },
  },
  {
    // Between Thames Street and Tyne Street, as it stands today; its face on the line of the lots, z -58.
    x: -53, z: -51.1, w: 32.8, d: 13.8, floors: 2, facing: 'north', variant: 'row-store', use: 'hotel',
    roof: { kind: 'hip', parapetRound: true, basis: 'seen' },
    record: { storeys: 3, frontM: 34.5, depthM: 13.8, source: 'List 3219, and the insurers\' plan of 1911: the third floor lies under the roof, behind the parapet' },
    title: 'Star & Garter', subtitle: 'Itchen Street',
    row: { id: 'star-garter', front: { basis: 'stands' }, through: false, chimneys: 4 },
  },
  {
    // Its front looks west to the foot of the street, its long south side stands along it. True size: 60 m from the front to the sea end.
    x: 50, z: -89, w: 21.8, d: 60, floors: 4, facing: 'west', variant: 'row-store', use: 'grain store',
    roof: { kind: 'mansard', vents: 4, basis: 'seen' },
    record: { storeys: 5, frontM: 20, depthM: 60, source: 'List 4881: as in 1914, before the fire of January 1920; the attic under the roof is its fifth storey' },
    title: "Meek's Elevator", subtitle: 'Grain Store',
    row: { id: 'elevator', front: { basis: 'stands' }, through: false, chimneys: 0 },
  },
];
