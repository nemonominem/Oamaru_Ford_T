// How a front of the joined stores that is gone, and that no picture shows, is divided (C-196): a line of letters for each floor, read
// from left to right as one stands in the street. Plain data, no three.js; frontLayout.ts turns it into metres. A front with a picture is
// measured instead (frontMeasures.ts).
import type { OpeningKind } from './openings';

export interface FrontPattern {
  /** One line a floor from the ground up; a front with more floors repeats the last. */
  floors: readonly string[];
}

/** Letter, what it is, and the share of the front's width it takes. */
const PARTS: Record<string, { kind: OpeningKind; share: number }> = {
  c: { kind: 'arched cart door', share: 2 },
  s: { kind: 'tall sash', share: 1 },
  D: { kind: 'narrow doorway', share: 1 },
  C: { kind: 'doorway', share: 1.75 },
};
/** Bare wall at both ends of the front, and between two openings, their surrounds not counted, m. */
const [END_M, BETWEEN_M] = [0.2, 0.25];

export interface Cell {
  /** Middle of the opening along the wall and the width it may take, m. */
  mid: number;
  span: number;
  kind: OpeningKind;
}

function part(letter: string): (typeof PARTS)[string] {
  const p = PARTS[letter];
  if (!p) throw new Error(`front pattern: no part '${letter}'`);
  return p;
}

/** The openings of one floor. */
export function patternCells(p: FrontPattern, w: number, storey: number): Cell[] {
  const parts = p.floors[Math.min(storey, p.floors.length - 1)].trim().split(/\s+/).map(part);
  const unit = (w - 2 * END_M) / parts.reduce((n, q) => n + q.share, 0);
  let at = -w / 2 + END_M;
  return parts.map(({ kind, share }): Cell => {
    at += share * unit;
    return { mid: at - (share * unit) / 2, span: share * unit - BETWEEN_M, kind };
  });
}
