import * as THREE from 'three';
import { LAID_PICTURES, drawLaid, drawStones, type LaidPicture, type StonePicture } from './stonePicture';

/** Loose stone, or rough stone laid in mortar: colour on the corners, a picture of stonePicture.ts over them. One material a picture, all of one shader program. */
export interface StoneMaterial {
  material: THREE.MeshStandardMaterial;
  /** The mean light of the picture. Divide a paint by it, and it comes out as written. */
  mean: number;
}

export function createStoneMaterial(which: StonePicture | LaidPicture, anisotropy: number, track: <T extends { dispose: () => void }>(item: T) => T): StoneMaterial {
  const { data, size, mean } = which in LAID_PICTURES ? drawLaid(which as LaidPicture) : drawStones(which as StonePicture);
  const picture = track(new THREE.DataTexture(data, size, size));
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.anisotropy = anisotropy;
  picture.needsUpdate = true;
  const material = track(new THREE.MeshStandardMaterial({ map: picture, vertexColors: true, roughness: 0.95 }));
  material.name = `stone-${which}`;
  return { material, mean };
}
