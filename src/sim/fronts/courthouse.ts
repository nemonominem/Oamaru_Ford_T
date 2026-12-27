// The Courthouse, Thames Street (Forrester and Lemon, 1883). What is said of every place and size: kit.ts.
import { along, block, frame, keys, many, moulding, opening, ornament, pilasters, teeth, wide, type Breaks, type FrontPart, type MeasuredFront, type Parts, type ProfileName, type Span } from './kit';

type Spot = readonly [u: number, v: number];

/**
 * 0 and 1 are the ends of the entablature that lies on the columns, 10.56 m apart. The building is 26.2 m long and stands in three planes, read where left and right
 * meet as mirror images and in accord with its outline: the wings 0.235 of the measure behind that plane, a taller stage beside the middle 0.124, the wall behind
 * the columns 0.115. Its fence stands 0.53 before it (tools/measure/courthouse.json: one photograph of the whole front and four closer ones from the same stand).
 */
export const COURTHOUSE: MeasuredFront = (() => {
  const UNIT = 10.56;
  const WALL: Span = [-0.74, 1.74];
  /** Before the wall of the wings, m: the stage, and the wall behind the columns. */
  const [STAGE, MID] = [1.17, 1.267];
  const CLEAR = 0.0006;
  const both = (spans: readonly Span[]): Span[] => [...spans, ...[...spans].reverse().map(([a, b]): Span => [1 - b, 1 - a])];
  const stages = both([[-0.2577, -0.015]]);
  const forward: Breaks = stages.map(([a, b]) => [a, b, STAGE] as const);
  const wings = [-0.557, -0.4045, 1.4045, 1.557];
  const inner = [-0.1402, 1.1402];
  const run = (profile: ProfileName, v0: number, v1: number, out: number, shadow?: true) => along(profile, v0, v1, out, forward, WALL, { shadow });

  /** A window with a round head: moulded ring, key stone, and the window itself. `on`: the wall it lies in, m. */
  const arched = (name: string, c: number, [half, ring, spring, sill, top]: readonly [number, number, number, number, number], on: number): Parts => ({
    [name]: { ...opening('plate sash', 0, c - half, sill, c + half, spring + half, half), ...(on ? { fore: on - 0.2 } : {}) },
    [`${name} ring`]: { is: 'arch moulding', profile: 'archivolt', box: [c - ring, spring - 0.011, c + ring, top], ring: 0.028, out: 0.13, base: on },
    ...keys(`${name} key`, [c], 0.027, spring + half - 0.002, top + 0.0085, on + 0.24, false),
    [`${name} sill`]: moulding('cap', [c - half - 0.012, sill - 0.011, c + half + 0.012, sill], on + 0.09, { on }),
  });
  const wingShape = [0.0385, 0.0755, 0.352, 0.144, 0.4295] as const;
  const stageShape = [0.042, 0.08, 0.3475, 0.1435, 0.42] as const;
  /** Heads of the piers beside the windows, as a band between the arches. */
  const imposts: readonly (readonly [Span, number])[] = [
    ...both([[WALL[0], wings[0] - 0.0385], [wings[0] + 0.0385, wings[1] - 0.0385], [wings[1] + 0.0385, -0.2577]]).map((s) => [s, 0] as const), ...both([[-0.2577, inner[0] - 0.042], [inner[0] + 0.042, -0.015]]).map((s) => [s, STAGE] as const),
  ];

  const columns = [0.0235, 0.1245, 0.3735, 0.6265, 0.8755, 0.9765];
  const bays = [0.249, 0.5, 0.751];
  const DOOR = { half: 0.0625, foot: 0.023, spring: 0.2815, top: 0.306 };
  const arc = (c: number, half: number, foot: number, rise: number): Spot[] => {
    const r = (half * half + rise * rise) / (2 * rise);
    const a = Math.asin(half / r);
    return Array.from({ length: 9 }, (_, i) => { const t = -a + (2 * a * i) / 8; return [c + Math.sin(t) * r, foot + rise - r + Math.cos(t) * r]; });
  };
  const doorR = (DOOR.half ** 2 + (DOOR.top - DOOR.spring) ** 2) / (2 * (DOOR.top - DOOR.spring));
  /** Wall left and right of the doors, and between the windows of the upper floor. */
  const doorPiers: Span[] = [[-0.018, bays[0] - DOOR.half], [bays[0] + DOOR.half, bays[1] - DOOR.half], [bays[1] + DOOR.half, bays[2] - DOOR.half], [bays[2] + DOOR.half, 1.018]];
  const upperPiers: Span[] = [[-0.018, bays[0] - 0.0835], [bays[0] + 0.0835, bays[1] - 0.0835], [bays[1] + 0.0835, bays[2] - 0.0835], [bays[2] + 0.0835, 1.018]];
  const upperBands: Span[] = [[-0.018, bays[0] - 0.046 - CLEAR], [bays[0] + 0.046 + CLEAR, bays[1] - 0.046 - CLEAR], [bays[1] + 0.046 + CLEAR, bays[2] - 0.046 - CLEAR], [bays[2] + 0.046 + CLEAR, 1.018]];

  /** The pediment: its upper edge at u, and the bands under it, each so far below that edge. All of them stop on the level cornice. */
  const P = { mid: 0.5, top: 1.08, rake: 0.3436, foot: 0.877 };
  const slope = Math.cos(Math.atan(P.rake));
  const raking = (profile: ProfileName, from: number, to: number, out: number): FrontPart => {
    const half = (P.top - from - P.foot) / P.rake;
    return { is: 'triangle', profile, box: [P.mid - half, P.foot, P.mid + half, P.top - from], rim: (to - from) * slope, out };
  };
  const under = (half: number, down: number) => P.top - down - P.rake * half;
  /** How far the raised middle of the building goes back from the plane of the entablature, m: to the rear wall. */
  const BACK = 11.3;
  const level = (profile: ProfileName, v0: number, v1: number, out: number, shadow?: true) => along(profile, v0, v1, out, undefined, [0, 1], { back: BACK, shadow });

  const gate: Span[] = [[0.304, 0.368], [0.55, 0.614]];
  const posts: Span[] = [[-0.688, -0.624], ...gate, [1.676, 1.74]];
  const fence: Span[] = [[posts[0][1], posts[1][0]], [posts[2][1], posts[3][0]]];

  return {
    record: 'courthouse', read: true, levels: [0, 0.5375], wall: WALL, free: true, reveal: 0.024, before: 0.235,
    assumed: 'the wall behind the columns where they hide it; that the fence with its gate posts is the one of 1914, and its end beyond the right wing; the building goes back 11 m, not its 25 m, for want of room; side walls and back',
    nave: { from: 0, to: 1, eaves: 0.866, ridge: 1.066, front: 0.235 * UNIT - 0.35, deep: BACK - 0.35 },
    portico: {
      by: 0.765,
      // A low wall with a cast-iron fence, and stone posts at the gate.
      parts: {
        ...many('low wall', fence, ([a, b]) => ({ is: 'block', box: [a, 0, b, 0.043], out: -0.18, back: 0.42 })), ...many('low wall coping', fence, ([a, b]) => moulding('cap', [a, 0.042, b, 0.048], -0.14, { on: -0.18, back: 0.42, turned: undefined })),
        ...many('fence', fence, ([a, b]) => ({ is: 'railing', box: [a, 0.048, b, 0.098], every: 0.0212, out: -0.3 })),
        ...Object.assign({}, ...posts.map(([a, b], i): Parts => ({
          [`post ${i + 1}`]: { is: 'block', box: [a, 0, b, 0.123], out: 0, back: 0.68 }, [`post ${i + 1} foot`]: moulding('plinth', [a, 0, b, 0.034], 0.06, { on: 0, back: 0.68 }), [`post ${i + 1} neck`]: moulding('neck', [a, 0.115, b, 0.119], 0.04, { on: 0, back: 0.68 }),
          [`post ${i + 1} cap`]: moulding('impost', [a, 0.123, b, 0.14], 0.11, { on: 0, back: 0.68 }), [`post ${i + 1} top`]: { is: 'outline', points: [[a, 0.14], [a + 0.008, 0.158], [(a + b) / 2, 0.177], [b - 0.008, 0.158], [b, 0.14]], foot: 0.1395, out: 0, back: 0.68 },
        }))),
      },
      over: {
        by: 0.235,
        parts: {
          floor: { is: 'block', box: [-0.02, 0, 1.02, DOOR.foot], out: -0.25, back: 1.3 }, step: { is: 'block', box: [0.172, 0, 0.828, 0.0115], out: 0.12, back: 1 },
          ...Object.assign({}, ...columns.map((c, i): Parts => {
            const [a, b] = [c - 0.0455, c + 0.0455];
            return { [`pedestal ${i + 1}`]: { is: 'block', box: [a, 0, b, 0.0935], out: 0.17, back: 0.84 }, [`pedestal ${i + 1} cap`]: { is: 'block', box: [a - 0.002, 0.0925, b + 0.002, 0.104], out: 0.2, back: 0.87 } };
          })),
          ...many('column', columns, (c) => ornament('flutedColumn', wide(c, 0.084, 0.104, 0.653), 0.084 * UNIT, -0.327 - 0.042 * UNIT)), ...many('capital', columns, (c) => ornament('roundCapital', wide(c, 0.0935, 0.652, 0.741), 0.0935 * UNIT, -0.327 - 0.04675 * UNIT)),
          ceiling: { is: 'block', box: [0, 0.765, 1, 0.866], back: BACK }, beam: { is: 'block', box: [0, 0.741, 1, 0.766], back: 0.66 }, 'beam 1': { is: 'block', box: [0, 0.741, 0.06, 0.766], back: BACK }, 'beam 2': { is: 'block', box: [0.94, 0.741, 1, 0.766], back: BACK },
          'raised wall': { is: 'block', box: [0, 0.53, 1, 0.766], out: -1.62, back: BACK },
          'portico architrave': level('architrave', 0.741, 0.7785, 0.09), 'bed moulding': level('impost', 0.8235, 0.8315, 0.09), 'portico dentil bed': level('plain', 0.831, 0.8425, 0.07), 'portico dentils': teeth(0.8315, 0.8425, 0.0118, 0.13, 0.06, undefined, [-0.006, 1.006]),
          'modillion bed': level('impost', 0.842, 0.8465, 0.17), 'modillion wall': level('plain', 0.846, 0.8665, 0.11), modillions: { is: 'row', shape: 'modillion', box: [-0.0235, 0.845, 1.0235, 0.866], every: 0.0476, wide: 0.021, from: 0.09, deep: 0.45 },
          'portico cornice': along('cap', 0.866, 0.877, 0.6, undefined, [0, 1], { shadow: true, back: BACK }),
          pediment: { is: 'outline', points: [[-0.05, 0.88], [P.mid, P.top - 0.006], [1.05, 0.88]], foot: 0.876, back: 0.4 },
          'raking cornice': raking('crown', 0, 0.0265, 0.66), 'raking modillion wall': raking('plain', 0.026, 0.049, 0.11), 'raking modillion bed': raking('impost', 0.0485, 0.053, 0.17), 'raking dentil bed': raking('plain', 0.0525, 0.066, 0.07), 'raking bed moulding': raking('impost', 0.0655, 0.0725, 0.09),
          'raking modillions': { is: 'row', shape: 'modillion', box: [P.mid - 0.4998, under(0.4998, 0.047), P.mid + 0.4998, under(0.4998, 0.027)], every: 0.0476, wide: 0.021, from: 0.09, deep: 0.45, rake: P.rake },
          'raking dentils': { is: 'teeth', box: [P.mid - 0.3776, under(0.3776, 0.065), P.mid + 0.3776, under(0.3776, 0.053)], every: 0.0118, out: 0.13, from: 0.06, rake: P.rake },
          'roundel ring': { is: 'plate', points: Array.from({ length: 24 }, (_, i): Spot => [P.mid + 0.0345 * Math.cos((i * Math.PI) / 12), 0.932 + 0.0345 * Math.sin((i * Math.PI) / 12)]), out: 0.05, back: 0 }, roundel: ornament('boss', wide(P.mid, 0.052, 0.906, 0.958), 0.09, 0.03),
        },
      },
    },
    parts: {
      // Wings and the taller stages beside the middle.
      ...Object.assign({}, ...wings.map((c, i) => arched(`wing window ${i + 1}`, c, wingShape, 0)), ...inner.map((c, i) => arched(`window ${i + 1}`, c, stageShape, STAGE))),
      ...many('stage foot', stages, ([a, b]) => block(a, 0, b, 0.1435, STAGE)), ...many('stage', stages, ([a, b], i) => ({ is: 'forward wall', box: [a, 0.1435, b, 0.5375], out: STAGE, arches: [[inner[i], 0.3475, 0.042 + CLEAR]] })),
      ...many('impost', imposts, ([[a, b], on]) => moulding('impost', [a + CLEAR, 0.312, b - CLEAR, 0.338], on + 0.12, { on, turned: on || a === WALL[0] || b === WALL[1] ? true : undefined })),
      plinth: run('plinth', 0, 0.062, 0.1), 'foot moulding': run('impost', 0.076, 0.084, 0.06), 'sill course': run('impost', 0.102, 0.1175, 0.13),
      architrave: run('architrave', 0.441, 0.4575, 0.06), 'dentil bed': run('plain', 0.5025, 0.5155, 0.05), dentils: teeth(0.503, 0.515, 0.0115, 0.1, 0.04, forward, [WALL[0] - 0.004, WALL[1] + 0.004]), cornice: run('crown', 0.5145, 0.5365, 0.48, true),
      ...many('parapet', both([[WALL[0], -0.2577]]), ([a, b]) => ({ is: 'block', box: [a, 0.5365, b, 0.585], out: 0, back: 0.4 })),
      ...many('stage attic', stages, ([a, b]) => ({ is: 'block', box: [a, 0.5365, b, 0.636], out: STAGE - 0.04, back: STAGE + 0.6 })), ...many('stage pier', both([[-0.2577, -0.198], [-0.075, -0.015]]), ([a, b]) => ({ is: 'block', box: [a, 0.5365, b, 0.636], out: STAGE, back: STAGE + 0.6 })),
      ...many('stage coping', stages, ([a, b]) => moulding('impost', [a, 0.634, b, 0.6495], STAGE + 0.12, { on: STAGE - 0.04, back: 0.6 })), ...many('stage block', both([[-0.2577, -0.198], [-0.075, -0.015]]), ([a, b]) => ({ is: 'block', box: [a, 0.6485, b, 0.675], out: STAGE, back: 0.6 })),
      ...many('stage panel', both([[-0.183, -0.09]]), ([a, b]) => frame([a, 0.5535, b, 0.6145], 0.003, STAGE - 0.04, 0.04)),
      // Behind the columns: three doors under flat arches in channelled stone.
      ...many('door', bays, (c, i) => ({ ...opening(i === 1 ? 'narrow doorway' : 'closed doors', 0, c - DOOR.half, DOOR.foot, c + DOOR.half, DOOR.top, DOOR.top - DOOR.spring), fore: MID - 0.25 })),
      ...many('door pier', doorPiers, ([a, b]) => block(a, 0, b, 0.427, MID)), ...many('door sill', bays, (c) => block(c - DOOR.half, 0, c + DOOR.half, DOOR.foot, MID)),
      ...many('door head', bays, (c) => ({ is: 'plate', points: [...arc(c, DOOR.half, DOOR.spring, DOOR.top - DOOR.spring), [c + DOOR.half, 0.427], [c - DOOR.half, 0.427]], out: MID, back: 0 })),
      ...many('door pier joints', doorPiers.map(([a, b]): Span => [a, b]), ([a, b]) => ({ is: 'joints', box: [a, 0.12, b, 0.31], every: 0.0322, ring: 0, out: MID, arches: [] })),
      ...many('door stones', bays, (c) => ({ is: 'wedges', box: [c - 0.15, DOOR.top - doorR, c + 0.15, 0.348], joints: [[52, doorR + CLEAR, doorR + 0.034], [66, doorR + CLEAR, doorR + 0.04], [82, doorR + CLEAR, doorR + 0.042]], out: MID + 0.05, face: 'plain', margin: 0 })),
      ...many('door key', bays, (c) => ornament('console', wide(c, 0.034, DOOR.top - 0.002, 0.35), 0.24, MID)),
      ...many('door band', [[-0.018, 1.018]] as const, ([a, b]) => moulding('neck', [a, 0.352, b, 0.366], MID + 0.05, { on: MID, back: 0.05 })), ...many('door panel', bays.flatMap((c) => [-0.05, 0, 0.05].map((k) => c + k)), (u) => frame(wide(u, 0.034, 0.372, 0.403), 0.0025, MID, 0.04)), ...many('door panel roll', bays.flatMap((c) => [-0.025, 0.025].map((k) => c + k)), (u) => block(u - 0.005, 0.372, u + 0.005, 0.403, MID + 0.04)),
      'string course': along('impost', 0.4165, 0.448, MID + 0.22, undefined, [-0.018, 1.018], { on: MID, back: 0.05, shadow: true }),
      // Over them three windows with small columns at their sides, under one band.
      // They light the tall courtroom from above: one room, so the ground floor's storey.
      ...many('upper window', bays, (c) => ({ ...opening('plate sash', 0, c - 0.046, 0.4605, c + 0.046, 0.694, 0.046), fore: MID - 0.25 })),
      'upper foot': block(-0.018, 0.427, 1.018, 0.4605, MID), 'upper wall': { is: 'forward wall', box: [-0.018, 0.4605, 1.018, 0.766], out: MID, arches: bays.map((c) => [c, 0.648, 0.046 + CLEAR] as const) },
      ...many('upper pier', upperPiers, ([a, b]) => block(a, 0.448, b, 0.64, MID + 0.16)), ...many('upper column', bays.flatMap((c) => [c - 0.0707, c + 0.0707]), (u) => ornament('plainColumn', wide(u, 0.0225, 0.448, 0.596), 0.2, MID)), ...many('upper column capital', bays.flatMap((c) => [c - 0.0707, c + 0.0707]), (u) => ornament('capital', wide(u, 0.025, 0.595, 0.613), 0.24, MID)),
      ...many('upper band', upperBands, ([a, b]) => block(a, 0.613, b, 0.641, MID + 0.18)), ...many('upper band teeth', upperBands, ([a, b]) => teeth(0.6365, 0.6415, 0.0052, 0.05, MID + 0.18, undefined, [a, b])), ...many('upper band cap', upperBands, ([a, b]) => moulding('impost', [a, 0.641, b, 0.6565], MID + 0.32, { on: MID + 0.18, back: 0.1 })),
      ...many('upper ring', bays, (c) => ({ is: 'arch moulding', profile: 'archivolt', box: [c - 0.0865, 0.6535, c + 0.0865, 0.74], ring: 0.0355, out: 0.17, base: MID })), ...many('upper key', bays, (c) => ornament('console', wide(c, 0.043, 0.692, 0.755), 0.36, MID)),
    },
  };
})();
