// The fronts of Tyne Street, west and east side, as measured on photographs (C-196, C-211). Marks: tools/measure/<record>.json.
import { along, balusters, between, block, frame, halfway, keys, letters, many, moulding, opening, openings, ornament, over, pair, pilasters, teeth, twin, wide, type Box, type FrontPart, type MeasuredFront, type Parts, type Span } from './kit';

const surrounds = (name: string, boxes: readonly Box[], ring: number, out: number, foot?: number): Parts => many(name, boxes, ([a, b, c, d]) => ({ is: 'surround', profile: 'archivolt', ring, out, box: [a - ring, foot ?? b, c + ring, d + ring] }));
const at = (middles: readonly number[], width: number, v0: number, v1: number): Box[] => middles.map((m) => wide(m, width, v0, v1));

const EXCHANGE: MeasuredFront = (() => {
  const piers: readonly Span[] = [[0, 0.033], [0.187, 0.22], [0.387, 0.42], [0.57, 0.603], [0.765, 0.798], [0.962, 0.995]];
  const bays = between(piers, 0.009);
  const four = [piers[0], piers[1], piers[4], piers[5]];
  const parapet: readonly Span[] = [[0.033, 0.187], [0.22, 0.387], [0.603, 0.765], [0.798, 0.962]];
  return {
    record: 'exchange', read: true, levels: [0, 0.31, 0.539], reveal: 0.002,
    parts: {
      ...openings('window', 'plate sash', 0, [0.126, 0.312, 0.684, 0.875], 0.07, 0.075, 0.232), door: opening('narrow doorway', 0, 0.46, 0, 0.535, 0.232), ...openings('upper window', 'plate sash', 1, [0.127, 0.313, 0.497, 0.685, 0.877], 0.07, 0.333, 0.462),
      ...pilasters('pier', piers, 0, 0.3, { out: 0.13, foot: 0.062, base: 0.012, cap: 0.011, capProfile: 'cap', head: 0.035, flutes: 4 }),
      // Between cap and string course each pier carries a block with a small sunk panel.
      ...many('pier head panel', piers, ([a, b]) => frame([a + 0.006, 0.269, b - 0.006, 0.292], 0.003, 0.13)),
      ...many('neck line', bays, ([a, b]) => moulding('neck', [a - 0.009, 0.2535, b + 0.009, 0.2605], 0.06, { turned: undefined })),
      ...many('frieze panel', bays, ([a, b]) => frame([a, 0.267, b, 0.29], 0.004, 0)),
      ...surrounds('surround', [...at([0.126, 0.312], 0.07, 0.075, 0.232), [0.46, 0, 0.535, 0.232], ...at([0.684, 0.875], 0.07, 0.075, 0.232)], 0.019, 0.1),
      ...many('sill', bays.filter((_, i) => i !== 2), ([a, b]) => moulding('impost', [a - 0.009, 0.062, b + 0.009, 0.074], 0.14, { turned: undefined })),
      'string course': along('cornice', 0.299, 0.321, 0.24, over(piers, 0.1), undefined, { shadow: true }),
      ...pilasters('upper pier', piers, 0.325, 0.539, { out: 0.13, foot: 0.014, base: 0.012, cap: 0.012, capProfile: 'cap', head: 0.027, flutes: 4 }),
      'upper neck line': along('neck', 0.4995, 0.503, 0.05),
      ...surrounds('upper surround', at([0.127, 0.313, 0.497, 0.685, 0.877], 0.07, 0.333, 0.462), 0.019, 0.1, 0.323),
      cornice: along('cornice', 0.535, 0.555, 0.28, over(piers, 0.1), undefined, { shadow: true }),
      ...Object.fromEntries(parapet.map(([a, b], i) => [`balustrade ${i < 2 ? 1 : 2} bay ${(i % 2) + 1}`, { is: 'niches', box: [a, 0.551, b, 0.628], n: 7, wide: 0.62, foot: 0.02, head: 0.066, deep: 0.1 } as FrontPart])),
      'balustrade 1': along('cap', 0.626, 0.638, 0.08, undefined, [0, 0.387]), 'balustrade 2': along('cap', 0.626, 0.638, 0.08, undefined, [0.603, 1]),
      ...many('parapet pier', four, ([a, b]) => block(a, 0.551, b, 0.65, 0.07)), ...many('parapet pier foot', four, ([a, b]) => moulding('plinth', [a, 0.553, b, 0.572], 0.12, { on: 0.07 })), ...many('parapet pier cap', four, ([a, b]) => moulding('cap', [a, 0.638, b, 0.655], 0.15, { on: 0.07 })),
      attic: block(0.387, 0.551, 0.603, 0.695), 'attic pier 1': block(0.387, 0.551, 0.42, 0.7, 0.1), 'attic pier 2': block(0.57, 0.551, 0.603, 0.7, 0.1),
      'attic foot': along('plinth', 0.553, 0.573, 0.06, [[0.387, 0.42, 0.1], [0.57, 0.603, 0.1]], [0.387, 0.603]), 'attic panel': frame([0.43, 0.578, 0.56, 0.663], 0.005, 0),
      'attic cap': along('impost', 0.686, 0.705, 0.12, undefined, [0.42, 0.57], { turned: undefined }), 'attic pier cap 1': moulding('impost', [0.387, 0.697, 0.42, 0.717], 0.2, { on: 0.1 }), 'attic pier cap 2': moulding('impost', [0.57, 0.697, 0.603, 0.717], 0.2, { on: 0.1 }),
      scroll: ornament('slopeRight', [0.603, 0.638, 0.755, 0.68], 0.2, -0.16), 'scroll 2': ornament('slopeLeft', [0.235, 0.638, 0.387, 0.68], 0.2, -0.16),
      'letters 1': letters('raised', 'EXCHANGE', [0.45, 0.612, 0.542, 0.65], { bow: 0.45 }), 'letters 2': letters('raised', 'CHAMBERS', [0.443, 0.589, 0.551, 0.607]),
    },
  };
})();

const DALGETY: MeasuredFront = (() => {
  const piers: readonly Span[] = [[0.01, 0.043], [0.155, 0.187], [0.295, 0.325], [0.442, 0.474], [0.625, 0.655], [0.812, 0.842], [0.965, 0.997]];
  const bays = between(piers, 0.009);
  const plain = bays.filter((_, i) => i !== 2);
  const four = [piers[0], piers[1], piers[4], piers[5], piers[6]];
  const windows = [0.102, 0.239, 0.5445, 0.722, 0.908];
  return {
    record: 'dalgety', read: true, levels: [0, 0.298], reveal: 0.003,
    parts: {
      ...openings('window', 'plate sash', 0, windows, 0.07, 0.07, 0.225), door: opening('narrow doorway', 0, 0.342, 0, 0.416, 0.225),
      ...pilasters('pier', piers, 0, 0.298, { out: 0.13, foot: 0.05, base: 0.012, cap: 0.011, capProfile: 'cap', head: 0.035, flutes: 4 }),
      ...many('pier head panel', piers.filter((_, i) => i !== 2 && i !== 3), ([a, b]) => frame([a + 0.006, 0.269, b - 0.006, 0.292], 0.003, 0.13)),
      ...many('neck line', bays, ([a, b]) => moulding('neck', [a - 0.009, 0.2535, b + 0.009, 0.2605], 0.06, { turned: undefined })),
      ...many('frieze panel', bays, ([a, b]) => frame([a, 0.266, b, 0.291], 0.004, 0)),
      ...surrounds('surround', [...at(windows, 0.07, 0.07, 0.225), [0.342, 0, 0.416, 0.225]], 0.0165, 0.1),
      ...many('sill', plain, ([a, b]) => moulding('impost', [a - 0.009, 0.057, b + 0.009, 0.069], 0.14, { turned: undefined })),
      ...many('console', [piers[2], piers[3]], (p) => ornament('console', wide(halfway(p), 0.026, 0.262, 0.298), 0.3, 0.1)),
      cornice: along('cornice', 0.298, 0.314, 0.3, over([...piers.slice(0, 2), [0.285, 0.48], ...piers.slice(4)], 0.12), undefined, { shadow: true }),
      parapet: block(0, 0.314, 1, 0.386, 0.02), 'parapet foot': along('plinth', 0.314, 0.327, 0.08), coping: along('cap', 0.38, 0.394, 0.12, over(four, 0.07)),
      pediment: { is: 'triangle', profile: 'cornice', box: [0.285, 0.314, 0.48, 0.38], rim: 0.019, out: 0.42 }, 'pediment face': { is: 'triangle', box: [0.318, 0.314, 0.447, 0.359], rim: 0.0001, out: 0.12 }, 'pediment panel': { is: 'triangle', profile: 'cap', box: [0.346, 0.3225, 0.416, 0.345], rim: 0.002, out: 0.075 },
      'step': block(0.295, 0.38, 0.473, 0.4, 0.06), 'step cap': along('impost', 0.376, 0.388, 0.2, undefined, [0.295, 0.473]),
      ...many('letter panel', [[0.0475, 0.151], [0.1915, 0.291], [0.479, 0.6205], [0.6595, 0.8075], [0.8465, 0.9605]] as Span[], ([a, b]) => frame([a, 0.331, b, 0.363], 0.0035, 0.02)),
      ...Object.fromEntries(four.slice(0, 4).map(([a, b], i) => [`parapet pier ${i + 1}`, block(a, 0.314, b, 0.4, 0.09)])), 'parapet pier 5 end': block(0.965, 0.314, 0.997, 0.4, 0.09),
      ...many('ball', [0.105, 0.24, 0.54, 0.725, 0.905], (m) => ({ is: 'round', box: wide(m, 0.026, 0.394, 0.409), spring: 0.3945, rim: 0.002, out: 0 })),
      'carved top': ornament('yearCrest', [0.2935, 0.3975, 0.4695, 0.4395], 0.3, -0.36),
      'letters year': letters('raised', '1889', [0.3725, 0.417, 0.3905, 0.4265], { out: -0.16 }),
      'letters 1': letters('raised', 'NATIONAL', [0.055, 0.337, 0.15, 0.357]), 'letters 2': letters('raised', 'MORTGAGE', [0.195, 0.337, 0.287, 0.357]), 'letters 3': letters('raised', 'AND AGENCY CO', [0.485, 0.337, 0.614, 0.357]),
      'letters 4': letters('raised', 'OF NEW ZEALAND', [0.664, 0.337, 0.803, 0.357]), 'letters 5': letters('raised', 'LIMITED', [0.87, 0.337, 0.945, 0.357]),
    },
  };
})();

const FAMILTON: MeasuredFront = (() => {
  const piers: readonly Span[] = [[0.025, 0.075], [0.345, 0.395], [0.565, 0.61], [0.89, 0.935]];
  const imposts: readonly Span[] = [[0.065, 0.093], [0.17, 0.228], [0.305, 0.345], [0.395, 0.415], [0.535, 0.565]];
  return {
    record: 'familton', read: true, levels: [0, 0.357], reveal: 0.0025, assumed: 'the painted name on the frieze; that the middle arch was blank already',
    parts: {
      'window 1': opening('round sash', 0, 0.093, 0.09, 0.17, 0.28, 0.0125), 'window 2': opening('round sash', 0, 0.228, 0.09, 0.305, 0.28, 0.0125), 'cart door': opening('doorway', 0, 0.65, 0, 0.89, 0.305),
      'arch 1': { is: 'surround', profile: 'archivolt', ring: 0.021, rise: 0.023, out: 0.14, box: [0.067, 0.25, 0.1985, 0.305] }, 'arch 2': { is: 'surround', profile: 'archivolt', ring: 0.021, rise: 0.023, out: 0.14, box: [0.2065, 0.25, 0.338, 0.305] }, 'blank arch': { is: 'surround', profile: 'archivolt', ring: 0.019, rise: 0.033, out: 0.13, box: [0.392, 0.25, 0.554, 0.305] },
      ...many('impost', imposts, ([a, b]) => moulding('impost', [a, 0.23, b, 0.25], 0.18, { on: 0.05 })),
      ...many('jamb strip', [[0.075, 0.093], [0.17, 0.228], [0.305, 0.323], [0.399, 0.413], [0.537, 0.551]] as Span[], ([a, b]) => block(a, 0.09, b, 0.231, 0.05)),
      ...pilasters('pier', piers, 0, 0.357, { out: 0.16, foot: 0.05, base: 0.006, cap: 0.024, capProfile: 'plain', courses: 12 }),
      ...many('pier impost', piers, ([a, b]) => moulding('impost', [a, 0.226, b, 0.246], 0.25, { on: 0.14 })),
      'neck line': along('neck', 0.326, 0.333, 0.05, over(piers, 0.15)), ...many('pier head panel', piers, ([a, b]) => frame([a + 0.009, 0.337, b - 0.009, 0.353], 0.003, 0.23)),
      'sill course': along('impost', 0.078, 0.09, 0.16, undefined, [0.08, 0.34]), ...many('breast panel', [[0.09, 0.173], [0.225, 0.308]] as Span[], ([a, b]) => frame([a, 0.03, b, 0.069], 0.004, 0)),
      cornice: along('cornice', 0.357, 0.381, 0.34, over(piers, 0.13), undefined, { shadow: true }), 'cornice teeth': teeth(0.3595, 0.3655, 0.009, 0.05, 0.03, over(piers, 0.13, 0.002)),
      parapet: block(0, 0.381, 1, 0.42), 'parapet foot': along('plinth', 0.381, 0.39, 0.07, over(piers, 0.08)), ...many('parapet block', piers.slice(0, 3), ([a, b]) => block(a, 0.384, b, 0.428, 0.08)), 'parapet block 4 end': block(0.89, 0.384, 0.935, 0.428, 0.08),
      'letters 1': letters('painted', "FAMILTON'S", [0.095, 0.336, 0.325, 0.355]), 'letters 2': letters('painted', 'AUCTION', [0.405, 0.336, 0.555, 0.355]), 'letters 3': letters('painted', 'ROOMS', [0.68, 0.336, 0.82, 0.355]),
    },
  };
})();

const CRAIG: MeasuredFront = (() => {
  const piers: readonly Span[] = [[0.025, 0.075], [0.305, 0.36], [0.625, 0.685], [0.925, 0.975]];
  const lights = { half: 0.1025, spring: 0.27, head: 0.268, crown: 0.365, ring: 0.03, light: 0.044, apart: 0.08, sill: 0.09, rose: [0.295, 0.334] as Span, column: 0.021 };
  return {
    record: 'craig', read: true, levels: [0, 0.388], reveal: 0.005, assumed: 'the painted name on the raised parapet',
    parts: {
      ...pair(['window 1', 'window 2'], 0, 0.19, 0.08, 0.044, 0.09, 0.29), ...pair(['window 3', 'window 4'], 0, 0.808, 0.08, 0.044, 0.09, 0.29),
      'cart door': opening('arched cart door', 0, 0.4025, 0, 0.5825, 0.325, 0.09),
      ...twin('arch 1', 0.19, lights), ...twin('arch 2', 0.808, lights), ...many('arch spray', [0.19, 0.808], (m) => ornament('archSpray', wide(m, 0.15, 0.342, 0.386), 0.09, 0.02)),
      ...many('impost', [[0.077, 0.127], [0.253, 0.303], [0.6955, 0.745], [0.871, 0.921]] as Span[], ([a, b]) => moulding('impost', [a, 0.254, b, 0.27], 0.17)),
      'cart arch': { is: 'arch moulding', profile: 'archivolt', box: [0.362, 0.235, 0.623, 0.3655], ring: 0.0385, out: 0.2 }, ...keys('cart key', [0.4925], 0.036, 0.322, 0.384, 0.26), 'cart spray': ornament('archSpray', [0.4, 0.345, 0.585, 0.388], 0.09, 0.02),
      ...many('cart impost', [[0.362, 0.402], [0.583, 0.623]] as Span[], ([a, b]) => moulding('impost', [a, 0.219, b, 0.235], 0.2)), 'cart light': { is: 'fanlight', box: [0.4025, 0.235, 0.5825, 0.325], bars: 7, from: -0.12 },
      ...pilasters('pier', piers, 0, 0.388, { out: 0.18, foot: 0.03, base: 0.006, cap: 0.018, capProfile: 'impost', courses: 14, alternate: true, margin: 0.0045 }),
      'sill course 1': along('impost', 0.078, 0.09, 0.16, undefined, [0.1, 0.28]), 'sill course 2': along('impost', 0.078, 0.09, 0.16, undefined, [0.715, 0.9]), ...many('breast panel', [[0.125, 0.183], [0.197, 0.255], [0.743, 0.801], [0.815, 0.873]] as Span[], ([a, b]) => frame([a, 0.03, b, 0.066], 0.004, 0)),
      cornice: along('impost', 0.388, 0.402, 0.2, over(piers, 0.14, 0.003), undefined, { shadow: true }),
      parapet: { is: 'outline', foot: 0.4, points: [[0, 0.442], [0.12, 0.442], [0.12, 0.468], [0.205, 0.468], [0.205, 0.507], [0.8, 0.507], [0.8, 0.468], [0.885, 0.468], [0.885, 0.442], [1, 0.442]] },
      'parapet line': along('neck', 0.424, 0.43, 0.06, over(piers, 0.1, 0.003)), ...many('parapet block', piers, ([a, b]) => block(a - 0.003, 0.402, b + 0.003, 0.442, 0.1)), ...many('parapet cap', [[0, 0.12, 0.442], [0.12, 0.205, 0.468], [0.205, 0.8, 0.507], [0.8, 0.885, 0.468], [0.885, 1, 0.442]] as const, ([a, b, v]) => moulding('cap', [a, v - 0.008, b, v + 0.001], 0.06, { turned: undefined })),
      letters: letters('painted', 'J. CRAIG & CO.', [0.34, 0.45, 0.665, 0.492]),
    },
  };
})();

const TOWNSEND: MeasuredFront = (() => {
  const upper = [0.155, 0.374, 0.594, 0.812];
  return {
    record: 'townsend', read: true, levels: [0, 0.3, 0.55], reveal: 0.0127, assumed: 'the painted name between the floors',
    parts: {
      'window 1': opening('tall sash', 0, 0.024, 0.068, 0.12, 0.205), 'window 2': opening('tall sash', 0, 0.338, 0.068, 0.418, 0.205), 'window 3': opening('tall sash', 0, 0.665, 0.068, 0.745, 0.205), 'window 4': opening('tall sash', 0, 0.855, 0.068, 0.935, 0.205),
      'cart door': opening('doorway', 0, 0.165, 0, 0.285, 0.205), door: opening('narrow doorway', 0, 0.535, 0, 0.605, 0.205),
      ...openings('upper window', 'tall sash', 1, upper, 0.074, 0.335, 0.488),
      ...many('sill', [[0.012, 0.132], [0.326, 0.43], [0.653, 0.757], [0.843, 0.947]] as Span[], ([a, b]) => ({ is: 'stone', box: [a, 0.056, b, 0.068], out: 0.11, face: 'plain', margin: 0 })), ...many('upper sill', upper, (m) => ({ is: 'stone', box: wide(m, 0.104, 0.319, 0.332), out: 0.11, face: 'plain', margin: 0 })),
      'string course': along('impost', 0.287, 0.299, 0.14), 'string line': along('neck', 0.273, 0.281, 0.07), 'frieze line': along('neck', 0.513, 0.519, 0.06), 'cornice bed': along('cap', 0.538, 0.55, 0.14),
      cornice: along('cornice', 0.55, 0.578, 0.36, undefined, undefined, { shadow: true }),
      parapet: { is: 'outline', foot: 0.571, points: [[0, 0.598], [0.045, 0.598], [0.075, 0.605], [0.1, 0.628], [0.125, 0.634], [0.145, 0.655], [0.84, 0.655], [0.865, 0.634], [0.89, 0.628], [0.915, 0.605], [0.945, 0.598], [1, 0.598]] },
      letters: letters('painted', 'F. H. TOWNSEND, COAL & PRODUCE', [0.2, 0.226, 0.8, 0.262]),
    },
  };
})();

const MAIL: MeasuredFront = (() => {
  const piers: readonly Span[] = [[0.012, 0.08], [0.298, 0.365], [0.635, 0.702], [0.92, 0.988]];
  const upper: readonly Span[] = [[0.012, 0.07], [0.3, 0.36], [0.64, 0.7], [0.93, 0.988]];
  const low = { half: 0.107, spring: 0.3, head: 0.293, crown: 0.41, ring: 0.03, light: 0.044, apart: 0.08, sill: 0.105, rose: [0.324, 0.366] as Span, column: 0.034 };
  const high = { ...low, spring: 0.755, head: 0.728, crown: 0.86, sill: 0.595, rose: [0.776, 0.816] as Span };
  return {
    record: 'oamaru-mail', read: true, levels: [0, 0.55, 0.929], reveal: 0.0105, assumed: "the newspaper's painted name; the second line under 'Union' cannot be read and is left out",
    parts: {
      ...pair(['window 1', 'window 2'], 0, 0.185, 0.08, 0.044, 0.105, 0.315), ...pair(['window 3', 'window 4'], 0, 0.815, 0.08, 0.044, 0.105, 0.315), door: opening('arched cart door', 0, 0.385, 0, 0.615, 0.372, 0.1),
      ...pair(['upper window 1', 'upper window 2'], 1, 0.185, 0.08, 0.044, 0.59, 0.75), ...pair(['upper window 3', 'upper window 4'], 1, 0.5, 0.08, 0.044, 0.59, 0.75), ...pair(['upper window 5', 'upper window 6'], 1, 0.815, 0.08, 0.044, 0.59, 0.75),
      ...twin('arch 1', 0.185, low), ...twin('arch 2', 0.815, low), ...twin('upper arch 1', 0.185, high), ...twin('upper arch 2', 0.5, high), ...twin('upper arch 3', 0.815, high),
      'cart arch': { is: 'arch moulding', profile: 'archivolt', box: [0.36, 0.272, 0.64, 0.4], ring: 0.028, out: 0.2 }, ...keys('cart key', [0.5], 0.04, 0.368, 0.416, 0.27), 'cart light': { is: 'fanlight', box: [0.385, 0.272, 0.615, 0.372], bars: 7, from: -0.14 },
      ...many('impost', [[0.08, 0.122], [0.248, 0.298], [0.702, 0.752], [0.878, 0.92]] as Span[], ([a, b]) => moulding('impost', [a, 0.284, b, 0.3], 0.17, { turned: undefined })), ...many('cart impost', [[0.36, 0.385], [0.615, 0.64]] as Span[], ([a, b]) => moulding('impost', [a, 0.257, b, 0.272], 0.19)),
      ...many('upper impost', [[0.078, 0.122], [0.248, 0.3], [0.36, 0.437], [0.563, 0.64], [0.7, 0.752], [0.878, 0.922]] as Span[], ([a, b]) => moulding('impost', [a, 0.739, b, 0.755], 0.15, { turned: undefined })),
      ...pilasters('pier', piers, 0, 0.455, { out: 0.18, foot: 0.055, base: 0.008, cap: 0.034, capital: 'ionic', wide: 0.084, courses: 14, split: true, margin: 0.004 }),
      ...pilasters('upper pier', upper, 0.6, 0.92, { out: 0.16, base: 0.022, cap: 0.066, capital: 'capital', wide: 0.09 }),
      architrave: along('architrave', 0.455, 0.467, 0.1, over(piers, 0.16)), 'frieze block 1': block(0.012, 0.467, 0.08, 0.5, 0.18), ...many('frieze block mid', [piers[1], piers[2]], ([a, b]) => block(a, 0.467, b, 0.5, 0.18)), 'frieze block 4': block(0.92, 0.467, 0.988, 0.5, 0.18),
      'string course': along('cornice', 0.499, 0.534, 0.4, over(piers, 0.14, 0.004), undefined, { shadow: true }), 'string teeth': teeth(0.504, 0.5115, 0.0098, 0.05, 0.06, over(piers, 0.14, 0.004)),
      ...Object.assign({}, ...[0.185, 0.5, 0.815].map((m, i) => balusters(`apron ${i + 1}`, [m - 0.068, m + 0.068], 9, 0.538, 0.58, 0.004, 0.003, 0.72, 0))),
      ...many('pedestal', upper, ([a, b]) => block(a - 0.004, 0.534, b + 0.004, 0.6, 0.2)), ...many('pedestal panel', upper, ([a, b]) => frame([a + 0.012, 0.547, b - 0.012, 0.573], 0.004, 0.2)),
      'sill course': along('impost', 0.578, 0.592, 0.14, over(upper, 0.12, 0.004)),
      'upper architrave': along('architrave', 0.884, 0.895, 0.07), ...many('upper frieze block', upper, ([a, b]) => block(a, 0.918, b, 0.93, 0.17)),
      'cornice teeth': teeth(0.93, 0.937, 0.0095, 0.08, 0.02, over(upper, 0.16, 0.003)), ...Object.fromEntries(Array.from({ length: 27 }, (_, i) => { const u = 0.0235 + (i * 0.953) / 26; const front = upper.some(([a, b]) => u > a - 0.004 && u < b + 0.004); return [`modillion ${i + 1}`, ornament('modillion', wide(u, 0.021, 0.936, 0.957), 0.4, front ? 0.17 : 0.02)]; })),
      'cornice back': along('plain', 0.929, 0.95, 0.02, over(upper, 0.16, 0.003)), cornice: along('crown', 0.947, 0.974, 0.5, over(upper, 0.14, 0.004), undefined, { shadow: true }),
      ...balusters('balustrade 1', [0.07, 0.3], 11, 0.972, 1.075, 0.028, 0.018), ...balusters('balustrade 2', [0.7, 0.93], 11, 0.972, 1.075, 0.028, 0.018),
      pediment: { is: 'round', box: [0.355, 0.972, 0.645, 1.18], spring: 1.06, rim: 0.01, out: 0.03 }, 'pediment rim': { is: 'arch moulding', profile: 'rim', box: [0.35, 1.06, 0.65, 1.185], ring: 0.024, out: 0.3 }, 'pediment ring': { is: 'arch moulding', profile: 'archivolt', box: [0.374, 1.06, 0.626, 1.161], ring: 0.03, out: 0.16 },
      'pediment pier 1': block(0.3, 0.972, 0.355, 1.11, 0.12), 'pediment pier 2': block(0.645, 0.972, 0.7, 1.11, 0.12), ...many('pediment pier cap', [[0.3, 0.355], [0.645, 0.7]] as Span[], ([a, b]) => moulding('impost', [a, 1.106, b, 1.13], 0.24, { on: 0.12 })), ...many('pediment pier panel', [[0.3, 0.355], [0.645, 0.7]] as Span[], ([a, b]) => frame([a + 0.012, 1.01, b - 0.012, 1.09], 0.004, 0.12)),
      'end pedestal 1': block(0.012, 0.972, 0.07, 1.095, 0.09), 'end pedestal 2': block(0.93, 0.972, 0.988, 1.095, 0.09), ...many('end pedestal cap', [upper[0], upper[3]], ([a, b]) => moulding('impost', [a, 1.09, b, 1.11], 0.2, { on: 0.09 })),
      ...many('globe', [0.328, 0.672], (m) => ornament('globe', wide(m, 0.05, 1.13, 1.185), 0.56, -0.12)), ...many('end globe', [0.041, 0.959], (m) => ornament('globe', wide(m, 0.05, 1.11, 1.165), 0.56, -0.12)),
      'letters 1': letters('raised', 'UNION', [0.445, 1.065, 0.555, 1.1], { bow: 0.4, out: 0.05 }), 'letters 2': letters('raised', 'J. SMITH.', [0.44, 0.9, 0.56, 0.922]), 'letters 3': letters('painted', 'OAMARU MAIL', [0.375, 0.47, 0.625, 0.496]),
    },
  };
})();

const UNION: MeasuredFront = (() => {
  const piers: readonly Span[] = [[0.015, 0.075], [0.255, 0.315], [0.68, 0.74], [0.92, 0.98]];
  const heads = piers.map(([a, b]) => [a + 0.004, b - 0.004] as const);
  const breaks = over(piers, 0.16, 0.004);
  const brackets = [0.128, 0.176, 0.374, 0.436, 0.4935, 0.551, 0.613, 0.819, 0.867];
  return {
    record: 'union-company', read: true, levels: [0, 0.575, 1.095], reveal: 0.026, assumed: "the hanging sign: no picture of one is known; the Union Company's own name and trade, put as its offices did",
    parts: {
      'window 1': opening('plate sash', 0, 0.113, 0.13, 0.235, 0.415, 0.061), door: opening('arched doorway', 0, 0.76, 0, 0.882, 0.415, 0.061),
      'light 1': opening('tall sash', 0, 0.341, 0.13, 0.396, 0.417), 'light 2': opening('plate sash', 0, 0.43, 0.13, 0.555, 0.417), 'light 3': opening('tall sash', 0, 0.593, 0.13, 0.648, 0.417),
      'upper window 1': opening('plate sash', 1, 0.11, 0.685, 0.237, 0.97), 'upper light 1': opening('tall sash', 1, 0.343, 0.685, 0.396, 0.97), 'upper light 2': opening('plate sash', 1, 0.43, 0.685, 0.557, 0.98, 0.0635), 'upper light 3': opening('tall sash', 1, 0.593, 0.685, 0.647, 0.97), 'upper window 2': opening('plate sash', 1, 0.757, 0.685, 0.884, 0.97),
      ...pilasters('pier', piers, 0, 0.455, { out: 0.2, foot: 0.098, base: 0.018, cap: 0.052, capital: 'capital', wide: 0.092 }),
      ...many('pier backing', piers, ([a, b]) => block(a - 0.012, 0, b + 0.012, 0.452, 0.06)),
      // The stones over the openings part along the rays of their arches; over the level lights they lean out from the middle.
      ...many('arch stones', [0.174, 0.821], (m) => ({ is: 'wedges', box: wide(m, 0.1726, 0.354, 0.4555), joints: [[2, 0.063, 0.0863], [30, 0.063, 0.0997], [55, 0.063, 0.124], [80, 0.063, 0.103]], out: 0.07, face: 'plain', margin: 0 })), ...keys('arch key', [0.174, 0.821], 0.044, 0.408, 0.4555, 0.1, false),
      ...many('light stones', [[0.334, 0.403], [0.423, 0.4675], [0.5175, 0.562], [0.586, 0.655]] as Span[], ([a, b]) => ({ is: 'stone', box: [a, 0.42, b, 0.4495], out: 0.07, face: 'plain', margin: 0 })), ...keys('light key', [0.4925], 0.042, 0.42, 0.4495, 0.13, false),
      ...Object.fromEntries([[0.09, 0.11], [0.238, 0.252], [0.3185, 0.3385], [0.3985, 0.4275], [0.5575, 0.5905], [0.6505, 0.6765], [0.7435, 0.757], [0.885, 0.905]].flatMap(([a, b], k) => Array.from({ length: 5 }, (_, i): [string, FrontPart] => [`jamb ${k + 1} stone ${i + 1}`, { is: 'stone', box: [a, 0.13 + i * 0.0425, b, 0.13 + (i + 1) * 0.0425 - 0.004], out: 0.07, face: 'plain', margin: 0 }]))),
      ...many('impost', [[0.09, 0.1115], [0.2365, 0.252], [0.7435, 0.7585], [0.8835, 0.905], [0.3185, 0.341], [0.396, 0.43], [0.555, 0.593], [0.648, 0.6765]] as Span[], ([a, b]) => moulding('impost', [a, 0.341, b, 0.356], 0.13, { turned: undefined })), ...many('light head', [[0.3185, 0.3385], [0.3985, 0.4275], [0.5575, 0.5905], [0.6505, 0.6765]] as Span[], ([a, b]) => ({ is: 'stone', box: [a, 0.3575, b, 0.4165], out: 0.07, face: 'plain', margin: 0 })),
      'sill course': along('impost', 0.672, 0.685, 0.16, over(piers, 0.14, 0.004)), 'sill course 0': along('impost', 0.115, 0.13, 0.16, undefined, [0.08, 0.7]),
      architrave: along('architrave', 0.4555, 0.468, 0.12, breaks), frieze: along('plain', 0.468, 0.515, 0.04, breaks), 'string teeth': teeth(0.518, 0.528, 0.0193, 0.06, 0.05, breaks),
      'string course': along('cornice', 0.526, 0.567, 0.36, breaks, undefined, { shadow: true }),
      ...Object.fromEntries(piers.map(([a, b], i) => [`upper pier ${i + 1} pedestal`, block(a - 0.004, 0.567, b + 0.004, 0.68, 0.2)])), ...many('pedestal panel', piers, ([a, b]) => frame([a + 0.01, 0.6, b - 0.01, 0.652], 0.005, 0.2)), ...many('apron panel', [[0.1, 0.24], [0.335, 0.66], [0.755, 0.895]] as Span[], ([a, b]) => frame([a, 0.598, b, 0.652], 0.007, 0)),
      // Upstairs round columns stand on the pedestals.
      ...many('upper pier', piers, ([a, b]) => block(a + 0.004, 0.685, b - 0.004, 1.05, 0.08)), ...many('column', heads, (h) => ornament('column', wide(halfway(h), 0.058, 0.692, 0.99), 0.3, 0.02)), ...many('capital', heads, (h) => ornament('capital', wide(halfway(h), 0.088, 0.984, 1.046), 0.36, 0.05)),
      ...many('upper jamb', [[0.082, 0.11], [0.237, 0.25], [0.318, 0.343], [0.396, 0.414], [0.573, 0.593], [0.647, 0.677], [0.743, 0.757], [0.884, 0.912]] as Span[], ([a, b]) => block(a, 0.685, b, 0.9, 0.05)), ...many('upper impost', [[0.082, 0.11], [0.237, 0.25], [0.318, 0.343], [0.396, 0.43], [0.557, 0.593], [0.647, 0.677], [0.743, 0.757], [0.884, 0.912]] as Span[], ([a, b]) => moulding('impost', [a, 0.898, b, 0.918], 0.1, { turned: undefined })),
      'upper arch': { is: 'arch moulding', profile: 'archivolt', ring: 0.016, out: 0.09, box: [0.414, 0.9165, 0.573, 0.996] },
      ...keys('upper key', [0.1735, 0.8205], 0.042, 0.972, 1.018, 0.12, false), ...keys('upper middle key', [0.4935], 0.04, 0.978, 1.018, 0.14, false),
      'upper architrave': along('architrave', 1.018, 1.03, 0.07, breaks), 'upper frieze': along('plain', 1.03, 1.066, 0.03, breaks), 'cornice teeth': teeth(1.0665, 1.078, 0.0163, 0.06, 0.04, breaks),
      ...many('modillion', brackets, (u) => ornament('modillion', wide(u, 0.026, 1.08, 1.107), 0.3, 0.03)), ...Object.assign({}, ...piers.map(([a, b], i) => many(`modillion ${'abcd'[i]}`, [a + 0.004, (a + b) / 2, b - 0.004], (u) => ornament('modillion', wide(u, 0.02, 1.08, 1.107), 0.3, 0.19)))),
      'cornice back': along('plain', 1.077, 1.1, 0.02, breaks), cornice: along('crown', 1.095, 1.144, 0.46, breaks, undefined, { shadow: true }),
      attic: block(0.25, 1.144, 0.745, 1.275), 'attic pier 1': block(0.25, 1.144, 0.32, 1.3, 0.1), 'attic pier 2': block(0.675, 1.144, 0.745, 1.3, 0.1), 'attic cap': along('impost', 1.262, 1.29, 0.14, undefined, [0.32, 0.675], { turned: undefined }), ...many('attic pier cap', [[0.25, 0.32], [0.675, 0.745]] as Span[], ([a, b]) => moulding('impost', [a, 1.29, b, 1.318], 0.2, { on: 0.1 })),
      ...many('attic pier panel', [[0.25, 0.32], [0.675, 0.745]] as Span[], ([a, b]) => frame([a + 0.014, 1.18, b - 0.014, 1.27], 0.005, 0.1)), 'attic panel': frame([0.335, 1.188, 0.66, 1.243], 0.006, 0, 0.03),
      'end block 1': block(0.005, 1.144, 0.08, 1.225, 0.04), 'end block 2': block(0.915, 1.144, 0.99, 1.19, 0.04), 'end block cap 1': moulding('cap', [0.005, 1.222, 0.08, 1.24], 0.1, { on: 0.04 }), 'end block cap 2': moulding('cap', [0.915, 1.187, 0.99, 1.205], 0.1, { on: 0.04 }),
      'end foot 1': block(0.08, 1.144, 0.17, 1.19, 0), 'end foot 2': block(0.825, 1.144, 0.915, 1.19, 0),
      'slope 1': ornament('slopeLeft', [0.16, 1.18, 0.25, 1.24], 0.2, -0.16), 'slope 2': ornament('slopeRight', [0.745, 1.18, 0.835, 1.24], 0.2, -0.16),
      letters: letters('raised', 'UNION OFFICES', [0.35, 1.2, 0.645, 1.23], { out: 0.05 }),
      sign: { is: 'hung sign', box: [0.7455, 0.38, 0.7515, 0.5], text: 'UNION S.S. CO.', second: 'OF N.Z. LTD.', reach: 1.35, size: [1.05, 0.56] },
    },
  };
})();

const DALGETY_REAR: MeasuredFront = (() => {
  const piers: readonly Span[] = [[0, 0.04], [0.328, 0.377], [0.652, 0.699], [0.953, 1]];
  const windows = [0.1265, 0.2475, 0.454, 0.575];
  return {
    record: 'dalgety-rear', read: true, levels: [0, 0.35], reveal: 0.014, assumed: 'the painted name on the gable',
    parts: {
      ...openings('window', 'round sash', 0, windows, 0.07, 0.055, 0.232, true), 'cart door': opening('arched cart door', 0, 0.7485, 0, 0.9035, 0.228, 0.032),
      ...many('arch', windows, (m) => ({ is: 'arch moulding', profile: 'archivolt', box: wide(m, 0.118, 0.2, 0.262), ring: 0.022, out: 0.13 })), ...keys('arch key', windows, 0.022, 0.234, 0.268, 0.18, false),
      'cart arch': { is: 'arch moulding', profile: 'archivolt', box: [0.72, 0.196, 0.932, 0.26], ring: 0.028, out: 0.13 }, ...keys('cart key', [0.826], 0.026, 0.226, 0.268, 0.19, false), 'cart light': { is: 'fanlight', box: [0.7485, 0.196, 0.9035, 0.228], bars: 5, from: -0.1 },
      ...many('impost', [[0.068, 0.0915], [0.1615, 0.2125], [0.2825, 0.306], [0.395, 0.419], [0.489, 0.54], [0.61, 0.634], [0.72, 0.748], [0.904, 0.932]] as Span[], ([a, b]) => moulding('impost', [a, 0.186, b, 0.2], 0.14)),
      ...pilasters('pier', piers, 0, 0.33, { out: 0.16, foot: 0.05, base: 0.01, cap: 0.018 }),
      'string course': along('impost', 0.281, 0.294, 0.13, over(piers, 0.14)), cornice: along('cornice', 0.312, 0.338, 0.42, over(piers, 0.1), undefined, { shadow: true }), parapet: block(0, 0.338, 1, 0.39), coping: along('cap', 0.388, 0.405, 0.14, over([[0.33, 0.38], [0.655, 0.705]], 0.12)),
      'parapet pier 1': block(0.33, 0.338, 0.38, 0.425, 0.14), 'parapet pier 2': block(0.655, 0.338, 0.705, 0.425, 0.14), 'sill course': along('impost', 0.04, 0.055, 0.15, undefined, [0.05, 0.64]),
      letters: letters('painted', 'DALGETY & CO., GRAIN STORE', [0.27, 0.43, 0.75, 0.462]),
    },
  };
})();

export const TYNE_STREET: Readonly<Record<string, MeasuredFront>> = {
  craig: CRAIG, townsend: TOWNSEND, familton: FAMILTON, exchange: EXCHANGE, dalgety: DALGETY, 'oamaru-mail': MAIL, 'union-company': UNION, 'dalgety-rear': DALGETY_REAR,
  'exchange-rear': {
    record: 'exchange-rear', read: true, levels: [0, 0.535], reveal: 0.016,
    parts: {
      'window 1': opening('tall sash', 0, 0.1, 0.11, 0.21, 0.29), 'window 2': opening('tall sash', 0, 0.765, 0.11, 0.875, 0.29), 'cart door': opening('arched cart door', 0, 0.375, 0, 0.622, 0.41, 0.1235),
      'arch stones': { is: 'arch', box: [0.3605, 0.395, 0.6365, 0.462], ring: 0.04, out: 0.03 }, 'cart light': { is: 'fanlight', box: [0.375, 0.2865, 0.622, 0.41], bars: 7, from: -0.12 }, 'cart ring': { is: 'arch moulding', profile: 'plain', box: [0.3575, 0.2865, 0.6395, 0.4275], ring: 0.0175, out: 0.03 }, ...many('cart impost', [[0.315, 0.375], [0.622, 0.682]] as Span[], ([a, b]) => ({ is: 'stone', box: [a, 0.268, b, 0.2865], out: 0.12, face: 'plain', margin: 0 })), ...many('cart impost foot', [[0.315, 0.375], [0.622, 0.682]] as Span[], ([a, b]) => moulding('cap', [a + 0.008, 0.259, b - 0.004, 0.268], 0.08)),
      ...many('sill', [[0.088, 0.222], [0.753, 0.887]] as Span[], ([a, b]) => moulding('impost', [a, 0.095, b, 0.11], 0.12)), ...many('lintel', [[0.085, 0.225], [0.75, 0.89]] as Span[], ([a, b]) => ({ is: 'stone', box: [a, 0.292, b, 0.316], out: 0.04, face: 'plain', margin: 0 })),
      'letters arch': letters('painted', 'AUCTIONEERS', [0.375, 0.38, 0.622, 0.455], { bow: 0.667, out: 0.06 }),
    },
  },
};
