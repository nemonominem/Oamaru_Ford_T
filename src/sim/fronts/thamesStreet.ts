// The measured fronts of Thames Street (A-031, C-211). What is said of every place and size: kit.ts.
import { along, block, each, frame, keys, letters, many, moulding, opening, openings, ornament, over, pilasters, teeth, wide, type FrontPart, type MeasuredFront, type Parts, type Span } from './kit';

/**
 * Bank of New South Wales, Thames Street (1883). 0 and 1 are the outer edges of the portico's pedestals; the wall behind it reaches a little further
 * on both sides. Read from two standpoints in the street, so that the depth of the portico is measured too (tools/measure/bank-nsw.json).
 */
const BANK_NSW: MeasuredFront = (() => {
  const columns = Array.from({ length: 6 }, (_, k) => 0.5 + (k - 2.5) * 0.1835);
  const bays = Array.from({ length: 5 }, (_, k) => 0.5 + (k - 2) * 0.1835);
  const spread = (half: number, at: readonly number[] = columns): Span[] => at.map((c) => [c - half, c + half] as const);
  const WALL: Span = [-0.074, 1.074];
  /** Pilasters behind the columns, and one at each corner of the wall. */
  const behind = [-0.047, ...columns, 1.047];
  /** What lies on the columns lies on the wall behind them at the same height, and goes round the whole building. */
  const entablature = ([a, b]: Span, name = ''): Parts => Object.fromEntries(Object.entries<FrontPart>({
    architrave: along('architrave', 0.643, 0.668, 0.09, undefined, [a, b]),
    'bed moulding': along('impost', 0.7055, 0.7125, 0.1, undefined, [a, b]),
    dentils: teeth(0.7125, 0.723, 0.0073, 0.14, 0.06, undefined, [a - 0.004, b + 0.004]),
    'dentil bed': along('plain', 0.7125, 0.7235, 0.07, undefined, [a, b]),
    'modillion bed': along('impost', 0.723, 0.7275, 0.24, undefined, [a, b]),
    modillions: { is: 'row', shape: 'modillion', box: [a - 0.012, 0.7265, b + 0.012, 0.7385], every: 0.0375, wide: 0.017, from: 0.12, deep: 0.5 },
    'modillion wall': along('plain', 0.727, 0.739, 0.16, undefined, [a, b]),
    cornice: along('crown', 0.7375, 0.7545, 0.79, undefined, [a, b], { shadow: true }),
  }).map(([n, p]) => [`${name}${n}`, p]));
  const pedestal = (name: string, [a, b]: Span, deep: number, out: number): Parts => ({
    [name]: block(a, 0, b, 0.138, out),
    [`${name} foot`]: moulding('plinth', [a, 0, b, 0.045], out + 0.11, { on: out, back: deep }),
    [`${name} cap`]: moulding('impost', [a, 0.111, b, 0.138], out + 0.16, { on: out, back: deep }),
    [`${name} head`]: block(a + 0.004, 0.138, b - 0.004, 0.1455, out - 0.03),
  });
  return {
    record: 'bank-nsw', read: true, levels: [0, 0.376, 0.754], wall: WALL, free: true, reveal: 0.02,
    assumed: 'the iron gate of the entrance, left open against the pedestals and not drawn',
    portico: {
      by: 0.178,
      parts: {
        // The floor of the portico, with three steps between the two middle pedestals.
        'floor 1': { is: 'block', box: [0.01, 0, 0.449, 0.03], back: 2.6 }, 'floor 2': { is: 'block', box: [0.551, 0, 0.99, 0.03], back: 2.6 },
        'floor 3': { is: 'block', box: [0.449, 0, 0.551, 0.03], out: -0.7, back: 2.6 }, 'step 1': { is: 'block', box: [0.449, 0, 0.551, 0.01], out: 0.05, back: 0.8 }, 'step 2': { is: 'block', box: [0.449, 0, 0.551, 0.02], out: -0.33, back: 0.8 },
        ...Object.assign({}, ...spread(0.04).map((s, i) => {
          const p = pedestal(`pedestal ${i + 1}`, s, 1.1, 0.13);
          return { ...p, [`pedestal ${i + 1}`]: { is: 'block', box: [s[0], 0, s[1], 0.138], out: 0.13, back: 1.1 }, [`pedestal ${i + 1} head`]: { is: 'block', box: [s[0] + 0.002, 0.138, s[1] - 0.002, 0.1455], out: 0.1, back: 1.07 }, [`pedestal ${i + 1} panel`]: frame([s[0] + 0.0145, 0.046, s[1] - 0.0145, 0.098], 0.004, 0.13, 0.03) };
        })),
        ...many('column', columns, (c) => ornament('flutedColumn', wide(c, 0.0745, 0.1455, 0.573), 0.0745 * 15.12, -1.03)),
        ...many('capital', columns, (c) => ornament('roundCapital', wide(c, 0.0755, 0.572, 0.643), 0.0755 * 15.12, -1.04)),
        // Between the pedestals a rail on stout uprights with round heads between them; the middle bay is the entrance.
        ...Object.assign({}, ...[0, 1, 3, 4].map((k): Parts => {
          const [a, b] = [columns[k] + 0.04, columns[k + 1] - 0.04];
          const n = `rail ${k + 1}`;
          return {
            [`${n} foot`]: { is: 'block', box: [a, 0, b, 0.032], out: -0.2, back: 0.62 },
            [n]: { is: 'forward wall', box: [a, 0.032, b, 0.088], out: -0.24, back: 0.58, arches: [0, 1, 2].map((i) => [a + ((i + 0.5) * (b - a)) / 3, 0.0715, 0.0088] as const) },
            [`${n} coping`]: moulding('impost', [a, 0.086, b, 0.099], 0.09, { on: -0.24, back: 0.34, turned: undefined }),
            ...many(`${n} upright cap`, [1, 2], (i) => moulding('cap', wide(a + (i * (b - a)) / 3, 0.0105, 0.064, 0.0685), -0.2, { on: -0.24, back: 0.34 })),
          };
        })),
        ceiling: { is: 'block', box: [0.0175, 0.664, 0.9825, 0.755], back: 2.7 },
        beam: { is: 'block', box: [0.0175, 0.643, 0.9825, 0.666], back: 0.72 }, 'beam 1': { is: 'block', box: [0.0175, 0.643, 0.065, 0.666], back: 2.7 }, 'beam 2': { is: 'block', box: [0.935, 0.643, 0.9825, 0.666], back: 2.7 },
        ...entablature([0.0175, 0.9825]),
        letters: letters('raised', 'BANK', [0.25, 0.679, 0.36, 0.7], { out: 0.03 }), 'letters of': letters('raised', 'OF', [0.371, 0.68, 0.395, 0.692], { out: 0.03 }), 'letters 2': letters('raised', 'NEW SOUTH WALES.', [0.41, 0.679, 0.765, 0.7], { out: 0.03 }),
        attic: { is: 'block', box: [0.0175, 0.754, 0.9825, 0.8465], back: 2.7 }, 'attic middle': { is: 'block', box: [columns[2] - 0.027, 0.754, columns[3] + 0.027, 0.8505], out: 0.04, back: 0.6 },
        'attic foot': along('plinth', 0.754, 0.812, 0.1, over(spread(0.027), 0.08), [0.0175, 0.9825], { back: 2.7 }),
        ...Object.fromEntries(columns.map((c, i) => [`attic pier ${i + 1}`, { is: 'block', box: wide(c, 0.054, 0.8, 0.845), out: 0.07, back: 0.3 } as FrontPart])),
        'attic coping': along('cap', 0.8435, 0.8535, 0.07, over(spread(0.027), 0.07), [0.0175, 0.9825], { back: 2.7 }),
      },
    },
    parts: {
      door: opening('doorway', 0, 0.4625, 0.03, 0.5375, 0.325),
      ...openings('window', 'plate sash', 0, bays.filter((_, k) => k !== 2), 0.073, 0.16, 0.325),
      ...openings('upper window', 'plate sash', 1, bays, 0.073, 0.43, 0.588, true),
      // The foot of the wall is the pedestals' own, with the same cap, broken forward under every pilaster.
      dado: along('plinth', 0, 0.045, 0.1, over(spread(0.03, behind), 0.12), WALL),
      'dado cap left': along('impost', 0.111, 0.138, 0.13, over(spread(0.03, behind.slice(0, 4)), 0.12), [WALL[0], 0.45]), 'dado cap right': along('impost', 0.111, 0.138, 0.13, over(spread(0.03, behind.slice(4)), 0.12), [0.55, WALL[1]]),
      ...many('pilaster foot', behind, (c) => block(c - 0.03, 0.04, c + 0.03, 0.146, 0.12)),
      ...pilasters('pilaster', spread(0.025, behind), 0.1455, 0.643, { out: 0.15, base: 0.0195, cap: 0.07, capital: 'capital', wide: 0.0755, flutes: 7 }),
      'pilaster ring': along('neck', 0.5665, 0.572, 0.02, over(spread(0.025, behind), 0.15), WALL),
      // Channelled stones between the pilasters, below and above.
      'channels below': { is: 'joints', box: [WALL[0], 0.165, WALL[1], 0.36], every: 0.0242, ring: 0, arches: [...bays.map((c) => [c - 0.0545, 0.36, c + 0.0545, 0.36] as const), ...behind.map((c) => [c - 0.026, 0.4, c + 0.026, 0.4] as const)] },
      ...many('window surround', bays.filter((_, k) => k !== 2), (c) => ({ is: 'surround', box: [c - 0.0515, 0.15, c + 0.0515, 0.334], ring: 0.015, profile: 'architrave', out: 0.08 })),
      'door surround': { is: 'surround', box: [0.4465, 0.03, 0.5535, 0.334], ring: 0.016, profile: 'architrave', out: 0.1 },
      transom: { is: 'block', box: [0.4625, 0.283, 0.5375, 0.29], out: -0.12 },
      ...many('window head', bays, (c) => moulding('impost', wide(c, 0.112, 0.333, 0.344), 0.17)),
      ...many('window sill', bays.filter((_, k) => k !== 2), (c) => moulding('cap', wide(c, 0.11, 0.142, 0.152), 0.12)),
      ...many('window apron', bays.filter((_, k) => k !== 2), (c) => frame(wide(c, 0.09, 0.052, 0.105), 0.004, 0, 0.03)),
      'string course': along('plain', 0.358, 0.363, 0.05, undefined, WALL), 'string course cap': along('impost', 0.3875, 0.4005, 0.12, over(spread(0.0245, behind), 0.06), WALL),
      ...many('panel', bays, (c) => frame(wide(c, 0.112, 0.363, 0.3875), 0.003, 0, 0.03)),
      ...Object.assign({}, ...bays.map((c, i): Parts => ({
        [`panel ${i + 1} rosette`]: ornament('rosette', wide(c, 0.034, 0.3665, 0.3845), 0.04), [`panel ${i + 1} scroll 1`]: ornament('archSpray', [c - 0.052, 0.3665, c - 0.018, 0.3845], 0.035), [`panel ${i + 1} scroll 2`]: ornament('archSpray', [c + 0.018, 0.3665, c + 0.052, 0.3845], 0.035),
        [`upper sill ${i + 1}`]: moulding('cap', wide(c, 0.1, 0.42, 0.43), 0.1),
        [`upper strip ${i + 1}a`]: block(c - 0.0555, 0.43, c - 0.0365, 0.534, 0.05), [`upper strip ${i + 1}b`]: block(c + 0.0365, 0.43, c + 0.0555, 0.534, 0.05),
        [`upper impost ${i + 1}a`]: moulding('impost', [c - 0.0555, 0.533, c - 0.0365, 0.5525], 0.13), [`upper impost ${i + 1}b`]: moulding('impost', [c + 0.0365, 0.533, c + 0.0555, 0.5525], 0.13),
        [`upper arch ${i + 1}`]: { is: 'arch moulding', profile: 'archivolt', box: wide(c, 0.112, 0.5525, 0.6085), ring: 0.0195, out: 0.12 },
      }))),
      ...keys('upper key', bays, 0.0185, 0.586, 0.621, 0.2),
      ...entablature(WALL, 'wall '),
      parapet: block(WALL[0], 0.754, WALL[1], 0.8465),
      'parapet foot': along('plinth', 0.754, 0.812, 0.08, undefined, WALL), 'parapet coping': along('cap', 0.8435, 0.8535, 0.07, undefined, WALL),
    },
  };
})();

export const THAMES_STREET: Readonly<Record<string, MeasuredFront>> = { 'bank-nsw': BANK_NSW };
