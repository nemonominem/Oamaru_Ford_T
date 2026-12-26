// How the parts of a vehicle's body are dressed: a table says for each stuff its finish, its cell of the vehicle's one picture and its
// colour; a part is put on by naming its stuff. The colour goes into the corners, so a finish is one material whatever its colours are.
import * as THREE from 'three';
import type { Layer, PartBin } from '../modelTFittings';
import type { Vec3 } from './skins';

export type Finish = 'matte' | 'worn' | 'satin' | 'metal';
export const FINISH: Record<Finish, { roughness: number; metalness: number }> = {
  matte: { roughness: 0.9, metalness: 0 },
  worn: { roughness: 0.68, metalness: 0 },
  satin: { roughness: 0.42, metalness: 0.06 },
  metal: { roughness: 0.28, metalness: 0.85 },
};

export interface Dress<Coat extends string, Cell extends string> {
  finish: Coat;
  cell: Cell;
  color: number;
  /** Lays the cell's width along the part's v. */
  turn?: boolean;
}

export type Put<Stuff extends string> = (part: string, stuff: Stuff, g: THREE.BufferGeometry, at?: Vec3, rot?: Vec3) => void;

/** From the table of stuffs, the layer of each finish and the picture's `intoCell`: a function that dresses parts for a bin. */
export function dresser<Stuff extends string, Coat extends string, Cell extends string>(
  stuffs: Record<Stuff, Dress<Coat, Cell>>, layers: Record<Coat, Layer>, intoCell: (g: THREE.BufferGeometry, cell: Cell, turn?: boolean) => void,
): (bin: PartBin) => Put<Stuff> {
  return (bin) => (part, stuff, g, at, rot) => {
    const { finish, cell, color, turn } = stuffs[stuff];
    intoCell(g, cell, turn);
    const c = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    bin.add(part, layers[finish], g, at, rot);
  };
}
