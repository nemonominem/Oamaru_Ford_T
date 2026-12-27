import type * as THREE from 'three';

/**
 * The layer of what waits for a model still on its way (assetModels.ts): no camera looks at it, and nothing on it throws a
 * shadow. The draw budget hides through the same layer mask, so it asks here first and leaves what waits alone.
 */
const OUT_OF_SIGHT = 31;

export const putOutOfSight = (o: THREE.Object3D): void => o.layers.set(OUT_OF_SIGHT);
export const bringIntoSight = (o: THREE.Object3D): void => o.layers.set(0);
export const isOutOfSight = (o: THREE.Object3D): boolean => o.layers.mask >>> 0 === (1 << OUT_OF_SIGHT) >>> 0;
/** The layer mask of what is in sight. */
export const IN_SIGHT_MASK = 1;
