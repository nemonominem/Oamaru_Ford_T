// How a front of the joined stores is divided (C-196): a line of letters for each floor, read from left to right as one stands in the
// street, `|` for a pier. Plain data, no three.js: openings.ts places the doors and windows by it, render/rowStores.ts the piers.
import type { OpeningKind } from './openings';

export interface FrontPattern {
  /** One line a floor from the ground up; a front with more floors repeats the last. Every floor has the same piers. */
  floors: readonly string[];
  /** What parts the bays: flat pilasters, piers of deep-cut blocks, or nothing but the ends of the wall. */
  piers: 'flat' | 'quoined' | 'none';
}

/** Letter, what it is, and the share of the bay's width it takes. */
const PARTS: Record<string, { kind: OpeningKind; share: number; onBands?: OpeningKind }> = {
  w: { kind: 'round sash', onBands: 'arched window', share: 1 },
  d: { kind: 'arched doorway', share: 1.05 },
  c: { kind: 'arched cart door', share: 2 },
  l: { kind: 'arched loading door', share: 1.4 },
  p: { kind: 'paired arch', share: 2 },
  s: { kind: 'tall sash', share: 1 },
  D: { kind: 'narrow doorway', share: 1 },
  C: { kind: 'doorway', share: 1.75 },
};
/** Clear width a pier takes, its capital included, and the strip of wall at both ends of the front, m. */
export const PIER_M = { flat: 0.78, quoined: 0.86, none: 0.4 } as const;
/** Wall between two openings of one bay, m, their surrounds not counted. */
const BETWEEN_M = 0.25;

export interface Cell {
  /** Middle of the opening along the wall and the width it may take, m. */
  mid: number;
  span: number;
  kind: OpeningKind;
  bay: number;
}

const bayShare = (bay: string): number => bay.trim().split(/\s+/).reduce((n, p) => n + part(p).share, 0);
function part(letter: string): (typeof PARTS)[string] {
  const p = PARTS[letter];
  if (!p) throw new Error(`front pattern: no part '${letter}'`);
  return p;
}

/** Middles of the piers along a wall of width w, both ends included. The ground floor's parts set how wide each bay is. */
export function pierLines(p: FrontPattern, w: number): number[] {
  const pier = PIER_M[p.piers];
  const shares = p.floors[0].split('|').map(bayShare);
  const free = w - pier * (shares.length + 1);
  const all = shares.reduce((a, b) => a + b, 0);
  const lines = [-w / 2 + pier / 2];
  for (const s of shares) lines.push(lines[lines.length - 1] + pier + (free * s) / all);
  return lines;
}

/** The openings of one floor. `banded`: the wall is cut in courses and its windows are cut through them. */
export function patternCells(p: FrontPattern, w: number, storey: number, banded: boolean): Cell[] {
  const lines = pierLines(p, w);
  const pier = PIER_M[p.piers];
  const bays = p.floors[Math.min(storey, p.floors.length - 1)].split('|');
  if (bays.length !== lines.length - 1) throw new Error(`front pattern '${p.floors.join(' / ')}': every floor needs the same piers`);
  return bays.flatMap((text, bay) => {
    const [from, to] = [lines[bay] + pier / 2, lines[bay + 1] - pier / 2];
    const unit = (to - from) / bayShare(text);
    let at = from;
    const letters = text.trim().split(/\s+/);
    // One opening alone in its bay has the piers' own clearance.
    const between = letters.length > 1 || p.piers === 'none' ? BETWEEN_M : 0;
    return letters.map((letter): Cell => {
      const { kind, onBands, share } = part(letter);
      at += share * unit;
      return { mid: at - (share * unit) / 2, span: share * unit - between, kind: (banded && onBands) || kind, bay };
    });
  });
}
