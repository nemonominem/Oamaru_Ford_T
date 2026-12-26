// The Triumph 3½ h.p. motor cycle of about 1909 to 1914, as it stands beside Searle's bus in the photograph (H-123).
//
// Everything is one table, TRIUMPH: metres, +z ahead, +x its left, the road at 0, z from the rear hub. The places are read off the side view in
// Triumph's catalogue pictures of 1911 and 1912, scaled by the tyres (26 in across); what the photograph shows and what is a guess is said at
// each part. Everything is coloured corners on one material: one mesh for the machine, one for each wheel, which turns. It stands on its rear
// stand with the rear wheel just off the road (`onStand`), or runs with the stand folded up. `createTriumphModel()` makes the lighter shapes
// for the distances of DRAW_RULES.tiers from the same parts.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RiderControls } from '../people/riding';
import { DRAW_RULES, setFarShapes } from '../render/drawBudget';
import { simplifyMesh } from '../render/meshSimplify';
import { simplifyShadows, throwSimpleShadow } from '../render/shadowShape';
import { box, rounded, tube, V } from './skins';

/** Colours. The photograph is black and white: it gives pale and dark only. */
const PAINT = {
  frame: 0x141515,
  /** Tank: pale, with a dark panel on each side. Grey with green panels was the maker's finish; the exact shades are guesses. */
  tank: 0x858b85,
  panel: 0x33463a,
  nickel: 0x77746c,
  alloy: 0x6f6f6a,
  iron: 0x3a3936,
  leather: 0x4a2f1d,
  bag: 0x3b2a1c,
  belt: 0x5b4632,
  cloth: 0x37342f,
  rim: 0x5f6561,
  /** Pale rubber, as in the photograph: tyres were grey, not black. */
  tyre: 0x69655c,
  brass: 0x86703c,
} as const;
type Paint = keyof typeof PAINT;

export const TRIUMPH = {
  /** 26 in tyres; the hubs' distance measured at 1.32 m. */
  wheel: { radius: 0.33, tyre: 0.029, rim: 0.288, spokes: 18 },
  wheelbase: 1.32,
  /** The rear wheel is off the road by this much on its stand. */
  raised: 0.03,
  seat: { y: 0.8, z: 0.24 },
  /** Height measured on the catalogue's side view. */
  grip: { x: 0.31, y: 0.937, z: 0.6 },
  tank: { from: 0.375, to: 1.0, top: 0.705, low: 0.6, taper: 0.03, half: 0.062 },
  /** Machine and rider, kg: the maker's figure for the machine was about 85 with its fittings (a guess to 10), the man 75. */
  massKg: 165,
} as const;

type P = readonly [y: number, z: number];
const at = (x: number, [y, z]: P) => V(x, y, z);
/** Frame joints. */
const HUB: P = [0.33, 0];
const SEAT_LUG: P = [0.715, 0.345];
const HEAD_TOP: P = [0.82, 0.985];
const HEAD_LOW: P = [0.64, 1.05];
const BRACKET: P = [0.24, 0.51];
const CRANK = { at: [0.285, 0.44] as P, long: 0.14 };
const FRONT: P = [0.33, TRIUMPH.wheelbase];
/** Crankcase and cylinder. */
const CASE: P = [0.22, 0.625];
const MAGNETO: P = [0.235, 0.85];

const _c = new THREE.Color();
function painted(g: THREE.BufferGeometry, paint: Paint, shade = 1): THREE.BufferGeometry {
  const out = g.index ? g : g.clone();
  if (!out.index) out.setIndex(Array.from({ length: out.attributes.position.count }, (_, i) => i));
  out.deleteAttribute('uv');
  _c.setHex(PAINT[paint]).multiplyScalar(shade);
  const n = out.attributes.position.count;
  out.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => _c.toArray()[i % 3]), 3));
  return out;
}

/** An arc of a wheel's circle, degrees from straight ahead over the top to behind. */
const arc = (hub: P, radius: number, fromDeg: number, toDeg: number, steps: number, x = 0) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = THREE.MathUtils.degToRad(fromDeg + ((toDeg - fromDeg) * i) / steps);
    return V(x, hub[0] + radius * Math.sin(a), hub[1] + radius * Math.cos(a));
  });

/** Its hub at `hub`; `spokesToo` false for shapes seen from so far off that a spoke is a tenth of a pixel. */
function wheel(hub: P, spokesToo = true): THREE.BufferGeometry[] {
  const { radius, tyre, rim, spokes } = TRIUMPH.wheel;
  const parts = [
    painted(tube(arc(hub, radius - tyre, 0, 360 - 360 / 32, 31), tyre, 7, true), 'tyre'),
    painted(tube(arc(hub, rim - 0.008, 0, 360 - 360 / 32, 31), 0.013, 4, true), 'rim'),
    painted(tube([at(-0.05, hub), at(0.05, hub)], 0.024, 8), 'nickel'),
  ];
  for (let i = 0; spokesToo && i < spokes * 2; i++) {
    // Laced: each spoke leaves its side of the hub at a slant, the next one leans the other way.
    const a = (i / (spokes * 2)) * Math.PI * 2;
    const b = a + (i % 4 < 2 ? 0.5 : -0.5);
    const side = i % 2 ? 0.042 : -0.042;
    parts.push(painted(tube([V(side, hub[0] + 0.022 * Math.sin(b), hub[1] + 0.022 * Math.cos(b)), V(0, hub[0] + rim * Math.sin(a), hub[1] + rim * Math.cos(a))], 0.0016, 3), 'nickel'));
  }
  return parts;
}

/** A strip bent round the wheel, arched across, seen from both sides. */
function guard(hub: P, fromDeg: number, toDeg: number, half: number): THREE.BufferGeometry {
  return painted(tube(arc(hub, 0.352, fromDeg, toDeg, 12), (_t, angle) => 0.008 + (half - 0.008) * Math.abs(Math.sin(angle)), 8), 'frame');
}

/** The tank between the two top rails: flat sides, round edges, its lower edge rising to the front. */
function tank(): THREE.BufferGeometry[] {
  const { from, to, top, low, taper, half } = TRIUMPH.tank;
  const shell = new THREE.Shape();
  const lowAt = (z: number) => low + 0.012 * ((z - from) / (to - from));
  shell.moveTo(from, top - 0.004).lineTo(to - 0.02, top + 0.035).lineTo(to, top + 0.02).lineTo(to - taper, lowAt(to)).lineTo(from + 0.045, lowAt(from)).closePath();
  const bevel = 0.014;
  const body = new THREE.ExtrudeGeometry(shell, { depth: 2 * (half - bevel), bevelEnabled: true, bevelThickness: bevel, bevelSize: 0.006, bevelSegments: 2 });
  body.translate(0, 0, -(half - bevel)).rotateY(-Math.PI / 2); // shape x becomes z, depth becomes x
  const parts = [painted(body, 'tank')];
  // A dark panel before and behind the badge, a little proud of the side.
  for (const s of [-1, 1]) {
    for (const [a, b] of [[0.45, 0.635], [0.715, 0.925]] as const) {
      const [y0, y1] = [0.638, 0.678 + (b - 0.45) * 0.03];
      const p = box(0, 0.0025, y0, y1, a, b);
      p.translate(s > 0 ? half - 0.0005 : -half - 0.002, 0, 0);
      parts.push(painted(p, 'panel'));
    }
    const badge = new THREE.CylinderGeometry(0.026, 0.026, 0.004, 14).rotateZ(Math.PI / 2).translate(s * (half + 0.001), 0.66, 0.675);
    parts.push(painted(badge, 'brass'));
  }
  for (const [z, r] of [[0.52, 0.018], [0.86, 0.018]] as const) parts.push(painted(new THREE.CylinderGeometry(r, r, 0.02, 10).translate(0.03, z * 0.07 + 0.685, z), 'brass'));
  return parts;
}

/** A pannier bag on the side of the carrier: soft edges, wider below, the flap over its front with two straps. */
function bag(s: number): THREE.BufferGeometry[] {
  const outline = (y0: number, y1: number, z0: number, z1: number, flare: number, r: number): THREE.Shape =>
    new THREE.Shape()
      .moveTo(z0 - flare + r, y0).lineTo(z1 + flare - r, y0).quadraticCurveTo(z1 + flare, y0, z1 + flare, y0 + r).lineTo(z1, y1 - r * 0.5)
      .quadraticCurveTo(z1, y1, z1 - r * 0.5, y1).lineTo(z0 + r * 0.5, y1).quadraticCurveTo(z0, y1, z0, y1 - r * 0.5).lineTo(z0 - flare, y0 + r).quadraticCurveTo(z0 - flare, y0, z0 - flare + r, y0);
  const slab = (shape: THREE.Shape, from: number, to: number, bevel: number): THREE.BufferGeometry =>
    new THREE.ExtrudeGeometry(shape, { depth: to - from - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 3 })
      .rotateY(-Math.PI / 2).translate(s > 0 ? to - bevel : -from - bevel, 0, 0);
  const parts = [
    painted(slab(outline(0.55, 0.69, -0.215, -0.02, 0.008, 0.035), 0.08, 0.158, 0.014), 'bag'),
    painted(slab(outline(0.628, 0.698, -0.22, -0.015, 0.003, 0.03), 0.082, 0.168, 0.008), 'bag', 1.3),
  ];
  for (const z of [-0.17, -0.065]) {
    const strap = box(0, 0.004, 0.6, 0.69, z - 0.009, z + 0.009);
    parts.push(painted(strap.translate(s > 0 ? 0.166 : -0.17, 0, 0), 'leather', 0.75));
    parts.push(painted(box(0, 0.005, 0.612, 0.632, z - 0.012, z + 0.012).translate(s > 0 ? 0.166 : -0.171, 0, 0), 'nickel'));
  }
  return parts;
}

function engine(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, paint: Paint, shade = 1) => parts.push(painted(g, paint, shade));
  const lying = (r: number, x0: number, x1: number, [y, z]: P, around: number) => new THREE.CylinderGeometry(r, r, x1 - x0, around).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, y, z);
  add(lying(0.088, -0.045, 0.045, CASE, 20), 'alloy');
  add(lying(0.05, -0.075, -0.045, CASE, 14), 'alloy');
  // Cylinder with its fins, a head with the two valve caps, and the two valve springs side by side on the right.
  const [cy, cz] = [CASE[0] + 0.08, CASE[1] + 0.005];
  add(new THREE.CylinderGeometry(0.045, 0.048, 0.24, 12).translate(0, cy + 0.12, cz), 'iron');
  for (let i = 0; i < 8; i++) add(new THREE.CylinderGeometry(0.067, 0.067, 0.0045, 14).scale(1, 1, 1.08).translate(-0.004, cy + 0.115 + i * 0.0165, cz), 'iron', i % 2 ? 1.15 : 0.9);
  for (const dz of [-0.03, 0.032]) {
    add(new THREE.CylinderGeometry(0.019, 0.021, 0.12, 8).translate(-0.062, cy + 0.175, cz + dz), 'iron');
    add(new THREE.CylinderGeometry(0.016, 0.016, 0.022, 6).translate(-0.062, cy + 0.245, cz + dz), 'brass');
    add(new THREE.CylinderGeometry(0.011, 0.011, 0.095, 7).translate(-0.066, cy + 0.063, cz + dz), 'nickel');
  }
  // Exhaust: forward from the front valve, round and down to the silencer under the magneto.
  const pipe = rounded([V(-0.066, cy + 0.165, cz + 0.045), V(-0.07, cy + 0.15, cz + 0.125), V(-0.05, cy - 0.06, cz + 0.17), V(-0.02, 0.15, cz + 0.16)], 0.07, 3);
  add(tube(pipe, 0.0155, 8), 'iron', 1.3);
  add(new THREE.CylinderGeometry(0.042, 0.042, 0.15, 14).rotateZ(Math.PI / 2).translate(0, 0.128, cz + 0.13), 'iron', 0.7);
  // Carburettor behind, with its pipe to the head.
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.085, 9).translate(-0.045, cy + 0.17, cz - 0.13), 'brass');
  add(new THREE.CylinderGeometry(0.017, 0.017, 0.05, 9).translate(-0.045, cy + 0.15, cz - 0.17), 'brass');
  add(tube([V(-0.045, cy + 0.185, cz - 0.12), V(-0.06, cy + 0.185, cz - 0.03)], 0.012, 7), 'nickel');
  // Magneto ahead of the crankcase and the bright case of its chain, long with round ends, on the right.
  add(box(-0.045, 0.045, MAGNETO[0] - 0.01, MAGNETO[0] + 0.085, MAGNETO[1] - 0.045, MAGNETO[1] + 0.045), 'iron');
  const oval = new THREE.Shape();
  oval.absarc(CASE[1] + 0.02, CASE[0], 0.043, Math.PI / 2, (3 * Math.PI) / 2).absarc(MAGNETO[1] + 0.01, MAGNETO[0], 0.036, -Math.PI / 2, Math.PI / 2).closePath();
  add(new THREE.ExtrudeGeometry(oval, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 1, curveSegments: 6 }).rotateY(-Math.PI / 2).translate(-0.075, 0, 0), 'nickel');
  add(box(-0.1055, -0.1035, 0.217, 0.24, 0.7, 0.79), 'brass');
  // Pulley and belt on the left, to the big rim inside the rear wheel's spokes.
  const [rimR, pulleyR, x] = [0.215, 0.055, 0.075];
  add(lying(pulleyR, x - 0.014, x + 0.014, CASE, 14), 'iron');
  add(tube(arc(HUB, rimR, 0, 345, 23, x), 0.011, 4, true), 'rim');
  const run = Math.hypot(CASE[0] - HUB[0], CASE[1]);
  const tilt = Math.atan2(CASE[0] - HUB[0], CASE[1]);
  for (const s of [-1, 1]) {
    const a = s * Math.acos((rimR - pulleyR) / run) + tilt;
    const [dy, dz] = [Math.sin(a), Math.cos(a)];
    add(tube([V(x, HUB[0] + rimR * dy, HUB[1] + rimR * dz), V(x, CASE[0] + pulleyR * dy, CASE[1] + pulleyR * dz)], 0.009, 4), 'belt');
  }
  return parts;
}

function frame(onStand: boolean): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, paint: Paint = 'frame', shade = 1) => parts.push(painted(g, paint, shade));
  // The stand turns about the rear hub: down on the road, or folded up behind and clipped under the carrier (catalogue).
  const foot: P = onStand ? [-TRIUMPH.raised + 0.008, -0.05] : [HUB[0] + 0.13, -0.34];
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, paint: Paint = 'frame', sides = 6) => add(tube([a, b], r, sides), paint);
  rod(at(0, SEAT_LUG), at(0, [0.76, 1.005]), 0.014); // top rail
  rod(at(0, [0.587, 0.4]), at(0, [0.6, 1.06]), 0.013); // rail under the tank
  rod(at(0, HEAD_TOP), at(0, HEAD_LOW), 0.021, 'frame', 8);
  rod(at(0, SEAT_LUG), at(0, BRACKET), 0.015);
  rod(at(0, HEAD_LOW), at(0, [0.29, 0.79]), 0.0155); // down to the crankcase
  for (const s of [-1, 1]) {
    rod(at(s * 0.03, SEAT_LUG), at(s * 0.062, HUB), 0.0095);
    rod(at(s * 0.03, BRACKET), at(s * 0.062, HUB), 0.0105);
    // Fork blades, straight from the crown and bent forward at the hub, with the thin stays behind them.
    add(tube(rounded([at(s * 0.035, [0.74, 1.045]), at(s * 0.05, [0.45, 1.19]), at(s * 0.055, FRONT)], 0.12, 3), 0.0115, 6));
    rod(at(s * 0.04, HEAD_LOW), at(s * 0.052, [0.5, 1.155]), 0.007);
    rod(at(s * 0.058, FRONT), at(s * 0.045, [0.235, 1.02]), 0.0045); // stay of the front guard
    // Carrier and its stays, a bag on each side (photograph).
    rod(at(s * 0.075, [0.715, -0.28]), at(s * 0.06, [0.72, 0.06]), 0.006);
    rod(at(s * 0.075, [0.715, -0.26]), at(s * 0.066, HUB), 0.006);
    rod(at(s * 0.07, [0.715, -0.02]), at(s * 0.066, HUB), 0.006);
    for (const part of bag(s)) parts.push(part);
    rod(at(s * 0.075, [HUB[0] - 0.02, 0]), at(s * 0.12, foot), 0.009);
    // Bars: up from the stem, out, and back to the grips; the levers under them.
    const { grip } = TRIUMPH;
    add(tube(rounded([V(0, 0.885, 0.965), V(s * 0.09, 0.955, 0.95), V(s * 0.25, 0.985, 0.83), V(s * (grip.x - 0.005), grip.y + 0.012, grip.z + 0.05)], 0.07, 3), 0.011, 6), 'nickel');
    add(tube([V(s * (grip.x - 0.007), grip.y + 0.014, grip.z + 0.06), V(s * (grip.x + 0.004), grip.y - 0.008, grip.z - 0.055)], 0.0165, 7), 'frame', 1.4);
    add(tube([V(s * 0.285, grip.y + 0.03, 0.72), V(s * (grip.x + 0.005), grip.y - 0.045, grip.z + 0.02)], 0.005, 4), 'nickel');
    // Pedals: on a free-engine model they start it and carry his feet. Level, the right one ahead.
    rod(at(s * 0.045, CRANK.at), at(s * 0.085, [CRANK.at[0], CRANK.at[1] - s * CRANK.long]), 0.008, 'nickel');
    add(box(s * 0.09, s * 0.18, CRANK.at[0] - 0.01, CRANK.at[0] + 0.01, CRANK.at[1] - s * CRANK.long - 0.04, CRANK.at[1] - s * CRANK.long + 0.04), 'frame', 1.5);
    // Saddle spring, a coil from the back of the seat down to an arm that comes from the seat lug.
    const coil = Array.from({ length: 21 }, (_, i) => V(s * 0.065 + 0.016 * Math.cos((i * Math.PI) / 3), 0.7 + (i / 20) * 0.078, 0.12 + 0.016 * Math.sin((i * Math.PI) / 3)));
    add(tube(coil, 0.0038, 4), 'nickel');
    add(tube([at(s * 0.012, [0.722, 0.33]), at(s * 0.065, [0.697, 0.2]), at(s * 0.065, [0.695, 0.105])], 0.0075, 5));
  }
  rod(at(-0.12, foot), at(0.12, foot), 0.009);
  rod(at(-0.06, CRANK.at), at(0.06, CRANK.at), 0.013, 'nickel');
  add(tube(arc(CRANK.at, 0.055, 0, 330, 11, -0.05), 0.006, 4, true), 'nickel');
  for (let i = 0; i < 4; i++) rod(V(-0.075, 0.719, -0.27 + i * 0.09), V(0.075, 0.719, -0.27 + i * 0.09), 0.005);
  rod(V(0, 0.82, 0.985), V(0, 0.89, 0.963), 0.013, 'nickel');
  // Triumph's own: the fork rocks on the head, held by one spring lying level in front of it.
  rod(V(0, 0.8, 0.99), V(0, 0.8, 1.13), 0.007, 'nickel');
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 9).rotateX(Math.PI / 2).translate(0, 0.8, 1.075), 'nickel', 0.8);
  add(tube([V(0, 0.8, 1.13), V(0, 0.735, 1.05)], 0.014, 6));
  add(box(-0.045, 0.045, 0.725, 0.75, 1.02, 1.07));
  // The big soft roll strapped on the carrier behind him (photograph): a coat or a sack, its folds a guess.
  const roll = new THREE.SphereGeometry(1, 16, 10);
  const r = roll.attributes.position;
  for (let i = 0; i < r.count; i++) {
    const [x, h, d] = [r.getX(i), r.getY(i), r.getZ(i)];
    const fold = 1 + 0.05 * Math.sin(x * 9 + h * 4) + 0.04 * Math.sin(d * 7 - x * 5);
    const square = (v: number) => Math.sign(v) * Math.abs(v) ** 0.7;
    r.setXYZ(i, square(x) * 0.215 * fold, 0.835 + square(h) * 0.115 * fold - 0.05 * x * x * (h < 0 ? 1.6 : 0.6), -0.185 + square(d) * 0.115 * fold);
  }
  roll.computeVertexNormals();
  add(roll, 'cloth');
  for (const s of [-1, 1]) add(tube(Array.from({ length: 12 }, (_, i) => V(s * 0.085, 0.832 + 0.129 * Math.sin((i * Math.PI) / 6), -0.185 + 0.131 * Math.cos((i * Math.PI) / 6))), 0.007, 4, true), 'leather', 0.8);
  // Pump along the top rail (catalogue; the photograph has a rod there).
  rod(V(0, 0.752, 0.5), V(0, 0.783, 0.88), 0.011, 'frame', 7);
  // Saddle: a broad seat and a narrow nose.
  const { y, z } = TRIUMPH.seat;
  const seat = new THREE.SphereGeometry(1, 14, 8);
  const p = seat.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getZ(i) + 1) / 2; // 0 behind, 1 at the nose
    const wide = THREE.MathUtils.lerp(0.128, 0.03, THREE.MathUtils.smoothstep(t, 0.3, 0.85));
    p.setXYZ(i, p.getX(i) * wide, y - 0.02 + p.getY(i) * (p.getY(i) < 0 ? 0.038 : 0.02) + 0.022 * (1 - t) ** 2, z - 0.155 + 0.33 * t);
  }
  seat.computeVertexNormals();
  add(seat, 'leather');
  add(box(-0.03, 0.03, 0.725, 0.765, 0.27, 0.35));
  return parts;
}

type Track = <T extends { dispose: () => void }>(item: T) => T;

/** The machine without its wheels, z from the rear hub. */
const bodyParts = (onStand: boolean): THREE.BufferGeometry[] => [guard(FRONT, 48, 172, 0.036), guard(HUB, 38, 190, 0.04), ...frame(onStand), ...tank(), ...engine()];

/** The whole machine on its stand in one mesh, the middle between the hubs at the origin, `raised` already in it. */
export function triumphGeometry(): THREE.BufferGeometry {
  const parts = [...wheel(FRONT), ...wheel(HUB), ...bodyParts(true)];
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  // Up at the rear: turned about the front wheel's foot.
  const slope = Math.asin(TRIUMPH.raised / TRIUMPH.wheelbase);
  return merged.translate(0, 0, -TRIUMPH.wheelbase).rotateX(slope).translate(0, 0, TRIUMPH.wheelbase / 2);
}

/** How much of a tier's outline error the shape itself may move: bright rails on a dark road show sooner than an outline does. */
const FAR_SHARE = 1;
/** One shape near by and one for each of DRAW_RULES.tiers: parts too small to see are left out, the rest is joined by fewer triangles. */
function inTiers(track: Track, parts: (tier: number) => THREE.BufferGeometry[]): { near: THREE.BufferGeometry; triangles: number[] } {
  const joined = (list: THREE.BufferGeometry[]) => {
    const g = track(mergeGeometries(list));
    for (const p of list) p.dispose();
    return g;
  };
  const near = joined(parts(0));
  const far = DRAW_RULES.tiers.map((t, i) => {
    const seen = parts(i + 1).filter((g) => {
      g.computeBoundingSphere();
      return g.boundingSphere!.radius > t.hiddenRadiusM;
    });
    const g = joined(seen);
    const [index] = simplifyMesh({ positions: g.attributes.position.array, index: g.index!.array, colours: g.attributes.color.array }, [t.outlineErrorM * FAR_SHARE]);
    g.setIndex(new THREE.BufferAttribute(Uint16Array.from(index), 1));
    return g;
  });
  setFarShapes(near, far);
  return { near, triangles: [near, ...far].map((g) => g.index!.count / 3) };
}

export interface TriumphModel {
  /** A machine that runs: the road at 0, the middle between the hubs at the origin; `wheels` turn about their own x. */
  machine: () => { group: THREE.Group; wheels: THREE.Object3D[] };
  /** Triangles near by and at each tier. */
  triangles: number[];
}
export function createTriumphModel(track: Track): TriumphModel {
  const material = track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 }));
  const atMiddle = (parts: THREE.BufferGeometry[]) => parts.map((g) => g.translate(0, 0, -TRIUMPH.wheelbase / 2));
  const [body, wheels] = [inTiers(track, () => atMiddle(bodyParts(false))), inTiers(track, (tier) => wheel([0, 0], tier === 0))];
  for (const { near } of [body, wheels]) {
    const m = new THREE.Mesh(near, material);
    m.castShadow = true;
    simplifyShadows(m, DRAW_RULES.carShadowErrorM);
  }
  const mesh = (g: THREE.BufferGeometry, name: string) => {
    const m = new THREE.Mesh(g, material);
    m.name = name;
    throwSimpleShadow(m);
    return m;
  };
  return {
    machine: () => {
      const group = new THREE.Group();
      group.name = 'triumph';
      group.add(mesh(body.near, 'triumph-body'));
      const turning = [1, -1].map((end) => {
        const w = mesh(wheels.near, 'triumph-wheel');
        w.position.set(0, TRIUMPH.wheel.radius, (end * TRIUMPH.wheelbase) / 2);
        group.add(w);
        return w;
      });
      return { group, wheels: turning };
    },
    triangles: body.triangles.map((n, i) => n + 2 * wheels.triangles[i]),
  };
}

/** Where its rider belongs: astride, his feet on the pedals (the photograph shows the right one, well off the road). `raised` is how far the rear wheel is off the road. */
function controls(raised: number): RiderControls {
  /** A place on the machine (z from the rear hub, y above the road under its wheels), the middle at 0. */
  const place = (x: number, y: number, z: number): [number, number, number] => [x, y + raised * (1 - z / TRIUMPH.wheelbase), z - TRIUMPH.wheelbase / 2];
  return {
    seat: () => place(0, TRIUMPH.seat.y, TRIUMPH.seat.z - 0.03),
    hand: (side) => place((side === 0 ? -1 : 1) * TRIUMPH.grip.x, TRIUMPH.grip.y, TRIUMPH.grip.z),
    foot: (side) => ({ ball: place((side === 0 ? -1 : 1) * 0.135, CRANK.at[0] + 0.022, CRANK.at[1] + (side === 0 ? 1 : -1) * CRANK.long), slope: 0.05 }),
    elbow: [0.6, -1, -0.4],
    knee: [0.22, 0.3, 1],
    toesOutDeg: 8,
  };
}
/** On its stand he waits with folded arms (`waits` of his row); the hands are for when it runs. */
export const TRIUMPH_CONTROLS: RiderControls = controls(TRIUMPH.raised);
/** Standing in the road he holds it up with his left foot, the machine leaning over a little. */
const FOOT_DOWN = { tilt: 0.12, out: 0.33, ahead: -0.22 } as const;
export const TRIUMPH_RUNNING: RiderControls = {
  ...controls(0),
  stands: {
    tilt: FOOT_DOWN.tilt,
    foot: { ball: [FOOT_DOWN.out * Math.cos(FOOT_DOWN.tilt), FOOT_DOWN.out * Math.sin(FOOT_DOWN.tilt) + 0.012, FOOT_DOWN.ahead], slope: 0 },
  },
};
