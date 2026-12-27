// The Bank of New Zealand, Thames Street and Itchen Street (built 1877-78 for the Colonial Bank; List 2279). What is said of every place and size: kit.ts.
import { along, block, keys, letters, many, moulding, opening, pilasters, teeth, type Box, type Breaks, type FrontPart, type MeasuredFront, type Parts, type Span } from './kit';

/**
 * One ground floor runs along both streets under one cornice and one parapet; over the corner stands an upper floor. So there are three bodies: the corner of two
 * floors, the strong-room wing north of it on Thames Street, and the row of offices east of it on Itchen Street (1881). Their fronts are put together here from the
 * same pieces. The porch on Thames Street stands on detached pillars (Oamaru Mail, 27 November 1877). Read in metres off three street views and the archive's photograph (REF-057, tools/measure/bank-nz.json); heights from the footpath.
 */
/** Metres of a wall into shares of the building's own front, `front` metres long. */
function words(front: number) {
  const m = (metres: number) => metres / front;
  const box = (x0: number, y0: number, x1: number, y1: number): Box => [m(x0), m(y0), m(x1), m(y1)];
  const mid = (x: number, wide: number, y0: number, y1: number): Box => box(x - wide / 2, y0, x + wide / 2, y1);
  return { m, box, mid };
}

/** Width of a cut-stone pier and of the plain ones over it, and how far what lies on them breaks forward. */
const [PIER, SHAFT, STEP] = [0.55, 0.38, 0.15];
/** Half an arched opening, its ring, foot and head. */
const [HALF, RING, SILL, HEAD, DOOR] = [0.64, 0.31, 1.26, 4.656, 4.33];

interface Wall {
  long: number;
  /** Middles of the piers; two nearer than a metre share a pedestal. */
  piers: readonly number[];
  windows: readonly number[];
  doors?: readonly number[];
  /** Top of their arches: lower than the windows' on Thames Street. */
  low?: true;
  gate?: number;
  /** Stretches without an arch: the shopfronts. */
  open?: readonly Span[];
  /** The porch: from, to, and how far it stands forward, m. */
  porch?: readonly [from: number, to: number, by: number];
  /** The end of the wall is another body's beginning: no corner there. */
  joined?: { left?: true; right?: true };
}
/** Pairs and single piers as stretches of the wall, `clear` wider than their stones. */
const groups = (piers: readonly number[], width: number, clear: number, long: number): Span[] => {
  const out: [number, number][] = [];
  for (const p of piers) {
    const last = out[out.length - 1];
    if (last && p - width / 2 - last[1] < 0.4) last[1] = p + width / 2;
    else out.push([p - width / 2, p + width / 2]);
  }
  return out.map(([a, b]) => [Math.max(0, a - clear), Math.min(long, b + clear)] as const);
};

function groundFloor(front: number, { long, piers, windows, doors = [], low, gate, open = [], porch, joined = {} }: Wall): Parts {
  const { m, box, mid } = words(front);
  const shut = (p: FrontPart): FrontPart => (p.is === 'moulding' && (joined.left || joined.right) ? { ...p, turned: undefined } : p);
  const run = (profile: Parameters<typeof along>[0], y0: number, y1: number, out: number, by: Breaks, shadow?: true): FrontPart => shut(along(profile, m(y0), m(y1), out, by, [0, m(long)], { shadow }));
  /** The porch stands so far out that whatever lies on the piers beside it stays behind it. */
  const breaks = (clear: number): Breaks => [...groups(piers, PIER, clear, long).map(([a, b]) => [m(a), m(b), STEP] as const), ...(porch ? [[m(porch[0] - clear), m(porch[1] + clear), porch[2]] as const] : [])].sort((a, b) => a[0] - b[0]);
  const inPorch = (x: number) => !!porch && x > porch[0] && x < porch[1];
  const arches = [...windows.map((x) => ({ x, name: `window ${windows.indexOf(x) + 1}`, foot: SILL, head: HEAD })), ...doors.map((x, i) => ({ x, name: `door ${i + 1}`, foot: 0, head: low ? DOOR : HEAD })), ...(gate ? [{ x: gate, name: 'gate', foot: 0, head: HEAD }] : [])];
  const holes = [...doors, ...(gate ? [gate] : [])].map((x) => [x - HALF, x + HALF] as const).concat(open).sort((a, b) => a[0] - b[0]);
  const walls: Span[] = [0, ...holes.map((h) => h[1])].map((a, i) => [a, holes[i]?.[0] ?? long] as const);
  return {
    ...Object.assign({}, ...arches.map(({ x, name, foot, head }): Parts => {
      const spring = head - HALF;
      const r = HALF + RING;
      return {
        [name]: opening(foot ? 'arched window' : name === 'gate' ? 'arched cart door' : 'closed doors', 0, m(x - HALF), m(foot), m(x + HALF), m(head), m(HALF)),
        [`${name} arch`]: { is: 'arch moulding', profile: 'archivolt', box: box(x - r, spring, x + r, spring + r), ring: m(RING), out: 0.1 },
        ...many(`${name} strip`, [-1, 1], (k) => block(m(x + k * (HALF + RING / 2) - RING / 2), m(foot || 0.5), m(x + k * (HALF + RING / 2) + RING / 2), m(spring - 0.2), 0.06)),
        ...many(`${name} impost`, [-1, 1], (k) => moulding('impost', mid(x + k * (HALF + RING / 2 + 0.03), RING + 0.1, spring - 0.21, spring), 0.13)),
        ...keys(`${name} key`, [m(x)], m(0.44), m(head), m(5.18), 0.16, false),
        [`${name} stones`]: { is: 'wedges', box: mid(x, r * 4, spring, spring + r + 0.6), joints: ([[14, 0.32], [36, 0.42], [58, 0.4], [76, 0.24]] as const).map(([deg, more]) => [deg, m(r + 0.01), m(r + more)] as const), out: 0.022, face: 'plain', margin: 0 },
        ...(foot ? { [`${name} sill`]: moulding('cap', mid(x, HALF * 2 + 0.5, foot - 0.16, foot), 0.12, { turned: undefined }), [`${name} transom`]: { is: 'timber', box: box(x - HALF, 3.72, x + HALF, 3.96), out: -0.12, slim: true }, [`${name} mullion`]: { is: 'timber', box: mid(x, 0.07, foot, 3.72), out: -0.13, slim: true } } : {}),
      };
    })),
    ...pilasters('pier', piers.filter((x) => !inPorch(x)).map((x) => [m(x - PIER / 2), m(x + PIER / 2)] as const), m(1.45), m(5.2), { out: 0.17, cap: m(0.16), capProfile: 'impost', courses: 11 }),
    ...many('pedestal', groups(piers.filter((x) => !inPorch(x)), PIER, 0.05, long), ([a, b]) => block(m(a), 0, m(b), m(1.4), 0.24)),
    ...many('pedestal foot', groups(piers.filter((x) => !inPorch(x)), PIER, 0.05, long), ([a, b]) => shut(moulding('plinth', box(a, 0, b, 0.55), 0.38, { on: 0.24 }))),
    ...many('pedestal cap', groups(piers.filter((x) => !inPorch(x)), PIER, 0.05, long), ([a, b]) => shut(moulding('neck', box(a, 1.38, b, 1.48), 0.27, { on: 0.24 }))),
    ...many('plinth', walls, ([a, b]) => shut(along('plinth', 0, m(0.5), 0.12, undefined, [m(a), m(b)]))),
    ...many('sill course', walls, ([a, b]) => along('neck', m(1.02), m(1.12), 0.05, undefined, [m(a), m(b)], { turned: undefined })),
    architrave: run('architrave', 5.2, 5.45, 0.09, breaks(0.03)), 'string bed': run('plain', 5.66, 5.78, 0.08, breaks(0.02)),
    'string dentils': teeth(m(5.78), m(5.9), m(0.17), 0.09, 0.05, breaks(0.02), [0, m(long)]), 'string course': run('crown', 5.88, 6.08, 0.34, breaks(0.06), true),
    ...many('low pedestal', groups(piers.filter((x) => !inPorch(x)), PIER, -0.02, long), ([a, b]) => block(m(a), m(6.05), m(b), m(7.05), STEP)),
    'string coping': run('cap', 7.02, 7.28, 0.13, breaks(0.03)),
  };
}

/** Piers of the porch, laid in courses, and the beam over them that carries the balcony. */
function porchParts(front: number, middles: readonly number[], from: number, to: number, by: number): Parts {
  const { m, box, mid } = words(front);
  const high = (5.04 - 1.45) / 11;
  const solid = (b: Box, out: number): FrontPart => ({ is: 'block', box: b, out, back: 0 });
  return {
    ...many('porch pier', middles, (x) => solid(mid(x, 0.56, 0, 5.2), by - 0.05)),
    ...Object.assign({}, ...middles.map((x, k) => many(`porch pier ${k + 1} course`, Array.from({ length: 11 }, (_, i) => 1.45 + i * high), (y) => solid(mid(x, 0.64, y + 0.018, y + high - 0.018), by)))),
    ...many('porch pedestal', middles, (x) => solid(mid(x, 0.74, 0, 1.4), by + 0.05)), ...many('porch pedestal foot', middles, (x) => moulding('plinth', mid(x, 0.74, 0, 0.55), by + 0.2, { on: by + 0.05 })),
    ...many('porch pedestal cap', middles, (x) => moulding('neck', mid(x, 0.74, 1.38, 1.48), by + 0.08, { on: by + 0.05 })),
    ...many('porch cap', middles, (x) => moulding('impost', mid(x, 0.64, 5.04, 5.2), by + 0.08, { on: by })),
    'porch beam': solid(box(from, 5.2, to, 7.05), by), 'porch panel': { is: 'frame', box: box(from + 0.78, 6.22, to - 0.78, 6.95), rim: m(0.07), from: by, out: 0.03 },
    'porch step': solid(box(from + 0.6, -0.4, to - 0.6, 0.02), by - 0.1),
  };
}

interface Upper {
  long: number;
  piers: readonly number[];
  windows: readonly number[];
  /** The middle of the wall that stands forward with the bank's name. */
  forward?: Span;
}
function upperFloor(front: number, { long, piers, windows, forward }: Upper): Parts {
  const { m, box, mid } = words(front);
  const outer = forward ? piers.filter((x) => x < forward[0] || x > forward[1]) : piers;
  const breaks = (clear: number): Breaks => [...groups(outer, SHAFT, clear, long).map(([a, b]) => [m(a), m(b), STEP] as const), ...(forward ? [[m(forward[0] - clear), m(forward[1] + clear), STEP + 0.08] as const] : [])].sort((a, b) => a[0] - b[0]);
  const run = (profile: Parameters<typeof along>[0], y0: number, y1: number, out: number, by: Breaks, shadow?: true): FrontPart => along(profile, m(y0), m(y1), out, by, [0, m(long)], { shadow });
  const pairs = groups(piers, SHAFT, 0.14, long);
  /** Imposts run from each arch to the next pier. */
  const free = [...piers].map((x) => [x - SHAFT / 2, x + SHAFT / 2] as const).concat(windows.map((x) => [x - HALF, x + HALF] as const)).sort((a, b) => a[0] - b[0]);
  const imposts = free.slice(1).map(([b], i) => [free[i][1], b] as const).filter(([a, b]) => b - a > 0.45);
  return {
    ...Object.assign({}, ...windows.map((x, i): Parts => {
      const [name, spring, r] = [`upper window ${i + 1}`, 10.27 - HALF, HALF + 0.34];
      return {
        [name]: opening('arched window', 1, m(x - HALF), m(7.13), m(x + HALF), m(10.27), m(HALF)),
        [`${name} arch`]: { is: 'arch moulding', profile: 'archivolt', box: box(x - r, spring, x + r, spring + r), ring: m(0.34), out: 0.12 },
        ...many(`${name} strip`, [-1, 1], (k) => block(m(x + k * (HALF + 0.15) - 0.15), m(7.28), m(x + k * (HALF + 0.15) + 0.15), m(spring - 0.24), 0.06)),
        ...keys(`${name} key`, [m(x)], m(0.36), m(10.27), m(10.74), 0.19, false),
      };
    })),
    ...many('upper impost', imposts, ([a, b]) => moulding('impost', box(a, 9.39, b, 9.63), 0.12, { turned: undefined })),
    ...pilasters('upper pilaster', piers.map((x) => [m(x - SHAFT / 2), m(x + SHAFT / 2)] as const), m(7.28), m(10.95), { out: 0.16, base: m(0.17), cap: m(0.25), capital: 'ionic', wide: m(0.56) }),
    'upper architrave': run('architrave', 10.93, 11.05, 0.15, breaks(0.04)),
    'upper wall': { is: 'block', box: box(0, 10.9, long, 11.9), out: 0.05, back: 0.4 }, ...many('upper wall forward', breaks(0), ([a, b, by]) => ({ is: 'block', box: [a, m(11.02), b, m(11.9)], out: 0.05 + by, back: 0 })),
    dentils: teeth(m(11.33), m(11.45), m(0.14), 0.1, 0.05, breaks(0.03), [0, m(long)]),
    brackets: { is: 'row', shape: 'modillion', box: box(0.02, 11.47, long - 0.02, 11.6), every: m(0.42), wide: m(0.18), from: 0.05, deep: 0.36, breaks: breaks(0.05) },
    cornice: run('crown', 11.59, 11.86, 0.55, breaks(0.1), true),
    parapet: { is: 'block', box: box(0, 11.84, long, 12.72), out: 0.015, back: 0.36 }, 'parapet coping': along('cap', m(12.7), m(12.95), 0.14, pairs.map(([a, b]) => [m(a), m(b), 0.12] as const), [0, m(long)]),
    ...many('parapet pedestal', pairs, ([a, b]) => ({ is: 'block', box: box(a, 11.84, b, 12.72), out: 0.13, back: 0.1 })),
    ...many('parapet cap', pairs, ([a, b]) => ({ is: 'block', box: box(a + 0.12, 12.94, b - 0.12, 13.08), out: 0.1, back: 0.34 })),
    // Between the two pedestals of a pair a slot was left open: dark on the archive's photograph, walled up since.
    ...many('parapet slot', pairs.filter(([a, b]) => b - a > 0.9), ([a, b]) => ({ is: 'shade', box: mid((a + b) / 2, 0.24, 12.18, 12.7), out: 0.14 })),
  };
}

/** Thames Street is 14.0 m long, Itchen Street 39.7; the upper floor ends at 13.35. */
const [CORNER, SIDE, WING, ROW] = [14, 13.35, 5.2, 26.35];
const [PORCH, OUT]: readonly [Span, number] = [[5.33, 8.62], 0.95];


/** The corner of two floors. Its middle on Thames Street is a mirror of itself. */
export const BANK_OF_NEW_ZEALAND: MeasuredFront = (() => {
  const { m, mid } = words(CORNER);
  const mirror = (left: readonly number[]): number[] => [...left, ...left.map((x) => CORNER - x).reverse()];
  const windows = [2.6, 11.4];
  return {
    record: 'bank-nz', read: true, levels: [0, m(6.4), m(10.95)], reveal: m(0.2),
    assumed: 'the walls behind and to the north, which no picture shows',
    parts: {
      ...groundFloor(CORNER, { long: CORNER, piers: mirror([0.5, 1.15, 3.8, 4.42, 5.66]), windows, doors: [7], low: true, porch: [...PORCH, OUT] }),
      ...porchParts(CORNER, [5.66, 8.29], ...PORCH, OUT),
      ...upperFloor(CORNER, { long: CORNER, piers: mirror([0.58, 1.22, 3.86, 4.47, 5.72]), windows: [2.6, 7, 11.4], forward: [4.2, 9.8] }),
      letters: letters('raised', 'BANK OF NEW ZEALAND', mid(7, 4.75, 11.09, 11.3), { out: 0.05 + STEP + 0.08 }),
    },
    plan: [
      {
        wall: 'right', to: [1, m(SIDE)],
        parts: {
          ...groundFloor(CORNER, { long: SIDE, piers: [0.29, 0.95, 3.8, 6.63, 9.45, 12.27, 12.93], windows: [2.4, 5.18, 7.98], doors: [10.82] }),
          ...upperFloor(CORNER, { long: SIDE, piers: [0.28, 0.93, 3.77, 6.6, 9.43, 12.2, 12.88], windows: [2.4, 5.18, 7.98, 10.82] }),
        },
      },
      { wall: 'back', to: [0, m(SIDE)] },
      { wall: 'left', to: [0, 0] },
    ],
  };
})();

/** The strong-room wing on Thames Street: a wedge, cut by the line of the railway (the insurers' plan of 1911, REF-033). */
export const BANK_STRONG_ROOM: MeasuredFront = (() => {
  const { m } = words(WING);
  return {
    record: 'bank-nz-wing', read: true, levels: [0, m(5.2)], reveal: m(0.2), assumed: 'its slanted side to the railway, blind on the plan of 1911',
    parts: {
      'low wall': { is: 'block', box: [0, m(5.15), 1, m(7.05)], out: 0, back: 0.4 },
      ...groundFloor(WING, { long: WING, piers: [0.29, 0.87, 3.32], windows: [2.11], doors: [4.57], low: true, joined: { right: true } }),
    },
    plan: [{ wall: 'right', to: [1, m(9.8)] }, { wall: 'back', to: [m(WING - 2.9), m(9.8)] }, { wall: 'left', to: [0, 0] }],
  };
})();

/** The row on Itchen Street, places from its own west end. */
export const BANK_ROW: MeasuredFront = (() => {
  const { m, box } = words(ROW);
  const at = (xs: readonly number[]) => xs.map((x) => x - SIDE);
  const shops: Span[] = [[29.85, 33.35], [34.4, 38.1]].map(([a, b]) => [a - SIDE, b - SIDE] as const);
  const [one, two] = shops;
  /** Window and door of a shop, one beside the other between timbers; `split`: where, m from its left end. */
  const shopfront = (n: number, [a, b]: Span, split: number, windowFirst: boolean): Parts => {
    const post = a + split;
    const [w, d] = windowFirst ? [[a, post], [post, b]] : [[post, b], [a, post]];
    const timber = (x0: number, y0: number, x1: number, y1: number, out = -0.1): FrontPart => ({ is: 'timber', box: box(x0, y0, x1, y1), out });
    return {
      [`shop window ${n}`]: opening('shop window', 0, m(w[0]), m(0.75), m(w[1]), m(4.95)), [`shop door ${n}`]: opening('shop doorway', 0, m(d[0]), m(0.05), m(d[1]), m(4.95)),
      ...many(`shop post ${n}`, [a + 0.06, post, b - 0.06], (x) => timber(x - 0.07, 0, x + 0.07, 5, x === post ? 0.03 : -0.1)), [`shop head ${n}`]: timber(a, 4.86, b, 5), [`shop transom ${n}`]: timber(a, 3.55, b, 3.75, -0.08),
      [`shop riser ${n}`]: timber(w[0], 0, w[1], 0.76, 0.02),
    };
  };
  return {
    record: 'bank-nz-row', read: true, levels: [0, m(5.2)], reveal: m(0.2),
    assumed: 'how the two shopfronts at the east end, dark bays on a photograph of about 1912 (Waitaki 100128), were divided: after those of today; the walls behind',
    parts: {
      'low wall': { is: 'block', box: box(0, 5.15, ROW, 7.05), out: 0, back: 0.4 },
      ...groundFloor(ROW, { long: ROW, piers: at([15.5, 17.8, 18.43, 21, 23.6, 26.2, 28.6, 29.25, 33.8, 38.6, 39.3]), windows: at([16.65, 19.73, 24.9, 27.49]), doors: at([22.3]), gate: 14.07 - SIDE, open: shops, joined: { left: true } }),
      ...shopfront(1, one, 1.9, true), ...shopfront(2, two, 1.45, false),
    },
    plan: [{ wall: 'right', to: [1, m(6.5)] }, { wall: 'back', to: [0, m(14.3)] }, { wall: 'left', to: [0, 0] }],
  };
})();
