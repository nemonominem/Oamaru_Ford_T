// Harbour Board Office, 2 Harbour Street (C-211).
import { block, letters, opening, openings, type Box, type FrontPart, type MeasuredFront, type StonePart } from './kit';

/** The Harbour Board Office, measured close up on six pictures (tools/measure/harbour-board.json). Its three bays are alike. */
export const HARBOUR_BOARD: MeasuredFront = (() => {
  const bays = [0.2225, 0.5, 0.7775];
  const per = (parts: (c: number, i: number) => Record<string, FrontPart>): Record<string, FrontPart> => Object.assign({}, ...bays.map((c, i) => parts(c, i + 1)));
  const round = (c: number, half: number, v0: number, v1: number): Box => [c - half, v0, c + half, v1];
  const worm = (box: Box): StonePart => ({ is: 'stone', box, out: 0.16, face: 'worm', margin: 0.0055 });
  /** Seven courses of stones in each pier, a moulded block over them. */
  const pier = (n: number, u0: number, u1: number): Record<string, FrontPart> => ({
    ...Object.fromEntries(Array.from({ length: 7 }, (_, k) => [`pier ${n} stone ${k + 1}`, worm([u0, 0.044 + k * 0.048, u1, 0.088 + k * 0.048])])),
    [`pier ${n} foot`]: { is: 'moulding', profile: 'plinth', box: [u0, 0, u1, 0.042], out: 0.21, on: 0.16, turned: true },
    [`pier ${n} core`]: block(u0 + 0.002, 0.04, u1 - 0.002, 0.434, 0.12),
    [`pier ${n} neck`]: { is: 'moulding', profile: 'neck', box: [u0, 0.379, u1, 0.39], out: 0.19, on: 0.155, turned: true },
    [`pier ${n} head`]: block(u0, 0.39, u1, 0.434, 0.16),
  });
  const upperPier = (n: number, u0: number, u1: number, wide: number): Record<string, FrontPart> => ({
    [`upper pier ${n}`]: { is: 'stone', box: [u0, 0.752, u1, 1.0995], out: 0.11, face: 'plain', margin: 0 },
    [`upper pier ${n} foot`]: { is: 'moulding', profile: 'base', box: [u0, 0.715, u1, 0.767], out: 0.18, on: 0.11, turned: true },
    [`upper pier ${n} neck`]: { is: 'moulding', profile: 'neck', box: [u0, 1.087, u1, 1.094], out: 0.145, on: 0.11, turned: true },
    [`capital ${n}`]: { is: 'ornament', shape: 'capital', box: [(u0 + u1) / 2 - wide / 2, 1.0965, (u0 + u1) / 2 + wide / 2, 1.158], deep: 0.32 },
  });
  const [mid1, mid2] = [0.36125, 0.63875];
  const over: readonly (readonly [number, number, number])[] = [[0, 0.093, 0.1], [mid1 - 0.034, mid1 + 0.034, 0.1], [mid2 - 0.034, mid2 + 0.034, 0.1], [0.907, 1, 0.1]];
  const wider = (by: number) => over.map(([a, b, more]) => [Math.max(0, a - by), Math.min(1, b + by), more] as const);
  const bracket = (n: string, c: number, from: number): Record<string, FrontPart> => ({ [`bracket ${n}`]: { is: 'ornament', shape: 'console', box: [c - 0.0145, 1.18, c + 0.0145, 1.238], from, deep: 0.3 } });
  return {
    record: 'harbour-board', read: true, levels: [0, 0.715, 1.221], reveal: 0.033,
    assumed: 'the painted name on the panel, which is bare today; no year on the right-hand pedestal, which today bears that of the repair; the lantern (one hung in the same street about 1882)',
    voids: {
      ...Object.fromEntries(bays.map((c, i) => [`doorway ${i + 1}`, { box: [c - 0.1165, 0, c + 0.1165, 0.434] as Box, arch: [c - 0.0805, c + 0.0805, 0.539] as const }])),
      ...Object.fromEntries(bays.map((c, i) => [`upper recess ${i + 1}`, { box: [c - 0.079, 0.722, c + 0.079, 1.0215] as Box, arch: [c - 0.079, c + 0.079, 1.1005] as const }])),
    },
    parts: {
      'door 1': opening('arched doorway', 0, bays[0] - 0.0675, 0, bays[0] + 0.0675, 0.531, 0.0675), 'window 1': opening('plate sash', 0, 0.4325, 0.17, 0.5675, 0.531, 0.0675), 'door 2': opening('arched doorway', 0, bays[2] - 0.0675, 0, bays[2] + 0.0675, 0.531, 0.0675),
      ...openings('upper window', 'plate sash', 1, bays, 0.138, 0.727, 1.09, true),
      ...pier(1, 0.004, 0.104), ...pier(2, mid1 - 0.0235, mid1 + 0.0235), ...pier(3, mid2 - 0.0235, mid2 + 0.0235), ...pier(4, 0.896, 0.996),
      ...per((c, i) => Object.fromEntries([-1, 1].flatMap((s) => {
        const [u, n] = [c + s * 0.0935, i * 2 - (s < 0 ? 1 : 0)];
        return [
          [`column ${n}`, { is: 'ornament', shape: 'column', box: [u - 0.0185, 0.136, u + 0.0185, 0.379], from: -0.16, deep: 0.26 }],
          [`column ${n} block`, block(u - 0.0245, 0, u + 0.0205, 0.136, 0.1)],
          [`column ${n} beam`, block(u - 0.021, 0.379, u + 0.021, 0.434, 0.07)],
        ] as [string, FrontPart][];
      }))),
      'window breast': block(0.4195, 0, 0.5805, 0.165, -0.06),
      ...Object.fromEntries(([[0, 0.142, 0, 0.108], [0.303, 0.4195, 0.333, 0.3895], [0.5805, 0.697, 0.6105, 0.667], [0.858, 1, 0.892, 1]] as const).map(([a, b, c, d], k): [string, FrontPart] => [`impost ${k + 1}`, { is: 'moulding', profile: 'impost', box: [a, 0.433, b, 0.4545], out: 0.17, on: 0.07, breaks: [[c, d, 0.1]], turned: true, shadow: true }])),
      ...per((c, i) => ({ [`transom ${i}`]: block(c - 0.0805, 0.444, c + 0.0805, 0.453, -0.16) })),
      ...Object.assign({}, ...[bays[0], bays[2]].map((c, k) => ({ [`door ${k + 1} panel`]: block(c - 0.0675, 0.381, c + 0.0675, 0.444, -0.2) }))),
      'forward wall': { is: 'forward wall', box: [0.004, 0.4545, 0.996, 0.628], out: 0.13, arches: bays.map((c) => [c, 0.4545, 0.1225] as const) },
      ...per((c, i) => ({
        [`arch stones ${i}`]: { is: 'wedges', box: round(c, 0.15, 0.4545, 0.628), joints: [[20, 0.123, 0.149], [36, 0.123, 0.1505], [53, 0.123, 0.1555], [70, 0.123, 0.162], [87, 0.123, 0.172]], out: 0.16, face: 'worm', margin: 0.005 },
        [`key ${i}`]: { is: 'key', box: round(c, 0.0235, 0.566, 0.628), foot: 0.7, out: 0.24, face: 'worm', margin: 0.005 },
        [`crest ${i}`]: { is: 'ornament', shape: 'crest', box: round(c, 0.0185, 0.6445, 0.667), from: 0.13, deep: 0.1 },
        [`upper arch ${i}`]: { is: 'arch moulding', profile: 'archivolt', box: round(c, 0.111, 1.0215, 1.1325), ring: 0.032, out: 0.13 },
        [`upper key ${i}`]: { is: 'key', box: round(c, 0.0245, 1.0925, 1.148), foot: 0.6, out: 0.2, face: 'plain' },
        [`upper key ${i} cap`]: { is: 'moulding', profile: 'cap', box: round(c, 0.0245, 1.146, 1.156), out: 0.26, on: 0.2, turned: true },
        ...Object.fromEntries([-1, 1].flatMap((s) => {
          const [a, b] = s < 0 ? [c - 0.111, c - 0.079] : [c + 0.079, c + 0.111];
          return [[`strip ${i}${s < 0 ? 'a' : 'b'}`, block(a, 0.715, b, 1.0, 0.05)], [`strip ${i}${s < 0 ? 'a' : 'b'} cap`, { is: 'moulding', profile: 'cap', box: [a, 0.9985, b, 1.0215], out: 0.12, on: 0.05, turned: true }]] as [string, FrontPart][];
        })),
      })),
      ...Object.fromEntries([0.4585, 0.5005, 0.543, 0.5855].flatMap((v, k) => [[`end blocks 1 stone ${k + 1}`, worm([0.004, v, k ? 0.0795 : 0.1, v + 0.037])], [`end blocks 2 stone ${k + 1}`, worm([k ? 0.9205 : 0.9, v, 0.996, v + 0.037])]])),
      'springer 1': worm([mid1 - 0.0225, 0.4585, mid1 + 0.0225, 0.4945]), 'springer 2': worm([mid2 - 0.0225, 0.4585, mid2 + 0.0225, 0.4945]),
      architrave: { is: 'moulding', profile: 'architrave', box: [0, 0.6265, 1, 0.6435], out: 0.2, breaks: bays.map((c) => [c - 0.0235, c + 0.0235, 0.07] as const), turned: true },
      frieze: block(0.002, 0.6435, 0.998, 0.67, 0.12),
      'string course': { is: 'moulding', profile: 'cornice', box: [0, 0.669, 1, 0.713], out: 0.4, turned: true, shadow: true },
      ...upperPier(1, 0, 0.0825, 0.103), ...upperPier(2, mid1 - 0.023, mid1 + 0.023, 0.072), ...upperPier(3, mid2 - 0.023, mid2 + 0.023, 0.072), ...upperPier(4, 0.9175, 1, 0.103),
      'pier panel 1': { is: 'frame', box: [0.021, 0.784, 0.0615, 1.074], rim: 0.006, from: 0.11, out: 0.03 }, 'pier panel 2': { is: 'frame', box: [0.9385, 0.784, 0.979, 1.074], rim: 0.006, from: 0.11, out: 0.03 },
      'upper architrave': { is: 'moulding', profile: 'architrave', box: [0, 1.156, 1, 1.18], out: 0.1, breaks: over, turned: true },
      'upper frieze': { is: 'moulding', profile: 'plain', box: [0, 1.18, 1, 1.24], out: 0.03, breaks: over, turned: true },
      ...bracket('1', 0.0185, 0.13), ...bracket('2', 0.0745, 0.13), ...per((c, i) => Object.assign({}, ...[-0.0705, 0, 0.0705].map((off, k) => bracket(`${i}${'abc'[k]}`, c + off, 0.03)))),
      ...bracket('3', mid1, 0.13), ...bracket('4', mid2, 0.13), ...bracket('5', 0.9255, 0.13), ...bracket('6', 0.9815, 0.13),
      cornice: { is: 'moulding', profile: 'crown', box: [0, 1.232, 1, 1.276], out: 0.42, breaks: wider(0.012), turned: true, shadow: true },
      'balustrade foot 1': block(0.09, 1.276, 0.325, 1.32, 0.02), 'balustrade foot 2': block(0.675, 1.276, 0.91, 1.32, 0.02),
      ...Object.fromEntries([0.105, 0.69].flatMap((from, k) => Array.from({ length: 6 }, (_, i): [string, FrontPart] => { const u = from + (i + 0.5) * 0.0342; return [`baluster ${k + 1}.${i + 1}`, { is: 'ornament', shape: 'baluster', box: [u - 0.0135, 1.32, u + 0.0135, 1.4], from: -0.2, deep: 0.194 }]; }))),
      'balustrade 1': { is: 'moulding', profile: 'cap', box: [0.09, 1.4, 0.325, 1.425], out: 0.07 }, 'balustrade 2': { is: 'moulding', profile: 'cap', box: [0.675, 1.4, 0.91, 1.425], out: 0.07 },
      ...Object.assign({}, ...[0, 0.91].map((u, k) => ({
        [`end pedestal ${k + 1}`]: block(u, 1.276, u + 0.09, 1.44, 0.08), [`pedestal foot ${k + 1}`]: { is: 'moulding', profile: 'plinth', box: [u, 1.276, u + 0.09, 1.345], out: 0.13 },
        [`pedestal panel ${k + 1}`]: { is: 'frame', box: [u + 0.0175, 1.357, u + 0.0725, 1.408], rim: 0.004, from: 0.08, out: 0.02 },
        [`pedestal cap ${k + 1}`]: { is: 'moulding', profile: 'cap', box: [u, 1.425, u + 0.09, 1.442], out: 0.14, on: 0.08, turned: true },
        [`pedestal head ${k + 1}`]: { is: 'round', box: [u - 0.005, 1.44, u + 0.095, 1.494], spring: 1.445, rim: 0.012, out: 0.1 },
        [`pedestal rim ${k + 1}`]: { is: 'arch moulding', profile: 'rim', box: [u - 0.005, 1.445, u + 0.095, 1.494], ring: 0.016, out: 0.06, base: 0.1 },
        [`leaf ${k + 1}`]: { is: 'ornament', shape: 'finial', box: [u + 0.0125, 1.488, u + 0.0775, 1.553], from: 0, deep: 0.14 },
      }))),
      year: letters('raised', '18', [0.028, 1.383, 0.062, 1.405], { out: 0.095 }), 'year 2': letters('raised', '76', [0.028, 1.359, 0.062, 1.381], { out: 0.095 }),
      attic: block(0.33, 1.276, 0.67, 1.45, 0), 'attic foot': { is: 'moulding', profile: 'plinth', box: [0.325, 1.276, 0.675, 1.33], out: 0.1 },
      'attic pier 1': block(0.325, 1.33, 0.387, 1.424, 0.07), 'attic pier 2': block(0.613, 1.33, 0.675, 1.424, 0.07),
      'attic panel': { is: 'frame', box: [0.394, 1.327, 0.606, 1.412], rim: 0.006, from: 0, out: 0.05 },
      'attic cap': { is: 'moulding', profile: 'cap', box: [0.32, 1.416, 0.68, 1.434], out: 0.08, breaks: [[0.32, 0.392, 0.08], [0.608, 0.68, 0.08]], turned: true },
      pediment: { is: 'round', box: [0.325, 1.434, 0.675, 1.57], spring: 1.436, rim: 0.012, out: 0.04 },
      'pediment rim': { is: 'arch moulding', profile: 'rim', box: [0.325, 1.436, 0.675, 1.57], ring: 0.032, out: 0.2 },
      finial: { is: 'ornament', shape: 'finial', box: [0.46, 1.565, 0.54, 1.66], from: 0.02, deep: 0.18 },
      'crocket 1': { is: 'ornament', shape: 'crocket', box: [0.408, 1.543, 0.458, 1.573], from: 0.02, deep: 0.12, turn: 24 }, 'crocket 2': { is: 'ornament', shape: 'crocket', box: [0.542, 1.543, 0.592, 1.573], from: 0.02, deep: 0.12, turn: 156 },
      cartouche: { is: 'ornament', shape: 'cartouche', box: [0.375, 1.433, 0.625, 1.53], deep: 0.16 },
      lantern: { is: 'lantern', box: [0.8645, 0.617, 0.9535, 0.735], from: 0.13 },
      letters: letters('painted', 'HARBOUR BOARD', [0.41, 1.345, 0.59, 1.392], { out: 0.02 }),
    },
  };
})();
