// The Post Office, Thames Street (1884, its tower 1894, the clock 1903). What is said of every place and size: kit.ts.
import { along, block, frame, keys, many, moulding, opening, ornament, pilasters, teeth, wide, type Box, type Breaks, type FrontPart, type MeasuredFront, type Parts, type Span } from './kit';

/**
 * 0 and 1 are the outer edges of the end blocks' piers, 32.6 m apart: the building's outermost plane. The wall behind the columns lies 0.0255 of that width
 * further back, on the south side as well as on the front, and all distances out (m) count from it. Read from two standpoints in Thames Street,
 * the south side and the tower on the same pictures (tools/measure/post-office.json, post-office-side.json).
 */
export const POST_OFFICE: MeasuredFront = (() => {
  const W = 0.0255;
  /** What ends at an opening stops a finger's breadth before its edge: two faces in one plane flicker. */
  const CLEAR = 0.0006;
  /** How far each plane stands before the wall, m. */
  const [PIER, BLOCK, MIDDLE, MIDDLE_PIER, GROUND, ORDER] = [0.83, 0.52, 0.36, 0.67, 0.15, 0.36];
  /** One stretch of the building between its corners: `end` blocks with a pair of piers, and what lies between them. */
  interface Stretch { span: Span; out: number; wall: number }

  /** Mouldings on the whole length. They count from the outermost plane, so that they meet at the corners; between the blocks they step back. */
  const girdle = (stretches: readonly Stretch[], [u0, u1]: Span): Parts => {
    const steps = (out: number, plane: (s: Stretch) => number): Breaks => stretches.map((s) => [s.span[0], s.span[1], plane(s) - out] as const);
    const upper = steps(PIER, (s) => s.out);
    const run = (profile: Parameters<typeof along>[0], v0: number, v1: number, more: number, shadow?: true) => along(profile, v0, v1, PIER + more, upper, [u0, u1], { on: PIER, back: -PIER, shadow });
    return {
      plinth: run('plinth', 0, 0.017, 0.09), 'plinth cap': run('impost', 0.0395, 0.0475, 0.12),
      architrave: run('architrave', 0.171, 0.1745, 0.04), 'string bed': run('impost', 0.178, 0.181, 0.08), 'string dentils': teeth(0.181, 0.1845, 0.0033, 0.09, PIER, upper, [u0 - 0.002, u1 + 0.002]),
      'string course': run('crown', 0.1845, 0.1915, 0.33, true),
      'pedestal foot': run('plinth', 0.1915, 0.199, 0.05), 'pedestal cap': run('impost', 0.2125, 0.2195, 0.09),
      'upper architrave': run('architrave', 0.3625, 0.3735, 0.06), 'cornice bed': run('impost', 0.38, 0.3827, 0.09), dentils: teeth(0.3827, 0.387, 0.0042, 0.11, PIER, upper, [u0 - 0.003, u1 + 0.003]),
      'dentil bed': run('plain', 0.3827, 0.3875, 0.04), cornice: run('crown', 0.387, 0.395, 0.46, true),
    };
  };
  /** Solid stone behind those mouldings, from the string course to the cornice, and the level joints of the ground floor. */
  const body = (name: string, { span: [a, b], out, wall }: Stretch): Parts => ({
    [`${name} string wall`]: block(a, 0.171, b, 0.1915, out), [`${name} pedestal wall`]: block(a, 0.1915, b, 0.2195, out), [`${name} frieze`]: block(a, 0.3625, b, 0.395, out),
    [`${name} foot`]: block(a, 0, b, 0.0475, Math.max(out, wall)),
  });
  /** Outline of a wall with one level opening. */
  const holed = (name: string, [a, v0, b, v1]: Box, [c, w0, d, w1]: Box, out: number): Parts => ({
    [`${name} left`]: block(a, v0, c, v1, out), [`${name} right`]: block(d, v0, b, v1, out), [`${name} under`]: block(c, v0, d, w0, out), [`${name} over`]: block(c, w1, d, v1, out),
  });

  /** Turned balusters before the dark, on a pedestal that stands `out` before the wall: only their front half shows. */
  const row = (name: string, [a, b]: Span, n: number, v0: number, v1: number, out: number): Parts => ({
    [name]: { is: 'shade', box: [a, v0, b, v1], out },
    ...many(`${name} turned`, Array.from({ length: n }, (_, i) => a + ((i + 0.5) * (b - a)) / n), (c) => ornament('halfBaluster', wide(c, ((b - a) / n) * 0.74, v0, v1), 0.09, out)),
  });
  /** The upper window of a block, in an order of its own: small pilasters, entablature, round pediment, and a carved cresting with a lion's head. */
  const blockWindow = (name: string, c: number, [a, b]: Span, wall: number, pedestal: number): Parts => {
    const sash: Box = [c - 0.0165, 0.2195, c + 0.0165, 0.2915];
    return {
      [name]: { ...opening('plate sash', 1, ...sash), fore: 0.05 }, ...holed(`${name} wall`, [a, 0.2195, b, 0.3625], sash, wall),
      ...pilasters(`${name} strip`, [[c - 0.0335, c - 0.0205], [c + 0.0205, c + 0.0335]], 0.2195, 0.304, { out: wall + 0.13, on: wall, base: 0.005, cap: 0.011, capital: 'capital', wide: 0.018 }),
      [`${name} surround`]: { is: 'surround', box: [sash[0] - 0.004, 0.2195, sash[2] + 0.004, 0.2955], ring: 0.004, profile: 'architrave', out: 0.06, from: wall },
      [`${name} architrave`]: moulding('architrave', [c - 0.035, 0.304, c + 0.035, 0.3095], wall + 0.17, { on: wall }), [`${name} frieze`]: block(c - 0.0345, 0.304, c + 0.0345, 0.325, wall + 0.12),
      [`${name} dentils`]: teeth(0.3165, 0.319, 0.0028, 0.1, wall + 0.12, undefined, [c - 0.0355, c + 0.0355]), [`${name} cornice`]: moulding('crown', [c - 0.0345, 0.319, c + 0.0345, 0.325], wall + 0.42, { on: wall + 0.12, back: 0.12, shadow: true }),
      [`${name} field`]: { is: 'arch', box: [c - 0.037, 0.325, c + 0.037, 0.3375], ring: 0.0122, out: wall + 0.12 },
      [`${name} pediment`]: { is: 'arch moulding', profile: 'crown', box: [c - 0.043, 0.325, c + 0.043, 0.3415], ring: 0.0045, out: 0.42, base: wall },
      [`${name} teeth`]: { is: 'teeth', box: [c - 0.0355, 0.325, c + 0.0355, 0.3365], every: 0.0028, ring: 0.0022, out: 0.09, from: wall + 0.12 },
      [`${name} panel`]: block(c - 0.021, 0.335, c + 0.021, 0.36, wall + 0.1), [`${name} panel cap`]: moulding('cap', wide(c, 0.042, 0.3585, 0.3625), wall + 0.17, { on: wall + 0.1 }), [`${name} lion`]: ornament('lionSwag', wide(c, 0.062, 0.34, 0.3605), 0.26, wall + 0.09),
      ...row(`${name} balustrade`, [c - 0.0205, c + 0.0205], 6, 0.2, 0.2115, pedestal),
    };
  };
  /** Rough or smooth stones round a ground floor arch, with the grooves of the wall running into them. */
  const roughHead = (name: string, c: number, half: number, spring: number, wall: number): Parts => ({
    [`${name} stones`]: { is: 'wedges', box: wide(c, half * 4, spring, spring + half + 0.018), joints: ([[22, 0.014], [43, 0.0155], [64, 0.0175], [81, 0.0185]] as const).map(([deg, high]) => [deg, half + CLEAR, half + high] as const), out: wall + 0.03, face: 'plain', margin: 0 },
    [`${name} key`]: { is: 'key', box: wide(c, 0.0135, spring + half - 0.003, 0.171), foot: 0.62, out: wall + 0.16, face: 'worm', margin: 0.0012 },
  });
  /** Bays between two blocks: arched windows below in a grooved wall, above between columns. */
  const recess = (name: string, [a, b]: Span, middles: readonly number[], columns: readonly number[], strips: readonly number[], doors = false): Parts => {
    const [half, spring] = [0.0234, 0.1286];
    const foot = doors ? 0.012 : 0.0475;
    return {
      [`${name} ground`]: { is: 'forward wall', box: [a, foot, b, 0.171], out: GROUND, arches: middles.map((c) => [c, spring, half] as const) },
      [`${name} grooves`]: { is: 'joints', box: [a, 0.0555, b, 0.17], every: 0.008, ring: 0.016, out: GROUND, arches: middles.map((c) => [c - half - 0.016, spring, c + half + 0.016, spring + half + 0.017] as const) },
      ...Object.assign({}, ...middles.map((c, i): Parts => ({
        [`${name} window ${i + 1}`]: opening(doors ? 'arched doorway' : 'plate sash', 0, c - half, foot, c + half, spring + half, half),
        ...roughHead(`${name} window ${i + 1}`, c, half, spring, GROUND),
        ...(doors ? {} : row(`${name} apron ${i + 1}`, [c - 0.019, c + 0.019], 7, 0.0265, 0.0385, ORDER)),
        [`${name} upper window ${i + 1}`]: opening('plate sash', 1, c - 0.0195, 0.2225, c + 0.0195, 0.3375, 0.0195),
        [`${name} upper arch ${i + 1}`]: { is: 'arch moulding', profile: 'archivolt', box: wide(c, 0.06, 0.318, 0.348), ring: 0.01, out: 0.13 },
        ...keys(`${name} upper key ${i + 1}`, [c], 0.0155, 0.336, 0.3625, 0.3, false),
        ...many(`${name} upper impost ${i + 1}`, [-1, 1], (s) => moulding('impost', wide(c + s * 0.0252, 0.011, 0.311, 0.3175), 0.11)),
        ...row(`${name} upper balustrade ${i + 1}`, [c - 0.0195, c + 0.0195], 6, 0.2, 0.2115, ORDER),
      }))),
      // The wall's own band at the springing, stopped by the arches.
      ...many(`${name} band`, [a, ...middles, b].slice(1).map((c, i) => [[a, ...middles, b][i] + (i ? half + CLEAR : 0), c - (i < middles.length ? half + CLEAR : 0)] as const), (s) => moulding('impost', [s[0], 0.1175, s[1], 0.1285], GROUND + 0.1, { on: GROUND, turned: undefined })),
      ...many(`${name} column pedestal`, columns, (c) => block(c - 0.0155, 0.1915, c + 0.0155, 0.2195, ORDER + 0.2)), ...many(`${name} column pedestal cap`, columns, (c) => moulding('impost', wide(c, 0.031, 0.2135, 0.2205), ORDER + 0.29, { on: ORDER + 0.2 })),
      ...many(`${name} column`, columns, (c) => ornament('plainColumn', wide(c, 0.022, 0.2205, 0.3425), 0.717, -0.2)), ...many(`${name} capital`, columns, (c) => ornament('roundCapital', wide(c, 0.0245, 0.3425, 0.3625), 0.8, -0.24)),
      ...pilasters(`${name} strip`, strips.map((c) => [c - 0.0065, c + 0.0065] as const), 0.2195, 0.3625, { out: 0.2, base: 0.009, cap: 0.02, capital: 'capital', wide: 0.021 }),
      ...many(`${name} rail`, middles, (c) => block(c - 0.04, 0.2125, c + 0.04, 0.2195, ORDER)),
    };
  };
  /** Two piers with a wall between, on both floors. `pier`: how wide they are; `outer`: whether the wall ends at the building's corner. */
  const blockOf = (name: string, [a, b]: Span, pier: number, c: number, [wa, wb]: Span, more: Parts): Parts => ({
    [`${name} ground`]: { is: 'forward wall', box: [wa, 0.0475, wb, 0.171], out: BLOCK, arches: [[c, 0.1285, 0.0255]] },
    [`${name} grooves`]: { is: 'joints', box: [a + pier, 0.0555, b - pier, 0.17], every: 0.008, ring: 0.013, out: BLOCK, arches: [[c - 0.0385, 0.1285, c + 0.0385, 0.167]] },
    [`${name} window`]: { ...opening('plate sash', 0, c - 0.0255, 0.0475, c + 0.0255, 0.154, 0.0255), fore: 0.05 },
    [`${name} arch`]: { is: 'arch moulding', profile: 'archivolt', box: [c - 0.0385, 0.1285, c + 0.0385, 0.167], ring: 0.011, out: 0.12, base: BLOCK },
    ...keys(`${name} key`, [c], 0.016, 0.152, 0.171, BLOCK + 0.2, false),
    ...many(`${name} band`, [[a + pier, c - 0.0255 - CLEAR], [c + 0.0255 + CLEAR, b - pier]], (s) => moulding('impost', [s[0], 0.1175, s[1], 0.1285], BLOCK + 0.1, { on: BLOCK, turned: undefined })),
    ...many(`${name} pier`, [[a, a + pier], [b - pier, b]], (s) => block(s[0], 0.0475, s[1], 0.171, PIER)), ...many(`${name} pier band`, [[a, a + pier], [b - pier, b]], (s) => moulding('impost', [s[0], 0.1175, s[1], 0.1285], PIER + 0.09, { on: PIER, back: 0.3 - PIER })),
    ...many(`${name} pier grooves`, [[a, a + pier], [b - pier, b]], (s) => ({ is: 'joints', box: [s[0], 0.0555, s[1], 0.17], every: 0.008, ring: 0, out: PIER, arches: [] })),
    ...row(`${name} apron`, [c - 0.021, c + 0.021], 7, 0.0265, 0.0385, PIER),
    ...pilasters(`${name} pilaster`, [[a, a + pier], [b - pier, b]], 0.2195, 0.3625, { out: PIER, on: BLOCK, base: 0.009, cap: 0.02, capital: 'capital', wide: pier * 1.35 }),
    ...more,
  });
  /** The round pediment that lies on the cornice of an end block. */
  const roundTop = (name: string, c: number): Parts => ({
    [`${name} field`]: { is: 'arch', box: [c - 0.071, 0.395, c + 0.071, 0.4145], ring: 0.0192, out: PIER },
    [name]: { is: 'arch moulding', profile: 'crown', box: [c - 0.0796, 0.395, c + 0.0796, 0.4235], ring: 0.0085, out: 0.46, base: PIER },
    [`${name} teeth`]: { is: 'teeth', box: [c - 0.0695, 0.395, c + 0.0695, 0.4135], every: 0.0042, ring: 0.0035, out: 0.12, from: PIER },
  });

  const front: readonly Stretch[] = [{ span: [0.131, 0.4255], out: ORDER, wall: GROUND }, { span: [0.4255, 0.5745], out: MIDDLE_PIER, wall: MIDDLE }, { span: [0.5745, 0.869], out: ORDER, wall: GROUND }];
  const ends: readonly Stretch[] = [{ span: [0, 0.131], out: PIER, wall: BLOCK }, { span: [0.869, 1], out: PIER, wall: BLOCK }];
  const mirror = (places: readonly number[]) => places.map((u) => 1 - u).reverse();
  const [bays, columns] = [[0.201, 0.2775, 0.3535], [0.163, 0.2393, 0.3155, 0.3915]];
  const parapet = (name: string, span: Span, v: number, out: number): Parts => ({ [name]: { is: 'block', box: [span[0], 0.395, span[1], v - 0.004], out, back: 0.5 + out }, [`${name} coping`]: along('cap', v - 0.005, v, out + 0.09, undefined, span, { on: out, back: 0.5 }) });

  // The south side is built like the front: a block at each end, and one bay between them.
  const LONG = 0.458;
  const side: readonly Stretch[] = [{ span: [0.0095 - LONG, -0.42], out: BLOCK, wall: BLOCK }, { span: [-0.307, -0.15], out: ORDER, wall: GROUND }, { span: [-0.038, -0.0095], out: BLOCK, wall: BLOCK }];
  const sideEnds: readonly Stretch[] = [{ span: [-0.42, -0.307], out: PIER, wall: BLOCK }, { span: [-0.15, -0.038], out: PIER, wall: BLOCK }];
  const sideBlock = (name: string, { span }: Stretch): Parts => {
    const c = (span[0] + span[1]) / 2;
    return { ...blockOf(name, span, 0.014, c, span, blockWindow(`${name} upper window`, c, span, BLOCK, PIER)), ...roundTop(`${name} pediment`, c) };
  };

  // The tower: a storey with two lights, one with three small ones, then the clocks under a pediment on each side, and a steep roof.
  const T = 0.0735;
  const corner = (inner: number, half = T): Span[] => [[-half, -inner], [inner, half]];
  const ring = (profile: Parameters<typeof along>[0], v0: number, v1: number, more: number, half = T, from = 0, shadow?: true): FrontPart => along(profile, v0, v1, from + more, undefined, [-half, half], { on: from, back: -from, shadow });
  /** The upper storeys stand a little back from the lower one, m. */
  const [BACK, U] = [-0.11, 0.07];
  const twins = [-0.0175, 0.0175];
  const tower: Parts = {
    ...many('corner pier', corner(0.049), ([a, b]) => ({ is: 'block', box: [a, 0.4, b, 0.558], out: 0, back: 0.31 })),
    ...many('corner grooves', corner(0.049), ([a, b]) => ({ is: 'joints', box: [a, 0.452, b, 0.55], every: 0.008, ring: 0, arches: [] })),
    'light wall': { is: 'forward wall', box: [-0.05, 0.458, 0.05, 0.558], out: -0.16, back: 0.31, arches: twins.map((c) => [c, 0.5025, 0.0095] as const) }, 'light foot': { is: 'block', box: [-0.05, 0.4, 0.05, 0.458], out: -0.16, back: 0.31 },
    ...many('light', twins, (c) => ({ is: 'pane', box: wide(c, 0.02, 0.458, 0.5125), rise: 0.0095, out: -0.3 })),
    ...many('light arch', twins, (c) => ({ is: 'arch moulding', profile: 'archivolt', box: wide(c, 0.033, 0.5025, 0.522), ring: 0.0065, out: 0.13, base: -0.16 })), ...many('light key', twins, (c) => ({ is: 'key', box: wide(c, 0.008, 0.5125, 0.5305), foot: 0.6, out: 0.02, face: 'plain' })),
    'light sill': moulding('cap', [-0.036, 0.451, 0.036, 0.458], 0, { on: -0.16, back: 0 }), ...many('light band', [[-0.049, -0.0275], [-0.0075, 0.0075], [0.0275, 0.049]] as const, ([a, b]) => moulding('impost', [a, 0.4965, b, 0.5025], -0.08, { on: -0.16, back: 0, turned: undefined })),
    'lower architrave': along('architrave', 0.555, 0.565, 0.05, [[-0.045, 0.045, -0.22]], [-T, T], { on: 0, back: 0 }), 'lower frieze': { is: 'block', box: [-0.05, 0.555, 0.05, 0.588], out: -0.22, back: 0.35 }, ...many('lower frieze pier', corner(0.045), ([a, b]) => ({ is: 'block', box: [a, 0.555, b, 0.588], out: 0, back: 0.35 })),
    'lower dentils': teeth(0.5745, 0.579, 0.0046, 0.12, 0.03, [[-0.045, 0.045, -0.22]], [-T - 0.003, T + 0.003]), 'lower dentil bed': along('plain', 0.574, 0.58, 0.04, [[-0.045, 0.045, -0.22]], [-T, T], { on: 0, back: 0 }), 'lower cornice': along('crown', 0.579, 0.588, 0.42, [[-0.045, 0.045, -0.22]], [-T, T], { on: 0, back: 0, shadow: true }),
    // Three square lights between the pedestals of the upper piers.
    ...many('pedestal', corner(0.054), ([a, b]) => ({ is: 'block', box: [a, 0.588, b, 0.632], out: -0.02, back: 0.31 })), 'square lights wall': { is: 'block', box: [-0.055, 0.619, 0.055, 0.637], out: BACK - 0.05, back: 0.2 }, 'square lights foot': { is: 'block', box: [-0.055, 0.588, 0.055, 0.594], out: BACK - 0.05, back: 0.2 },
    ...many('square light', [-0.0275, 0, 0.0275], (c) => ({ is: 'pane', box: wide(c, 0.017, 0.593, 0.62), out: -0.3 })), ...many('square light post', [[-0.055, -0.0355], [-0.0195, -0.008], [0.008, 0.0195], [0.0355, 0.055]] as const, ([a, b]) => ({ is: 'block', box: [a, 0.594, b, 0.619], out: BACK - 0.05, back: 0.2 })),
    'clock foot': ring('impost', 0.63, 0.642, 0.14, U, BACK),
    ...pilasters('clock pier', corner(0.0545, U), 0.642, 0.748, { out: BACK, on: BACK - 0.2, base: 0.007, cap: 0.017, capital: 'capital', wide: 0.021 }),
    'clock wall': { is: 'block', box: [-U, 0.632, U, 0.775], out: BACK - 0.2, back: 0.45 },
    clock: { is: 'clock', box: [-0.035, 0.6475, 0.035, 0.7175], ring: 0.007, from: BACK - 0.19 },
    'clock rim': frame([-0.05, 0.6455, 0.05, 0.738], 0.004, BACK - 0.2, 0.05),
    'top architrave': ring('architrave', 0.748, 0.756, 0.05, U, BACK), 'top frieze': { is: 'block', box: [-U, 0.748, U, 0.7915], out: BACK, back: 0.35 },
    'top dentils': teeth(0.78, 0.785, 0.0046, 0.13, BACK + 0.03, undefined, [-U - 0.003, U + 0.003]), 'top dentil bed': ring('plain', 0.779, 0.7855, 0.04, U, BACK), 'top cornice': ring('crown', 0.785, 0.7915, 0.36, U, BACK, true),
    'gable field': { is: 'outline', points: [[-0.074, 0.792], [0, 0.8225], [0.074, 0.792]], foot: 0.7915, back: 1 },
    gable: { is: 'triangle', profile: 'crown', box: [-0.0805, 0.7915, 0.0805, 0.829], rim: 0.008, out: 0.3 },
    'gable teeth': { is: 'teeth', box: [-0.066, 0.7855, 0.066, 0.7885], every: 0.0046, out: 0.1, rake: 0.0375 / 0.0805 },
    'top block': { is: 'block', box: [-U, 0.791, U, 0.832], out: BACK, back: 0.5 }, 'top coping': ring('cap', 0.829, 0.835, 0.08, U, BACK),
    roof: { is: 'slope', box: [-0.067, 0.834, 0.067, 0.973], top: 0.07, in: (0.067 - 0.035) * 32.6, from: (0.067 - T) * 32.6 },
    'roof cornice': along('crown', 0.972, 0.984, -1.0, undefined, [-0.035, 0.035], { on: -1.25, back: 1.25 }), 'roof top': { is: 'block', box: [-0.036, 0.965, 0.036, 0.9835], out: -1.2, back: 1.7 },
    cresting: { is: 'railing', box: [-0.034, 0.984, 0.034, 0.998], every: 0.006, out: -1.28 },
  };

  return {
    record: 'post-office', read: true, levels: [0, 0.1915, 0.395], wall: [W, 1 - W], before: W, reveal: 0.0165,
    assumed: 'the doors and the steps before them, the side towards the north, which stood free, and the back; the two lamps that stand before the door today are left out: no source of 1914 shows them',
    sides: {
      left: {
        ...girdle(side, [-LONG, 0]), ...body('corner', side[2]), ...body('recess', side[1]), ...body('rear corner', side[0]), ...body('near block', sideEnds[1]), ...body('far block', sideEnds[0]),
        'corner wall': block(-0.04, 0.0475, 0, 0.3625, BLOCK), 'rear corner wall': block(-LONG, 0.0475, -0.418, 0.3625, BLOCK),
        ...sideBlock('near block', sideEnds[1]), ...sideBlock('far block', sideEnds[0]),
        ...recess('recess', [-0.309, -0.148], [-0.2285], [], [-0.2935, -0.1635], true),
        ...parapet('parapet', [-LONG, 0], 0.4395, ORDER),
      },
    },
    tower: { mid: 0.5, half: T, front: 0.31, foot: 0.36, top: 0.83, core: 0.31, parts: Object.fromEntries(Object.entries(tower)) },
    parts: {
      ...girdle(front, [0, 1]), ...body('left block', ends[0]), ...body('left', front[0]), ...body('middle', front[1]), ...body('right', front[2]), ...body('right block', ends[1]),
      ...blockOf('left block', [0, 0.131], 0.0208, 0.0655, [0.0095, 0.129], blockWindow('left upper window', 0.0655, [0.0095, 0.129], BLOCK, PIER)),
      ...blockOf('right block', [0.869, 1], 0.0208, 0.9345, [0.871, 0.9905], blockWindow('right upper window', 0.9345, [0.871, 0.9905], BLOCK, PIER)),
      ...recess('left', [0.129, 0.4275], bays, columns, [0.144, 0.4105]), ...recess('right', [0.5725, 0.871], mirror(bays), mirror(columns), [0.5895, 0.856]),
      // The middle block: the entrance under a rough arch, a window over it, a pediment on the cornice.
      door: opening('arched doorway', 0, 0.469, 0.013, 0.531, 0.143, 0.031), 'door fanlight': { is: 'timber', box: [0.469, 0.105, 0.531, 0.112], out: -0.42 },
      'middle ground': { is: 'forward wall', box: [0.4275, 0.013, 0.5725, 0.171], out: MIDDLE, arches: [[0.5, 0.112, 0.031]] },
      'middle grooves': { is: 'joints', box: [0.4495, 0.0555, 0.5505, 0.17], every: 0.008, ring: 0.016, out: MIDDLE, arches: [[0.453, 0.112, 0.547, 0.159]] },
      ...roughHead('door', 0.5, 0.031, 0.112, MIDDLE), 'door rim': { is: 'arch moulding', profile: 'archivolt', box: [0.4635, 0.112, 0.5365, 0.1485], ring: 0.0055, out: 0.08, base: MIDDLE },
      ...many('door band', [[0.4495, 0.469 - CLEAR], [0.531 + CLEAR, 0.5505]], (s) => moulding('impost', [s[0], 0.106, s[1], 0.112], MIDDLE + 0.1, { on: MIDDLE, turned: undefined })),
      ...many('middle pier', [[0.4255, 0.4495], [0.5505, 0.5745]], (s) => block(s[0], 0.0475, s[1], 0.171, MIDDLE_PIER)), ...many('middle pier band', [[0.4255, 0.4495], [0.5505, 0.5745]], (s) => moulding('impost', [s[0], 0.1175, s[1], 0.1285], MIDDLE_PIER + 0.09, { on: MIDDLE_PIER })),
      ...many('middle pier grooves', [[0.4255, 0.4495], [0.5505, 0.5745]], (s) => ({ is: 'joints', box: [s[0], 0.0555, s[1], 0.17], every: 0.008, ring: 0, out: MIDDLE_PIER, arches: [] })),
      ...pilasters('middle pilaster', [[0.4275, 0.4505], [0.5495, 0.5725]], 0.2195, 0.3625, { out: MIDDLE_PIER, on: MIDDLE, base: 0.009, cap: 0.02, capital: 'capital', wide: 0.031 }),
      ...blockWindow('middle upper window', 0.5, [0.429, 0.571], MIDDLE, MIDDLE_PIER),
      ...roundTop('left pediment', 0.0655), ...roundTop('right pediment', 0.9345),
      'middle pediment field': { is: 'outline', points: [[0.4205, 0.395], [0.5, 0.427], [0.5795, 0.395]], foot: 0.3945, out: MIDDLE_PIER, back: 0 },
      'middle pediment': { is: 'triangle', profile: 'crown', box: [0.4115, 0.395, 0.5885, 0.4337], rim: 0.0085, out: MIDDLE_PIER + 0.44 },
      'middle pediment teeth': { is: 'teeth', box: [0.429, 0.3925, 0.571, 0.3955], every: 0.0042, out: 0.11, from: MIDDLE_PIER, rake: 0.0387 / 0.0885 },
      'parapet middle': { is: 'block', box: [0.4255, 0.395, 0.5745, 0.4395], out: ORDER, back: 0.8 }, 'parapet middle coping': along('cap', 0.4385, 0.4445, ORDER + 0.1, undefined, [0.4255, 0.5745], { on: ORDER, back: 0.5 }),
      ...parapet('parapet left', [0.131, 0.4255], 0.435, ORDER), ...parapet('parapet right', [0.5745, 0.869], 0.435, ORDER), ...parapet('parapet left block', [0, 0.131], 0.4435, BLOCK), ...parapet('parapet right block', [0.869, 1], 0.4435, BLOCK),
      ...Object.assign({}, ...[...columns.slice(1, 3), ...mirror(columns).slice(1, 3)].map((c, i): Parts => ({ [`parapet pier ${i + 1}`]: { is: 'block', box: wide(c, 0.024, 0.395, 0.4365), out: ORDER + 0.08, back: 0.6 }, [`parapet pier ${i + 1} cap`]: moulding('cap', wide(c, 0.024, 0.4345, 0.4395), ORDER + 0.16, { on: ORDER + 0.08, back: 0.5 }) }))),
    },
  };
})();
