// Written by tools/assets/foliage/build_atlas.py. Do not edit: change the picture there and run it again.

/** Where each picture lies in src/assets/foliage/foliage-atlas.webp, in pixels from the top left; `seen` is the part the tree covers, `foot` how far from the left edge it stands. */
export const FOLIAGE_ATLAS = { width: 2048, height: 1024 } as const;

export interface FoliageCell { x: number; y: number; w: number; h: number; seen: readonly [left: number, top: number, right: number, bottom: number]; foot: number }

export const FOLIAGE_CELLS = {
  'plane-leaf': { x: 0, y: 0, w: 320, h: 640, seen: [60, 23, 264, 635], foot: 160 },
  'plane-autumn': { x: 320, y: 0, w: 320, h: 640, seen: [65, 25, 252, 635], foot: 160 },
  'plane-bare': { x: 640, y: 0, w: 320, h: 640, seen: [65, 25, 252, 635], foot: 160 },
  'cabbage-tree': { x: 960, y: 0, w: 320, h: 640, seen: [7, 44, 314, 634], foot: 168 },
  'pine': { x: 1280, y: 0, w: 448, h: 640, seen: [38, 17, 381, 635], foot: 224 },
  'cypress': { x: 1728, y: 0, w: 320, h: 640, seen: [28, 16, 292, 635], foot: 160 },
  'macrocarpa': { x: 0, y: 640, w: 768, h: 384, seen: [131, 6, 637, 378], foot: 342 },
  'broadleaf-leaf': { x: 768, y: 640, w: 320, h: 384, seen: [11, 15, 302, 379], foot: 158 },
  'broadleaf-autumn': { x: 1088, y: 640, w: 320, h: 384, seen: [15, 28, 302, 379], foot: 158 },
  'broadleaf-bare': { x: 1408, y: 640, w: 320, h: 384, seen: [19, 45, 302, 379], foot: 158 },
  'native-shrubs': { x: 1728, y: 640, w: 320, h: 224, seen: [16, 37, 315, 219], foot: 160 },
  'flax': { x: 1728, y: 864, w: 192, h: 160, seen: [0, 18, 192, 157], foot: 102 },
  'shade': { x: 1920, y: 864, w: 128, h: 128, seen: [15, 15, 113, 113], foot: 64 },
} as const satisfies Record<string, FoliageCell>;

export type FoliagePicture = keyof typeof FOLIAGE_CELLS;
