/**
 * Street people (C-141): the dress layer. A person is a style (what the street needs: a worker, a lady) and a variant number.
 * STYLES says what each style may wear; `dressFor` picks from those lists by number, so two neighbours never match and nobody
 * is written by hand. Sources: MOOD.md §2.1 look targets and the daytime list (women in white blouses, long dark skirts and wide hats; men in
 * dark suits with boaters, bowlers or flat caps; farmers in felt hats, waistcoats and boots). No badges, colours or
 * uniforms beyond the plain constable's are claimed as Oamaru facts.
 */
import type { BuildId } from './builds';

export type StreetStyle =
  | 'gentleman' | 'lady' | 'worker' | 'constable' | 'newsboy' | 'farmer' | 'schoolboy' | 'schoolgirl' | 'mechanic' | 'captain';

/** What covers the trunk and arms. */
export type TopId = 'sackCoat' | 'longCoat' | 'waistcoat' | 'shirt' | 'overalls' | 'tunic' | 'blouse' | 'costume' | 'jersey' | 'pinafore';
export type HatId =
  | 'bowler' | 'boater' | 'flatCap' | 'slouch' | 'homburg' | 'helmet' | 'peakedCap' | 'schoolCap'
  | 'wideStraw' | 'wideFelt' | 'toque' | 'girlStraw' | 'none';
export type FaceId = 'shaven' | 'moustache' | 'walrus' | 'beard' | 'woman' | 'child';
export type PropId = 'none' | 'cane' | 'handbag' | 'basket' | 'papers' | 'spanner' | 'spyglass' | 'satchel' | 'reins' | 'reinsInLeft';

/** Cloth and other colours as sRGB, muted by dust and washing: no pure black or white anywhere. */
export const CLOTH = {
  soot: 0x2e2d2e, charcoal: 0x414145, steel: 0x595c62, brown: 0x5c4a37, umber: 0x47382b, olive: 0x4c4838, navy: 0x25334a,
  fawn: 0x8f7a5a, heather: 0x6a5f5c, moleskin: 0x7d6a4e, dungaree: 0x3d4550, serge: 0x222d3c,
  shirtCream: 0xddd2bb, shirtBlue: 0x9da2a5, shirtStripe: 0xb9b3a6, blouseWhite: 0xe6dfd0, blouseEcru: 0xd6c6a4, blouseRose: 0xb98f86,
  skirtNavy: 0x2b3850, skirtOlive: 0x45443a, skirtCharcoal: 0x3b3a3d, skirtPlum: 0x54303a, skirtTeal: 0x2f4d50, skirtTan: 0x8a7253, skirtGrey: 0x6c6d70,
  apron: 0xcfc6b2, pinafore: 0xe2dac8, straw: 0xcdb27c, strawDark: 0xa98a56, felt: 0x594836, feltGrey: 0x55534f,
  boot: 0x241b16, bootBrown: 0x4a301f, leather: 0x5a3a22, brass: 0xb8914a, ribbonRed: 0x8f2f2c, ribbonNavy: 0x26324a, ribbonGreen: 0x3e5a44,
  tieRed: 0x6d2529, tieNavy: 0x232d44, tieGreen: 0x34453a, flower: 0xb25a56, flowerPale: 0xd8c0a6, paper: 0xd9d2c0, glove: 0xc6b594, gloveDark: 0x3a2d26,
} as const;
export type ClothId = keyof typeof CLOTH;

export const SKIN = [0xd8a886, 0xcf9a76, 0xc48d69, 0xdcb394, 0xb98565] as const;
/** The last two (red and grey) are the rare ones: see `dressFor`. */
export const HAIR = [0x3a271b, 0x563a26, 0x1f1916, 0x7d5c3a, 0x453022, 0x7a4227, 0x8d877e] as const;

export interface StyleRule {
  builds: readonly BuildId[];
  tops: readonly TopId[];
  /** Main cloth: coat, dress or shirt. */
  cloth: readonly ClothId[];
  /** Trousers or skirt; empty = the main cloth. */
  lower: readonly ClothId[];
  legs: 'trousers' | 'knickers' | 'skirt' | 'shortSkirt';
  hats: readonly HatId[];
  hatCloth: readonly ClothId[];
  trim: readonly ClothId[];
  faces: readonly FaceId[];
  props: readonly PropId[];
  /** Chance out of 10 of an apron over it. */
  apron: number;
}

export const STYLES: Record<StreetStyle, StyleRule> = {
  gentleman: {
    builds: ['man', 'manStout', 'manLean', 'manOld'],
    tops: ['sackCoat', 'sackCoat', 'longCoat'],
    cloth: ['charcoal', 'brown', 'navy', 'steel', 'soot', 'heather', 'fawn'],
    lower: ['charcoal', 'steel', 'umber', 'heather', 'soot'],
    legs: 'trousers',
    hats: ['bowler', 'boater', 'homburg', 'flatCap', 'bowler'],
    hatCloth: ['soot', 'umber', 'feltGrey'],
    trim: ['tieRed', 'tieNavy', 'tieGreen'],
    faces: ['moustache', 'walrus', 'shaven', 'beard', 'moustache'],
    props: ['none', 'cane', 'none', 'none', 'cane'],
    apron: 0,
  },
  worker: {
    builds: ['man', 'manLean', 'manStout', 'manOld'],
    tops: ['waistcoat', 'sackCoat', 'shirt', 'jersey', 'waistcoat'],
    cloth: ['umber', 'olive', 'charcoal', 'heather', 'moleskin', 'navy', 'brown'],
    lower: ['moleskin', 'umber', 'dungaree', 'charcoal'],
    legs: 'trousers',
    hats: ['flatCap', 'flatCap', 'slouch', 'flatCap', 'bowler'],
    hatCloth: ['brown', 'steel', 'olive', 'umber'],
    trim: ['shirtStripe', 'shirtBlue', 'shirtCream'],
    faces: ['moustache', 'shaven', 'walrus', 'shaven', 'beard'],
    props: ['none'],
    apron: 3,
  },
  farmer: {
    builds: ['manLean', 'man', 'manStout', 'manOld'],
    tops: ['waistcoat', 'waistcoat', 'sackCoat'],
    cloth: ['moleskin', 'olive', 'umber', 'heather'],
    lower: ['moleskin', 'umber', 'olive'],
    legs: 'trousers',
    hats: ['slouch', 'slouch', 'homburg'],
    hatCloth: ['felt', 'feltGrey', 'umber'],
    trim: ['shirtCream', 'shirtStripe', 'shirtBlue'],
    faces: ['walrus', 'beard', 'moustache', 'shaven'],
    props: ['none'],
    apron: 0,
  },
  mechanic: {
    builds: ['man', 'manLean', 'manStout'],
    tops: ['overalls'],
    cloth: ['dungaree', 'steel', 'moleskin'],
    lower: [],
    legs: 'trousers',
    hats: ['flatCap', 'flatCap'],
    hatCloth: ['steel', 'umber', 'charcoal'],
    trim: ['shirtStripe', 'shirtCream', 'shirtBlue'],
    faces: ['shaven', 'moustache', 'shaven'],
    props: ['spanner', 'none'],
    apron: 0,
  },
  constable: {
    builds: ['manStout', 'man', 'manLean'],
    tops: ['tunic'],
    cloth: ['serge'],
    lower: [],
    legs: 'trousers',
    hats: ['helmet'],
    hatCloth: ['serge'],
    trim: ['brass'],
    faces: ['walrus', 'moustache', 'shaven'],
    props: ['none'],
    apron: 0,
  },
  captain: {
    builds: ['manOld', 'manStout'],
    tops: ['tunic'],
    cloth: ['navy', 'serge'],
    lower: [],
    legs: 'trousers',
    hats: ['peakedCap'],
    hatCloth: ['navy', 'serge'],
    trim: ['brass'],
    faces: ['beard', 'walrus'],
    props: ['spyglass'],
    apron: 0,
  },
  newsboy: {
    builds: ['youth', 'boy'],
    tops: ['jersey', 'waistcoat', 'sackCoat'],
    cloth: ['umber', 'navy', 'olive', 'heather'],
    lower: ['umber', 'moleskin', 'charcoal', 'steel'],
    legs: 'knickers',
    hats: ['flatCap', 'flatCap', 'none', 'flatCap'],
    hatCloth: ['brown', 'olive', 'steel'],
    trim: ['shirtStripe', 'shirtCream', 'shirtBlue'],
    faces: ['child'],
    props: ['papers', 'papers', 'none'],
    apron: 0,
  },
  schoolboy: {
    builds: ['boy', 'youth'],
    tops: ['sackCoat', 'jersey'],
    cloth: ['navy', 'steel', 'heather', 'brown'],
    lower: ['navy', 'steel', 'umber'],
    legs: 'knickers',
    hats: ['schoolCap', 'flatCap', 'schoolCap'],
    hatCloth: ['navy', 'steel', 'brown'],
    trim: ['tieRed', 'tieNavy', 'tieGreen'],
    faces: ['child'],
    props: ['satchel', 'none'],
    apron: 0,
  },
  schoolgirl: {
    builds: ['girl', 'girl', 'boy'],
    tops: ['pinafore'],
    cloth: ['skirtNavy', 'skirtPlum', 'skirtTeal', 'skirtTan', 'blouseRose'],
    lower: [],
    legs: 'shortSkirt',
    hats: ['girlStraw', 'girlStraw', 'none'],
    hatCloth: ['straw', 'strawDark'],
    trim: ['ribbonRed', 'ribbonNavy', 'ribbonGreen'],
    faces: ['child'],
    props: ['none'],
    apron: 0,
  },
  lady: {
    builds: ['woman', 'womanSlim', 'womanStout'],
    tops: ['blouse', 'costume', 'blouse', 'longCoat', 'blouse'],
    cloth: ['skirtNavy', 'skirtCharcoal', 'skirtOlive', 'skirtPlum', 'skirtTeal', 'skirtTan', 'skirtGrey'],
    lower: [],
    legs: 'skirt',
    hats: ['wideStraw', 'wideFelt', 'toque', 'wideStraw', 'boater'],
    hatCloth: ['straw', 'skirtNavy', 'skirtPlum', 'strawDark', 'skirtCharcoal'],
    trim: ['blouseWhite', 'blouseEcru', 'blouseWhite', 'blouseRose'],
    faces: ['woman'],
    props: ['handbag', 'none', 'basket', 'none'],
    apron: 1,
  },
};

export interface Dress {
  style: StreetStyle;
  build: BuildId;
  top: TopId;
  cloth: ClothId;
  lower: ClothId;
  legs: StyleRule['legs'];
  hat: HatId;
  hatCloth: ClothId;
  trim: ClothId;
  face: FaceId;
  prop: PropId;
  /** The cloth of the apron over it, if any. */
  apron: ClothId | null;
  /** Motoring goggles over the eyes. */
  goggles?: boolean;
  skin: number;
  hair: number;
}

/**
 * The clothes of person `variant` of a style. Each list is walked at its own pace from its own start, so variant n and n + 1
 * always differ in every list longer than one, and the lists fall out of step with each other.
 */
export function dressFor(style: StreetStyle, variant: number): Dress {
  const r = STYLES[style];
  const v = Math.abs(Math.floor(variant));
  const pick = <T>(list: readonly T[], turn: number): T => {
    const n = list.length;
    // At the end of a round the step is 1 + turn: a multiple of n would repeat the last pick.
    const shift = (1 + turn) % n === 0 ? 0 : turn;
    return list[(v + shift * Math.floor(v / n)) % n];
  };
  const cloth = pick(r.cloth, 1);
  const straw: readonly HatId[] = ['boater', 'wideStraw', 'girlStraw'];
  const hat = pick(r.hats, 2);
  const lower = r.lower.length ? pick(r.lower, 1) : cloth;
  const build = pick(r.builds, 1);
  let hatCloth = pick(r.hatCloth, 1);
  if (straw.includes(hat)) hatCloth = v % 3 === 1 ? 'strawDark' : 'straw';
  else if (hatCloth === 'straw' || hatCloth === 'strawDark') hatCloth = cloth;
  return {
    style,
    build,
    top: pick(r.tops, 1),
    cloth,
    lower,
    legs: r.legs,
    hat,
    hatCloth,
    trim: pick(r.trim, 1),
    face: pick(r.faces, 2),
    prop: pick(r.props, 1),
    apron: (v * 7 + 3) % 10 < r.apron ? 'apron' : null,
    skin: SKIN[(v * 2 + style.length) % SKIN.length],
    hair: HAIR[build === 'manOld' ? 6 : (v * 3 + style.length) % 11 === 0 ? 5 : (v * 2 + style.length) % 5],
  };
}
