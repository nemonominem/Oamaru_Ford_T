// The Star and Garter Hotel, Itchen Street (R. A. Lawson, 1867-68). What is said of every place and size: kit.ts.
import { along, balusters, block, keys, many, moulding, opening, ornament, pilasters, teeth, type Box, type Breaks, type FrontPart, type MeasuredFront, type Parts, type Runs, type Span } from './kit';

/**
 * The front still stands (Oamaru Repertory Theatre), but the fire of February 1915 took its roof, and its balustrade and urns came down later. What is left was
 * read off two street views of July 2025, the rest off the archive's photograph of the hotel (REF-070); the three pictures were solved together
 * (tools/measure/star-garter.json). Both halves are alike. The footpath lies 0.37 m higher today: the foot of the wall is the old picture's.
 */
export const STAR_AND_GARTER: MeasuredFront = (() => {
  /** Length of the wall, m: the measure. Places run in metres from the middle of the front, heights from today's footpath. */
  const LONG = 32.8;
  const RAISED = 0.37;
  const s = (metres: number) => metres / LONG;
  const u = (x: number) => x / LONG + 0.5;
  const v = (y: number) => (y + RAISED) / LONG;
  const box = (x0: number, y0: number, x1: number, y1: number): Box => [u(x0), v(y0), u(x1), v(y1)];
  const mid = (x: number, w: number, y0: number, y1: number): Box => box(x - w / 2, y0, x + w / 2, y1);
  const both = (right: readonly number[]): number[] => [...right.map((x) => -x).reverse(), ...right];

  /** Middles of the pilasters, alike on both floors, and of the windows between them. */
  const PIERS = both([1.38, 2.32, 4.88, 7.43, 10, 12.61, 15.15, 16.0]);
  const [PORTALS, WINDOWS] = [[-8.7, 8.7], both([3.6, 6.16, 11.3, 13.88])];
  /** The bay with a small door instead of a window in the 1880s (REF-070). It is a window on the picture of 1928 to 1958; when it was changed is not known, after the fire of 1915 is likeliest. */
  const SMALL_DOOR = 6.16;
  const UPPER = both([3.6, 6.16, 8.7, 11.3, 13.88]);
  /** The three bays with a door stand forward with all their mouldings; so does each pilaster. */
  const STEP = 0.14;
  /** The name, read letter by letter off REF-070 on the plane it is painted on: evenly spaced, no wider gap at the &, its middle 9 cm left of the panel's
   *  (each place within 3 cm; `lettering` in tools/measure/star-garter.json). */
  const NAME = { wide: 3.93, set: [0.028, 0.113, 0.211, 0.304, 0.404, 0.506, 0.604, 0.699, 0.794, 0.885, 0.972] };
  const forward: Breaks = [[-10.2, -7.25], [-2.5, 2.5], [7.25, 10.2]].map(([a, b]) => [u(a), u(b), STEP] as const);
  /** The upper cornice (REF-070 and three stands of 2025; `cornice` in tools/measure/star-garter.json). Each piece that stands forward has a bracket over both its corners,
   *  7 cm past them, and so has the end of the wall, where the cornice turns; between them they stand in stretches of even steps, set by hand and not all alike. First, last, how many: */
  const runs = (middle: readonly (readonly [number, number, number])[], right: readonly (readonly [number, number, number])[]): Runs => [...[...right].reverse().map(([a, b, n]) => [-b, -a, n] as const), ...middle, ...right].map(([a, b, n]) => [u(a), u(b), n] as const);
  const BRACKETS = runs([[-2.61, -0.74, 6], [-0.32, 2.57, 8]], [[2.9, 6.8, 11], [7.18, 10.27, 9], [10.6, 12.81, 6], [13.21, 16.5, 9]]);
  const DENTILS = runs([[-2.56, 2.56, 38]], [[2.74, 7.01, 32], [7.19, 10.26, 23], [10.44, 16.535, 45]]);
  /** How far it goes round both ends of the building, m. Seen in 2025 as far as the neighbours let one look, 1.5 m; that it stops there is a guess. */
  const ROUND = 1.5;
  /** The pediment's slope: the underside of its raking moulding, over the middle and how much it falls for each metre. */
  const [APEX, FALL] = [10.77, 0.538];
  const raked = (half: number, under: number, high: number): Box => box(-half, APEX - under - high - FALL * half, half, APEX - under - FALL * half);
  const overPiers = (half: number): Breaks => PIERS.map((x) => [u(Math.max(x - half, -LONG / 2)), u(Math.min(x + half, LONG / 2)), STEP] as const);
  const span = (x: number, half: number): Span => [u(Math.max(x - half, -LONG / 2)), u(Math.min(x + half, LONG / 2))];

  /** Round-headed openings of the ground floor in a moulded arch on narrow strips, with cut stones round them. */
  const arched = (name: string, x: number, half: number, spring: number, ring: number): Parts => ({
    [`${name} arch`]: { is: 'arch moulding', profile: 'archivolt', box: box(x - half - ring, spring, x + half + ring, spring + half + ring), ring: s(ring), out: 0.11 },
    ...many(`${name} strip`, [-1, 1], (k) => block(u(x + k * (half + ring / 2) - ring / 2), v(0.3), u(x + k * (half + ring / 2) + ring / 2), v(spring - 0.18), 0.07)),
    ...many(`${name} impost`, [-1, 1], (k) => moulding('impost', mid(x + k * (half + ring / 2 + 0.04), ring + 0.12, spring - 0.2, spring), 0.15)),
    [`${name} stones`]: { is: 'wedges', box: mid(x, (half + ring) * 4, spring, spring + half + 0.75), joints: ([[24, 0.5], [47, 0.42], [70, 0.6], [81, 0.62]] as const).map(([deg, high]) => [deg, s(half + ring + 0.01), s(half + ring + high)] as const), out: 0.025, face: 'plain', margin: 0 },
  });
  /** A balcony over a door: slab, two posts and a row of balusters on four brackets. */
  const balcony = (name: string, x: number, piers: readonly number[]): Parts => {
    const OUT = 0.72;
    return {
      [`${name} slab`]: { is: 'block', box: mid(x, 3.6, 4.34, 4.57), out: OUT, back: 0.1 }, [`${name} slab edge`]: moulding('crown', mid(x, 3.6, 4.32, 4.58), OUT + 0.14, { on: OUT, back: 0, shadow: true }),
      ...many(`${name} bracket`, piers.flatMap((p) => [p - 0.17, p + 0.17]), (p) => ornament('console', mid(p, 0.26, 3.72, 4.32), 0.66, 0.1)),
      ...many(`${name} post`, [-1.62, -1.12, 1.12, 1.62], (k) => ({ is: 'block', box: mid(x + k, 0.2, 4.58, 5.12), out: OUT, back: -OUT + 0.24 })),
      ...many(`${name} post foot`, [-1.37, 1.37], (k) => ({ is: 'block', box: mid(x + k, 0.7, 4.58, 4.66), out: OUT, back: -OUT + 0.24 })),
      ...many(`${name} turned`, Array.from({ length: 8 }, (_, i) => x - 0.9 + (i * 1.8) / 7), (p) => ornament('baluster', mid(p, 0.2, 4.66, 5.12), 0.2, OUT - 0.22)),
      [`${name} foot`]: { is: 'block', box: mid(x, 2.04, 4.58, 4.66), out: OUT, back: -OUT + 0.24 }, [`${name} rail`]: { is: 'block', box: mid(x, 3.5, 5.12, 5.22), out: OUT + 0.02, back: -OUT + 0.28 },
      [`${name} rail cap`]: moulding('cap', mid(x, 3.5, 5.1, 5.24), OUT + 0.08, { on: OUT, back: 0 }),
      ...many(`${name} end`, [-1.7, 1.7], (k) => ({ is: 'block', box: mid(x + k, 0.1, 4.58, 5.12), out: OUT - 0.1, back: 0 })),
    };
  };
  /** Window of the upper floor in its moulded frame, on a sill with two brackets. */
  const upper = (name: string, x: number, sill: boolean): Parts => ({
    [name]: opening('plain sash', 1, u(x - 0.53), v(5.4), u(x + 0.53), v(7.84)),
    [`${name} surround`]: { is: 'surround', box: box(x - 0.76, 5.4, x + 0.76, 8.03), ring: s(0.22), profile: 'architrave', out: 0.12 },
    ...(sill ? { [`${name} sill`]: moulding('cap', mid(x, 1.72, 5.18, 5.4), 0.28, { shadow: true, turned: undefined }), ...many(`${name} bracket`, [-0.72, 0.72], (k) => ornament('console', mid(x + k, 0.27, 4.66, 5.18), 0.26)) } : {}),
  });
  /** The round-headed piece in the parapet over each side door: a CLOSED, recessed arched niche — solid back,
   *  console at the crown inside the recess — ringed by mouldings. No opening through: the old photograph
   *  (REF-070) shows no sky through it (Gilles, 29 December 2026). The recess depth is not measurable on the
   *  photograph (taken from 2.3 m high, 13.7 m off, below the cap). */
  const crest = (name: string, x: number): Parts => ({
    [`${name} wall`]: { is: 'forward wall', box: mid(x, 1.36, 9.42, 10.56), out: 0.05, back: 0.34, arches: [[u(x), v(10.28), s(0.21)]] },
    [`${name} foot`]: { is: 'block', box: mid(x, 1.36, 9.42, 9.82), out: 0.06, back: 0.34 },
    [`${name} head`]: { is: 'arch', box: mid(x, 1.36, 10.56, 11.24), ring: s(0.67), out: 0.05 }, [`${name} back`]: { is: 'outline', points: [180, 150, 120, 90, 60, 30, 0].map((d) => [u(x + 0.66 * Math.cos((d * Math.PI) / 180)), v(10.56 + 0.66 * Math.sin((d * Math.PI) / 180))] as const), foot: v(10.55), out: 0, back: 0.34 },
    [`${name} niche back`]: { is: 'plate', out: -0.16, back: 0.34, points: [[u(x - 0.21), v(9.82)], ...[180, 150, 120, 90, 60, 30, 0].map((d) => [u(x + 0.21 * Math.cos((d * Math.PI) / 180)), v(10.28 + 0.21 * Math.sin((d * Math.PI) / 180))] as const), [u(x + 0.21), v(9.82)]] },
    [name]: { is: 'arch moulding', profile: 'archivolt', box: mid(x, 1.4, 10.56, 11.26), ring: s(0.27), out: 0.14, base: 0.05 },
    [`${name} light arch`]: { is: 'arch moulding', profile: 'cap', box: mid(x, 0.66, 10.28, 10.61), ring: s(0.12), out: 0.07, base: 0.05 },
    [`${name} console`]: ornament('console', mid(x, 0.17, 10.26, 10.49), 0.06, -0.15),
    ...many(`${name} side`, [-0.92, 0.92], (k) => ({ is: 'block', box: mid(x + k, 0.5, 9.42, 10.1), out: 0, back: 0.3 })),
  });

  const gaps = both([]).concat([-15.15, -12.61, -7.43, -4.88, 2.32, 4.88, 10, 12.61]).map((x) => [x + 0.29, PIERS[PIERS.indexOf(x) + 1] - 0.29] as const);
  /** Read on the old photograph: the other pedestals carry their cap alone. The sixth urn, at +7.43 m mirroring
   *  −7.43 m, is Gilles's word of 29 December 2026 (the repository copy of REF-070 is blown out at that spot). */
  const URNS = [-16, -12.61, -7.43, 7.43, 12.61, 16];
  const dormers = [3.6, 6.16, 11.3];
  const BACK = -0.9;
  return {
    record: 'star-garter', read: true, levels: [0, v(4.58), v(8.38)], reveal: s(0.24),
    assumed: 'how far the doors lie back in their porches; that the small door of the 1880s was still there in 1914; the walls behind and at the sides; the urns stand flush with the front edge of their caps and the niche recess is 0.21 m deep with its console (Gilles, 29 December 2026 — the old photograph, taken from 2.3 m high 13.7 m off, cannot measure depths)',
    parts: {
      ...Object.assign({}, ...WINDOWS.map((x, i): Parts => (x === SMALL_DOOR ? {} : {
        [`window ${i + 1}`]: opening('arched window', 0, u(x - 0.52), v(0.78), u(x + 0.52), v(3.25), s(0.52)), ...arched(`window ${i + 1}`, x, 0.52, 2.73, 0.21),
        [`window ${i + 1} sill`]: moulding('cap', mid(x, 1.5, 0.58, 0.78), 0.14, { turned: undefined }), [`window ${i + 1} vent`]: { is: 'shade', box: mid(x, 0.24, -0.33, -0.21), out: 0.1 },
      }))),
      'small door': opening('arched doorway', 0, u(SMALL_DOOR - 0.52), v(-0.2), u(SMALL_DOOR + 0.52), v(3.25), s(0.52)), ...arched('small door', SMALL_DOOR, 0.52, 2.73, 0.21),
      'small door transom': { is: 'timber', box: mid(SMALL_DOOR, 1.04, 2.5, 2.6), out: -0.2 },
      ...Object.assign({}, ...PORTALS.map((x, i): Parts => ({ [`side door ${i + 1}`]: opening('arched doorway', 0, u(x - 0.76), v(-0.2), u(x + 0.76), v(3.5), s(0.76)), ...arched(`side door ${i + 1}`, x, 0.76, 2.74, 0.12) }))),
      ...keys('side door key', PORTALS.map(u), s(0.4), v(3.5), v(4.0), 0.09, false),
      door: opening('arched doorway', 0, u(-0.76), v(-0.2), u(0.76), v(3.44), s(0.76)), ...arched('door', 0, 0.76, 2.68, 0.12), ...keys('door key', [0.5], s(0.4), v(3.44), v(4.0), 0.09, false),
      ...many('door column', [-0.94, 0.94], (x) => ornament('plainColumn', mid(x, 0.34, 0.42, 2.5), 0.34, 0.02)), ...many('door column foot', [-0.94, 0.94], (x) => block(u(x - 0.2), v(-RAISED), u(x + 0.2), v(0.42), 0.38)),
      ...many('door column cap', [-0.94, 0.94], (x) => moulding('impost', mid(x, 0.38, 2.48, 2.7), 0.4)),
      lantern: { is: 'lantern', box: mid(0.45, 0.62, 2.85, 3.62), from: 0.5 },
      ...pilasters('ground pilaster', PIERS.filter((x) => Math.abs(Math.abs(x) - 1.85) > 0.5 && Math.abs(x) < 15).map((x) => span(x, 0.34)), v(-RAISED), v(4.05), { out: 0.16, foot: s(0.6), base: s(0.06), cap: s(0.12), capProfile: 'impost', courses: 10 }),
      ...pilasters('corner pilaster', PIERS.filter((x) => Math.abs(Math.abs(x) - 1.85) <= 0.5 || Math.abs(x) > 15).map((x) => span(x, 0.36)), v(-RAISED), v(4.05), { out: 0.17, foot: s(0.6), base: s(0.06), cap: s(0.12), capProfile: 'impost', courses: 10, alternate: true }),
      ...many('plinth', [[-LONG / 2, -9.46], [-7.94, -0.76], [0.76, SMALL_DOOR - 0.52], [SMALL_DOOR + 0.52, 7.94], [9.46, LONG / 2]], ([a, b]) => along('plinth', v(-RAISED), v(0.3), 0.09, undefined, [u(a), u(b)])),
      'string dentils': teeth(v(4.13), v(4.27), s(0.19), 0.1, 0.03, overPiers(0.36)), 'string bed': along('plain', v(4.05), v(4.13), 0.05, overPiers(0.36)), 'string course': along('crown', v(4.29), v(4.57), 0.3, overPiers(0.4), [0, 1], { shadow: true }),
      ...pilasters('upper pilaster', PIERS.map((x) => span(x, 0.25)), v(4.57), v(8.38), { out: 0.17, foot: s(0.3), base: s(0.16), cap: s(0.47), capital: 'capital', wide: s(0.6) }),
      ...Object.assign({}, ...UPPER.map((x, i) => upper(`upper window ${i + 1}`, x, Math.abs(x) !== 8.7))), ...upper('upper middle window', 0, false), ...keys('upper middle key', [0.5], s(0.3), v(7.95), v(8.38), 0.22),
      ...balcony('middle balcony', 0, [-1.38, 1.38]), ...balcony('balcony 1', -8.7, [-10, -7.43]), ...balcony('balcony 2', 8.7, [7.43, 10]),
      architrave: along('architrave', v(8.38), v(8.64), 0.19, forward, [0, 1], { returns: ROUND }), frieze: { is: 'block', box: box(-LONG / 2, 8.38, LONG / 2, 9.42), out: 0.1, back: 0.4 },
      ...many('frieze end', [-1, 1], (k) => ({ is: 'block', box: mid(k * (LONG / 2 + 0.05), 0.1, 8.5, 9.42), out: 0.1, back: ROUND })), ...many('frieze forward', forward, ([a, b]) => block(a, v(8.4), b, v(9.2), 0.1 + STEP)),
      letters: { is: 'letters', style: 'painted', text: 'STAR&GARTER', box: mid(-0.09, NAME.wide, 8.675, 8.925), set: NAME.set, out: 0.1 + STEP },
      dentils: { is: 'teeth', box: box(-LONG / 2, 8.935, LONG / 2, 9.05), every: s(0.139), share: 0.65, out: 0.08, from: 0.1, breaks: forward, runs: DENTILS, returns: ROUND },
      bed: along('bed', v(9.05), v(9.2), 0.22, forward, [0, 1], { returns: ROUND }),
      brackets: { is: 'row', shape: 'leafModillion', box: box(-LONG / 2, 9.06, LONG / 2, 9.2), every: s(0.413), wide: s(0.17), from: 0.15, deep: 0.3, breaks: forward, runs: BRACKETS, returns: ROUND },
      cornice: along('corona', v(9.2), v(9.42), 0.57, forward, [0, 1], { shadow: true, returns: ROUND }),
      'pediment field': { is: 'outline', points: [[u(-2.75), v(9.4)], [0.5, v(10.86)], [u(2.75), v(9.4)]], foot: v(9.38), out: 0.18, back: 0.5 },
      pediment: { is: 'triangle', profile: 'corona', box: mid(0, 5.95, 9.42, 11.02), rim: s(0.22), out: 0.14 + 0.57 },
      'pediment bed': { is: 'triangle', profile: 'bed', box: mid(0, (2 * (APEX - 9.42)) / FALL, 9.42, APEX), rim: s(0.15), out: 0.3 },
      'pediment brackets': { is: 'row', shape: 'leafModillion', box: raked(2.35, 0, 0.14), every: s(0.413), wide: s(0.17), from: 0.28, deep: 0.3, rake: FALL, runs: [[u(-2.35), u(-0.34), 7], [u(0.34), u(2.35), 7]] },
      'pediment dentils': { is: 'teeth', box: raked(2.05, 0.15 * Math.hypot(1, FALL), 0.1), every: s(0.139 / Math.hypot(1, FALL)), share: 0.65, out: 0.09, from: 0.18, rake: FALL },
      ...many('pedestal', PIERS, (x) => ({ is: 'block', box: mid(x, 0.54, 9.42, 10.46), out: 0.07, back: 0.36 })), ...many('pedestal cap', PIERS, (x) => moulding('cap', mid(x, 0.56, 10.43, 10.58), 0.14, { on: 0.07, back: 0.36 })),
      ...many('urn', URNS, (x) => ({ is: 'ornament', shape: 'urn', box: mid(x, 0.42, 10.58, 11.55), from: -0.28, deep: 0.42 })),
      ...Object.assign({}, ...gaps.map(([a, b], i) => balusters(`balustrade ${i + 1}`, [u(a), u(b)], Math.round((b - a) / 0.245), v(9.42), v(10.46), s(0.33), s(0.32)))),
      ...many('corner parapet', [-15.58, 15.58], (x) => ({ is: 'block', box: mid(x, 0.4, 9.42, 10.3), out: 0, back: 0.3 })),
      ...crest('crest 1', -8.7), ...crest('crest 2', 8.7),
      ...Object.assign({}, ...dormers.map((x, i): Parts => ({
        [`dormer ${i + 1}`]: { is: 'block', box: mid(x, 1.3, 9.5, 11.42), out: BACK, back: 3.2 }, [`dormer ${i + 1} light`]: { is: 'pane', box: mid(x, 0.9, 10.5, 11.56), rise: s(0.2), out: BACK + 0.03 },
        [`dormer ${i + 1} head`]: { is: 'outline', points: [[-0.75, 11.4], [-0.55, 11.6], [-0.28, 11.74], [0, 11.78], [0.28, 11.74], [0.55, 11.6], [0.75, 11.4]].map(([a, b]) => [u(x + a), v(b)] as const), foot: v(11.38), out: BACK + 0.06, back: 3.2 },
      }))),
    },
  };
})();
