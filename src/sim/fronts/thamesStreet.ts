// The measured fronts of Thames Street (A-031, C-211). What is said of every place and size: kit.ts.
import { ATHENAEUM } from './athenaeum';
import { COURTHOUSE } from './courthouse';
import { EMPIRE_HOTEL } from './empireHotel';
import { OPERA_HOUSE } from './operaHouse';
import { POST_OFFICE } from './postOffice';
import { along, balusters, block, each, frame, keys, letters, many, moulding, opening, openings, ornament, over, pilasters, teeth, wide, type Breaks, type FrontPart, type MeasuredFront, type Parts, type ProfileName, type Span } from './kit';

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
  /** Runs of the open balustrade between the pedestals over the columns (REF-093). */
  const atticRuns = columns.slice(0, -1).map((c, i) => [c + 0.027, columns[i + 1] - 0.027] as Span);
  /** Runs of the wall's own balustrade between the pedestals over the pilasters (REF-093). */
  const parapetRuns = behind.slice(0, -1).map((c, i) => [c + 0.027, behind[i + 1] - 0.027] as Span);
  return {
    record: 'bank-nsw', read: true, levels: [0, 0.376, 0.754], wall: WALL, free: true, reveal: 0.02,
    assumed: 'the iron gate of the entrance, left open against the pedestals and not drawn',
    portico: {
      by: 0.178,
      parts: {
        // Steps and a path to the door between the two middle pedestals; behind the rails lies the ground, dark in their openings.
        'floor': { is: 'block', box: [0.449, 0, 0.551, 0.03], out: -0.7, back: 2.6 }, 'step 1': { is: 'block', box: [0.449, 0, 0.551, 0.01], out: 0.05, back: 0.8 }, 'step 2': { is: 'block', box: [0.449, 0, 0.551, 0.02], out: -0.33, back: 0.8 },
        ...Object.assign({}, ...spread(0.04).map((s, i) => {
          const p = pedestal(`pedestal ${i + 1}`, s, 1.1, 0.13);
          return { ...p, [`pedestal ${i + 1}`]: { is: 'block', box: [s[0], 0, s[1], 0.138], out: 0.13, back: 1.1 }, [`pedestal ${i + 1} head`]: { is: 'block', box: [s[0] + 0.002, 0.138, s[1] - 0.002, 0.1455], out: 0.1, back: 1.07 }, [`pedestal ${i + 1} panel`]: frame([s[0] + 0.0145, 0.046, s[1] - 0.0145, 0.098], 0.004, 0.13, 0.03), [`pedestal ${i + 1} stone`]: { is: 'stone', box: [s[0] + 0.0225, 0.0535, s[1] - 0.0225, 0.0885], out: 0.16, face: 'worm', margin: 0.0025 } };
        })),
        ...many('column', columns, (c) => ornament('flutedColumn', wide(c, 0.0745, 0.1455, 0.573), 0.0745 * 15.12, -1.03)),
        ...many('capital', columns, (c) => ornament('roundCapital', wide(c, 0.0755, 0.572, 0.643), 0.0755 * 15.12, -1.04)),
        // Between the pedestals a rail on stout uprights with round heads between them; the middle bay is the entrance.
        ...Object.assign({}, ...[0, 1, 3, 4].map((k): Parts => {
          const [a, b] = [columns[k] + 0.04, columns[k + 1] - 0.04];
          const n = `rail ${k + 1}`;
          return {
            [`${n} foot`]: { is: 'block', box: [a, 0, b, 0.027], out: -0.2, back: 0.62 },
            [n]: { is: 'forward wall', box: [a, 0.027, b, 0.088], out: -0.24, back: 0.58, arches: [0.13, 0.5, 0.87].map((at) => [a + at * (b - a), 0.0712, 0.0109] as const) },
            [`${n} hollow`]: { is: 'shade', box: [a, 0.027, b, 0.088], out: -0.84 },
            [`${n} coping`]: moulding('impost', [a, 0.086, b, 0.099], 0.09, { on: -0.24, back: 0.34, turned: undefined }),
            ...many(`${n} upright cap`, [0.315, 0.685], (at) => moulding('cap', wide(a + at * (b - a), 0.0175, 0.064, 0.0685), -0.2, { on: -0.24, back: 0.34 })),
          };
        })),
        // Towards the bank next door the foot of the pedestals runs on as a low wall with a railing, to a pillar.
        'yard wall': { is: 'block', box: [-0.141, 0, 0, 0.036], out: 0.05, back: 0.42 }, 'yard wall coping': moulding('plinth', [-0.141, 0.018, 0, 0.041], 0.1, { on: 0.05, back: 0.42, turned: undefined }),
        'yard railing': { is: 'railing', box: [-0.139, 0.041, 0, 0.0765], every: 0.0131, out: -0.16, head: 'lily' },
        'yard pillar': { is: 'block', box: [-0.165, 0, -0.141, 0.1], out: 0.05, back: 0.42 }, 'yard pillar foot': moulding('plinth', [-0.168, 0, -0.138, 0.041], 0.1, { on: 0.05, back: 0.42 }),
        'yard pillar ring': moulding('neck', [-0.165, 0.0785, -0.141, 0.0825], 0.09, { on: 0.05, back: 0.42 }), 'yard pillar cap': moulding('cap', [-0.165, 0.092, -0.141, 0.1025], 0.14, { on: 0.05, back: 0.42 }), 'yard pillar head': { is: 'block', box: [-0.163, 0.1, -0.143, 0.1105], out: 0.03, back: 0.38 },
        ceiling: { is: 'block', box: [0.0175, 0.664, 0.9825, 0.755], back: 2.7 },
        beam: { is: 'block', box: [0.0175, 0.643, 0.9825, 0.666], back: 0.72 }, 'beam 1': { is: 'block', box: [0.0175, 0.643, 0.065, 0.666], back: 2.7 }, 'beam 2': { is: 'block', box: [0.935, 0.643, 0.9825, 0.666], back: 2.7 },
        ...entablature([0.0175, 0.9825]),
        letters: letters('raised', 'BANK', [0.25, 0.679, 0.36, 0.7], { out: 0.03 }), 'letters of': letters('raised', 'OF', [0.371, 0.68, 0.395, 0.692], { out: 0.03 }), 'letters 2': letters('raised', 'NEW SOUTH WALES.', [0.41, 0.679, 0.765, 0.7], { out: 0.03 }),
        // The top is the open balustrade of about 1908 (REF-093), not today's solid attic, which NZHistory calls
        // "slightly reduced": foot, turned balusters about 0.25 m apart, coping, and a solid pedestal over every
        // column with a raised cap. Shares of the portico width: foot 0.0163, balusters 0.0596, coping 0.0166,
        // pedestals 0.054 wide, caps 0.064 wide and 0.0271 above the coping.
        ...Object.assign({}, ...atticRuns.map(([a, b], i) => balusters(i === 0 ? 'attic' : `attic run ${i + 1}`, [a, b], Math.max(1, Math.round((b - a) / 0.0163)), 0.754, 0.8465, 0.0163, 0.0166))),
        ...Object.assign({}, ...columns.map((c, i) => ({
          [`attic pier ${i + 1}`]: { is: 'block', box: wide(c, 0.054, 0.754, 0.8465), out: 0.07, back: 0.3 } as FrontPart,
          [`attic pier ${i + 1} cap`]: { is: 'block', box: wide(c, 0.064, 0.8465, 0.8736), out: 0.09, back: 0.3 } as FrontPart,
        }))),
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
      // The wall's own top carries the same open balustrade behind the portico (REF-093), between pedestals over the pilasters.
      ...Object.assign({}, ...parapetRuns.map(([a, b], i) => balusters(`parapet run ${i + 1}`, [a, b], Math.max(1, Math.round((b - a) / 0.0163)), 0.754, 0.8465, 0.0163, 0.0166))),
      ...Object.assign({}, ...behind.map((c, i) => ({
        [`parapet pier ${i + 1}`]: { is: 'block', box: wide(c, 0.054, 0.754, 0.8465), out: 0.05, back: 0.3 } as FrontPart,
        [`parapet pier ${i + 1} cap`]: { is: 'block', box: wide(c, 0.064, 0.8465, 0.8736), out: 0.07, back: 0.3 } as FrontPart,
      }))),
    },
  };
})();

/**
 * National Bank, Thames Street (R. A. Lawson, 1871, for the Bank of Otago). 0 and 1 are the outer edges of the portico's pedestals. Read from two
 * standpoints: the columns stand 6 % of that width behind the pedestals' faces, the wall 33 % (tools/measure/national-bank.json).
 */
const NATIONAL_BANK: MeasuredFront = (() => {
  const columns = [0.061, 0.3515, 0.643, 0.939];
  const behind = [-0.233, ...columns, 1.235];
  const bays = [-0.086, 0.206, 0.497, 0.791, 1.087];
  const [outer, inner] = [[bays[0], bays[4]], bays.slice(1, 4)];
  const WALL: Span = [-0.361, 1.361];
  /** The wall's middle part, pilasters and all that lies on them, stands forward of its ends. */
  const MID: Span = [-0.27, 1.27];
  const FORWARD = 0.157;
  const PORTICO: Span = [0.0265, 0.9695];
  const forward = [[MID[0], MID[1], FORWARD]] as const;
  const entablature = ([a, b]: Span, name = '', breaks: Breaks | undefined = undefined): Parts => Object.fromEntries(Object.entries<FrontPart>({
    architrave: along('architrave', 0.868, 0.912, 0.09, breaks, [a, b]),
    'bed moulding': along('impost', 0.969, 0.981, 0.1, breaks, [a, b]),
    dentils: teeth(0.981, 0.997, 0.015, 0.13, 0.07, breaks, [a - 0.006, b + 0.006]),
    'dentil bed': along('plain', 0.981, 0.998, 0.08, breaks, [a, b]),
    'modillion bed': along('impost', 0.997, 1.004, 0.22, breaks, [a, b]),
    'modillion wall': along('plain', 1.003, 1.022, 0.13, breaks, [a, b]),
  }).map(([n, p]) => [`${name}${n}`, p]));
  /** The pediment: its upper edge at u, and the bands under it, each so far below that edge. All of them stop on the level cornice. */
  const P = { mid: 0.498, top: 1.272, rake: 0.424, foot: 1.04 };
  const slope = Math.cos(Math.atan(P.rake));
  const raking = (profile: ProfileName, from: number, to: number, out: number): FrontPart => {
    const half = (P.top - from - P.foot) / P.rake;
    return { is: 'triangle', profile, box: [P.mid - half, P.foot, P.mid + half, P.top - from], rim: (to - from) * slope, out };
  };
  const under = (half: number, down: number) => P.top - down - P.rake * half;
  /** Stones at a corner of the building, a long one and a short one in turn. */
  const quoins = (name: string, v0: number, v1: number, n: number, short: number, face: 'worm' | 'plain', ends: Span = WALL): Parts => Object.assign({}, ...Array.from({ length: n }, (_, i): Parts => {
    const [foot, head] = [v0 + ((v1 - v0) * i) / n + 0.002, v0 + ((v1 - v0) * (i + 1)) / n - 0.002];
    const long = i % 2 ? short : 0.054;
    const make = (u0: number): FrontPart => ({ is: 'stone', box: [u0, foot, u0 + long, head], out: 0.06, face, margin: face === 'worm' ? 0.006 : 0 });
    return { [`${name} left ${i + 1}`]: make(ends[0]), [`${name} right ${i + 1}`]: make(ends[1] - long) };
  }));
  /** The side towards the Bank of New South Wales, u from the front's wall: three windows on each floor, and stones where the main block ended (REF-078). */
  const beside = [0.2, 0.445, 0.69];
  const lowWalls: readonly Span[] = [[-0.31, -0.002], [0.124, 0.2885], [0.706, 0.876], [1.002, 1.31], [1.587, 1.65]];
  return {
    record: 'national-bank', read: true, levels: [0, 0.52, 1.049], wall: WALL, free: true, reveal: 0.024,
    assumed: 'the gilding of the name, the doors, the steps at the door, the gate post at the left end (there the wall ran on to the hotel next door), the side towards the hotel, and the side towards the Bank of New South Wales behind the main block, which ended 7.9 m back',
    sides: {
      right: {
        ...openings('window', 'plate sash', 0, beside, 0.15, 0.147, 0.447, true), ...openings('upper window', 'plate sash', 1, beside, 0.118, 0.568, 0.805),
        ...keys('arch key', beside, 0.031, 0.44, 0.48, 0.13, false),
        ...many('sill', beside, (c) => moulding('cap', wide(c, 0.18, 0.13, 0.147), 0.1)),
        ...many('upper surround', beside, (c) => ({ is: 'surround', box: [c - 0.0855, 0.54, c + 0.0855, 0.831], ring: 0.0265, profile: 'architrave', out: 0.08 })),
        ...many('upper sill', beside, (c) => moulding('cap', wide(c, 0.118, 0.551, 0.568), 0.06, { turned: undefined })),
        ...quoins('ground stone', 0.107, 0.518, 11, 0.034, 'worm', [0, 0.9]), ...quoins('upper stone', 0.54, 0.868, 9, 0.054, 'plain', [0, 0.9]),
      },
    },
    portico: {
      by: 0.335,
      parts: {
        ...Object.assign({}, ...columns.map((c, i): Parts => {
          const [a, b] = [c - 0.063, c + 0.063];
          return {
            [`pedestal ${i + 1}`]: { is: 'block', box: [a, 0, b, 0.106], back: 1.1 },
            // The slab over it slopes back to the foot of the column.
            [`pedestal ${i + 1} head`]: moulding('plinth', [a + 0.013, 0.106, b - 0.013, 0.119], 0, { on: -0.11, back: 0.88 }), [`pedestal ${i + 1} seat`]: { is: 'block', box: [a + 0.013, 0.106, b - 0.013, 0.1185], out: -0.11, back: 0.99 },
          };
        })),
        ...many('column', columns, (c) => ornament('flutedColumn', wide(c, 0.129, 0.119, 0.757), 0.129 * 8.71, -1.11)),
        ...many('capital', columns, (c) => ornament('roundCapital', wide(c, 0.126, 0.757, 0.868), 0.126 * 8.71, -1.1)),
        'floor 1': { is: 'block', box: [0.01, 0, 0.4145, 0.065], out: -0.3, back: 2.9 }, 'floor 2': { is: 'block', box: [0.58, 0, 0.99, 0.065], out: -0.3, back: 2.9 },
        // One low step, a level passage between the two raised floors, and the steps at the door itself.
        'floor 3': { is: 'block', box: [0.4145, 0, 0.58, 0.028], out: -0.12, back: 2.9 }, 'step 1': { is: 'block', box: [0.4145, 0, 0.58, 0.0465], out: -1.75, back: 1.25 }, 'step 2': { is: 'block', box: [0.4145, 0, 0.58, 0.065], out: -2.1, back: 0.9 },
        // The iron gate stands open into the passage, hung on the second pedestal.
        'entrance gate': { is: 'gate', box: [0.418, 0.034, 0.576, 0.17], out: -0.5, open: 1.36 },
        // Low walls with a cast-iron railing run between the pedestals and on to both ends of the bank.
        ...Object.assign({}, ...lowWalls.map(([a, b], i): Parts => ({
          [`low wall ${i + 1}`]: { is: 'block', box: [a, 0, b, 0.08], out: -0.12, back: 0.42 },
          [`low wall ${i + 1} coping`]: moulding('cap', [a, 0.077, b, 0.0885], -0.06, { on: -0.12, back: 0.3, turned: undefined }),
          [`railing ${i + 1}`]: { is: 'railing', box: [a, 0.0885, b, 0.1195], every: 0.0375, out: -0.27 },
        }))),
        ...Object.assign({}, ...[[-0.387, -0.31], [1.31, 1.387], [1.509, 1.587]].map(([a, b], i): Parts => ({
          [`gate post ${i + 1}`]: { is: 'block', box: [a + 0.004, 0, b - 0.004, 0.168], out: 0, back: 0.6 },
          [`gate post ${i + 1} foot`]: moulding('plinth', [a, 0, b, 0.045], 0.05, { on: 0, back: 0.6 }), [`gate post ${i + 1} cap`]: moulding('cap', [a + 0.004, 0.162, b - 0.004, 0.18], 0.06, { on: 0, back: 0.6 }),
        }))),
        'side sill': { is: 'block', box: [1.387, 0, 1.509, 0.028], out: -0.05, back: 0.5 }, 'side gate': { is: 'gate', box: [1.387, 0.031, 1.509, 0.17], out: -0.27 },
      },
      // What lies on the columns stands 0.02 of the width behind the pedestals' faces.
      over: {
        by: 0.315,
        parts: {
          ceiling: { is: 'block', box: [PORTICO[0], 0.9, PORTICO[1], 1.04], back: 2.9 },
          beam: { is: 'block', box: [PORTICO[0], 0.868, PORTICO[1], 0.902], back: 0.75 }, 'beam 1': { is: 'block', box: [PORTICO[0], 0.868, 0.103, 0.902], back: 2.9 }, 'beam 2': { is: 'block', box: [0.893, 0.868, PORTICO[1], 0.902], back: 2.9 },
          ...entablature(PORTICO),
          modillions: { is: 'row', shape: 'modillion', box: [-0.025, 1.003, 1.021, 1.021], every: 0.0615, wide: 0.022, from: 0.1, deep: 0.44 },
          cornice: along('cap', 1.02, 1.04, 0.57, undefined, PORTICO, { shadow: true, back: 2.9 }),
          // Painted, not cut: its shade is as wide at the far end as at the near one (REF-078).
          letters: letters('shaded', 'NATIONAL BANK', [0.046, 0.9125, 0.491, 0.9575], { out: 0.012 }), 'letters of': letters('shaded', 'OF', [0.498, 0.9125, 0.565, 0.95], { out: 0.012 }), 'letters 2': letters('shaded', 'NEW ZEALAND.', [0.576, 0.9125, 0.973, 0.9575], { out: 0.012 }), 'letters below': letters('painted', 'LIMITED', [0.479, 0.8735, 0.541, 0.8835], { out: 0.1 }),
          pediment: { is: 'outline', points: [[-0.03, 1.043], [P.mid, P.top - 0.004], [1.026, 1.043]], foot: 1.04, back: 2.9 },
          'raking cornice': raking('crown', 0, 0.034, 0.66),
          // The plate shows no modillion brackets on the rakes (REF-078, Gilles 30 December 2026): the bracket row is out; the wall, bed, dentil bed, moulding and dentil row under the corona stay as they were (Gilles, 30 December 2026: the details that were correct before).
          'raking modillion wall': raking('plain', 0.033, 0.052, 0.13), 'raking modillion bed': raking('impost', 0.0505, 0.061, 0.22),
          'raking dentil bed': raking('plain', 0.06, 0.0785, 0.08), 'raking bed moulding': raking('impost', 0.0775, 0.09, 0.1),
          'raking dentils': { is: 'teeth', box: [P.mid - 0.36, under(0.36, 0.0775), P.mid + 0.36, under(0.36, 0.061)], every: 0.015, out: 0.13, from: 0.07, rake: P.rake },
        },
      },
    },
    parts: {
      door: opening('doorway', 0, 0.4195, 0.065, 0.5745, 0.447),
      ...openings('window', 'plate sash', 0, [inner[0], inner[2]], 0.123, 0.174, 0.447),
      ...openings('arched window', 'plate sash', 0, outer, 0.126, 0.158, 0.447, true),
      ...openings('upper window', 'plate sash', 1, outer, 0.118, 0.568, 0.805),
      ...openings('upper arched window', 'plate sash', 1, inner, 0.117, 0.568, 0.818, true),
      dado: along('plinth', 0, 0.05, 0.1, undefined, WALL),
      ...many('pilaster foot', behind, (c) => block(c - 0.0545, 0, c + 0.0545, 0.107, 0.21)),
      ...pilasters('pilaster', behind.map((c) => [c - 0.0405, c + 0.0405] as const), 0.107, 0.868, { out: FORWARD, base: 0.031, cap: 0.097, capital: 'capital', wide: 0.128, flutes: 7 }),
      ...many('pilaster ring', behind, (c) => moulding('neck', [c - 0.0405, 0.762, c + 0.0405, 0.77], FORWARD + 0.03)),
      // Ground floor: arched windows outside, level ones and the door inside, each with a moulded surround.
      ...many('level surround', [inner[0], inner[2]], (c) => ({ is: 'surround', box: [c - 0.088, 0.174, c + 0.088, 0.472], ring: 0.0255, profile: 'architrave', out: 0.09 })),
      'door surround': { is: 'surround', box: [0.394, 0.065, 0.6, 0.472], ring: 0.0255, profile: 'architrave', out: 0.09 },
      transom: { is: 'block', box: [0.4195, 0.365, 0.5745, 0.373], out: -0.12 },
      ...many('level head', inner, (c) => moulding('impost', wide(c, c === inner[1] ? 0.216 : 0.186, 0.483, 0.497), 0.16)),
      ...many('level sill', [inner[0], inner[2]], (c) => moulding('cap', wide(c, 0.2, 0.158, 0.174), 0.15)),
      ...Object.assign({}, ...[inner[0], inner[2]].map((c, i): Parts => ({ [`sill bracket ${i + 1}a`]: ornament('console', wide(c - 0.083, 0.024, 0.107, 0.158), 0.13), [`sill bracket ${i + 1}b`]: ornament('console', wide(c + 0.083, 0.024, 0.107, 0.158), 0.13), [`apron ${i + 1}`]: frame(wide(c, 0.13, 0.062, 0.148), 0.005, 0, 0.03) }))),
      ...many('arch', outer, (c) => ({ is: 'arch moulding', profile: 'archivolt', box: [c - 0.1, 0.384, c + 0.1, 0.484], ring: 0.037, out: 0.12 })),
      ...Object.assign({}, ...outer.map((c, i): Parts => Object.fromEntries([-1, 1].flatMap((s) => [[`arch pier ${i + 1}${s}`, block(Math.min(c + s * 0.066, c + s * 0.092), 0.158, Math.max(c + s * 0.066, c + s * 0.092), 0.355, 0.05)], [`arch impost ${i + 1}${s}`, moulding('impost', [Math.min(c + s * 0.0645, c + s * 0.098), 0.352, Math.max(c + s * 0.0645, c + s * 0.098), 0.386], 0.12)]])))),
      ...keys('arch key', outer, 0.031, 0.447, 0.497, 0.2, false),
      ...many('arched sill', outer, (c) => moulding('cap', wide(c, 0.19, 0.14, 0.158), 0.13)),
      ...many('arched apron', outer, (c) => frame(wide(c, 0.13, 0.062, 0.13), 0.005, 0, 0.03)),
      'string course': along('impost', 0.518, 0.54, 0.13, undefined, WALL),
      // Upper floor.
      ...many('upper surround', outer, (c) => ({ is: 'surround', box: [c - 0.0855, 0.54, c + 0.0855, 0.831], ring: 0.0265, profile: 'architrave', out: 0.08 })),
      ...many('upper arched surround', inner, (c) => ({ is: 'surround', round: true, box: [c - 0.0835, 0.54, c + 0.0835, 0.843], ring: 0.025, profile: 'architrave', out: 0.08 })),
      ...keys('upper key', inner, 0.036, 0.812, 0.8665, 0.16, false),
      ...many('upper sill', bays, (c) => moulding('cap', wide(c, 0.118, 0.551, 0.568), 0.06, { turned: undefined })),
      ...quoins('ground stone', 0.107, 0.518, 11, 0.034, 'worm'), ...quoins('upper stone', 0.54, 0.868, 9, 0.054, 'plain'),
      'wall forward': block(MID[0], 0.868, MID[1], 1.021, FORWARD),
      ...entablature(WALL, 'wall ', forward),
      'wall modillions': { is: 'row', shape: 'modillion', box: [-0.40275, 1.003, 1.39875, 1.021], every: 0.0615, wide: 0.022, from: 0.1, deep: 0.44, breaks: [[-0.32, 1.32, FORWARD]] },
      'wall cornice': along('crown', 1.02, 1.049, 0.62, forward, WALL, { shadow: true }),
      parapet: block(WALL[0], 1.049, WALL[1], 1.137), 'parapet forward': block(MID[0], 1.049, MID[1], 1.143, FORWARD),
      // Behind the pediment's right rake the plate shows a coped breast wall running back from the facade: its front end spans u 0.825-0.862 with a flat top at 1.215 of the width, and its right face recedes at u=0.862 back towards the chimney (REF-078, Gilles 30 December 2026); its 2.4 m depth is a guess.
      attic: { is: 'block', box: [0.825, 1.049, 0.862, 1.215], out: 0.04, back: 2.4 },
      'attic coping': moulding('cap', [0.825, 1.195, 0.862, 1.215], 0.06),
    },
  };
})();

export const THAMES_STREET: Readonly<Record<string, MeasuredFront>> = { 'bank-nsw': BANK_NSW, 'national-bank': NATIONAL_BANK, 'empire-hotel': EMPIRE_HOTEL, 'post-office': POST_OFFICE, 'opera-house': OPERA_HOUSE, courthouse: COURTHOUSE, athenaeum: ATHENAEUM };
