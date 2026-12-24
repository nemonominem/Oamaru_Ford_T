/**
 * C-159: the goods that stand on the footpaths and lie in the streets, as one table. Sources and the reasoning behind
 * each row are in HISTORY.md H-086 (research file: qa branch, extra/2026-12-24/research/11-what-stood-in-the-street-1914.md).
 *
 *   GOODS         what a thing is: its shape, size and weight, and which of those a source supports.
 *   GOODS_GROUPS  where the things of one group stand in relation to each other.
 *
 * Who reads it: render/streetGoodsMesh.ts draws every item, contacts/looseProps.ts gives the groups in the road their
 * solid shapes and weights, so what is hit is what is seen. Where a group stands in town is terrain.ts
 * (ROAD_OBSTRUCTIONS, by group name) for the road and oamaruWorld.ts (SHOP_GOODS, by kind of building) for footpaths.
 *
 * Rules (tests/streetGoods.test.mjs): 1914 goods travel in wooden cases, tins, sacks and bales, never in cardboard
 * boxes; no two things of one group stand alike; everything rests on the ground or on the thing under it. Marks on
 * cases and bales are blocks of stencil black, never words: no trade name is sourced for Oamaru.
 *
 * No DOM, no three.js.
 */

export type GoodsForm = 'case' | 'sack' | 'bale' | 'tin' | 'hand-truck';

export interface GoodsKind {
  form: GoodsForm;
  /** Metres as the thing normally lies or stands: along, up, across. */
  size: readonly [number, number, number];
  massKg: number;
  /** Key of GOODS_PAINT. */
  paint: GoodsPaintKey;
  /** What a source supports (HISTORY.md H-086). */
  sourced: string;
  /** What is a working figure with no source. */
  assumed: string;
}

/** Colours as sRGB hex. One material draws every item (vertex colours), so a new colour is a row here, not a material. */
export const GOODS_PAINT = {
  /** New softwood case boards. */
  deal: 0xc4a877,
  /** The same boards after a season in the weather. */
  dealGrey: 0xa3977f,
  /** A general packing case: darker, rougher pine. */
  pine: 0xa58256,
  /** Dark seen between boards. */
  gap: 0x2b2219,
  jute: 0xb39a6c,
  /** A wool pack: jute, paler and cleaner than a grain sack. */
  woolPack: 0xbcaa82,
  /** Flour bag. */
  calico: 0xd6cfbb,
  tin: 0xaab0b2,
  iron: 0x2e2c2a,
  /** Oiled timber of a hand truck. */
  truckTimber: 0x74563a,
  /** Stencil black. */
  mark: 0x1e1b18,
} as const;
export type GoodsPaintKey = keyof typeof GOODS_PAINT;

export const GOODS = {
  'benzine-case': {
    form: 'case', size: [0.5, 0.36, 0.25], massKg: 33, paint: 'deal',
    sourced: 'Motor spirit was sold by the case of two four-gallon tins (Stratford 1914, Ashburton 1914); a case end measures 358 x 240 x 22 mm (NZ Maritime Museum 38371, undated); cases were lettered on ends and sides (MOTAT 137180, later).',
    assumed: 'Length 0.5 m (two tins behind a 240 mm end); 33 kg full; the marks stand for lettering whose 1914 wording is not known.',
  },
  'kerosene-case': {
    form: 'case', size: [0.5, 0.36, 0.25], massKg: 36, paint: 'dealGrey',
    sourced: 'Kerosene at exactly two tins to the case by price (Ashburton Guardian, Nov-Dec 1914); same case as benzine.',
    assumed: '36 kg full; greyed boards.',
  },
  'packing-case': {
    form: 'case', size: [0.9, 0.6, 0.6], massKg: 60, paint: 'pine',
    sourced: 'Packing cases and crates left on streets and footpaths are what town bylaws name (Otautau 1916, Rodney 1917).',
    assumed: 'Size, weight and the consignee mark.',
  },
  'packing-case-small': {
    form: 'case', size: [0.6, 0.4, 0.42], massKg: 25, paint: 'deal',
    sourced: 'As packing-case.',
    assumed: 'Size, weight and the consignee mark.',
  },
  /** The case on a Race barricade wing (oamaruTraffic.ts): no body of its own, the barricade is the solid thing. */
  'packing-case-large': {
    form: 'case', size: [1.05, 0.88, 1.05], massKg: 120, paint: 'pine',
    sourced: 'As packing-case.',
    assumed: 'Size and weight (a draper\'s or furniture case).',
  },
  'grain-sack': {
    form: 'sack', size: [1.0, 0.28, 0.55], massKg: 91, paint: 'jute',
    sourced: 'Jute sack of grain held to about 200 lb (91 kg) by railway regulation from 1910 (Otago Daily Times, 18 Feb 1910).',
    assumed: 'Size as it lies; the sewn mouth with two ears.',
  },
  'flour-bag': {
    form: 'sack', size: [0.7, 0.2, 0.42], massKg: 45, paint: 'calico',
    sourced: 'Flour priced in sacks, 100s and 50s (Evening Post, 21 Nov 1914).',
    assumed: 'That a "100" is a 100 lb bag; cotton; size.',
  },
  'wool-bale': {
    form: 'bale', size: [1.2, 0.7, 0.7], massKg: 180, paint: 'woolPack',
    sourced: 'Greasy wool bales kept to 4 cwt (203 kg) and branded in letters at least three inches high (wool brokers\' notice, Poverty Bay Herald, 1 Nov 1912); packs were jute.',
    assumed: 'Size 1.2 x 0.7 x 0.7 m (the modern pack is 0.98 m long); 180 kg; no steel bands.',
  },
  'benzine-tin': {
    form: 'tin', size: [0.235, 0.35, 0.235], massKg: 14, paint: 'tin',
    sourced: 'Four-gallon screw-top tin, sold singly as well as by the case (Ashburton 1914, Upper Hutt 1914; museum case ends).',
    assumed: 'Outside size; 14 kg full.',
  },
  'hand-truck': {
    form: 'hand-truck', size: [0.46, 1.18, 0.36], massKg: 16, paint: 'truckTimber',
    sourced: 'Hand trucks left on streets and footpaths are named in bylaws and prosecutions (Otautau 1916, Wellington 1919).',
    assumed: 'Build, size and weight.',
  },
} as const satisfies Record<string, GoodsKind>;
export type GoodsKindId = keyof typeof GOODS;

export interface GoodsItem {
  kind: GoodsKindId;
  /** Middle of the thing on the ground plan of its group, metres: [x, z]. */
  at: readonly [number, number];
  /** Height of its underside: 0 on the ground, or the top of what it rests on. */
  y?: number;
  yaw: number;
  /** 'end': stood on its end (length up). 'side': rolled onto its side (width up). */
  turn?: 'end' | 'side';
  /** Radians it leans back towards the wall (footpath groups only: a leaning thing has no body). */
  lean?: number;
}

export interface GoodsGroup {
  /** 'road': loose, with bodies, placed by ROAD_OBSTRUCTIONS. 'footpath': against a shop front, the wall along x at z 0. */
  where: 'road' | 'footpath';
  what: string;
  items: readonly GoodsItem[];
}

export const GOODS_GROUPS = {
  // --- In the road ---
  'grain-sacks': {
    where: 'road', what: 'Three sacks of grain off the tail of a dray, one fallen across the other two.',
    items: [
      { kind: 'grain-sack', at: [-0.08, -0.3], yaw: 0.1 },
      { kind: 'grain-sack', at: [0.1, 0.31], yaw: -0.16 },
      { kind: 'grain-sack', at: [0.04, 0.02], y: 0.28, yaw: 1.32 },
    ],
  },
  'sack-truck': {
    where: 'road', what: 'A hand truck left standing at a store door with the sacks and flour it was moving.',
    items: [
      { kind: 'hand-truck', at: [-0.5, -0.22], yaw: 1.2 },
      { kind: 'grain-sack', at: [0.22, 0.1], yaw: 0.42 },
      { kind: 'flour-bag', at: [0.3, 0.14], y: 0.28, yaw: -0.5 },
      { kind: 'flour-bag', at: [-0.4, 0.46], yaw: 2.05 },
    ],
  },
  'packing-cases': {
    where: 'road', what: 'Cases put down at the kerb to be unpacked: a packing case, a smaller one on it, a case of kerosene and a loose tin.',
    items: [
      { kind: 'packing-case', at: [-0.2, -0.12], yaw: 0.08 },
      { kind: 'packing-case-small', at: [-0.26, -0.1], y: 0.6, yaw: 0.46 },
      { kind: 'kerosene-case', at: [0.5, 0.36], yaw: -0.62 },
      { kind: 'benzine-tin', at: [0.06, 0.6], yaw: 0.3 },
    ],
  },
  'wool-bales': {
    where: 'road', what: 'Two bales of wool off a wagon bound for the wharf: one on its side, one stood on its head.',
    items: [
      { kind: 'wool-bale', at: [-0.22, -0.3], yaw: 0.12 },
      { kind: 'wool-bale', at: [0.3, 0.46], yaw: -0.3, turn: 'end' },
    ],
  },
  'wool-bale': {
    where: 'road', what: 'One bale that rolled off a wagon on the hill.',
    items: [{ kind: 'wool-bale', at: [0, 0], yaw: 0.2, turn: 'side' }],
  },

  // --- On the footpath, against the shop front (wall along x at z 0, street towards +z) ---
  'shop-cases': {
    where: 'footpath', what: 'A draper\'s or ironmonger\'s cases being unpacked.',
    items: [
      { kind: 'packing-case', at: [0, 0.44], yaw: 0.05 },
      { kind: 'packing-case-small', at: [0.08, 0.42], y: 0.6, yaw: -0.38 },
      { kind: 'packing-case-small', at: [0.86, 0.36], yaw: 1.5, turn: 'side' },
    ],
  },
  'shop-benzine': {
    where: 'footpath', what: 'A grocer\'s motor spirit and kerosene: cases stacked, tins sold singly.',
    items: [
      { kind: 'benzine-case', at: [-0.12, 0.26], yaw: 0.04 },
      { kind: 'kerosene-case', at: [0.44, 0.28], yaw: -0.07 },
      { kind: 'benzine-case', at: [0.12, 0.27], y: 0.36, yaw: 0.24 },
      { kind: 'benzine-tin', at: [0.92, 0.22], yaw: 0.35 },
      { kind: 'benzine-tin', at: [1.16, 0.4], yaw: -0.2 },
    ],
  },
  'shop-sacks': {
    where: 'footpath', what: 'A grain merchant\'s sacks: two stood against the wall, one lying.',
    items: [
      { kind: 'grain-sack', at: [-0.1, 0.24], yaw: 0.06, turn: 'end', lean: 0.16 },
      { kind: 'grain-sack', at: [0.36, 0.25], yaw: -0.12, turn: 'end', lean: 0.2 },
      { kind: 'grain-sack', at: [0.52, 0.78], yaw: 0.22 },
    ],
  },
  'shop-flour': {
    where: 'footpath', what: 'A baker\'s or grocer\'s flour, stacked crosswise.',
    items: [
      { kind: 'flour-bag', at: [0, 0.3], yaw: 0.03 },
      { kind: 'flour-bag', at: [0.04, 0.31], y: 0.2, yaw: 1.5 },
      { kind: 'flour-bag', at: [-0.02, 0.29], y: 0.4, yaw: -0.14 },
      { kind: 'grain-sack', at: [0.75, 0.22], yaw: -0.1, turn: 'end', lean: 0.18 },
    ],
  },
  'shop-truck': {
    where: 'footpath', what: 'A hand truck against the wall beside the case and sack it brought.',
    items: [
      { kind: 'hand-truck', at: [-0.15, 0.2], yaw: 0.1, lean: 0.12 },
      { kind: 'packing-case-small', at: [0.5, 0.3], yaw: -0.2 },
      { kind: 'flour-bag', at: [0.52, 0.3], y: 0.4, yaw: 0.6 },
    ],
  },
  'store-bales': {
    where: 'footpath', what: 'A wool and grain store: a bale on its head by the door, one on its side, a sack on top.',
    items: [
      { kind: 'wool-bale', at: [-0.2, 0.4], yaw: 0.04, turn: 'end' },
      { kind: 'wool-bale', at: [0.85, 0.42], yaw: -0.08 },
      { kind: 'grain-sack', at: [0.8, 0.44], y: 0.7, yaw: 0.3 },
    ],
  },
} as const satisfies Record<string, GoodsGroup>;
export type GoodsGroupId = keyof typeof GOODS_GROUPS;
export const isGoodsGroup = (name: string): name is GoodsGroupId => Object.hasOwn(GOODS_GROUPS, name);

/** Which footpath group stands outside which kind of building; a building takes the next one in turn. */
export const SHOP_GOODS: Readonly<Record<'shop' | 'store', readonly GoodsGroupId[]>> = {
  shop: ['shop-cases', 'shop-benzine', 'shop-flour', 'shop-truck', 'shop-sacks'],
  store: ['store-bales', 'shop-sacks', 'shop-truck'],
};

export interface GoodsBox {
  /** Middle of the box in the group's frame. */
  at: [number, number, number];
  half: [number, number, number];
  yaw: number;
}

/** The space an item takes as it stands (its lean left out): the drawn shape and the solid one are both made from this. */
export function goodsBox(item: GoodsItem): GoodsBox {
  const [l, h, w] = GOODS[item.kind].size;
  const [along, up, across] = item.turn === 'end' ? [h, l, w] : item.turn === 'side' ? [l, w, h] : [l, h, w];
  return { at: [item.at[0], (item.y ?? 0) + up / 2, item.at[1]], half: [along / 2, up / 2, across / 2], yaw: item.yaw };
}

/** The four corners of an item on the ground plan. */
export function goodsFootprint(item: GoodsItem): [number, number][] {
  const b = goodsBox(item);
  const [c, s] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  // Yaw turns about the vertical as three.js does: local x goes to (cos, -sin) on the plan (x, z).
  return ([[1, 1], [1, -1], [-1, -1], [-1, 1]] as const).map(([sx, sz]) => {
    const [lx, lz] = [sx * b.half[0], sz * b.half[2]];
    return [b.at[0] + lx * c + lz * s, b.at[2] - lx * s + lz * c];
  });
}

/** How far the group reaches from its own middle, for the circle other road users steer round. */
export function goodsReach(group: GoodsGroupId): number {
  let reach = 0;
  for (const item of GOODS_GROUPS[group].items) for (const [x, z] of goodsFootprint(item)) reach = Math.max(reach, Math.hypot(x, z));
  return reach;
}
