// The Athenaeum, Thames Street (Forrester and Lemon, 1882). What is said of every place and size: kit.ts.
import { along, block, frame, keys, letters, many, moulding, opening, ornament, pilasters, teeth, wide, type Breaks, type FrontPart, type MeasuredFront, type Parts, type ProfileName, type Span } from './kit';

/**
 * 0 and 1 are the outer edges of the corner piers, 20.2 m apart. The wall of the wings lies 0.010 of that behind them, the middle with its six half-free columns
 * stands 0.021 before them, the glass lies 0.018 deep in the wall: read where left and right meet as mirror images, and where one and the same cornice is seen higher or lower
 * (tools/measure/athenaeum.json: one photograph of the whole front and four closer ones from the same stand).
 */
export const ATHENAEUM: MeasuredFront = (() => {
  const UNIT = 20.2;
  /** Before the wall, m: the corner piers, what lies on the columns, and the columns' own middle. */
  const [PIER, MID, AXIS] = [0.2, 0.63, 0.385];
  const CLEAR = 0.0006;
  const mirror = (at: readonly number[]): number[] => [...at.map((h) => 0.5 - h).sort((a, b) => a - b), ...at.map((h) => 0.5 + h).sort((a, b) => a - b)];
  const both = (spans: readonly Span[]): Span[] => [...spans, ...[...spans].reverse().map(([a, b]): Span => [1 - b, 1 - a])];
  const corners = both([[0, 0.061]]);
  const PORCH: Span = [0.299, 0.701];
  const forward: Breaks = [[corners[0][0], corners[0][1], PIER], [PORCH[0], PORCH[1], MID], [corners[1][0], corners[1][1], PIER]];
  const run = (profile: ProfileName, v0: number, v1: number, out: number, shadow?: true) => along(profile, v0, v1, out, forward, [0, 1], { shadow });
  const columns = mirror([0.1939, 0.16, 0.0632]);
  const wings = mirror([0.4012, 0.3232, 0.2455]);
  /** Piers between the windows of a wing, and half ones at its ends. */
  const posts: Span[] = both([[0.061, 0.0725], [0.1278, 0.1478], [0.2057, 0.2257], [0.281, 0.299]]);
  const GLASS = 0.0208;

  /** A window with a round head on the upper floor: its ring, its key, and the splay of the wall round the glass. */
  const arched = (name: string, c: number, half: number, foot: number, r: number, [k0, k1]: Span): Parts => {
    const spring = 0.436 - half;
    return {
      [name]: opening('plate sash', 1, c - half, foot, c + half, 0.436, half),
      [`${name} ring`]: { is: 'arch moulding', profile: 'archivolt', box: [c - r, spring, c + r, spring + r], ring: 0.0125, out: 0.13 },
      ...keys(`${name} key`, [c], 0.019, k0, k1, 0.27, false),
      [`${name} sill`]: moulding('cap', [c - half - 0.004, foot - 0.0085, c + half + 0.004, foot], 0.08),
    };
  };
  const middles: readonly (readonly [c: number, half: number, r: number])[] = [[0.3885, 0.018, 0.0345], [0.5, 0.0208, 0.042], [0.6115, 0.018, 0.0345]];
  const imposts: Span[] = [...posts, ...([[0.299, 0.3705], [0.4065, 0.4792], [0.5208, 0.5935], [0.6295, 0.701]] as Span[])];

  /** The pediment: its upper edge at u, and the bands under it, each so far below that edge. */
  const P = { mid: 0.5, top: 0.5883, rake: 0.368, foot: 0.5062 };
  const slope = Math.cos(Math.atan(P.rake));
  const raking = (profile: ProfileName, from: number, to: number, out: number): FrontPart => {
    const half = (P.top - from - P.foot) / P.rake;
    return { is: 'triangle', profile, box: [P.mid - half, P.foot, P.mid + half, P.top - from], rim: (to - from) * slope, out: MID + out };
  };
  const under = (half: number, down: number) => P.top - down - P.rake * half;
  const DOOR = { half: 0.036, spring: 0.1337, top: 0.1697 };

  return {
    record: 'athenaeum', read: true, levels: [0, 0.2407, 0.4885], free: true, reveal: 0.018, before: 0.01,
    assumed: 'the two openings beside the door, which are boarded up today, as windows; side walls and back; the building goes back 16 m; the line of new letters over the door is left out',
    nave: { from: PORCH[0], to: PORCH[1], eaves: 0.5062, ridge: 0.5795, front: MID - 0.3, deep: 9 },
    parts: {
      // Ground floor: three square-headed windows to a wing, each with a stone bar across it, between flat piers with caps.
      ...Object.assign({}, ...wings.map((c, i): Parts => ({
        [`window ${i + 1}`]: opening('plate sash', 0, c - GLASS, 0.0466, c + GLASS, 0.1245), [`light ${i + 1}`]: opening('plate sash', 0, c - GLASS, 0.139, c + GLASS, 0.1812),
        [`light ${i + 1} foot`]: moulding('cap', [c - 0.0265, 0.1285, c + 0.0265, 0.1365], 0.06),
        [`window ${i + 1} sill`]: moulding('cap', [c - 0.0275, 0.0386, c + 0.0275, 0.0466], 0.06),
      }))),
      ...many('post', posts, ([a, b]) => ({ is: 'pilaster', box: [a + CLEAR, 0.0386, b - CLEAR, 0.1812], out: 0.11, foot: 0.008, cap: 0.0095, capProfile: 'impost' })),
      ...many('post neck', posts, ([a, b]) => moulding('neck', [a + CLEAR, 0.166, b - CLEAR, 0.1685], 0.15, { on: 0.11 })),
      'sill course': along('cap', 0.031, 0.0386, 0.16, undefined, [0.061, 0.299]), 'sill course 2': along('cap', 0.031, 0.0386, 0.16, undefined, [0.701, 0.939]),
      'plinth 1': block(0.061, 0, 0.299, 0.0125, 0.16), 'plinth 2': block(0.701, 0, 0.939, 0.0125, 0.16), 'foot moulding 1': along('plinth', 0.0125, 0.0175, 0.16, undefined, [0.061, 0.299]), 'foot moulding 2': along('plinth', 0.0125, 0.0175, 0.16, undefined, [0.701, 0.939]),
      // The corner piers, of channelled stone to the first cornice, with two flat pilasters over it.
      ...many('corner', corners, ([a, b]) => block(a, 0, b, 0.2407, PIER)), ...many('corner joints', corners, ([a, b]) => ({ is: 'joints', box: [a, 0.0573, b, 0.189], every: 0.0156, ring: 0, out: PIER, arches: [] })),
      ...many('corner foot', corners, ([a, b]) => moulding('plinth', [a, 0, b, 0.041], PIER + 0.06, { on: PIER })), ...many('corner plinth', corners, ([a, b]) => moulding('plinth', [a, 0, b, 0.016], PIER + 0.13, { on: PIER })),
      ...many('upper corner foot', corners, ([a, b]) => block(a, 0.2407, b, 0.2761, PIER)), ...many('upper corner', corners, ([a, b]) => block(a + 0.0075, 0.2761, b, 0.4885, PIER - 0.12)),
      ...pilasters('corner pilaster', both([[0.0075, 0.0275], [0.0415, 0.0605]]), 0.2761, 0.4595, { out: PIER, on: PIER - 0.12, base: 0.0105, cap: 0.0245, capital: 'capital', wide: 0.026 }),
      // The middle: a round-headed door between columns with scrolled heads, on blocks that stand in pairs at the ends.
      door: { ...opening('closed doors', 0, 0.5 - DOOR.half, 0.003, 0.5 + DOOR.half, DOOR.top, DOOR.half), red: true },
      'door ring': { is: 'arch moulding', profile: 'archivolt', box: [0.5 - 0.0436, DOOR.spring, 0.5 + 0.0436, DOOR.spring + 0.0436], ring: 0.0078, out: 0.12 },
      ...many('door jamb', both([[0.5 - 0.0436, 0.5 - DOOR.half - CLEAR]]), ([a, b]) => block(a, 0, b, DOOR.spring - 0.006, 0.07)), ...many('door impost', both([[0.4475, 0.5 - DOOR.half - CLEAR]]), ([a, b]) => moulding('impost', [a, DOOR.spring - 0.006, b, DOOR.spring], 0.14)),
      'door key': ornament('console', wide(0.5, 0.0345, DOOR.top - 0.0005, 0.197), 0.52), 'door step': block(0.462, 0, 0.538, 0.003, 0.35),
      ...Object.assign({}, ...[0.3885, 0.6115].map((c, i): Parts => ({
        [`side window ${i + 1}`]: opening('plate sash', 0, c - 0.027, 0.0466, c + 0.027, 0.1275), [`side window ${i + 1} sill`]: moulding('cap', [c - 0.0385, 0.0365, c + 0.0385, 0.0455], 0.14),
        [`side window ${i + 1} head`]: moulding('impost', [c - 0.0385, 0.129, c + 0.0385, 0.1425], 0.17), [`side panel ${i + 1}`]: frame(wide(c, 0.0326, 0.1576, 0.185), 0.002, 0, 0.05), [`side foot ${i + 1}`]: block(c - 0.0385, 0, c + 0.0385, 0.0195, 0.1),
      }))),
      ...many('column foot', [[0.2913, 0.3615], [0.4191, 0.4545], [0.5455, 0.5809], [0.6385, 0.7087]] as const, ([a, b]) => block(a, 0, b, 0.0208, MID + 0.05)),
      ...many('column', columns, (c) => ornament('stoppedColumn', wide(c, 0.0305, 0.0208, 0.1865), 0.0305 * UNIT, AXIS - 0.01525 * UNIT)), ...many('scrolls', columns, (c) => ornament('ionic', wide(c, 0.0368, 0.185, 0.1966), 0.5, AXIS - 0.24)),
      'porch wall': { is: 'block', box: [PORCH[0], 0.1965, PORCH[1], 0.2407], out: MID }, 'upper porch wall': { is: 'block', box: [PORCH[0], 0.4575, PORCH[1], 0.4885], out: MID }, 'gable foot': { is: 'block', box: [PORCH[0], 0.4885, PORCH[1], 0.5062], out: MID, back: 0.4 },
      // First cornice, all along and round every step of the wall.
      'architrave 1': run('plain', 0.1965, 0.2, 0.025), 'architrave 2': run('neck', 0.2, 0.202, 0.04), architrave: run('impost', 0.2015, 0.2077, 0.08), 'dentil bed': run('plain', 0.223, 0.2293, 0.04), dentils: teeth(0.2235, 0.229, 0.0051, 0.09, 0.03, forward),
      'cornice bed': run('impost', 0.2288, 0.2322, 0.12), cornice: run('crown', 0.2319, 0.2407, 0.31, true),
      // Upper floor.
      'upper sill course': along('impost', 0.2678, 0.2761, 0.09, corners.map(([a, b]) => [a, b, PIER] as const)), ...Object.assign({}, ...wings.map((c, i) => arched(`upper window ${i + 1}`, c, 0.021, 0.3012, 0.0337, [0.4315, 0.4525])), ...middles.map(([c, half, r], i) => arched(`middle window ${i + 1}`, c, half, 0.302, r, [0.433, 0.4555]))),
      ...many('upper impost', imposts, ([a, b]) => moulding('impost', [a + CLEAR, 0.4035, b - CLEAR, 0.4145], 0.12)), ...many('upper neck', imposts, ([a, b]) => moulding('neck', [a + CLEAR, 0.394, b - CLEAR, 0.3965], 0.05)),
      ...many('upper post', posts, ([a, b]) => ({ is: 'pilaster', box: [a + CLEAR, 0.2761, b - CLEAR, 0.4035], out: 0.045, foot: 0.008 })),
      ...many('pedestal', [[0.2942, 0.3581], [0.4205, 0.4503], [0.5497, 0.5795], [0.6419, 0.7058]] as const, ([a, b]) => ({ is: 'block', box: [a, 0.2407, b, 0.27], out: MID })),
      ...many('pedestal cap', [[0.2942, 0.3581], [0.4205, 0.4503], [0.5497, 0.5795], [0.6419, 0.7058]] as const, ([a, b]) => moulding('cap', [a, 0.2693, b, 0.2798], MID + 0.075, { on: MID, back: MID })),
      ...many('upper column', columns, (c) => ornament('flutedColumn', wide(c, 0.0245, 0.2798, 0.4343), 0.0245 * UNIT, AXIS - 0.01225 * UNIT)), ...many('upper capital', columns, (c) => ornament('roundCapital', wide(c, 0.0285, 0.434, 0.4578), 0.0285 * UNIT, AXIS - 0.01425 * UNIT)),
      'upper architrave': run('architrave', 0.4595, 0.47, 0.07), 'upper dentil bed': run('plain', 0.486, 0.4938, 0.04), 'upper dentils': teeth(0.4865, 0.4933, 0.0051, 0.09, 0.03, forward), 'modillion bed': run('impost', 0.4932, 0.4955, 0.12), 'modillion wall': run('plain', 0.495, 0.5018, 0.08),
      modillions: { is: 'row', shape: 'modillion', box: [-0.009, 0.4947, 1.009, 0.5015], every: 0.01505, wide: 0.0068, from: 0.07, deep: 0.27, breaks: forward },
      'upper cornice 1': along('crown', 0.5012, 0.5102, 0.415, [[0, 0.061, PIER]], [0, 0.299 - CLEAR], { shadow: true }), 'upper cornice 2': along('crown', 0.5012, 0.5102, 0.415, [[0.939, 1, PIER]], [0.701 + CLEAR, 1], { shadow: true }),
      'porch cornice': moulding('cap', [PORCH[0], 0.5012, PORCH[1], 0.5062], MID + 0.37, { on: MID, back: MID, shadow: true }),
      ...many('parapet', both([[0.061, 0.299]]), ([a, b]) => ({ is: 'block', box: [a, 0.51, b, 0.5355], out: -0.02, back: 0.4 })), ...many('corner block', corners, ([a, b]) => ({ is: 'block', box: [a + 0.002, 0.51, b, 0.5369], out: PIER, back: 0.6 })),
      name: letters('raised', 'ATHENÆUM.', [0.4345, 0.472, 0.5655, 0.4835], { out: MID + 0.012 }),
      // The pediment over the middle.
      gable: { is: 'outline', points: [[PORCH[0] - 0.008, 0.507], [P.mid, P.top - 0.004], [PORCH[1] + 0.008, 0.507]], foot: 0.506, out: MID, back: 0.4 },
      'raking cornice': raking('crown', 0, 0.0128, 0.415), 'raking modillion wall': raking('plain', 0.0125, 0.0205, 0.08), 'raking modillion bed': raking('impost', 0.0203, 0.0225, 0.12), 'raking dentil bed': raking('plain', 0.0222, 0.0305, 0.04),
      'raking modillions': { is: 'row', shape: 'modillion', box: [P.mid - 0.196, under(0.196, 0.0197), P.mid + 0.196, under(0.196, 0.0127)], every: 0.01505, wide: 0.0068, from: MID + 0.07, deep: 0.27, rake: P.rake },
      'raking dentils': { is: 'teeth', box: [P.mid - 0.155, under(0.155, 0.0295), P.mid + 0.155, under(0.155, 0.023)], every: 0.0051, out: MID + 0.09, from: MID + 0.03, rake: P.rake },
    },
  };
})();
