/**
 * Thames Street across: the one place that says how wide it is (A-031, H-048, H-049). Plain numbers, imports nothing.
 *
 * The middle line does not move with the width: the Race, the lesson and everybody who drives on the circuit are measured from it.
 * What stands at a side of the street is measured with `behindKerb()` when it belongs to the kerb (lamps, posts, carts, walkers), with
 * `fromFront()` when it belongs to the houses, never typed as an x: so the kerb can move without the houses.
 * The record gives two chains, 40.2 m, from front to front. The footpaths and the two rows of trees are read off a photograph of about
 * 1920 (REF-059, H-154), with that width as the scale: footpaths 4.6 to 4.9 m, roadway 28.8 to 30.5 m, rows 6.3 to 6.6 m apart.
 */
import { localX, localZ, type StreetFrame } from './streetFrame';

export type ThamesSide = 'west' | 'east';

export const THAMES_CENTRE_X = -104;
/** From a kerb to the fronts: 15 ft. */
export const THAMES_FRONT_BEHIND_KERB = 4.6;
/** From the middle line to a kerb. */
export const THAMES_KERB_HALF = 15.5;
/** From the middle line to each row of trees. */
export const THAMES_TREE_ROW = 3.3;

export const THAMES_KERB: Readonly<Record<ThamesSide, number>> = {
  west: THAMES_CENTRE_X - THAMES_KERB_HALF,
  east: THAMES_CENTRE_X + THAMES_KERB_HALF,
};

/** x of a place `m` metres behind a kerb, on the footpath and beyond; below zero it lies in the roadway. */
export const behindKerb = (side: ThamesSide, m: number): number => Math.round((side === 'west' ? THAMES_KERB.west - m : THAMES_KERB.east + m) * 1000) / 1000;
/** x of a place `m` metres behind the line of the fronts; below zero it lies on the footpath. */
export const fromFront = (side: ThamesSide, m: number): number => behindKerb(side, THAMES_FRONT_BEHIND_KERB + m);

/**
 * What the footpath of each side is made of and how it ends at the road (H-162). One row a side: a better source changes one line.
 * East: gravel held by a beam whose lit edge shows about 10 cm high; before it, some way below the road, a gutter as dark as wet earth, seen
 * to its foot from a height of 27 degrees, so shallow (REF-059). 14 inches wide is the council's size of 1894; the depth is a guess.
 * West: a GUESS for 1914. The picture of the war years (REF-065) shows a pale footpath and a raised kerb with no gutter; the dark smooth
 * ground of the 1920s (REF-059) has no date, so `surface: 'tar'` waits for one.
 */
export type FootpathSurface = 'gravel' | 'tar';
export type KerbKind = 'beam' | 'stone';
export interface ThamesKerbside { surface: FootpathSurface; kerb: KerbKind; kerbM: number; /** Null: the kerb falls straight to the road. */ gutterM: number | null; /** How far its floor lies below the road. */ gutterDeepM: number; /** How much of the kerb shows pale above the dark foot. */ edgeM: number; /** Left out: a flat floor with an upright side. */ round?: GutterRound; basis: 'photograph' | 'guess' }
/** A rounded channel: the share of its width, from the kerb, where it is deepest, and the share of that depth it has at the kerb. */
export interface GutterRound { deepestAt: number; atKerb: number }
export const THAMES_KERBSIDE: Readonly<Record<ThamesSide, ThamesKerbside>> = {
  east: { surface: 'gravel', kerb: 'beam', kerbM: 0.15, gutterM: 0.36, gutterDeepM: 0.07, edgeM: 0.11, basis: 'photograph' },
  west: { surface: 'gravel', kerb: 'stone', kerbM: 0.2, gutterM: null, gutterDeepM: 0, edgeM: 0.15, basis: 'guess' },
};

/** Recorded best guess for the active 1911 frames, not a verified 1914 cross-section: harden/thames-gutter-1911.json. */
export const THAMES_KERBSIDE_1911_GUESS: Readonly<Record<ThamesSide, ThamesKerbside>> = {
  // C-270, seven stretches of REF-059 on its own camera: dark for 0.21 m from the beam, 0.42 to 0.54 as bright as the road, and light again by
  // about 0.4 m. So deep under the beam and running out gently to the 14 inches of 1894. The beam's pale strip, 0.15 m in the picture's measure, is a face 9 to 10 cm high. Whatever its shape, it was no deeper than about 13 cm.
  east: { ...THAMES_KERBSIDE.east, edgeM: 0.095, round: { deepestAt: 0.22, atKerb: 0.85 }, basis: 'guess' },
  west: { ...THAMES_KERBSIDE.west, basis: 'guess' },
};

/** How far the gutter's floor lies below the road, `out` metres from the kerb. */
export function gutterDepthAt({ gutterM, gutterDeepM, round }: Pick<ThamesKerbside, 'gutterM' | 'gutterDeepM' | 'round'>, out: number): number {
  if (gutterM === null || out < 0 || out > gutterM) return 0;
  if (!round) return gutterDeepM;
  const s = out / gutterM;
  const { deepestAt, atKerb } = round;
  if (s < deepestAt) return gutterDeepM * (1 - (1 - atKerb) * (1 - s / deepestAt) ** 2);
  return (gutterDeepM * (1 + Math.cos((Math.PI * (s - deepestAt)) / (1 - deepestAt)))) / 2;
}

/** Existing mesh-coverage rule, not a newly measured historical dimension. */
export const GUTTER_FREE_END_M = 2;
/**
 * Held now-layout baseline. The active 1911 rule derives its spans from active framed footpaths in terrain.ts.
 * Beside every footpath, not across side streets or the railway; free ends use GUTTER_FREE_END_M so the mesh stays covered.
 */
export const GUTTER_SPANS: readonly (readonly [number, number])[] = [[-138, -107.7], [-100.3, -77.6], [-57.8, -12.8], [12.8, 103]];

export interface GutterSideRule extends ThamesKerbside {
  /** Kerb position in the rule frame's street metres. */
  kerbX: number;
  /** Open guess record when this side's 1914 values are not evidenced; null for the held now table. */
  guessRecord: string | null;
}

export interface GutterSpanRule {
  side: ThamesSide;
  /** Endpoints in the rule frame's street metres. */
  zMin: number;
  zMax: number;
  index: number;
  ownerId: string;
  footpathIds: readonly number[];
  derivation: 'held-now-baseline' | 'active-frame-rows';
}

export interface GutterRule {
  layout: 'now' | '1911';
  id: string;
  frame: StreetFrame | undefined;
  sides: Readonly<Record<ThamesSide, GutterSideRule>>;
  spans: readonly GutterSpanRule[];
}

export interface GutterSample {
  dip: number;
  side: ThamesSide | null;
  spanIndex: number | null;
  ruleId: string | null;
  tableOwnerId: string | null;
  gutterM: number | null;
  gutterDeepM: number;
}

/** One pure sampler for every rendered/mesh/drawing caller; reach keeps its existing meaning. */
export function sampleGutterRule(rule: GutterRule, x: number, z: number, reach = 0): GutterSample {
  const lx = localX(rule.frame, x, z);
  const lz = localZ(rule.frame, x, z);
  for (const side of ['west', 'east'] as const) {
    const sideRule = rule.sides[side];
    const { gutterM, gutterDeepM } = sideRule;
    if (gutterM === null) continue;
    const out = side === 'east' ? sideRule.kerbX - lx : lx - sideRule.kerbX;
    if (out < -reach || out > gutterM + reach) continue;
    const span = rule.spans.find((candidate) =>
      candidate.side === side && lz >= candidate.zMin - reach && lz <= candidate.zMax + reach);
    if (span) {
      return {
        // With a reach the question is how low the ground's own mesh must lie to stay under it: the full depth.
        dip: reach > 0 ? gutterDeepM : gutterDepthAt(sideRule, out),
        side,
        spanIndex: span.index,
        ruleId: span.ownerId,
        tableOwnerId: rule.id,
        gutterM,
        gutterDeepM,
      };
    }
  }
  return { dip: 0, side: null, spanIndex: null, ruleId: null, tableOwnerId: null, gutterM: null, gutterDeepM: 0 };
}

/** Held now rule and compatibility wrapper for older readers and tests. */
export const NOW_GUTTER_RULE: GutterRule = {
  layout: 'now',
  id: 'active-table:ROAD_RIBBON_SPECS:thames',
  frame: undefined,
  sides: {
    west: { ...THAMES_KERBSIDE.west, kerbX: THAMES_KERB.west, guessRecord: null },
    east: { ...THAMES_KERBSIDE.east, kerbX: THAMES_KERB.east, guessRecord: null },
  },
  spans: GUTTER_SPANS.map(([zMin, zMax], index) => ({
    side: 'east' as const,
    zMin,
    zMax,
    index,
    ownerId: `thames-gutter:east:${index}`,
    footpathIds: [],
    derivation: 'held-now-baseline' as const,
  })),
};

/** How far the ground lies below the road at a place of the street: the gutter's depth in it, nothing elsewhere. */
export function gutterDip(x: number, z: number, reach = 0): number {
  return sampleGutterRule(NOW_GUTTER_RULE, x, z, reach).dip;
}

/**
 * The gap in the trees that makes the crossing: about 18 m between the trees at its ends, against 7.5 m elsewhere (REF-059). By the plan of
 * 1911 it lies at the lane on the north side of the Post Office, within about 10 m; `z` is there. No source shows it before the 1920s.
 */
export const THAMES_CROSSING = { z: -46.5, gapM: 18 } as const;
/** Slabs laid over the gutter for people who cross (REF-059): two, side by side. */
export const GUTTER_SLABS = { ownerId: 'thames-crossing:gutter-slabs', side: 'east', z: THAMES_CROSSING.z, each: 1.15, joint: 0.06, count: 2 } as const;

/**
 * Rails to tie a horse to: two posts and a bar, on the footpath at the kerb. One stands on the west side in REF-059, by the first shops north
 * of the lane; a "horse-post" before a company's offices was allowed in 1896 (H-162). Sizes read off the picture, to a fifth.
 */
export const HITCHING_RAILS: readonly { id: string; side: ThamesSide; z: number; source: string }[] = [
  { id: 'lane', side: 'west', z: -54.5, source: 'REF-059' },
  { id: 'south-shops', side: 'west', z: 91.5, source: 'guess' },
];
export const HITCHING_RAIL = { behindKerbM: 0.45, lengthM: 1.9, highM: 1.25, sagM: 0.09, postM: 0.15, barM: 0.06 } as const;

/**
 * The Bank of New South Wales stands 3.1 m further back than its neighbours: the stands of two photographs, solved in both banks' measures
 * (tools/measure/bank-nsw.json, national-bank.json), agree on the camera's height within 1 cm and on this step.
 * `walkFrom`: from the National Bank's corner on the paving goes back to the other bank's railing, through its side gate (REF-078).
 */
export const BANK_FORECOURT = { side: 'east', walkFrom: -40.4, zMin: -37, zMax: -19.64, back: 3.1 } as const satisfies { side: ThamesSide; walkFrom: number; zMin: number; zMax: number; back: number };

/** x of the middle of a building whose front faces Thames Street. */
export const onThamesFront = (side: ThamesSide, depth: number, behind = THAMES_FRONT_BEHIND_KERB): number => behindKerb(side, behind + depth / 2);
