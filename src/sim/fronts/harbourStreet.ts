// The fronts of Harbour Street, from the Loan company's store in the north to the Harbour Board (C-196, C-211). Marks: tools/measure/<record>.json.
import { along, balusters, block, carvings, frame, halfway, keys, letters, many, moulding, opening, openings, ornament, over, pilasters, teeth, wide, type Box, type FrontPart, type MeasuredFront, type Parts, type Span } from './kit';
import { HARBOUR_BOARD } from './harbourBoard';

/** One bay of the Loan and Mercantile store, three storeys: banded foot, worm-eaten stones round the loading doors, hoods of stone rope. */
const loan = (names: readonly (readonly [text: string, box: Box, bay: number])[]): MeasuredFront => {
  const ends: readonly Span[] = [[0, 0.025], [0.975, 1]];
  const windows = [0.215, 0.785];
  const breaks = over(ends, 0.13);
  // A roll of twisted stone between two toothed consoles, a grooved scroll for its key, plain jambs below.
  const hood = (floor: string, foot: number, crown: number, sill: number): Parts => {
    const feet = windows.flatMap((m) => [m - 0.054, m + 0.054]);
    return {
      ...many(`hood ${floor}`, windows, (m) => ({ is: 'rope', box: wide(m, 0.12, foot, crown), ring: 0.0185, lay: 0.0058, out: 0.17 })),
      ...many(`hood ${floor} console`, feet, (u) => ornament('modillion', wide(u, 0.02, foot - 0.029, foot - 0.006), 0.2)), ...many(`hood ${floor} console cap`, feet, (u) => moulding('cap', wide(u, 0.021, foot - 0.007, foot), 0.23, { on: 0.18 })),
      ...many(`hood ${floor} console teeth`, feet, (u) => ({ is: 'teeth', box: wide(u, 0.021, foot - 0.013, foot - 0.008), every: 0.0053, out: 0.03, from: 0.2 })),
      ...many(`hood ${floor} key`, windows, (m) => ornament('console', wide(m, 0.028, crown - 0.022, crown + 0.011), 0.26)), ...many(`hood ${floor} jamb`, feet, (u) => block(u - 0.007, sill, u + 0.007, foot - 0.029, 0.05)),
    };
  };
  // Seven worm-eaten stones over the door and two on each side of it stand out from plain ones between them.
  const worm = (floor: string, inner: Box, spring: number, jambs: readonly Span[], top: number): Parts => {
    const mid = (inner[0] + inner[2]) / 2; const r = (inner[2] - inner[0]) / 2;
    return {
      [`rough stones ${floor}`]: { is: 'wedges', box: [0.41, spring, 0.597, top], joints: [[0, r + 0.002, 0.0925], [20, r + 0.002, 0.0925]], out: 0.13, face: 'worm', margin: 0.0025 },
      [`rough stones ${floor} above`]: { is: 'wedges', box: [0.41, spring, 0.597, top], joints: [[40, r + 0.002, 0.0925], [57.5, r + 0.002, 0.0925]], out: 0.13, face: 'worm', margin: 0.0025 },
      [`rough stones ${floor} key`]: { is: 'key', box: wide(mid, 0.033, inner[3] + 0.001, top), foot: 0.62, out: 0.17, face: 'worm', margin: 0.0025 },
      [`rough stones ${floor} between`]: { is: 'arch moulding', profile: 'plain', box: wide(mid, 0.178, spring, spring + 0.089), ring: 0.089 - r - 0.001, out: 0.05 },
      ...many(`rough stones ${floor} strip`, [[inner[0] - 0.024, jambs[0][0], inner[0], spring], [inner[2], jambs[0][0], inner[2] + 0.024, spring]] as Box[], ([a, c, d, e]) => block(a, c, d, e, 0.05)),
      ...many(`rough stones ${floor} jamb`, jambs.flatMap(([a, b]) => [[0.41, a, inner[0], b], [inner[2], a, 0.597, b]] as Box[]), (box) => ({ is: 'stone', box, out: 0.13, face: 'worm', margin: 0.0025 })),
    };
  };
  return {
    record: 'loan-mercantile', read: true, levels: [0, 0.32, 0.69, 0.907], bay: true, bands: { to: 0.335, every: 0.0195, plinth: 0.055 }, reveal: 0.014,
    assumed: 'that the painted name was there in 1914: it is read off the wall as it stands today',
    parts: {
      'window 1': opening('round sash', 0, 0.183, 0.075, 0.263, 0.235, 0.04), 'window 2': opening('round sash', 0, 0.737, 0.075, 0.817, 0.235, 0.04),
      'cart door': opening('arched cart door', 0, 0.415, 0, 0.585, 0.28, 0.085),
      'left window first floor': opening('round sash', 1, 0.167, 0.405, 0.263, 0.547, 0.048), 'right window first floor': opening('round sash', 1, 0.737, 0.405, 0.833, 0.547, 0.048),
      'loading door first floor': opening('arched loading door', 1, 0.442, 0.335, 0.56, 0.548, 0.059),
      'left window second floor': opening('round sash', 2, 0.167, 0.695, 0.263, 0.835, 0.048), 'right window second floor': opening('round sash', 2, 0.737, 0.695, 0.833, 0.835, 0.048),
      'loading door second floor': opening('arched loading door', 2, 0.442, 0.695, 0.56, 0.855, 0.059),
      ...many('ground sill', [0.223, 0.777], (m) => ({ is: 'stone', box: wide(m, 0.1, 0.0645, 0.075), out: 0.12, face: 'plain', margin: 0 })), 'cart light': { is: 'fanlight', box: [0.415, 0.195, 0.585, 0.28], bars: 5, from: -0.15 },
      'band line left': along('neck', 0.337, 0.344, 0.06, undefined, [0, 0.408], { turned: undefined }), 'band line right': along('neck', 0.337, 0.344, 0.06, undefined, [0.594, 1], { turned: undefined }),
      'cornice 1 left': along('impost', 0.382, 0.397, 0.2, over([ends[0]], 0.13), [0, 0.415], { turned: undefined, shadow: true }), 'cornice 1 right': along('impost', 0.382, 0.397, 0.2, over([ends[1]], 0.13), [0.585, 1], { turned: undefined, shadow: true }),
      ...pilasters('pier', ends, 0, 0.907, { out: 0.14, foot: 0.05 }),
      ...hood('first floor', 0.512, 0.562, 0.4), ...hood('second floor', 0.798, 0.85, 0.695),
      ...many('upper sill', windows, (m) => ({ is: 'stone', box: wide(m, 0.122, 0.684, 0.695), out: 0.12, face: 'plain', margin: 0 })),
      ...worm('first floor', [0.442, 0.335, 0.56, 0.548], 0.489, [[0.406, 0.4265], [0.4465, 0.4665]], 0.58), ...worm('second floor', [0.442, 0.695, 0.56, 0.855], 0.796, [[0.71, 0.732], [0.752, 0.775]], 0.887),
      'console 1': ornament('console', [0.408, 0.345, 0.432, 0.402], 0.34), 'console 2': ornament('console', [0.57, 0.345, 0.594, 0.402], 0.34),
      'rope course': { is: 'rope', box: [0, 0.62, 1, 0.633], lay: 0.006, out: 0.11 }, 'cornice 2 teeth': teeth(0.6335, 0.643, 0.0192, 0.08, 0.05, breaks), 'cornice 2': along('cornice', 0.641, 0.664, 0.3, breaks, undefined, { turned: undefined, shadow: true }), 'cornice 2 foot': along('plain', 0.628, 0.643, 0.05, breaks, undefined, { turned: undefined }),
      'architrave': along('neck', 0.868, 0.875, 0.07, breaks, undefined, { turned: undefined }), 'cornice teeth': teeth(0.8965, 0.905, 0.0092, 0.08, 0.05, breaks), 'cornice bed': along('cap', 0.905, 0.911, 0.17, breaks, undefined, { turned: undefined }),
      ...many('bracket', Array.from({ length: 14 }, (_, i) => (i + 0.5) / 14), (u) => ornament('modillion', wide(u, 0.02, 0.898, 0.924), 0.46, 0.04)),
      cornice: along('crown', 0.907, 0.924, 0.62, breaks, undefined, { turned: undefined, shadow: true }), 'blocking course': block(0, 0.924, 1, 0.987, 0.05), 'blocking cap': along('cap', 0.978, 0.989, 0.12, undefined, undefined, { turned: undefined }),
      ...Object.fromEntries(names.map(([text, box, bay], i) => [`letters ${i + 1}`, letters('painted', text, box, { only: bay })])),
    },
  };
};

const FARMERS: MeasuredFront = (() => {
  const piers: readonly Span[] = [[0, 0.06], [0.33, 0.395], [0.59, 0.655], [0.94, 1]];
  const thin: readonly Span[] = [[0.1375, 0.1625], [0.2275, 0.2525], [0.7415, 0.7665], [0.8335, 0.8585]];
  const inner = over([piers[1], piers[2]], 0.12, 0.003);
  const windows: readonly (readonly [number, Span])[] = [[0.105, [0.067, 0.213]], [0.195, [0.067, 0.213]], [0.285, [0.067, 0.213]], [0.708, [0.067, 0.213]], [0.8, [0, 0.213]], [0.892, [0.067, 0.213]]];
  return {
    record: 'farmers-coop', read: true, levels: [0, 0.288], reveal: 0.012,
    parts: {
      ...openings('window', 'tall sash', 0, [0.105, 0.195, 0.285], 0.057, 0.067, 0.213), 'window 4': opening('tall sash', 0, 0.6795, 0.067, 0.7365, 0.213), 'window 5': opening('tall sash', 0, 0.8635, 0.067, 0.9205, 0.213),
      door: opening('narrow doorway', 0, 0.7715, 0, 0.8285, 0.213), 'cart door': opening('doorway', 0, 0.395, 0, 0.59, 0.24),
      ...pilasters('pier', piers, 0, 0.288, { out: 0.18, foot: 0.05, courses: 12, margin: 0.003 }), ...many('pier cap', piers, ([a, b]) => moulding('impost', [a, 0.221, b, 0.24], 0.27, { on: 0.16 })),
      ...pilasters('slip', thin, 0, 0.25, { out: 0.09, foot: 0.055, cap: 0.018, capProfile: 'impost' }), ...many('neck', thin, ([a, b]) => moulding('neck', [a, 0.216, b, 0.221], 0.12, { on: 0.09 })),
      ...many('transom', windows, ([m]) => ({ is: 'stone', box: wide(m, 0.057, 0.158, 0.166), out: -0.12, face: 'plain', margin: 0 })), ...many('sill', windows.filter((_, i) => i !== 4), ([m]) => ({ is: 'stone', box: wide(m, 0.066, 0.058, 0.067), out: 0.1, face: 'plain', margin: 0 })),
      'architrave left': along('neck', 0.25, 0.257, 0.1, undefined, [0.06, 0.33], { turned: undefined }), 'architrave right': along('neck', 0.25, 0.257, 0.1, undefined, [0.655, 0.94], { turned: undefined }),
      'cornice teeth': teeth(0.2715, 0.284, 0.013, 0.14, 0.03, inner), cornice: along('cornice', 0.284, 0.312, 0.4, inner, undefined, { shadow: true }),
      parapet: block(0, 0.312, 1, 0.371), 'parapet foot': along('plinth', 0.312, 0.323, 0.06, inner), 'coping left': along('cap', 0.36, 0.372, 0.09, undefined, [0, 0.33], { turned: undefined }), 'coping right': along('cap', 0.36, 0.372, 0.09, undefined, [0.655, 1], { turned: undefined }),
      ...many('parapet panel', [[0.075, 0.32], [0.665, 0.925]] as Span[], ([a, b]) => frame([a, 0.33, b, 0.353], 0.003, 0)),
      'end block 1': block(0, 0.371, 0.06, 0.39, 0.06), 'end block 2': block(0.94, 0.371, 1, 0.39, 0.06), ...many('end block cap', [piers[0], piers[3]], ([a, b]) => moulding('cap', [a, 0.386, b, 0.394], 0.12, { on: 0.06 })),
      ...many('pediment pier', [piers[1], piers[2]], ([a, b]) => block(a, 0.312, b, 0.392, 0.1)), ...many('pediment pier cap', [piers[1], piers[2]], ([a, b]) => moulding('impost', [a, 0.385, b, 0.402], 0.24, { on: 0.1 })),
      // A cornice bent over the middle: it lies level on two blocks at its ends, and its teeth follow the curve.
      pediment: { is: 'round', box: [0.325, 0.312, 0.66, 0.527], spring: 0.43, rim: 0.004, out: 0.02 }, 'pediment rim': { is: 'arch moulding', profile: 'cornice', box: [0.322, 0.43, 0.663, 0.529], ring: 0.026, out: 0.34 }, 'pediment teeth': { is: 'teeth', box: [0.3485, 0.422, 0.6365, 0.5025], ring: 0.009, every: 0.0115, out: 0.13, from: 0.02 },
      ...many('pediment return', [[0.325, 0.36], [0.625, 0.66]] as Span[], ([a, b]) => moulding('cornice', [a, 0.404, b, 0.431], 0.32, { on: 0.02 })), ...many('pediment return teeth', [[0.325, 0.36], [0.625, 0.66]] as Span[], ([a, b]) => ({ is: 'teeth', box: [a, 0.397, b, 0.406], every: 0.0115, out: 0.12, from: 0.03 })),
      'pediment ring': { is: 'arch moulding', profile: 'archivolt', box: [0.3875, 0.353, 0.5975, 0.458], ring: 0.012, out: 0.09 }, 'pediment ring within': { is: 'arch moulding', profile: 'cap', box: [0.4095, 0.349, 0.5755, 0.433], ring: 0.008, out: 0.05 },
      'pediment leaf': ornament('keyleaf', [0.479, 0.466, 0.507, 0.499], 0.16, 0.1),
      'letters arch': letters('raised', 'GRAIN & SEED MERCHANTS', [0.412, 0.345, 0.583, 0.42], { bow: 0.76, out: 0.05 }), 'letters 2': letters('raised', 'STORE', [0.457, 0.352, 0.537, 0.367], { out: 0.05 }),
    },
  };
})();

const MEEK_1: MeasuredFront = (() => {
  const heads = [0.095, 0.335, 0.648, 0.889];
  const rails: readonly (readonly [number, number, number])[] = [[0.03, 0.148, 7], [0.171, 0.2995, 7], [0.6875, 0.815, 7], [0.838, 0.97, 7]];
  const attic: readonly Span[] = [[0.2995, 0.3375], [0.6495, 0.6875]];
  const breaks = over(attic, 0.1, 0.002);
  return {
    record: 'meek-1', read: true, levels: [0, 0.3], bands: { to: 0.3, ends: 0.04, every: 0.0198, plinth: 0.045 }, reveal: 0.014,
    assumed: "the name on the pediment: 'Anderson & Co., Flour and Grain Merchants' in raised letters about 1882, J. & T. Meek's store by 1911; that the lantern of about 1882 still hung there",
    parts: {
      ...openings('window', 'arched window', 0, [0.095, 0.335, 0.648, 0.889], 0.066, 0.062, 0.215, true), ...openings('door', 'arched doorway', 0, [0.218, 0.766], 0.066, 0, 0.215, true), 'cart door': opening('arched cart door', 0, 0.4245, 0, 0.5595, 0.25, 0.0675),
      'cart light': { is: 'fanlight', box: [0.4245, 0.1825, 0.5595, 0.25], bars: 3, upright: true, from: -0.14 },
      ...many('sill', heads, (m) => moulding('impost', wide(m, 0.086, 0.05, 0.062), 0.34, { on: 0.2 })), lantern: { is: 'lantern', box: [0.005, 0.164, 0.035, 0.204], from: 0.27 },
      'cornice teeth': teeth(0.29, 0.299, 0.0108, 0.08, 0.03, breaks), 'cornice bed': along('neck', 0.279, 0.2845, 0.06), cornice: along('cornice', 0.297, 0.315, 0.4, breaks, undefined, { shadow: true }),
      ...Object.assign({}, ...rails.map(([a, b, n], i) => balusters(`balustrade ${i + 1}`, [a, b], n, 0.315, 0.382, 0.027, 0.011, 0.72))),
      'middle block 1': block(0.148, 0.315, 0.171, 0.382, 0.02), 'middle block 2': block(0.815, 0.315, 0.838, 0.382, 0.02), 'end block 1': block(0, 0.315, 0.03, 0.385, 0.06), 'end block 2': block(0.97, 0.315, 1, 0.385, 0.06),
      ...many('block cap', [[0, 0.03], [0.97, 1]] as Span[], ([a, b]) => moulding('cap', [a, 0.378, b, 0.387], 0.12, { on: 0.06 })),
      pediment: { is: 'hood', box: [0.292, 0.315, 0.694, 0.456], shoulder: 0.393, half: 0.13, rim: 0.018, out: 0.3, body: true },
      ...Object.fromEntries(attic.map(([a, b], i) => [`pediment pier ${i + 1}`, block(a, 0.315, b, 0.393, 0.1)])), ...many('pediment pier foot', attic, ([a, b]) => moulding('plinth', [a, 0.315, b, 0.326], 0.16, { on: 0.1 })), ...carvings('drops', 'drops', [0.3185, 0.6685], 0.028, 0.335, 0.385, 0.115),
      panel: { is: 'hood', box: [0.345, 0.341, 0.641, 0.42], shoulder: 0.367, half: 0.123, rim: 0.008, out: 0.07 },
      'urn foot 1': block(0.302, 0.411, 0.333, 0.427, 0.06), 'urn foot 2': block(0.653, 0.411, 0.684, 0.427, 0.06), ...many('urn', [0.3175, 0.6685], (m) => ornament('urn', wide(m, 0.0255, 0.427, 0.47), 0.48, -0.24)), ...many('end urn', [0.0128, 0.9872], (m) => ornament('urn', wide(m, 0.0255, 0.384, 0.427), 0.48, -0.24)),
      scroll: ornament('slopeRight', [0.6875, 0.382, 0.735, 0.404], 0.2, -0.16), 'scroll 2': ornament('slopeLeft', [0.251, 0.382, 0.2995, 0.404], 0.2, -0.16),
      'letters 1': letters('raised', 'J. & T. MEEK', [0.407, 0.374, 0.579, 0.41], { bow: 0.4, out: 0.05 }), 'letters 2': letters('raised', 'GRAIN MERCHANTS', [0.36, 0.346, 0.626, 0.366], { out: 0.05 }),
    },
  };
})();

/** The carved top of one end of the National Mortgage store, gone today, read off the photograph of about 1882 (REF-037): three blocks and a leaf. */
const tablet = (side: string, u: number): Parts => ({
  [`${side} top`]: block(u, 0.554, u + 0.2, 0.575, 0.04), [`${side} outer block`]: block(u, 0.575, u + 0.035, 0.605, 0.06), [`${side} inner block`]: block(u + 0.165, 0.575, u + 0.2, 0.605, 0.06),
  [`${side} tablet`]: block(u + 0.045, 0.575, u + 0.155, 0.62, 0.1), [`${side} tablet cap`]: moulding('impost', [u + 0.035, 0.62, u + 0.165, 0.632], 0.2), [`${side} tablet head`]: block(u + 0.06, 0.632, u + 0.14, 0.645, 0.1),
  [`${side} tablet panel`]: frame([u + 0.056, 0.583, u + 0.144, 0.612], 0.004, 0.1), [`${side} leaf`]: { is: 'leaf', box: [u + 0.065, 0.645, u + 0.135, 0.702] },
});
const NATIONAL_MORTGAGE: MeasuredFront = (() => {
  const big: readonly Span[] = [[0.005, 0.035], [0.165, 0.195], [0.805, 0.835], [0.965, 0.995]];
  const upper = [0.1, 0.255, 0.3705, 0.486, 0.6015, 0.717, 0.898];
  const slim = [0.0565, 0.1435, 0.2115, 0.2985, 0.327, 0.414, 0.4425, 0.5295, 0.558, 0.645, 0.6735, 0.7605, 0.8545, 0.9415];
  const breaks = over(big, 0.1, 0.003);
  const low = [0.1, 0.262, 0.7225, 0.8975];
  return {
    record: 'national-mortgage-store', read: true, levels: [0, 0.291, 0.542], reveal: 0.014, assumed: 'the painted name; the wall is bare on every picture',
    parts: {
      door: opening('arched doorway', 0, 0.064, 0, 0.136, 0.215, 0.036), 'cart door': opening('arched cart door', 0, 0.383, 0, 0.585, 0.228, 0.043),
      'window 1': opening('arched window', 0, 0.226, 0.06, 0.298, 0.215, 0.036), 'window 2': opening('arched window', 0, 0.6865, 0.06, 0.7585, 0.215, 0.036), 'window 3': opening('arched window', 0, 0.8615, 0.06, 0.9335, 0.215, 0.036),
      ...openings('upper window', 'round sash', 1, upper, 0.062, 0.333, 0.495, true),
      ...many('head', low, (m) => ({ is: 'arch moulding', profile: 'archivolt', box: wide(m, 0.108, 0.179, 0.233), ring: 0.018, out: 0.11 })), 'cart head': { is: 'arch moulding', profile: 'archivolt', box: [0.363, 0.185, 0.605, 0.248], ring: 0.02, out: 0.13 }, ...keys('cart key', [0.484], 0.028, 0.226, 0.268, 0.2), ...keys('head key', low, 0.022, 0.213, 0.246, 0.16),
      joints: { is: 'joints', box: [0, 0.0745, 1, 0.26], every: 0.0185, ring: 0.018, arches: [...low.map((m) => wide(m, 0.108, 0.179, 0.233)), [0.363, 0.185, 0.605, 0.248]] },
      ...many('impost', [[0.036, 0.064], [0.136, 0.226], [0.298, 0.383], [0.585, 0.6865], [0.7585, 0.8615], [0.9335, 0.964]] as Span[], ([a, b]) => moulding('impost', [a, 0.162, b, 0.179], 0.12, { turned: undefined })), 'cart light': { is: 'fanlight', box: [0.383, 0.185, 0.585, 0.228], bars: 3, upright: true, from: -0.13 },
      ...many('sill', low.slice(1), (m) => ({ is: 'stone', box: wide(m, 0.086, 0.049, 0.06), out: 0.12, face: 'plain', margin: 0 })),
      'neck line': along('neck', 0.262, 0.268, 0.07, breaks), 'string course': along('cornice', 0.277, 0.295, 0.28, breaks, undefined, { shadow: true }),
      ...many('console', slim, (u) => ornament('modillion', wide(u, 0.019, 0.297, 0.323), 0.15)), ...many('sill panel', upper, (m) => frame(wide(m, 0.06, 0.301, 0.318), 0.003, 0)),
      'sill course': along('impost', 0.321, 0.333, 0.17, breaks),
      ...pilasters('slim', slim.map((u) => [u - 0.0065, u + 0.0065] as const), 0.333, 0.46, { out: 0.07, base: 0.009, cap: 0.011, capProfile: 'impost' }),
      ...many('upper arch', upper, (m) => ({ is: 'arch moulding', profile: 'archivolt', box: wide(m, 0.098, 0.464, 0.513), ring: 0.016, out: 0.12 })), ...keys('upper key', upper, 0.021, 0.492, 0.524, 0.18),
      ...pilasters('pier', big, 0.3, 0.535, { out: 0.12, foot: 0.032, base: 0.01, cap: 0.034, capital: 'capital', wide: 0.044 }), 'architrave': along('neck', 0.5265, 0.5335, 0.06, breaks),
      cornice: along('cornice', 0.533, 0.554, 0.42, breaks, undefined, { shadow: true }), parapet: block(0.2, 0.554, 0.8, 0.575, 0.04),
      ...tablet('left', 0), ...tablet('right', 0.8),
      letters: letters('painted', 'NATIONAL MORTGAGE & AGENCY CO.', [0.24, 0.557, 0.76, 0.5725]),
    },
  };
})();

const DARLING_1: MeasuredFront = (() => {
  const piers: readonly Span[] = [[0, 0.053], [0.337, 0.392], [0.595, 0.65], [0.945, 1]];
  const heads = [0.113, 0.195, 0.277, 0.7155, 0.7975, 0.8795];
  const columns = [0.154, 0.236, 0.7565, 0.8385];
  const breaks = over(piers, 0.13, 0.003);
  const attic: readonly Span[] = [[0.337, 0.392], [0.597, 0.65]];
  return {
    record: 'darling-1', read: true, levels: [0, 0.292], reveal: 0.014,
    parts: {
      ...many('window', [[0.113, 0.083, 0.1537], [0.277, 0.2363, 0.307], [0.7155, 0.6855, 0.7562], [0.8795, 0.8388, 0.9095]] as const, ([m, a, b]) => ({ is: 'opening', kind: 'round sash', storey: 0, box: wide(m, 0.06, 0.066, 0.207), rise: 0.03, recess: [a, b] })),
      ...many('door', [[0.195, 0.1543, 0.2357], [0.7975, 0.7568, 0.8382]] as const, ([m, a, b]) => ({ is: 'opening', kind: 'arched doorway', storey: 0, box: wide(m, 0.06, 0, 0.207), rise: 0.03, recess: [a, b] })), 'cart door': opening('arched cart door', 0, 0.415, 0, 0.583, 0.255, 0.084),
      ...many('arch', heads, (m) => ({ is: 'arch moulding', profile: 'archivolt', box: wide(m, 0.0815, 0.177, 0.2215), ring: 0.0125, out: 0.12 })), ...keys('arch key', heads, 0.019, 0.202, 0.232, 0.17, false),
      'cart arch': { is: 'arch moulding', profile: 'archivolt', box: [0.397, 0.171, 0.601, 0.273], ring: 0.022, out: 0.16 }, ...keys('cart key', [0.499], 0.024, 0.248, 0.288, 0.21, false), 'cart light': { is: 'fanlight', box: [0.415, 0.171, 0.583, 0.255], bars: 7, from: -0.13 },
      ...many('cart impost', [[0.392, 0.415], [0.583, 0.595]] as Span[], ([a, b]) => moulding('impost', [a, 0.16, b, 0.171], 0.14, { turned: undefined })),
      // Between the lights stand round columns, their caps under the feet of the arches.
      ...many('column', columns, (u) => ornament('column', wide(u, 0.02, 0.112, 0.167), 0.28, -0.22)), ...many('column cap', columns, (u) => moulding('impost', wide(u, 0.021, 0.163, 0.177), 0.09)), ...many('column foot', columns, (u) => block(u - 0.0105, 0, u + 0.0105, 0.112, 0.06)),
      ...many('impost', [[0.066, 0.083], [0.307, 0.324], [0.6685, 0.6855], [0.9095, 0.9265]] as Span[], ([a, b]) => moulding('impost', [a, 0.163, b, 0.177], 0.1)),
      ...many('sill', [0.113, 0.277, 0.7155, 0.8795], (m) => ({ is: 'stone', box: wide(m, 0.06, 0.056, 0.066), out: 0.1, face: 'plain', margin: 0 })),
      ...pilasters('pier', piers, 0, 0.292, { out: 0.18, foot: 0.115, courses: 5, margin: 0.004, cap: 0.015, head: 0.045 }), ...many('pier head panel', piers, ([a, b]) => frame([a + 0.01, 0.251, b - 0.01, 0.275], 0.004, 0.18)),
      ...many('string line', [[0.053, 0.337], [0.65, 0.945]] as Span[], (q) => along('neck', 0.234, 0.241, 0.06, undefined, q, { turned: undefined })), ...many('boss panel', [[0.067, 0.175], [0.215, 0.323], [0.664, 0.772], [0.812, 0.92]] as Span[], ([a, b]) => frame([a, 0.25, b, 0.272], 0.003, 0)), ...many('boss', [0.195, 0.792], (m) => ornament('boss', wide(m, 0.022, 0.25, 0.272), 0.06)),
      'cornice teeth': teeth(0.2775, 0.286, 0.0102, 0.08, 0.04, breaks), cornice: along('cornice', 0.286, 0.309, 0.4, breaks, undefined, { shadow: true }),
      ...balusters('balustrade 1', [0.053, 0.337], 16, 0.309, 0.367, 0.012, 0.012, 0.78), ...balusters('balustrade 2', [0.65, 0.945], 16, 0.309, 0.367, 0.012, 0.012, 0.78), ...Object.assign({}, ...[piers[0], piers[3]].map(([a, b], i) => ({ [`balustrade ${i + 1} end`]: block(a, 0.309, b, 0.36, 0.08), [`balustrade ${i + 1} end cap`]: moulding('cap', [a, 0.355, b, 0.369], 0.16, { on: 0.08 }) }))),
      attic: block(0.337, 0.309, 0.65, 0.452), 'attic foot': along('impost', 0.355, 0.369, 0.13, over(attic, 0.08), [0.337, 0.65]), 'attic cap': along('cornice', 0.434, 0.455, 0.2, over(attic, 0.08), [0.33, 0.657]), 'attic pier': block(0.337, 0.369, 0.392, 0.477, 0.08), 'attic pier top': block(0.597, 0.369, 0.65, 0.477, 0.08),
      ...many('attic pier foot', attic, ([a, b]) => block(a, 0.309, b, 0.36, 0.08)), ...many('attic pier foot panel', attic, ([a, b]) => frame([a + 0.012, 0.32, b - 0.012, 0.347], 0.004, 0.08)),
      ...many('attic pier cap', attic, ([a, b]) => moulding('cap', [a, 0.47, b, 0.48], 0.14, { on: 0.08 })), ...many('attic pier panel', attic, ([a, b]) => frame([a + 0.012, 0.378, b - 0.012, 0.426], 0.004, 0.08)),
      scroll: ornament('slopeRight', [0.65, 0.367, 0.76, 0.408], 0.2, -0.16), 'scroll 2': ornament('slopeLeft', [0.227, 0.367, 0.337, 0.408], 0.2, -0.16),
      'letters 1': letters('raised', 'J. & T. MEEK.', [0.4, 0.378, 0.59, 0.402]), 'letters 2': letters('raised', 'MILLERS & GRAIN MERCHANTS.', [0.395, 0.326, 0.592, 0.34]),
    },
  };
})();

/** The two gables of greystone are twins but for a hand's breadth: rubble, tied by courses of white dressed stone that run from opening to
 *  opening. Between two of these only the short stones at the corners and jambs are white. The foot of the wall is plastered. */
const gable = (record: string, w1: Box, w2: Box, door: Box, doorRise: number, stones: Box, eaves: number, name: string, assumed?: string): MeasuredFront => {
  const lintel = w1[3];
  const step = (lintel - w1[1]) / 7;
  const rows = Array.from({ length: 7 }, (_, i) => [w1[1] + i * step, w1[1] + (i + 1) * step] as const);
  const walls: readonly Span[] = [[0, w1[0]], [w1[2], door[0]], [door[2], w2[0]], [w2[2], 1]];
  const [corner, light, jamb] = [0.044, 0.031, 0.064];
  // Which stones stand at both ends of a stretch of wall.
  const ends = [[corner, light], [light, jamb], [jamb, light], [light, corner]] as const;
  const white = (box: Box): FrontPart => ({ is: 'stone', box, out: 0.03, face: 'plain', margin: 0 });
  return {
    record, read: true, levels: [0, eaves], assumed,
    parts: {
      'window 1': opening('tall sash', 0, ...w1), 'window 2': opening('tall sash', 0, ...w2), door: opening('arched cart door', 0, ...door, doorRise),
      ...many('plastered foot', [[0, door[0]], [door[2], 1]] as Span[], ([a, b]) => block(a, 0, b, w1[1] - 0.006, 0.03)),
      ...many('white course', rows.filter((_, i) => i % 2 === 0).flatMap(([v0, v1]) => walls.map(([a, b]) => [a, v0 + 0.0008, b, v1 - 0.0008] as Box)), white),
      ...many('white stone', rows.filter((_, i) => i % 2).flatMap(([v0, v1]) => walls.flatMap(([a, b], k) => [[a, v0, a + ends[k][0], v1], [b - ends[k][1], v0, b, v1]] as Box[])), white),
      ...many('lintel', [w1, w2], ([a, , c, d]) => white([a - 0.02, d, c + 0.02, d + 0.033])), ...many('corner stone', [0, 1 - 0.066], (u) => white([u, lintel, u + 0.066, lintel + 0.03])),
      ...many('door stone', [[door[0] - jamb, door[0]], [door[2], door[2] + jamb]] as Span[], ([a, b]) => white([a, lintel, b, lintel + 0.03])), ...many('springer', [[door[0] - 0.045, door[0]], [door[2], door[2] + 0.045]] as Span[], ([a, b]) => white([a, lintel + 0.031, b, stones[1] + 0.012])),
      ...many('sill', [w1, w2], ([a, b, c]) => moulding('plain', [a - 0.028, b - 0.024, c + 0.028, b], 0.12)),
      'arch stones': { is: 'arch', box: stones, ring: stones[3] - door[3], out: 0.05 }, 'arch key': { is: 'key', box: wide(halfway([stones[0], stones[2]]), 0.036, door[3] - 0.004, stones[3] + 0.006), foot: 0.8, out: 0.075, face: 'plain' },
      'letters arch': letters('painted', name, [stones[0] + 0.02, stones[1] + 0.002, stones[2] - 0.02, stones[3]], { bow: 0.66, out: 0.1 }),
    },
  };
};

export const HARBOUR_STREET: Readonly<Record<string, MeasuredFront>> = {
  // Four bays in all, from the south: the painted words run over three of them, from north to south as one reads.
  'loan-mercantile-1': loan([['USE', [0.035, 0.587, 0.165, 0.619], 0]]),
  'loan-mercantile-2': loan([['WOOL', [0.75, 0.587, 0.97, 0.619], 0], ['AND GRAIN WAREHO', [0.105, 0.587, 0.965, 0.619], 1]]),
  'farmers-coop': FARMERS, 'meek-1': MEEK_1, 'national-mortgage-store': NATIONAL_MORTGAGE, 'darling-1': DARLING_1,
  'darling-3': gable('darling-3', [0.13, 0.127, 0.235, 0.34], [0.755, 0.127, 0.86, 0.34], [0.375, 0, 0.615, 0.447], 0.052, [0.33, 0.395, 0.665, 0.492], 0.415, 'DARLING & McDOWELL', 'the name on the arch stones, after the other gable'),
  'lane-emulsion': gable('lane-emulsion', [0.145, 0.15, 0.245, 0.358], [0.755, 0.15, 0.858, 0.358], [0.375, 0, 0.625, 0.46], 0.052, [0.335, 0.42, 0.66, 0.505], 0.42, "LANE'S EMULSION", 'that the name on the arch stones was there in 1914: Lane had the store from 1907'),
  'harbour-board': HARBOUR_BOARD,
};
