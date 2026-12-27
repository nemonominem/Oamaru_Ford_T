// The Town Hall and Opera House, Thames Street (1907). What is said of every place and size: kit.ts.
import { along, block, frame, keys, letters, many, moulding, opening, ornament, pilasters, teeth, wide, type Box, type Breaks, type FrontPart, type MeasuredFront, type Parts, type Span } from './kit';

/**
 * 0 and 1 are the outer edges of the rusticated pilasters at both ends, 28.45 m apart: the outermost plane of the front. The building reaches 0.0325 further
 * on both sides (30.3 m in all, its outline today). The wall between the pilasters of the long bays lies 0.0268 of the measure behind that plane, and all distances
 * out (m) count from it. Read on one photograph of the whole front and four closer ones from the same stand (tools/measure/opera-house.json); left and right are
 * alike, so that each plane's depth comes from the place where the two halves meet as mirror images.
 */
export const OPERA_HOUSE: MeasuredFront = (() => {
  const W = 0.0268;
  const WALL: Span = [-0.0325, 1.0325];
  /** What ends at an opening stops a finger's breadth before its edge: two faces in one plane flicker. */
  const CLEAR = 0.0006;
  /** How far each plane stands before the wall, m: rusticated pilasters, the two steps back beside them, wall and mouldings of the end blocks, of the middle, small pilasters of the long bays. */
  const [PIER, STEP_1, STEP_2, BLOCK, BLOCK_BAND, MIDDLE, MIDDLE_BAND, ORDER] = [0.76, 0.57, 0.38, 0.29, 0.5, 0.14, 0.39, 0.15];
  const mirror = ([a, b]: Span): Span => [1 - b, 1 - a];
  const both = (spans: readonly Span[]): Span[] => [...spans, ...[...spans].reverse().map(mirror)];
  const piers = both([[0, 0.025], [0.1145, 0.139], [0.399, 0.4265]]);
  const first = both([[0.139, 0.1465], [0.3915, 0.399]]);
  const second = both([[0.1465, 0.154], [0.384, 0.3915]]);
  /** Windows of the long bays by their middles, the pilasters between them, and the halves of pilasters at their ends. */
  const bays = [0.1925, 0.2682, 0.3439, 0.6561, 0.7318, 0.8075];
  const order = both([[0.154, 0.1638], [0.2208, 0.2395], [0.2967, 0.315], [0.3725, 0.384]]);
  const ends = [0.0695, 0.9305];
  const blocks = both([[0.025, 0.1145]]);

  /** Mouldings run the whole length; they step forward over whatever stands forward. `low`: only as far as the band itself does. */
  const steps: Breaks = [
    ...piers.map(([a, b]) => [a, b, PIER - ORDER] as const), ...first.map(([a, b]) => [a, b, STEP_1 - ORDER] as const), ...second.map(([a, b]) => [a, b, STEP_2 - ORDER] as const),
    ...blocks.map(([a, b]) => [a, b, BLOCK_BAND - ORDER] as const), [0.4265, 0.5735, MIDDLE_BAND - ORDER], [WALL[0], 0, BLOCK - ORDER], [1, WALL[1], BLOCK - ORDER],
  ];
  const run = (profile: Parameters<typeof along>[0], v0: number, v1: number, more: number, shadow?: true) => along(profile, v0, v1, ORDER + more, steps, WALL, { on: ORDER, shadow });
  /** Solid stone behind those mouldings, from v0 to v1. */
  const solid = (name: string, v0: number, v1: number, middle = true): Parts => ({
    ...many(`${name} pier`, piers, ([a, b]) => block(a, v0, b, v1, PIER)), ...many(`${name} step`, first, ([a, b]) => block(a, v0, b, v1, STEP_1)), ...many(`${name} second step`, second, ([a, b]) => block(a, v0, b, v1, STEP_2)),
    ...many(`${name} block`, blocks, ([a, b]) => block(a, v0, b, v1, BLOCK_BAND)), ...(middle ? { [`${name} middle`]: block(0.4265, v0, 0.5735, v1, MIDDLE_BAND) } : {}), ...many(`${name} long`, both([[0.154, 0.384]]), ([a, b]) => block(a, v0, b, v1, ORDER)),
  });

  const half = 0.0205;
  const blockHalf = 0.0232;
  const lower = (c: number, h: number): Box => [c - h, 0.0705, c + h, 0.156];
  const upper = (c: number, h: number): Box => [c - h, 0.244, c + h, 0.3335];
  /** Frames of today's sashes: a light over a transom, two tall panes, and below them one low one on the ground floor, two on the upper. Transoms are the frame's green, the thin bars the sash's red. */
  const joinery = (name: string, [a, v0, b, v1]: Box, bars: readonly number[], out: number, small: boolean): Parts => {
    const c = (a + b) / 2;
    return {
      ...many(`${name} transom`, bars, (v) => ({ is: 'timber', box: [a, v - 0.0016, b, v + 0.0016], out, slim: true })), [`${name} bar`]: { is: 'timber', box: [c - 0.0009, small ? bars[0] : v0, c + 0.0009, small ? bars[1] : v1], out: out - 0.01, sash: true },
      ...(small ? many(`${name} small bar`, [1, 2, 3, 4], (k) => ({ is: 'timber', box: wide(a + ((b - a) * k) / 5, 0.0011, bars[1], v1), out: out - 0.01, sash: true })) : {}), [`${name} sill`]: { is: 'timber', box: [a, v0, b, v0 + 0.0032], out, slim: true },
    };
  };
  /** Stone over a window of the ground floor: a band, a frieze, a cornice on two small blocks, and a pointed pediment. `on`: the wall it stands on, m. */
  const lowerHead = (name: string, c: number, h: number, on: number): Parts => {
    const e = h + 0.0035;
    return {
      [`${name} strip 1`]: block(c - e, 0.0675, c - h - CLEAR, 0.157, on + 0.05), [`${name} strip 2`]: block(c + h + CLEAR, 0.0675, c + e, 0.157, on + 0.05),
      [`${name} band`]: moulding('neck', [c - e, 0.157, c + e, 0.16], on + 0.09, { on }), [`${name} frieze`]: block(c - e, 0.1595, c + e, 0.169, on + 0.05),
      [`${name} cornice`]: moulding('impost', [c - e, 0.1665, c + e, 0.1715], on + 0.24, { on: on + 0.05, back: 0.05, shadow: true }), ...many(`${name} block`, [-1, 1], (s) => block(c + s * h - 0.0032, 0.1595, c + s * h + 0.0032, 0.167, on + 0.11)),
      [`${name} foot`]: block(c - e, 0.1715, c + e, 0.1835, on + 0.05), ...many(`${name} foot cap`, [-1, 1], (s) => moulding('cap', wide(c + s * h, 0.0085, 0.1825, 0.1855), on + 0.17, { on: on + 0.05 })),
      [`${name} field`]: { is: 'outline', points: [[c - e, 0.183], [c, 0.1945], [c + e, 0.183]], foot: 0.1825, out: on + 0.05, back: 0 },
      [`${name} pediment`]: { is: 'triangle', profile: 'crown', box: [c - e, 0.183, c + e, 0.1975], rim: 0.0036, out: on + 0.24 },
    };
  };
  /** Stone over a window of the upper floor: band, frieze and cornice as below, then a shield under a hood that rises to a round over it, and a key stone through its top. */
  const upperHead = (name: string, c: number, h: number, on: number): Parts => {
    const e = h + 0.0035;
    return {
      [`${name} strip 1`]: block(c - e, 0.2415, c - h - CLEAR, 0.3345, on + 0.05), [`${name} strip 2`]: block(c + h + CLEAR, 0.2415, c + e, 0.3345, on + 0.05),
      [`${name} band`]: moulding('neck', [c - e, 0.3345, c + e, 0.3375], on + 0.09, { on }), [`${name} frieze`]: block(c - e, 0.337, c + e, 0.3465, on + 0.05),
      [`${name} cornice`]: moulding('impost', [c - e, 0.3445, c + e, 0.3505], on + 0.24, { on: on + 0.05, back: 0.05, shadow: true }), ...many(`${name} block`, [-1, 1], (s) => block(c + s * h - 0.0032, 0.337, c + s * h + 0.0032, 0.345, on + 0.11)),
      [`${name} panel`]: block(c - e, 0.3505, c + e, 0.3655, on + 0.05), [`${name} shield`]: ornament('shield', wide(c, 0.0365, 0.3505, 0.3645), 0.24, on + 0.045),
      ...many(`${name} hood end`, [-1, 1], (s) => moulding('cap', [Math.min(c + s * 0.0125, c + s * e), 0.364, Math.max(c + s * 0.0125, c + s * e), 0.3685], on + 0.2, { on: on + 0.05, back: 0.05 })),
      [`${name} hood field`]: { is: 'arch', box: [c - 0.0125, 0.3655, c + 0.0125, 0.3725], ring: 0.0069, out: on + 0.05 },
      [`${name} hood`]: { is: 'arch moulding', profile: 'cap', box: [c - 0.0148, 0.364, c + 0.0148, 0.3755], ring: 0.0042, out: 0.2, base: on },
      ...keys(`${name} key`, [c], 0.0082, 0.3655, 0.379, on + 0.28, false),
    };
  };
  /** Outline of a wall that stands forward, with one level opening. */
  const holed = (name: string, [a, v0, b, v1]: Box, [c, w0, d, w1]: Box, out: number): Parts => ({
    [`${name} left`]: block(a, v0, c, v1, out), [`${name} right`]: block(d, v0, b, v1, out), [`${name} under`]: block(c, v0, d, w0, out), [`${name} over`]: block(c, w1, d, v1, out),
  });
  const [lowBars, highBars] = [[0.1, 0.1355], [0.267, 0.307]];
  const inWall = -0.012 * 28.45 + 0.05;

  // Two lights at the sides of a wider one, on pilasters.
  const triple: Box[] = [[0.4465, 0.244, 0.4685, 0.3335], [0.4795, 0.244, 0.5205, 0.3335], [0.5315, 0.244, 0.5535, 0.3335]];
  const posts: Span[] = [[0.434, 0.4465], [0.4685, 0.4795], [0.5205, 0.5315], [0.5535, 0.566]];

  // The round tops: one over each end, a higher one with a round window over the entrance.
  const lowTop = (name: string, c: number): Parts => {
    const [l, r]: Span[] = [[c - 0.0535, c - 0.0385], [c + 0.0385, c + 0.0535]];
    return {
      [`${name} wall`]: { is: 'block', box: [c - 0.05, 0.417, c + 0.05, 0.4965], out: BLOCK_BAND, back: 0.9 }, ...many(`${name} post`, [l, r], ([a, b]) => ({ is: 'block', box: [a, 0.417, b, 0.4965], out: PIER, back: 0.9 })),
      [`${name} panel`]: frame(wide(c, 0.06, 0.4385, 0.465), 0.0025, BLOCK_BAND, 0.05), [`${name} panel cap`]: moulding('cap', wide(c, 0.05, 0.4625, 0.4665), BLOCK_BAND + 0.12, { on: BLOCK_BAND }),
      ...many(`${name} post cap`, [l, r], ([a, b]) => moulding('impost', [a, 0.4735, b, 0.477], PIER + 0.1, { on: PIER, back: 0.9 })),
      [`${name} teeth`]: teeth(0.4845, 0.488, 0.0031, 0.1, BLOCK_BAND, [[l[0], l[1], PIER - BLOCK_BAND], [r[0], r[1], PIER - BLOCK_BAND]], [l[0] - 0.002, r[1] + 0.002]),
      [`${name} cornice`]: along('crown', 0.488, 0.4965, BLOCK_BAND + 0.34, [[l[0], l[1], PIER - BLOCK_BAND], [r[0], r[1], PIER - BLOCK_BAND]], [l[0], r[1]], { on: BLOCK_BAND, back: 0.9, shadow: true }),
      ...many(`${name} post head`, [l, r], ([a, b]) => ({ is: 'block', box: [a + 0.001, 0.4965, b - 0.001, 0.502], out: PIER + 0.1, back: 0.9 })),
      [`${name} field`]: { is: 'outline', points: arcOf(c, 0.044, 0.4965, 0.0195), foot: 0.496, out: BLOCK_BAND, back: 0.9 },
      [`${name} round`]: { is: 'arch moulding', profile: 'crown', box: [c - 0.0505, 0.4965, c + 0.0505, 0.5215], ring: 0.0075, out: PIER + 0.34 - BLOCK_BAND, base: BLOCK_BAND },
      // Low blocks step down from it to both sides.
      ...many(`${name} shoulder`, [-1, 1], (s) => ({ is: 'block', box: [Math.min(c + s * 0.0535, c + s * 0.0695), 0.417, Math.max(c + s * 0.0535, c + s * 0.0695), 0.459], out: STEP_2, back: 0.7 })), ...many(`${name} shoulder cap`, [-1, 1], (s) => moulding('cap', [Math.min(c + s * 0.0535, c + s * 0.0695), 0.4575, Math.max(c + s * 0.0535, c + s * 0.0695), 0.4625], STEP_2 + 0.12, { on: STEP_2, back: 0.7 })),
      ...many(`${name} end`, [-1, 1], (s) => ({ is: 'block', box: [Math.min(c + s * 0.0695, c + s * 0.0835), 0.417, Math.max(c + s * 0.0695, c + s * 0.0835), 0.4525], out: BLOCK, back: 0.7 })), ...many(`${name} end cap`, [-1, 1], (s) => moulding('cap', [Math.min(c + s * 0.0695, c + s * 0.0835), 0.451, Math.max(c + s * 0.0695, c + s * 0.0835), 0.456], BLOCK + 0.12, { on: BLOCK, back: 0.7 })),
    };
  };
  function arcOf(c: number, h: number, foot: number, rise: number): [number, number][] {
    const r = (h * h + rise * rise) / (2 * rise);
    const a = Math.asin(h / r);
    return Array.from({ length: 13 }, (_, i) => { const t = -a + (2 * a * i) / 12; return [c + Math.sin(t) * r, foot + rise - r + Math.cos(t) * r]; });
  }
  const topPosts: Span[] = [[0.4355, 0.4495], [0.5505, 0.5645]];
  const O = { v: 0.4845, r: 0.0325 };
  /** A point round the round window: `deg` against the clock from its right side. */
  const round = (deg: number, r: number): [number, number] => [0.5 + Math.cos((deg * Math.PI) / 180) * r, O.v + Math.sin((deg * Math.PI) / 180) * r];
  const sweep = (from: number, to: number, r: number): [number, number][] => Array.from({ length: 7 }, (_, i) => round(from + ((to - from) * i) / 6, r));
  /** The wall round it, closed over its middle by a cut that nobody sees. */
  const pierced = (): [number, number][] => [[0.4495, O.v], [0.4495, 0.536], [0.5505, 0.536], [0.5505, 0.417], [0.4495, 0.417], [0.4495, O.v - 0.0001], ...Array.from({ length: 33 }, (_, i) => round(-179.99 + (359.98 * i) / 32, O.r))];
  const highTop: Parts = {
    'top wall': { is: 'plate', points: pierced(), out: MIDDLE_BAND, back: 0.5 }, 'top wall behind': { is: 'block', box: [0.44, 0.417, 0.56, 0.548], out: -0.3, back: 1.2 },
    'round window': { is: 'pane', box: [0.5 - O.r, O.v - O.r, 0.5 + O.r, O.v + O.r], rise: O.r, out: -0.22 },
    // A flat ring in six pieces between the stones.
    ...many('round window ring', [[52, 82], [98, 128], [142, 218], [232, 256], [284, 308], [-38, 38]] as const, ([a, b]) => ({ is: 'plate', points: [...sweep(a, b, 0.0435), ...sweep(b, a, 0.0475)], out: MIDDLE_BAND + 0.06, back: 0 })),
    // Stones round it, larger than the ring: one over, one under, four aslant.
    ...many('round window stone', [45, 135, 225, 315], (deg) => ({ is: 'plate', points: [round(deg - 6, O.r + 0.001), round(deg + 6, O.r + 0.001), round(deg + 6, 0.054), round(deg - 6, 0.054)], out: MIDDLE_BAND + 0.18, back: 0 })),
    'round window key': { is: 'plate', points: [round(94, O.r), round(97, 0.0515), round(83, 0.0515), round(86, O.r)], out: MIDDLE_BAND + 0.24, back: 0 }, 'round window foot': { is: 'plate', points: [round(262, O.r), round(278, O.r), [0.518, 0.45], [0.518, 0.4365], [0.482, 0.4365], [0.482, 0.45]], out: MIDDLE_BAND + 0.2, back: 0 },
    ...many('top post', topPosts, ([a, b]) => ({ is: 'block', box: [a - 0.0025, 0.417, b + 0.0025, 0.4635], out: PIER, back: 0.9 })), ...many('top post cap', topPosts, ([a, b]) => moulding('impost', [a - 0.0025, 0.4605, b + 0.0025, 0.468], PIER + 0.12, { on: PIER, back: 0.9 })),
    ...many('top pier', topPosts, ([a, b]) => ({ is: 'block', box: [a, 0.468, b, 0.5475], out: PIER - 0.04, back: 0.9 })), ...pilasters('top pilaster', topPosts, 0.4715, 0.5165, { out: PIER, on: PIER - 0.04, base: 0.009, flutes: 7 }),
    ...many('top capital', topPosts, ([a, b]) => ornament('ionic', [a - 0.002, 0.5085, b + 0.002, 0.5165], 0.26, PIER - 0.12)), ...many('top capital cap', topPosts, ([a, b]) => moulding('impost', [a, 0.517, b, 0.5225], PIER + 0.1, { on: PIER - 0.04, back: 0.9 })),
    'top frieze': { is: 'block', box: [0.4495, 0.533, 0.5505, 0.5475], out: MIDDLE_BAND, back: 0.9 }, 'top teeth': teeth(0.5375, 0.5405, 0.0031, 0.1, MIDDLE_BAND, topPosts.map(([a, b]) => [a, b, PIER - MIDDLE_BAND] as const), [0.4335, 0.5665]),
    'top cornice': along('crown', 0.5405, 0.5475, MIDDLE_BAND + 0.32, topPosts.map(([a, b]) => [a, b, PIER - MIDDLE_BAND] as const), [0.4355, 0.5645], { on: MIDDLE_BAND, back: 0.9, shadow: true }), ...many('top post head', topPosts, ([a, b]) => ({ is: 'block', box: [a, 0.5475, b, 0.5545], out: PIER + 0.12, back: 0.9 })),
    'top field': { is: 'outline', points: arcOf(0.5, 0.057, 0.5475, 0.03), foot: 0.547, out: MIDDLE_BAND, back: 0.9 }, 'top round': { is: 'arch moulding', profile: 'crown', box: [0.4355, 0.5475, 0.5645, 0.586], ring: 0.0095, out: PIER + 0.36 - MIDDLE_BAND, base: MIDDLE_BAND },
    'top round teeth': { is: 'teeth', box: [0.446, 0.5475, 0.554, 0.576], every: 0.0033, ring: 0.0026, out: 0.12, from: MIDDLE_BAND },
    'scroll 1': ornament('slopeLeft', [0.402, 0.4655, 0.4345, 0.522], 0.5, STEP_2 - 0.3), 'scroll 2': ornament('slopeRight', [0.5655, 0.4655, 0.598, 0.522], 0.5, STEP_2 - 0.3),
    ...many('scroll foot', both([[0.399, 0.433]]), ([a, b]) => ({ is: 'block', box: [a, 0.417, b, 0.4615], out: STEP_1, back: 0.7 })), ...many('scroll foot cap', both([[0.399, 0.433]]), ([a, b]) => moulding('cap', [a, 0.46, b, 0.4665], STEP_1 + 0.14, { on: STEP_1, back: 0.7 })),
    ...many('step post', both([[0.3845, 0.399]]), ([a, b]) => ({ is: 'block', box: [a, 0.417, b, 0.455], out: STEP_2, back: 0.7 })), ...many('step post cap', both([[0.3845, 0.399]]), ([a, b]) => moulding('cap', [a, 0.4535, b, 0.459], STEP_2 + 0.12, { on: STEP_2, back: 0.7 })),
  };

  /** Six steps go round three sides of a landing. The lowest one is 3.7 m before the pilasters; `front` counts back from there, m. */
  const tread = (k: number): FrontPart => ({ is: 'block', box: [0.3515 + 0.0115 * k, 0, 0.6485 - 0.0115 * k, 0.006 * (k + 1)], out: -0.29 * k, back: 4.4 });

  return {
    record: 'opera-house', read: true, levels: [0, 0.2305, 0.417], wall: WALL, before: W, reveal: 0.012,
    assumed: 'the name, cut in the two panels over the arch where today\'s painted boards hang; the doors; that the two lamps on the steps, there today, are of 1907, and that they are the town\'s own; side walls and back',
    portico: { by: 0.157, parts: { ...many('step', [0, 1, 2, 3, 4, 5], (k) => tread(k)), ...many('lamp', [0.418, 0.582], (u) => ({ is: 'street lamp', box: [u - 0.0065, 0.036, u + 0.0065, 0.189], from: -0.29 * 5 - 0.35 })) } },
    parts: {
      // Foot of the building: a sloped plinth, a plain wall, and a band on which all pilasters stand.
      ...solid('foot', 0, 0.0605, false), 'foot middle': block(0.4265, 0, 0.5735, 0.036, MIDDLE_BAND), ...many('foot of the arch', both([[0.4265, 0.434]]), ([a, b]) => block(a, 0.036, b, 0.0605, MIDDLE_BAND)), plinth: along('plinth', 0, 0.036, ORDER + 0.1, steps, [WALL[0], 0.4265], { on: ORDER }), 'plinth 2': along('plinth', 0, 0.036, ORDER + 0.1, steps, [0.5735, WALL[1]], { on: ORDER }),
      'foot band': along('impost', 0.056, 0.0605, ORDER + 0.1, steps, [WALL[0], 0.4365], { on: ORDER }), 'foot band 2': along('impost', 0.056, 0.0605, ORDER + 0.1, steps, [0.5635, WALL[1]], { on: ORDER }),
      // Long bays: three windows a floor between flat pilasters.
      ...many('window', bays, (c) => opening('fixed lights', 0, ...lower(c, half))), ...many('upper window', bays, (c) => opening('fixed lights', 1, ...upper(c, half))),
      ...Object.assign({}, ...bays.map((c, i): Parts => ({
        ...joinery(`window ${i + 1}`, lower(c, half), lowBars, inWall, true), ...lowerHead(`window ${i + 1}`, c, half, 0), ...joinery(`upper window ${i + 1}`, upper(c, half), highBars, inWall, false), ...upperHead(`upper window ${i + 1}`, c, half, 0),
      }))),
      ...pilasters('order', order, 0.0605, 0.2, { out: ORDER, base: 0.0065, cap: 0.0055, capProfile: 'impost' }), ...many('order ring', order, ([a, b]) => moulding('neck', [a, 0.1875, b, 0.19], ORDER + 0.04, { on: ORDER })),
      ...pilasters('upper order', order, 0.2365, 0.382, { out: ORDER, base: 0.0065, cap: 0.0085, capProfile: 'impost' }), ...many('upper order ring', order, ([a, b]) => moulding('neck', [a, 0.3665, b, 0.369], ORDER + 0.04, { on: ORDER })),
      ...many('first step', first, ([a, b]) => block(a, 0.0605, b, 0.4, STEP_1)), ...many('second step', second, ([a, b]) => block(a, 0.0605, b, 0.4, STEP_2)),
      // Both ends: one window a floor in a wall between two rusticated pilasters.
      ...many('corner', both([[WALL[0], 0]]), ([a, b]) => block(a, 0, b, 0.4, BLOCK)),
      ...Object.assign({}, ...ends.map((c, i): Parts => {
        const [a, b] = [c - 0.0445, c + 0.0445];
        return {
          [`end window ${i + 1}`]: { ...opening('fixed lights', 0, ...lower(c, blockHalf)), fore: 0.03 }, [`end upper window ${i + 1}`]: { ...opening('fixed lights', 1, ...upper(c, blockHalf)), fore: 0.03 },
          ...holed(`end wall ${i + 1}`, [a, 0.0605, b, 0.2], lower(c, blockHalf), BLOCK), ...holed(`end upper wall ${i + 1}`, [a, 0.2345, b, 0.382], upper(c, blockHalf), BLOCK),
          ...joinery(`end window ${i + 1}`, lower(c, blockHalf), lowBars, 0.08, true), ...joinery(`end upper window ${i + 1}`, upper(c, blockHalf), highBars, 0.08, false),
          ...lowerHead(`end window ${i + 1}`, c, blockHalf, BLOCK), ...upperHead(`end upper window ${i + 1}`, c, blockHalf, BLOCK),
        };
      })),
      // Rusticated pilasters: a carved panel for a capital below, scrolls over short flutes above.
      ...many('pier', piers, ([a, b]) => block(a, 0.0605, b, 0.2, PIER)), ...many('pier foot', piers, ([a, b]) => moulding('base', [a, 0.061, b, 0.0715], PIER + 0.1, { on: PIER })), ...many('pier joints', piers, ([a, b]) => ({ is: 'joints', box: [a, 0.0795, b, 0.1755], every: 0.0111, ring: 0, out: PIER, arches: [] })),
      ...many('pier ring', piers, ([a, b]) => moulding('neck', [a, 0.1795, b, 0.1825], PIER + 0.06, { on: PIER })), ...many('pier panel', piers, ([a, b]) => frame([a + 0.0012, 0.184, b - 0.0012, 0.196], 0.0012, PIER, 0.04)), ...many('pier carving', piers, ([a, b]) => ornament('crest', [a + 0.0028, 0.1855, b - 0.0028, 0.1945], 0.1, PIER)),
      ...many('upper pier', piers, ([a, b]) => block(a, 0.2345, b, 0.386, PIER)), ...many('upper pier foot', piers, ([a, b]) => moulding('base', [a, 0.2385, b, 0.2455], PIER + 0.1, { on: PIER })), ...many('upper pier joints', piers, ([a, b]) => ({ is: 'joints', box: [a, 0.2475, b, 0.3475], every: 0.0111, ring: 0, out: PIER, arches: [] })),
      ...many('upper pier ring', piers, ([a, b]) => moulding('neck', [a, 0.358, b, 0.3625], PIER + 0.06, { on: PIER })), ...pilasters('upper pier flutes', piers, 0.3625, 0.373, { out: PIER + 0.03, on: PIER, flutes: 11 }), ...many('upper pier capital', piers, ([a, b]) => ornament('ionic', wide((a + b) / 2, (b - a) * 1.2, 0.371, 0.3795), 0.24, PIER - 0.1)),
      // Middle: the arch between two roundels with the year, and three lights over it.
      door: opening('arched doorway', 0, 0.453, 0.036, 0.547, 0.1798, 0.047),
      'middle ground': { is: 'forward wall', box: [0.4265, 0.036, 0.5735, 0.2], out: MIDDLE, arches: [[0.5, 0.1328, 0.047 + CLEAR]] },
      'door arch': { is: 'arch moulding', profile: 'archivolt', box: [0.434, 0.1328, 0.566, 0.1988], ring: 0.006, out: 0.16, base: MIDDLE }, 'door stones': { is: 'wedges', box: [0.44, 0.1328, 0.56, 0.1928], joints: [0, 17, 34, 51, 68, 84].map((deg) => [deg, 0.047 + CLEAR, 0.0605] as const), out: MIDDLE + 0.09, face: 'plain', margin: 0 },
      ...many('door pier', both([[0.434, 0.453 - CLEAR]]), ([a, b]) => block(a, 0.036, b, 0.1255, MIDDLE + 0.09)), ...many('door impost', both([[0.434, 0.453 - CLEAR]]), ([a, b]) => moulding('impost', [a, 0.1255, b, 0.1335], MIDDLE + 0.2, { on: MIDDLE, turned: undefined })), ...many('door pier ring', both([[0.434, 0.453 - CLEAR]]), ([a, b]) => moulding('neck', [a, 0.1185, b, 0.121], MIDDLE + 0.12, { on: MIDDLE + 0.09, turned: undefined })),
      'door transom': { is: 'timber', box: [0.453, 0.129, 0.547, 0.1365], out: -0.24 }, ...many('door light bar', [0.4765, 0.5, 0.5235], (u) => ({ is: 'timber', box: wide(u, 0.0028, 0.1365, 0.177), out: -0.26 })), 'door light transom': { is: 'timber', box: [0.459, 0.155, 0.541, 0.157], out: -0.26 },
      'door key': ornament('console', wide(0.4995, 0.0125, 0.181, 0.2045), 0.5, MIDDLE), 'door key post': { is: 'block', box: [0.493, 0.204, 0.506, 0.2305], out: MIDDLE_BAND + 0.16 },
      ...many('year ring', [0.4425, 0.5575], (c) => ({ is: 'ornament', shape: 'boss', box: wide(c, 0.0205, 0.1765, 0.197), from: MIDDLE - 0.03, deep: 0.07 })), 'year 1': letters('raised', '19', [0.4365, 0.182, 0.4485, 0.192], { out: MIDDLE + 0.045 }), 'year 2': letters('raised', '06', [0.5515, 0.182, 0.5635, 0.192], { out: MIDDLE + 0.045 }),
      ...many('year scroll', both([[0.447, 0.4615]]), ([a, b]) => ornament('archSpray', [a, 0.187, b, 0.1965], 0.05, MIDDLE)),
      ...many('name panel', both([[0.4285, 0.491]]), ([a, b]) => frame([a, 0.206, b, 0.2215], 0.0012, MIDDLE_BAND, 0.04)), 'name 1': letters('raised', 'OPERA', [0.44, 0.2085, 0.486, 0.219], { out: MIDDLE_BAND + 0.03 }), 'name 2': letters('raised', 'HOUSE', [0.514, 0.2085, 0.56, 0.219], { out: MIDDLE_BAND + 0.03 }),
      ...many('triple light', triple, (b, i) => ({ ...opening('fixed lights', 1, ...b), fore: 0.02 })), ...Object.assign({}, ...triple.map((b, i) => joinery(`triple light ${i + 1}`, b, highBars, 0.07, false))),
      'triple foot': block(0.4265, 0.2345, 0.5735, 0.244, MIDDLE_BAND - 0.1), 'triple head': block(0.4265, 0.3335, 0.5735, 0.382, MIDDLE_BAND - 0.1), ...many('triple side', both([[0.4265, 0.434]]), ([a, b]) => block(a, 0.244, b, 0.3335, MIDDLE_BAND - 0.1)),
      ...many('triple post', posts, ([a, b]) => block(a, 0.2345, b, 0.379, MIDDLE_BAND)), ...many('triple post foot', posts, ([a, b]) => moulding('base', [a, 0.2385, b, 0.2455], MIDDLE_BAND + 0.07, { on: MIDDLE_BAND })), ...many('triple post cap', posts, ([a, b]) => moulding('impost', [a, 0.334, b, 0.338], MIDDLE_BAND + 0.08, { on: MIDDLE_BAND })),
      ...many('triple post cornice', posts, ([a, b]) => moulding('impost', [a, 0.3445, b, 0.352], MIDDLE_BAND + 0.2, { on: MIDDLE_BAND, shadow: true })), ...many('triple post top', posts, ([a, b]) => moulding('impost', [a, 0.3635, b, 0.3695], MIDDLE_BAND + 0.17, { on: MIDDLE_BAND })),
      ...upperHead('triple light 2', 0.5, 0.0165, MIDDLE_BAND - 0.1),
      ...Object.assign({}, ...[0.4575, 0.5425].map((c, i): Parts => ({
        [`triple band ${i + 1}`]: moulding('neck', wide(c, 0.022, 0.3345, 0.3375), MIDDLE_BAND - 0.02, { on: MIDDLE_BAND - 0.1, turned: undefined }), [`triple cornice ${i + 1}`]: moulding('impost', wide(c, 0.022, 0.3445, 0.3505), MIDDLE_BAND + 0.1, { on: MIDDLE_BAND - 0.1, turned: undefined }),
        [`triple scroll ${i + 1}`]: ornament('archSpray', wide(c, 0.018, 0.352, 0.3625), 0.08, MIDDLE_BAND - 0.1), [`triple top ${i + 1}`]: moulding('cap', wide(c, 0.022, 0.364, 0.3685), MIDDLE_BAND + 0.06, { on: MIDDLE_BAND - 0.1, turned: undefined }),
      }))),
      // The two entablatures.
      ...solid('band', 0.2, 0.2345), architrave: run('architrave', 0.2, 0.208, 0.06), 'string dentil bed': run('plain', 0.2235, 0.227, 0.03), 'string dentils': teeth(0.2245, 0.2265, 0.0032, 0.08, ORDER, steps, [WALL[0] - 0.003, WALL[1] + 0.003]), 'string course': run('crown', 0.2268, 0.235, 0.42, true),
      ...solid('frieze', 0.382, 0.417), 'upper architrave': run('architrave', 0.3805, 0.388, 0.07), 'bed moulding': run('impost', 0.4, 0.4045, 0.12), 'modillion bed': run('plain', 0.4035, 0.411, 0.1), modillions: { is: 'row', shape: 'modillion', box: [WALL[0] - 0.006, 0.4037, WALL[1] + 0.006, 0.411], every: 0.0084, wide: 0.0042, from: ORDER + 0.04, deep: 0.34, breaks: steps },
      cornice: run('crown', 0.4107, 0.4205, 0.66, true),
      // Balusters over the long bays, between pedestals over the pilasters.
      ...many('balustrade foot', both([[0.154, 0.384]]), ([a, b]) => ({ is: 'block', box: [a, 0.417, b, 0.4395], out: 0.05, back: 0.35 })), ...many('balustrade coping', both([[0.154, 0.3845]]), ([a, b]) => moulding('impost', [a, 0.456, b, 0.4675], 0.17, { on: 0.05, back: 0.35, turned: undefined })),
      ...many('balustrade post', order, ([a, b]) => ({ is: 'block', box: [a, 0.4395, b, 0.4705], out: 0.1, back: 0.4 })), ...many('balustrade post cap', order.filter(([a, b]) => b - a > 0.015), ([a, b]) => moulding('impost', [a, 0.459, b, 0.471], 0.24, { on: 0.1, back: 0.4 })),
      ...many('baluster', bays.flatMap((c) => [-1.5, -0.5, 0.5, 1.5].map((k) => c + k * 0.0103)), (c) => ornament('baluster', wide(c, 0.0075, 0.4395, 0.4565), 0.21, -0.26)), ...many('balustrade end', bays.flatMap((c): Span[] => [[c - 0.0288, c - 0.0215], [c + 0.0215, c + 0.0288]]), ([a, b]) => ({ is: 'block', box: [a, 0.4395, b, 0.4565], out: 0.03, back: 0.33 })),
      ...lowTop('left top', ends[0]), ...lowTop('right top', ends[1]), ...highTop,
    },
  };
})();
