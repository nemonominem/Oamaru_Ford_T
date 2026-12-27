// The measured buildings of Itchen Street (C-215): one row each, plain data, no three.js. Their fronts: fronts/elevator.ts;
// drawn by render/rowStores.ts like the rows of the other streets.
import type { BuildingSpec } from './townBuildings';

export const itchenRows = (): BuildingSpec[] => [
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
