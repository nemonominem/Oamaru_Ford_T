/**
 * Thames Street across: the one place that says how wide it is (A-031, H-048, H-049). Plain numbers, imports nothing.
 *
 * The middle line does not move with the width: the Race, the lesson and everybody who drives on the circuit are measured from it.
 * What stands at a side of the street is measured from its kerb with `behindKerb()`, never typed as an x.
 * The record gives two chains, 40.2 m, from front to front; how it was shared between roadway and footpaths is not recorded.
 */
export type ThamesSide = 'west' | 'east';

export const THAMES_CENTRE_X = -104;
/** From the middle line to a kerb. */
export const THAMES_KERB_HALF = 16.6;
/** From a kerb to the fronts. */
export const THAMES_FRONT_BEHIND_KERB = 3.5;

export const THAMES_KERB: Readonly<Record<ThamesSide, number>> = {
  west: THAMES_CENTRE_X - THAMES_KERB_HALF,
  east: THAMES_CENTRE_X + THAMES_KERB_HALF,
};

/** x of a place `m` metres behind a kerb, on the footpath and beyond; below zero it lies in the roadway. */
export const behindKerb = (side: ThamesSide, m: number): number => Math.round((side === 'west' ? THAMES_KERB.west - m : THAMES_KERB.east + m) * 1000) / 1000;

/** x of the middle of a building whose front faces Thames Street. */
export const onThamesFront = (side: ThamesSide, depth: number, behind = THAMES_FRONT_BEHIND_KERB): number => behindKerb(side, behind + depth / 2);
