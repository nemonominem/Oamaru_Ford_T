// The Empire Hotel, 13 Thames Street, next to the National Bank. What is said of every place and size: kit.ts.
import { along, block, frame, letters, many, moulding, opening, ornament, wide, type Box, type FrontPart, type MeasuredFront, type Parts, type Span } from './kit';

type Spot = readonly [u: number, v: number];

/**
 * 0 and 1 are the outer edges of the end pilasters, 8.1 m apart. The upper floor is read on one street view and two closer ones from the same stand
 * (tools/measure/empire-hotel.json). The ground floor is not today's, whose timber fronts are of no known age: it is that of the Burton plate of the 1880s.
 */
export const EMPIRE_HOTEL: MeasuredFront = (() => {
  const bays = [0.166, 0.3885, 0.6115, 0.834];
  const piers = [0.2725, 0.5, 0.7275];
  /** Half a head with a rounded shoulder and two small steps, from its foot to its flat top: `half` and `top` of the opening. */
  const shoulder = (c: number, half: number, foot: number, top: number, s: 1 | -1): Spot[] => [
    [c + s * half, foot], [c + s * half, top - 0.0235], [c + s * (half - 0.0025), top - 0.0235],
    ...Array.from({ length: 6 }, (_, i): Spot => { const a = (i / 5) * (Math.PI / 2); return [c + s * (half - 0.0135 + 0.011 * Math.cos(a)), top - 0.0195 + 0.011 * Math.sin(a)]; }),
    [c + s * (half - 0.0135), top],
  ];
  /** Stone that rounds off the upper corners of a window, whose hole in the wall is square. */
  const corners = (name: string, c: number, half: number, top: number): Parts => Object.fromEntries(([-1, 1] as const).map((s, i) => [`${name} corner ${i + 1}`, { is: 'plate', points: [...shoulder(c, half, top - 0.0235, top, s), [c + s * half, top]], out: 0.004, back: 0.12 } as FrontPart]));
  /** The tongue over a pier: hollowed to a small step, then straight to a round end. At a corner of the building one side runs straight down at `edge`. */
  const tongue = (c: number, left: boolean, right: boolean, edge: number): FrontPart => {
    const side = (s: 1 | -1): Spot[] => [
      [c + s * 0.037, 0.881], [c + s * 0.0345, 0.873], [c + s * 0.03, 0.867], [c + s * 0.0255, 0.8655], [c + s * 0.0255, 0.861], [c + s * 0.0235, 0.861], [c + s * 0.0235, 0.844],
      ...Array.from({ length: 5 }, (_, i): Spot => { const a = ((i + 1) / 5) * (Math.PI / 2); return [c + s * (0.008 + 0.0155 * Math.cos(a)), 0.8425 - 0.0155 * Math.sin(a)]; }),
    ];
    const straight = (): Spot[] => [[edge, 0.881], [edge, 0.827]];
    return { is: 'plate', points: [...(left ? side(-1) : straight()), ...(right ? side(1) : straight()).reverse()], out: 0.26 };
  };
  const WALL_TOP = 0.881;
  /** Strips and shafts between the windows, and at the ends. */
  const strips: Span[] = [[0, 0.0855], ...piers.map((c) => [c - 0.0365, c + 0.0365] as const), [0.9145, 1]];
  const shafts: Span[] = [[0, 0.079], ...piers.map((c) => [c - 0.0295, c + 0.0295] as const), [0.921, 1]];
  const pedestals: Span[] = [[-0.008, 0.0795], ...piers.map((c) => [c - 0.0325, c + 0.0325] as const), [0.9205, 1.008]];
  /** Pedestals of the parapet, a hand's breadth behind the piers. */
  const posts: Span[] = [[0.0075, 0.0785], ...piers.map((c) => [c - 0.0255, c + 0.0255] as const), [0.9215, 0.9925]];
  const grounds: Span[] = [[0, 0.088], [0.244, 0.3105], [0.4665, 0.5335], [0.6895, 0.756], [0.912, 1]];
  const rings = posts.slice(1).map(([b], i): Span => [posts[i][1], b]);
  const window = (c: number, half: number, v0: number, v1: number): Box => [c - half, v0, c + half, v1];

  return {
    record: 'empire-hotel', read: true, levels: [0, 0.5, 0.9225], reveal: 0.013,
    assumed: 'three of the four arches of the ground floor and the first word of the name (the plate shows the last bay), whether they still stood in 1914; no veranda, as on the plate; the sides and the back',
    parts: {
      // Ground floor of the 1880s (REF-078). The plate shows its right bay: the house door in a moulded arch, and the end of the name; the three arches beside it are assumed.
      ...many('ground window', bays.slice(0, 3), (c) => opening('arched window', 0, c - 0.078, 0.115, c + 0.078, 0.394, 0.078)), 'house door': opening('arched doorway', 0, bays[3] - 0.078, 0.025, bays[3] + 0.078, 0.394, 0.078),
      'house door bar': { is: 'block', box: [bays[3] - 0.078, 0.281, bays[3] + 0.078, 0.311], out: -0.02, back: 0.12 }, ...many('ground window sill', bays.slice(0, 3), (c) => moulding('cap', wide(c, 0.17, 0.1, 0.115), 0.08)),
      ...many('ground pier', grounds, ([a, b]) => block(a, 0, b, 0.316, 0.07)), ...many('ground pier foot', grounds, ([a, b]) => moulding('plinth', [a, 0, b, 0.031], 0.1, { on: 0.07 })), ...many('ground pier cap', grounds, ([a, b]) => moulding('impost', [a, 0.286, b, 0.316], 0.12, { on: 0.07 })),
      ...many('ground arch', bays, (c) => ({ is: 'arch moulding', profile: 'archivolt', box: [c - 0.111, 0.316, c + 0.111, 0.429], ring: 0.033, out: 0.1 })),
      ...many('ground key', bays, (c) => ({ is: 'key', box: wide(c, 0.041, 0.392, 0.457), foot: 0.62, out: 0.15, face: 'plain' })),
      fascia: block(0, 0.457, 1, 0.462, 0.06), letters: letters('raised', 'EMPIRE HOTEL.', [0.3, 0.4655, 0.958, 0.496], { out: 0.085 }),
      // The storey's own base: string course, panelled dado, sills that run through and break forward over the piers.
      'string wall': block(-0.008, 0.46, 1.008, 0.5055, 0.08), 'string course': along('crown', 0.505, 0.5345, 0.37, undefined, [-0.008, 1.008], { on: 0.08, back: 0.08, shadow: true }),
      'dado wall': block(0, 0.5345, 1, 0.596, 0.055), ...many('pedestal', pedestals, ([a, b]) => block(a, 0.5345, b, 0.6, 0.2)), ...many('pedestal foot', pedestals, ([a, b]) => moulding('plinth', [a - 0.003, 0.5345, b + 0.003, 0.5625], 0.25, { on: 0.2 })),
      ...many('dado panel', bays, (c) => frame(wide(c, 0.114, 0.5715, 0.587), 0.0035, 0.06, 0.035)), 'dado band': along('plain', 0.5605, 0.5635, 0.075),
      sills: along('impost', 0.596, 0.6125, 0.2, pedestals.map(([a, b]) => [a - 0.004, b + 0.004, 0.13] as const), [-0.008, 1.008]),
      ...many('window', bays, (c) => opening('plate sash', 1, ...window(c, 0.0585, 0.6155, 0.82))), ...Object.assign({}, ...bays.map((c, i) => corners(`window ${i + 1}`, c, 0.0585, 0.82))),
      ...many('strip', strips, ([a, b]) => block(a, 0.6125, b, 0.7955, 0.07)), ...many('shaft', shafts, ([a, b]) => block(a, 0.6125, b, 0.7955, 0.14)),
      // The wall over the piers and heads, one plane cut out round each window with the same shoulders.
      heads: { is: 'plate', points: [[0, 0.7955], ...bays.flatMap((c) => [...shoulder(c, 0.0765, 0.7955, 0.8435, -1), ...shoulder(c, 0.0765, 0.7955, 0.8435, 1).reverse()]), [1, 0.7955], [1, WALL_TOP], [0, WALL_TOP]], out: 0.18 },
      'tongue 1': tongue(0.041, false, true, 0), 'tongue 2': tongue(piers[0], true, true, 0), 'tongue 3': tongue(piers[1], true, true, 0), 'tongue 4': tongue(piers[2], true, true, 0), 'tongue 5': tongue(0.959, true, false, 1),
      'cornice wall': block(0, WALL_TOP, 1, 0.9225, 0.18), 'cornice bed': along('impost', 0.881, 0.897, 0.26, [0.041, ...piers, 0.959].map((c) => [Math.max(0, c - 0.042), Math.min(1, c + 0.042), 0.08] as const), undefined, { on: 0.18, back: 0.18 }),
      cornice: along('crown', 0.894, 0.9145, 0.6, undefined, [0, 1], { on: 0.18, back: 0.18, shadow: true }),
      // Parapet of touching rings between pedestals, under a coping.
      'parapet foot': { is: 'block', box: [0.0005, 0.9145, 0.9995, 0.9445], out: 0.06, back: 0.3 }, ...many('parapet post', posts, ([a, b]) => ({ is: 'block', box: [a, 0.944, b, 1.003], out: 0.12, back: 0.22 })), ...many('parapet post foot', posts, ([a, b]) => ({ is: 'block', box: [a - 0.006, 0.9145, b + 0.006, 0.945], out: 0.17, back: 0.24 })),
      ...Object.assign({}, ...rings.map(([a, b], i): Parts => ({
        // Four to a bay, half of the first and the last behind the pedestals.
        ...many(`rings ${i + 1}`, [0, 1, 2, 3, 4], (k) => ornament('ring', wide(a + (k * (b - a)) / 4, (b - a) / 4, 0.9465, 0.9895), 0.15, -0.14)),
        [`parapet rail ${i + 1}`]: { is: 'block', box: [a, 0.9865, b, 1.008], out: 0.03, back: 0.2 }, [`parapet coping ${i + 1}`]: moulding('cap', [a, 1.003, b, 1.0185], 0.12, { on: 0.03, back: 0.2, turned: undefined }),
      }))),
      ...many('parapet post cap', posts, ([a, b]) => moulding('cap', [a, 1.0025, b, 1.0235], 0.26, { on: 0.12, back: 0.22 })),
    },
  };
})();
