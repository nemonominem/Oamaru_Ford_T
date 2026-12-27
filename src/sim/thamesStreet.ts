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
 * The Bank of New South Wales stands 3.1 m further back than its neighbours: the stands of two photographs, solved in both banks' measures
 * (tools/measure/bank-nsw.json, national-bank.json), agree on the camera's height within 1 cm and on this step.
 * `walkFrom`: from the National Bank's corner on the paving goes back to the other bank's railing, through its side gate (REF-078).
 */
export const BANK_FORECOURT = { side: 'east', walkFrom: -40.4, zMin: -37, zMax: -19.64, back: 3.1 } as const satisfies { side: ThamesSide; walkFrom: number; zMin: number; zMax: number; back: number };

/** x of the middle of a building whose front faces Thames Street. */
export const onThamesFront = (side: ThamesSide, depth: number, behind = THAMES_FRONT_BEHIND_KERB): number => behindKerb(side, behind + depth / 2);
