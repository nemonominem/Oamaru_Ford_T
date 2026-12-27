/**
 * Thames Street across: the one place that says how wide it is (A-031, H-048, H-049). Plain numbers, imports nothing.
 *
 * The middle line does not move with the width: the Race, the lesson and everybody who drives on the circuit are measured from it.
 * What stands at a side of the street is measured with `behindKerb()` when it belongs to the kerb (lamps, posts, carts, walkers), with
 * `fromFront()` when it belongs to the houses, never typed as an x: so the kerb can move without the houses.
 * The record gives two chains, 40.2 m, from front to front. The footpaths and the two rows of trees are read off a photograph of about
 * 1920 (REF-059, H-154), with that width as the scale: footpaths 4.6 to 4.9 m, roadway 28.8 to 30.5 m, rows 6.3 to 6.6 m apart.
 */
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
 * What the footpath of each side is made of and how it ends at the road (H-161). One row a side: a better source changes one line.
 * East: gravel held by a beam whose lit edge shows about 10 cm high; before it, some way below the road, a gutter as dark as wet earth, seen
 * to its foot from a height of 27 degrees, so shallow (REF-059). 14 inches wide is the council's size of 1894; the depth is a guess.
 * West: a GUESS for 1914. The picture of the war years (REF-065) shows a pale footpath and a raised kerb with no gutter; the dark smooth
 * ground of the 1920s (REF-059) has no date, so `surface: 'tar'` waits for one.
 */
export type FootpathSurface = 'gravel' | 'tar';
export type KerbKind = 'beam' | 'stone';
export interface ThamesKerbside { surface: FootpathSurface; kerb: KerbKind; kerbM: number; /** Null: the kerb falls straight to the road. */ gutterM: number | null; /** How far its floor lies below the road. */ gutterDeepM: number; /** How much of the kerb shows pale above the dark foot. */ edgeM: number; basis: 'photograph' | 'guess' }
export const THAMES_KERBSIDE: Readonly<Record<ThamesSide, ThamesKerbside>> = {
  east: { surface: 'gravel', kerb: 'beam', kerbM: 0.15, gutterM: 0.36, gutterDeepM: 0.07, edgeM: 0.11, basis: 'photograph' },
  west: { surface: 'gravel', kerb: 'stone', kerbM: 0.2, gutterM: null, gutterDeepM: 0, edgeM: 0.15, basis: 'guess' },
};

/**
 * Where the gutter runs, z from and to: beside every footpath, not across the side streets or the railway. It stops 2 m short of a footpath's
 * free end, because the ground mesh is let down a square further than the gutter and must stay covered (tests/thamesGround.test.mjs).
 */
export const GUTTER_SPANS: readonly (readonly [number, number])[] = [[-138, -107.7], [-100.3, -77.6], [-57.8, -12.8], [12.8, 103]];
/** How far the ground lies below the road at a place of the street: the gutter's depth in it, nothing elsewhere. `reach` widens it. */
export function gutterDip(x: number, z: number, reach = 0): number {
  for (const side of ['west', 'east'] as const) {
    const { gutterM, gutterDeepM } = THAMES_KERBSIDE[side];
    if (gutterM === null) continue;
    const out = side === 'east' ? THAMES_KERB.east - x : x - THAMES_KERB.west;
    if (out >= -reach && out <= gutterM + reach && GUTTER_SPANS.some(([a, b]) => z >= a - reach && z <= b + reach)) return gutterDeepM;
  }
  return 0;
}

/**
 * The gap in the trees that makes the crossing: about 18 m between the trees at its ends, against 7.5 m elsewhere (REF-059). By the plan of
 * 1911 it lies at the lane on the north side of the Post Office, within about 10 m; `z` is there. No source shows it before the 1920s.
 */
export const THAMES_CROSSING = { z: -46.5, gapM: 18 } as const;
/** Slabs laid over the gutter for people who cross (REF-059): two, side by side. */
export const GUTTER_SLABS = { side: 'east', z: THAMES_CROSSING.z, each: 1.15, joint: 0.06, count: 2 } as const;

/**
 * Rails to tie a horse to: two posts and a bar, on the footpath at the kerb. One stands on the west side in REF-059, by the first shops north
 * of the lane; a "horse-post" before a company's offices was allowed in 1896 (H-161). Sizes read off the picture, to a fifth.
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
