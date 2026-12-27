// The grain elevator at the foot of Itchen Street (N.Z. Elevator Company, 1883; J. & T. Meek's by 1911). What is said of every place and size: kit.ts.
import { along, block, letters, many, moulding, opening, ornament, wide, type Box, type FrontPart, type MeasuredFront, type Parts, type Span } from './kit';

/**
 * The building is no rectangle: to the south-west a slanted wall, as rich as the front, cuts the corner where the rails curved past it, and on the north side
 * the rear part lies 3.6 m further back (outline of today, and the insurers' plan of 1911, REF-032). Read in metres off three street views of
 * July 2025, each laid straight: the front, the slanted wall and the whole south wall (tools/measure/elevator.json). The third storey of windows, the
 * upper cornice, the ground floor of the front, the stone dormer and the north side are read off the photograph from the clock tower (REF-006), which
 * shows the building whole; the fire of January 1920 took what lies over 14.8 m.
 */
export const ELEVATOR: MeasuredFront = (() => {
  /** Length of the front, m: the measure. */
  const FRONT = 12.73;
  const m = (metres: number) => metres / FRONT;
  const box = (u0: number, v0: number, u1: number, v1: number): Box => [m(u0), m(v0), m(u1), m(v1)];
  const line = (profile: Parameters<typeof along>[0], long: number, v0: number, v1: number, out: number, shadow?: true): FrontPart => along(profile, m(v0), m(v1), out, undefined, [0, m(long)], { shadow });

  /** Sill and spring of the round-headed windows on each upper floor. */
  const FLOORS = [[5.6, 7.22], [9.36, 11.05], [13.65, 15.2]] as const;
  const [HALF, RING, PAIR] = [0.46, 0.2, 0.765];
  /** Three rows of windows in pairs between bands and cornices, on a wall `long` metres long; `middles` of the pairs. */
  const rich = (long: number, middles: readonly number[]): Parts => {
    const windows = middles.flatMap((c) => [c - PAIR, c + PAIR]);
    const between: Span[] = [0, ...windows, long].slice(1).map((b, i) => [[0, ...windows][i] + (i ? HALF : 0), b - (i < windows.length ? HALF : 0)] as const);
    const brackets = (name: string, v0: number, v1: number): Parts => ({ [name]: { is: 'row', shape: 'modillion', box: box(0.15, v0, long - 0.15, v1), every: m(0.84), wide: m(0.26), from: 0.02, deep: 0.36 } });
    return {
      ...Object.assign({}, ...FLOORS.map(([sill, spring], i): Parts => ({
        ...Object.fromEntries(windows.map((c, k) => [`window ${i + 1}.${k + 1}`, opening('arched window', i + 1, m(c - HALF), m(sill), m(c + HALF), m(spring + HALF), m(HALF))])),
        ...many(`arch ${i + 1}`, windows, (c) => ({ is: 'arch moulding', profile: 'archivolt', box: box(c - HALF - RING, spring, c + HALF + RING, spring + HALF + RING), ring: m(RING), out: 0.12 })),
        ...many(`band ${i + 1}`, between, ([a, b]) => moulding('impost', box(a, spring - 0.3, b, spring), 0.12, { turned: undefined })),
        ...many(`strip ${i + 1}`, between, ([a, b]) => block(m(a), m(sill), m(b), m(spring - 0.3), 0.035)),
      }))),
      'ground cornice': line('cornice', long, 4.68, 5, 0.38, true), 'first plinth': line('plinth', long, 5, 5.12, 0.06), 'first sill': line('impost', long, 5.38, 5.6, 0.17),
      'second neck': line('neck', long, 8.46, 8.56, 0.06), 'second course': line('cornice', long, 8.78, 9.1, 0.34, true), 'second sill': line('plinth', long, 9.1, 9.36, 0.12),
      'middle neck': line('neck', long, 12.32, 12.44, 0.07), ...brackets('middle brackets', 12.52, 12.98), 'middle cornice': line('crown', long, 12.98, 13.36, 0.62, true), 'third sill': line('plinth', long, 13.36, 13.65, 0.14),
      'top neck': line('neck', long, 15.98, 16.08, 0.07), ...brackets('top brackets', 16.1, 16.5), 'top wall': { is: 'block', box: box(0, 16.1, long, 16.86), out: 0, back: 0.5 }, 'top cornice': line('crown', long, 16.5, 16.86, 0.62, true),
      foot: line('plinth', long, 0, 0.92, 0.1),
    };
  };
  /** Cut stones of the ground floor: grooves between the courses, a band where the arches begin, and the arched windows. `square`: level openings, with their head. */
  const ground = (long: number, windows: readonly number[], square: readonly (readonly [u0: number, u1: number, head: number])[]): Parts => {
    const [half, ring, sill, spring] = [0.575, 0.22, 1.15, 3.02];
    const gaps = [...windows.map((c) => [c - half, c + half] as const), ...square].sort((a, b) => a[0] - b[0]);
    const free: Span[] = [[0, 0], ...gaps, [long, long]].slice(1).map((g, i) => [[[0, 0], ...gaps][i][1], g[0]] as const);
    return {
      ...Object.fromEntries(windows.map((c, k) => [`ground window ${k + 1}`, opening('arched window', 0, m(c - half), m(sill), m(c + half), m(spring + half), m(half))])),
      ...many('ground arch', windows, (c) => ({ is: 'arch moulding', profile: 'archivolt', box: box(c - half - ring, spring, c + half + ring, spring + half + ring), ring: m(ring), out: 0.13 })),
      ...many('ground band', free, ([a, b]) => moulding('impost', box(a, 2.95, b, 3.2), 0.1, { turned: undefined })),
      ...many('ground sill', windows, (c) => moulding('cap', wide(m(c), m(1.4), m(1), m(1.15)), 0.12)),
      'ground grooves': { is: 'joints', box: box(0, 1.25, long, 4.6), every: m(0.35), ring: m(ring), arches: [...windows.map((c) => box(c - half - ring, spring, c + half + ring, spring + half + ring)), ...square.map(([a, b, head]) => box(a - ring, head, b + ring, head + 0.02))] },
    };
  };
  /** Two lights under a pediment on the cornice, between scrolls, with a low wall to both ends; behind it the slope of the roof. */
  const dormer = (long: number): Parts => {
    const c = long / 2;
    const FOOT = 16.86;
    return {
      dormer: { is: 'block', box: box(c - 1.9, FOOT, c + 1.9, 19.45), out: -0.1, back: 1.9 },
      ...many('dormer light', [c - 0.62, c + 0.62], (u) => ({ is: 'pane', box: box(u - 0.45, 17.25, u + 0.45, 19.05), rise: m(0.45), out: -0.08 })),
      ...many('dormer arch', [c - 0.62, c + 0.62], (u) => ({ is: 'arch moulding', profile: 'archivolt', box: box(u - 0.62, 18.6, u + 0.62, 19.22), ring: m(0.17), out: 0.1, base: -0.1 })),
      'dormer sill': moulding('cap', box(c - 1.9, 17.05, c + 1.9, 17.25), 0.05, { on: -0.1 }),
      ...many('dormer band', [[c - 1.9, c - 1.07], [c - 0.17, c + 0.17], [c + 1.07, c + 1.9]], ([a, b]) => moulding('impost', box(a, 18.38, b, 18.6), 0, { on: -0.1 })),
      'dormer cornice': moulding('cornice', box(c - 1.9, 19.35, c + 1.9, 19.62), 0.2, { on: -0.1, shadow: true }),
      'dormer field': { is: 'outline', points: [[m(c - 1.95), m(19.6)], [m(c), m(20.42)], [m(c + 1.95), m(19.6)]], foot: m(19.5), out: -0.1, back: 2.2 },
      'dormer pediment': { is: 'triangle', profile: 'cornice', box: box(c - 2.18, 19.6, c + 2.18, 20.62), rim: m(0.24), out: 0.26 },
      'dormer scroll 1': ornament('slopeLeft', box(c - 3.35, FOOT, c - 1.9, 18.6), 0.35, -0.42), 'dormer scroll 2': ornament('slopeRight', box(c + 1.9, FOOT, c + 3.35, 18.6), 0.35, -0.42),
      ...many('low wall', [[0, c - 3.35], [c + 3.35, long]], ([a, b]) => ({ is: 'block', box: box(a, FOOT, b, 17.3), out: -0.05, back: 0.4 })),
      ...many('low wall cap', [[0, c - 3.35], [c + 3.35, long]], ([a, b]) => moulding('cap', box(a, 17.22, b, 17.36), 0.04, { on: -0.05 })),
    };
  };
  const plain = (name: string, middles: readonly number[], width: number, floors: readonly (readonly [storey: number, sill: number, head: number])[]): Parts =>
    Object.assign({}, ...floors.map(([storey, sill, head]) => Object.fromEntries(middles.map((c, k) => [`${name} ${storey + 1}.${k + 1}`, opening('plain sash', storey, m(c - width / 2), m(sill), m(c + width / 2), m(head))]))));
  const sills = (parts: Parts): Parts => Object.fromEntries(Object.entries(parts).flatMap(([n, p]) => (p.is === 'opening' ? [[`${n} sill`, block(p.box[0] - m(0.12), p.box[1] - m(0.16), p.box[2] + m(0.12), p.box[1], 0.09)]] : [])));
  const withSills = (parts: Parts): Parts => ({ ...parts, ...sills(parts) });

  const [LONG, WIDE, STEP, CUT] = [60, 21.8, 3.6, 14.35];
  const SLANT = Math.hypot(WIDE - FRONT, CUT);
  return {
    record: 'elevator', read: true, levels: [0, m(4.95), m(9.1), m(13.36), m(16.3)], wall: [0, m(WIDE)], reveal: m(0.2),
    assumed: 'on the slanted wall the stone dormer and the third storey, which no picture shows, after the front; what the two boards over the doors of the front said, which cannot be read; the third row of windows on the south wall, which is gone; what lies behind, towards the sea: left blind',
    parts: {
      ...rich(FRONT, [2.6, 6.365, 10.13]), ...ground(FRONT, [10.13], [[0.5, 3.8, 3.85], [5.8, 7.65, 3.6]]),
      'cart door': opening('doorway', 0, m(0.5), 0, m(3.8), m(3.85)), door: opening('narrow doorway', 0, m(5.8), 0, m(7.65), m(3.6)),
      'board 1': block(m(0.55), m(3.92), m(3.75), m(4.55), 0.09), 'board 2': block(m(4.75), m(3.72), m(8.7), m(4.4), 0.09),
      'letters 1': letters('painted', 'J. & T. MEEK', box(0.75, 4.05, 3.55, 4.42), { out: 0.1 }), 'letters 2': letters('painted', 'ELEVATOR', box(5, 3.84, 8.45, 4.28), { out: 0.1 }),
      ...dormer(FRONT),
    },
    plan: [
      {
        wall: 'corner', to: [m(WIDE), m(CUT)],
        parts: {
          ...rich(SLANT, [2.68, 6.56, 10.44, 14.32]), ...ground(SLANT, [2.95, 7.5, 9.95], [[12.55, 15.4, 3.6]]),
          'side door': opening('doorway', 0, m(12.55), 0, m(15.4), m(3.6)), 'side door lintel': block(m(12.3), m(3.6), m(15.65), m(4.12), 0.06), ...dormer(SLANT),
        },
      },
      {
        wall: 'right', to: [m(WIDE), m(LONG)],
        parts: {
          ...withSills({ ...plain('south window', [4.07, 14.35], 0.92, [[0, 1.45, 3.2], [1, 5.95, 7.85]]), ...plain('south window', [4.07, 9.12, 14.35], 0.92, [[2, 9.95, 11.85], [3, 13.95, 15.85]]) }),
          'loading door': opening('arched loading door', 1, m(8.15), m(4.75), m(10.2), m(8.28), m(1)), 'south door': opening('arched cart door', 0, m(8.12), 0, m(10.25), m(3.88), m(1)),
        },
      },
      { wall: 'back', to: [m(STEP), m(LONG)] },
      {
        wall: 'left rear', to: [m(STEP), m(CUT + 0.05)],
        parts: {
          ...withSills(plain('north window', [38.6, 43.85], 0.95, [[2, 8.7, 10.8], [3, 12.7, 14.8]])), ...withSills(plain('north window', [38.6], 0.95, [[0, 0.95, 2.6], [1, 4.3, 6.3]])),
          'north loading door': opening('arched loading door', 1, m(43.1), m(3.6), m(44.6), m(7), m(0.75)),
          ...Object.fromEntries(([['J. & T. MEEK', 12.1, 14.4], ['MILLERS', 10, 8.4], ['GRAIN & SEED', 7.9, 14.4], ['MERCHANTS', 5.8, 12]] as const).map(([text, v, long], i) => [`letters ${i + 1}`, { is: 'letters', style: 'painted', text, box: box(13.4 - long / 2, v, 13.4 + long / 2, v + 1.3) } satisfies FrontPart])),
        },
      },
      { wall: 'step', to: [0, m(CUT + 0.05)] },
      { wall: 'left', to: [0, 0], parts: withSills({ ...plain('north front window', [3.35, 6.1, 8.85, 11.6], 0.95, [[1, 5.4, 7.4], [2, 9.3, 11.4], [3, 13.1, 15.2]]), ...plain('north front window', [3.35, 6.1, 8.85, 11.6], 0.9, [[0, 1.6, 2.7]]) }) },
    ],
  };
})();
