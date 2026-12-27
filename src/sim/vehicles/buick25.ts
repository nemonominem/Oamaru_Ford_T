// The other motorists' car: a Buick Model 25 five-seater of 1914 (C-198; HISTORY.md H-130).
//
//   buickTable.ts (sizes, colours)  ->  parts, each named by its stuff  ->  STUFF (finish, cell of the picture, colour)  ->  PartBin
//   (one mesh per finish)  ->  shadeBody (shade where the shape hides the light, dust)
//
// It is built once: every car in the town is drawn from the same shapes (`BuickModel.car()`), and only the coach paint differs. The
// shapes are made four times over, for the distances of DRAW_RULES.tiers, each with fewer corners and without the parts too small to
// see from there. Nothing here is a new kind of material: all have the one picture and colours in their corners.
import * as THREE from 'three';
import { PartBin, type Layer } from '../modelTFittings';
import { shadeBody } from '../render/bodyShade';
import { DRAW_RULES, setFarShapes } from '../render/drawBudget';
import { shadowFromBothSides, shadowWithoutPicture, simplifyShadows, throwSimpleShadow } from '../render/shadowShape';
import { RIVAL_CAR } from '../rivalCar';
import { intoCell, paintBuickPicture, type BuickCell } from './buickPicture';
import { BUICK, BUICK_COATS, BUICK_PAINT, type BuickCoat } from './buickTable';
import { FINISH, dresser, mudguard, type Dress, type Put } from './coachwork';
import { V, box, rounded, skin, tube, type Vec3 } from './skins';

type Track = <T extends { dispose: () => void }>(item: T) => T;

/** `coach` is the only finish that differs between two cars. */
type Coat = 'coach' | 'satin' | 'soft' | 'metal';
type Stuff =
  | 'side' | 'coach' | 'louvres' | 'black' | 'iron' | 'guard' | 'radiator' | 'badge' | 'dash' | 'leather' | 'leatherPlain' | 'tyre' | 'wheel' | 'rim' | 'hubCap'
  | 'floor' | 'ribs' | 'hood' | 'cloth' | 'clothRoll' | 'nickel' | 'red';
/** The coach paint is white here: its colour is the car's own. */
const STUFF: Record<Stuff, Dress<Coat, BuickCell>> = {
  side: { finish: 'coach', cell: 'side', color: 0xffffff },
  coach: { finish: 'coach', cell: 'paint', color: 0xffffff },
  louvres: { finish: 'coach', cell: 'louvres', color: 0xffffff },
  black: { finish: 'satin', cell: 'plain', color: BUICK_PAINT.black },
  iron: { finish: 'satin', cell: 'plain', color: BUICK_PAINT.iron },
  guard: { finish: 'satin', cell: 'paint', color: BUICK_PAINT.black },
  radiator: { finish: 'satin', cell: 'radiator', color: 0xffffff },
  badge: { finish: 'satin', cell: 'badge', color: 0xffffff },
  dash: { finish: 'satin', cell: 'veneer', color: BUICK_PAINT.dash },
  red: { finish: 'satin', cell: 'plain', color: BUICK_PAINT.tail },
  leather: { finish: 'soft', cell: 'leather', color: BUICK_PAINT.leather },
  leatherPlain: { finish: 'soft', cell: 'paint', color: BUICK_PAINT.leather },
  tyre: { finish: 'soft', cell: 'paint', color: BUICK_PAINT.tyre },
  wheel: { finish: 'soft', cell: 'veneer', color: BUICK_PAINT.wood },
  rim: { finish: 'soft', cell: 'plain', color: BUICK_PAINT.black },
  hubCap: { finish: 'soft', cell: 'plain', color: BUICK_PAINT.nickel },
  floor: { finish: 'soft', cell: 'paint', color: BUICK_PAINT.floor },
  ribs: { finish: 'soft', cell: 'ribs', color: BUICK_PAINT.black, turn: true },
  hood: { finish: 'soft', cell: 'hood', color: BUICK_PAINT.hood },
  cloth: { finish: 'soft', cell: 'cloth', color: BUICK_PAINT.hood },
  clothRoll: { finish: 'soft', cell: 'roll', color: BUICK_PAINT.hood },
  nickel: { finish: 'metal', cell: 'plain', color: BUICK_PAINT.nickel },
};
const COAT_FINISH: Record<Coat, { roughness: number; metalness: number }> = {
  coach: { roughness: 0.3, metalness: 0.08 }, satin: { roughness: 0.34, metalness: 0.06 }, soft: { roughness: 0.74, metalness: 0 }, metal: FINISH.metal,
};

const SIDES = [1, -1] as const;
const FORWARD: Vec3 = [Math.PI / 2, 0, 0];
const AXLE: Vec3 = [0, 0, Math.PI / 2];
const { lerp } = THREE.MathUtils;
/** 0 near by, then one more for each of DRAW_RULES.tiers. */
type Detail = 0 | 1 | 2 | 3;
const turned = (profile: readonly (readonly [number, number])[], segments: number) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
/** A box out of the light: two triangles a face, where box() cuts long faces up to hold the shade. */
const slab = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
  new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

/** `path` from one side to the other: the points given for the left, mirrored. The last one is on the middle line. */
const across = (left: readonly Vec3[]) => [...left.map(([x, y, z]) => V(x, y, z)), ...left.slice(0, -1).reverse().map(([x, y, z]) => V(-x, y, z))];

/** Where the plan's outline stands at z, in from the widest by `inset`. */
function halfAt(z: number): number {
  const { plan } = BUICK;
  const i = Math.max(1, plan.findIndex(([pz]) => pz <= z));
  const [[z0, w0], [z1, w1]] = [plan[i - 1], plan[i < 1 ? plan.length - 1 : i]];
  return lerp(w0, w1, THREE.MathUtils.clamp((z0 - z) / (z0 - z1), 0, 1));
}
/** How far along the tail z is: 0 to the rear door, 1 at the back. */
const tailAt = (z: number) => THREE.MathUtils.smoothstep(-z, -BUICK.tail.from, 1.6);
const railAt = (z: number) => lerp(BUICK.rail, BUICK.tail.rail, tailAt(z));

function putBody(put: Put<Stuff>, d: Detail) {
  const { plan, sill, tail, shroud, dash, floor } = BUICK;
  const outline = d < 2 ? plan : plan.filter((_, i) => [0, 3, 5, 6, 8].includes(i));
  // Heights from sill to rail, and how far the side stands in from the widest there: a gentle swell.
  const swell = d === 0 ? [[0, 0.026], [0.3, 0.006], [0.6, 0], [1, 0.012]] : [[0, 0.02], [0.5, 0], [1, 0.012]];
  for (const s of SIDES) {
    put('body', 'side', skin([...swell].reverse().map(([t, inset]) => outline.map(([z, half]) => {
      const y = lerp(lerp(sill, tail.sill, tailAt(z)), railAt(z), t);
      return V(s * Math.max(0, half - (half ? inset : 0)), y, z + (z < -1.5 ? inset + (1 - t) * 0.045 : 0));
    })), { facing: V(s, 0, -0.4), crease: 45 }));
    if (d < 3) put('rail', 'leatherPlain', tube(outline.map(([z, half]) => V(s * Math.max(0, half - 0.012), railAt(z) + 0.004, z + (half ? 0 : 0.012))), 0.014, d ? 3 : 4));
  }
  // The shroud: from the dash to the screen, the body's front end and its top in one.
  const ring = (z: number, half: number, shoulder: number, crown: number) =>
    across([[half - 0.02, sill, z], [half - 0.002, lerp(sill, shoulder, 0.55), z], [half - 0.008, shoulder - 0.03, z], [half - 0.045, shoulder + 0.012, z], [half * 0.62, lerp(shoulder, crown, 0.72), z], [half * 0.3, crown - 0.004, z], [0, crown, z]]);
  put('shroud', 'coach', skin([ring(dash.back, dash.half, dash.shoulder, dash.top - 0.01), ring(shroud.z, shroud.half, shroud.shoulder, shroud.crown)], { facing: V(0, 1, 0), crease: 42 }));
  // The dash board stands proud of the bonnet all round, varnished; the inner one closes the shroud towards the driver.
  const board = (z: number, half: number, shoulder: number, crown: number, foot: number, thick: number) => {
    const shape = new THREE.Shape(rounded([V(half, foot, 0), V(half, shoulder, 0), V(half * 0.8, crown, 0), V(-half * 0.8, crown, 0), V(-half, shoulder, 0), V(-half, foot, 0)], 0.06, d ? 1 : 3).map((p) => new THREE.Vector2(p.x, p.y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + uv.getX(i) * 0.5, uv.getY(i) - foot);
    return g.translate(0, 0, z);
  };
  put('dash', 'dash', board(dash.back, dash.half + 0.008, dash.shoulder, dash.top, sill - 0.02, dash.front - dash.back));
  if (d < 2) {
    const [half, shoulder, crown, z] = [shroud.half - 0.03, shroud.shoulder - 0.02, shroud.crown - 0.012, shroud.z + 0.012];
    put('dash', 'dash', skin([[V(-half, shoulder, z), V(-half * 0.8, crown, z), V(half * 0.8, crown, z), V(half, shoulder, z)], [V(-half, 1, z), V(-half * 0.8, 1, z), V(half * 0.8, 1, z), V(half, 1, z)]], { facing: V(0, 0, -1) }));
  }
  put('floor', 'floor', slab(-0.545, 0.545, floor - 0.02, floor, dash.back - 0.02, -1.55));
  if (d < 2) put('floor', 'floor', skin([[V(-0.44, floor, 0.36), V(0.44, floor, 0.36)], [V(-0.44, 0.98, dash.back - 0.01), V(0.44, 0.98, dash.back - 0.01)]], { facing: V(0, 1, -1) }));
}

/** A seat: its pad, the boards under it, and the padded back that runs round into the arms. */
function putSeat(put: Put<Stuff>, seat: (typeof BUICK.seats)['front' | 'rear'], outside: boolean, d: Detail) {
  const { top, front, rear, half, back } = seat;
  const pad: [number, number][] = d ? [[rear, top], [front - 0.04, top], [front, top - 0.05], [front - 0.02, top - 0.15]] : [[rear, top - 0.01], [(rear + front) / 2, top + 0.008], [front - 0.06, top], [front - 0.01, top - 0.025], [front, top - 0.07], [front - 0.025, top - 0.15]];
  put('seat', 'leather', skin(pad.map(([z, y]) => [V(half, y, z), V(-half, y, z)]), { facing: V(0, 1, 0.3), crease: 60 }));
  if (d < 2) put('seat', 'leatherPlain', skin([[V(-half, top - 0.14, front - 0.03), V(half, top - 0.14, front - 0.03)], [V(-half, BUICK.floor, front - 0.03), V(half, BUICK.floor, front - 0.03)]], { facing: V(0, 0, 1) }));
  if (d < 2 && outside) put('seat', 'leatherPlain', box(-half - 0.04, half + 0.04, BUICK.floor, BUICK.rail - 0.01, rear - 0.04, rear - 0.06));
  // Sections of the back, from the foot of the inside over the roll to the rail outside; [in from the outline, height as a share].
  const section: [number, number][] = d === 0
    ? [[0.17, 0], [0.155, 0.3], [0.13, 0.62], [0.115, 0.85], [0.085, 0.97], [0.045, 1], [0.01, 0.95], [0, 0.82], [0, 0]]
    : d < 3 ? [[0.17, 0], [0.12, 0.8], [0.06, 1], [0, 0.85], [0, 0]] : [[0.15, 0], [0.05, 1], [0, 0]];
  const path = across((d < 2 ? back : back.filter((_, i) => i !== 1 && i !== 4)).map(([z, x, y]) => [x, y, z]));
  const rows = section.map(([inset, share]) => path.map((p, i) => {
    const t = path[Math.min(path.length - 1, i + 1)].clone().sub(path[Math.max(0, i - 1)]).setY(0).normalize();
    // Inwards from the outline: the path runs from the left over the back to the right.
    const [nx, nz] = [t.z, -t.x];
    const inward = nx * -p.x + nz * (front - p.z) > 0 ? 1 : -1;
    const foot = share === 0 && inset > 0 ? top - 0.03 : railAt(p.z) - 0.02;
    const thin = i === 0 || i === path.length - 1 ? 0.55 : 1;
    return V(p.x + inward * nx * inset * thin, lerp(foot, p.y, share), p.z + inward * nz * inset * thin);
  }));
  const inside = d === 0 ? 5 : d < 3 ? 3 : 2;
  put('seat-back', 'leather', skin(rows.slice(0, inside + 1), { facing: V(0, 1, 0.6), crease: 70 }));
  put('seat-back', outside ? 'coach' : 'leatherPlain', skin(rows.slice(inside), { facing: V(0, 0.2, -1), crease: 70 }));
  // The front ends of the arms are closed.
  if (d === 0) for (const c of [0, path.length - 1]) put('seat-back', 'leatherPlain', skin([rows.slice(0, 5).map((r) => r[c]), rows.slice(4).reverse().map((r) => r[c])], { facing: V(0, 0, 1) }));
}

function putEngineAndNose(put: Put<Stuff>, d: Detail) {
  const { bonnet: b, radiator: r } = BUICK;
  const ring = (z: number, [, half, hinge, topHalf, top]: readonly number[]) => ({ foot: V(half - 0.03, b.foot, z), hinge: V(half, hinge, z), crease: V(topHalf, top, z), mid: V(0, top + 0.004, z) });
  const [f, k] = [ring(b.front[0], b.front), ring(b.back[0], b.back)];
  const flip = (p: THREE.Vector3, s: number) => V(p.x * s, p.y, p.z);
  for (const s of SIDES) {
    // The panel with the louvres, its picture laid by place: u from the radiator back, v from the hinge down.
    put('bonnet', 'louvres', skin([[flip(f.hinge, s), flip(k.hinge, s)], [flip(f.foot, s), flip(k.foot, s)]], { facing: V(s, 0, 0) }));
    // The creases of the top are pressed, not folded: a narrow curve.
    const slope = (p: ReturnType<typeof ring>) => (d === 0
      ? [p.hinge, p.hinge.clone().lerp(p.crease, 0.5).add(V(0.012, 0.012, 0)), p.hinge.clone().lerp(p.crease, 0.9), p.crease.clone().lerp(p.mid, 0.14), p.mid]
      : [p.hinge, p.crease, p.mid]).map((q) => flip(q, s));
    put('bonnet', 'coach', skin([slope(f), slope(k)], { facing: V(s, 1, 0), crease: d ? 20 : 34 }));
    if (d < 2) put('bonnet', 'black', tube([flip(f.hinge, s), flip(k.hinge, s)], 0.0065, 4));
    // Frame rails and the pan that hides the works.
    const { halfWidth, y, height, front, rear } = BUICK.frame;
    put('frame', 'black', box(s * (halfWidth - 0.03), s * (halfWidth + 0.03), y - height / 2, y + height / 2, rear, front));
    if (d < 3) {
      const { x, tip } = BUICK.horn;
      put('horn', 'black', tube([V(s * x, y, front - 0.06), V(s * x, y + 0.035, front + 0.1), V(s * x, y + 0.01, front + 0.2), V(s * x, tip[1], tip[0])], (t) => 0.036 - 0.016 * t, d ? 4 : 6));
    }
    if (d < 2) for (const [axle, half, drop] of [[1, 0.36, 0], [-1, 0.44, 0.02]] as const)
      put('spring', 'iron', skin([-1, -0.4, 0.4, 1].map((t) => [[-0.024, 0.012], [0.024, 0.012], [0.024, -0.016], [-0.024, -0.016]].map(([dx, dy]) => V(s * BUICK.horn.x + dx, 0.41 - drop + 0.09 * t * t + dy, (axle * BUICK.wheelbase) / 2 + t * half))), { wrap: true, caps: true }));
  }
  if (d < 2) {
    put('hinge', 'black', tube([flip(f.mid, 1), flip(k.mid, 1)], 0.0055, 4));
    for (const axle of [1, -1]) put('axle', 'iron', new THREE.CylinderGeometry(0.03, 0.03, 2 * BUICK.trackHalf - 0.06, 6), [0, axle === 1 ? 0.37 : BUICK.wheel.radius, (axle * BUICK.wheelbase) / 2], AXLE);
    put('axle', 'iron', new THREE.SphereGeometry(0.13, 7, 4), [0, BUICK.wheel.radius, -BUICK.wheelbase / 2]);
  }
  put('pan', 'iron', slab(-0.27, 0.27, 0.4, 0.62, b.front[0] - 0.12, 0.1));
  put('pan', 'iron', slab(-0.33, 0.33, 0.52, BUICK.floor - 0.02, 0.1, -1.5));

  // Radiator: a black six-sided shell round the core, the maker's square badge on its tank, a tall nickel cap.
  const shellPoints = (inset: number) => across([
    [r.footHalf - inset * 0.6, r.foot + inset, 0], [r.half - inset, r.sideFrom + inset * 0.3, 0], [r.half - inset, r.shoulder - inset * 0.3, 0], [r.crownHalf, r.crown - (inset ? 0.075 : 0), 0], [0, r.crown - (inset ? 0.075 : 0), 0],
  ]).filter((p, i) => i !== 4).map((p) => new THREE.Vector2(p.x, p.y));
  const shell = new THREE.Shape(shellPoints(0));
  if (d < 3) shell.holes.push(new THREE.Path(shellPoints(r.frame).reverse()));
  put('radiator', 'black', new THREE.ExtrudeGeometry(shell, d ? { depth: r.depth, bevelEnabled: false } : { depth: r.depth - 0.016, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, bevelOffset: -0.008 }), [0, 0, r.front - r.depth + (d ? 0 : 0.008)]);
  if (d < 3) {
    const core = new THREE.ShapeGeometry(new THREE.Shape(shellPoints(r.frame - 0.006)));
    const { uv, position: p } = core.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + p.getX(i) / (2 * r.half), (r.crown - 0.07 - p.getY(i)) / (r.crown - 0.07 - r.foot));
    put('radiator-core', 'radiator', core, [0, 0, r.front - 0.022]);
  }
  if (d < 2) {
    const badge = new THREE.PlaneGeometry(0.056, 0.056);
    for (let i = 0; i < 4; i++) badge.attributes.uv.setY(i, 1 - badge.attributes.uv.getY(i));
    put('badge', 'badge', badge, [0, r.crown - 0.042, r.front + 0.003]);
  }
  put('cap', 'nickel', turned([[0.026, 0], [0.026, 0.02], [0.036, 0.022], [0.036, 0.05], [0.028, 0.059], [0, 0.061]], d ? 6 : 9), [0, r.crown - 0.002, r.front - r.depth / 2]);
  if (d < 2) put('crank', 'iron', tube([V(0, 0.52, r.front - 0.05), V(0, 0.52, r.front + 0.12), V(0.17, 0.49, r.front + 0.13), V(0.17, 0.49, r.front + 0.24)], 0.012, 5));
}

function putGuards(put: Put<Stuff>, d: Detail) {
  const { mudguard: m, runningBoard: rb, toolbox: t, gasTank: g, frame, sill } = BUICK;
  const steps = [14, 9, 6, 4][d];
  for (const s of SIDES) {
    put('mudguard-front', 'guard', mudguard(m.front, m, s, steps));
    put('mudguard-rear', 'guard', mudguard(m.rear, m, s, steps));
    // From its inner edge a plate goes down to the frame, so the road does not show between wheel and bonnet.
    const edge = m.front.slice(0, 7);
    put('apron', 'black', skin([edge.map(([z, y]) => V(s * (m.inner + 0.004), y - 0.016, z)), edge.map(([z, y]) => V(s * (frame.halfWidth + 0.03), Math.min(y - 0.03, 0.66), Math.min(z, 1.2)))], { facing: V(s, 0.2, 0) }));
    put('valance', 'black', skin([[V(s * 0.55, sill + 0.01, 0.6), V(s * 0.55, sill + 0.01, m.rear[2][0])], [V(s * (rb.inner + 0.012), sill - 0.07, 0.6), V(s * (rb.inner + 0.012), sill - 0.07, m.rear[2][0])], [V(s * (rb.inner + 0.012), rb.top, 0.4), V(s * (rb.inner + 0.012), rb.top, rb.rear)]], { facing: V(s, 0, 0) }));
    put('running-board', 'ribs', box(s * rb.inner, s * rb.outer, rb.top - 0.025, rb.top, rb.front, rb.rear));
    if (d < 2) put('running-board', 'nickel', box(s * rb.outer, s * (rb.outer + 0.006), rb.top - 0.028, rb.top + 0.004, rb.front, rb.rear));
  }
  put('toolbox', 'black', box(t.inner, t.outer, rb.top, t.top - 0.02, t.front, t.rear));
  if (d < 2) {
    put('toolbox', 'black', box(t.inner - 0.004, t.outer + 0.008, t.top - 0.022, t.top, t.front + 0.008, t.rear - 0.008));
    put('toolbox', 'nickel', box(t.outer, t.outer + 0.012, t.top - 0.07, t.top - 0.015, (t.front + t.rear) / 2 + 0.02, (t.front + t.rear) / 2 - 0.02));
  }
  put('gas-tank', 'black', turned([[0, g.front], [g.radius * 0.7, g.front - 0.01], [g.radius, g.front - 0.05], [g.radius, g.rear + 0.05], [g.radius * 0.7, g.rear + 0.01], [0, g.rear]], d ? 6 : 10), [-g.x, rb.top + g.radius + 0.012, 0], FORWARD);
  if (d < 2) for (const z of [-0.18, -0.42]) put('gas-tank', 'nickel', new THREE.CylinderGeometry(g.radius + 0.004, g.radius + 0.004, 0.022, d ? 6 : 10, 1, true), [-g.x, rb.top + g.radius + 0.012, z], FORWARD);
}

function putLampsAndScreen(put: Put<Stuff>, glass: (g: THREE.BufferGeometry, at: Vec3) => void, lens: (g: THREE.BufferGeometry, at: Vec3) => void, d: Detail) {
  const { headLamp: h, sideLamp: q, screen: w, tailLamp: t, dash } = BUICK;
  const mid = (h.back + h.rim) / 2;
  const l = h.rim - h.back;
  const round = [14, 9, 7, 5][d];
  for (const s of SIDES) {
    const at: Vec3 = [s * h.x, h.y, mid];
    put('head-lamp', 'black', turned([[0, -l / 2], [h.radius * 0.72, -l / 2 + 0.004], [h.radius * 0.94, l / 2 - 0.012]], round), at, FORWARD);
    if (d < 3) put('head-lamp', 'nickel', turned([[h.radius * 0.94, l / 2 - 0.026], [h.radius, l / 2 - 0.014], [h.radius * 0.88, l / 2 + 0.004]], round), at, FORWARD);
    // The polished bowl behind the glass; it gives the light.
    if (d > 1) lens(new THREE.CircleGeometry(h.radius * 0.885, round), [s * h.x, h.y, h.rim - 0.01]);
    else lens(turned([[0, -l * 0.2], [h.radius * 0.5, -l * 0.04], [h.radius * 0.88, l / 2 + 0.002]], round).rotateX(Math.PI / 2), at);
    if (d < 2) {
      put('head-lamp', 'black', turned([[0.05, 0], [0.052, 0.022], [0.034, 0.034], [0, 0.04]], 7), [s * h.x, h.y + h.radius - 0.012, mid - 0.01]);
      put('head-lamp', 'black', tube([V(s * h.x, h.y - h.radius + 0.01, mid), V(s * h.x, 0.74, mid), V(s * BUICK.frame.halfWidth, 0.62, 1.38)], 0.013, 5));
    }
    // Carriage lamp on the corner of the dash: a glazed box with a bright rim, a chimney, a fount below.
    const e = q.size / 2;
    const [y0, y1] = [q.bottom + 0.055, q.top - 0.095];
    put('side-lamp', 'black', box(s * (q.x - e), s * (q.x + e), y0, y1, q.z - e, q.z + e));
    if (d < 3) put('side-lamp', 'black', turned([[e, 0], [e * 0.7, 0.03], [e * 0.72, 0.05], [e * 0.4, 0.07], [e * 0.5, 0.085], [0, 0.095]], d ? 5 : 8), [s * q.x, y1, q.z]);
    if (d < 2) {
      put('side-lamp', 'nickel', turned([[0, -0.055], [e * 0.45, -0.05], [e * 0.7, -0.015], [e, 0]], 8), [s * q.x, y0, q.z]);
      for (const [yaw, dx, dz] of [[0, 0, e], [(s * Math.PI) / 2, s * e, 0]] as const) {
        const pane = (size: number) => new THREE.PlaneGeometry(size, y1 - y0 - (2 * e - size)).rotateY(yaw);
        const out = 0.003;
        put('side-lamp', 'nickel', pane(2 * e - 0.008), [s * q.x + Math.sign(dx) * (e + out), (y0 + y1) / 2, q.z + dz + (dz ? out : 0)]);
        put('side-lamp', 'black', pane(2 * e - 0.034), [s * q.x + Math.sign(dx) * (e + 2 * out), (y0 + y1) / 2, q.z + dz + (dz ? 2 * out : 0)]);
      }
      put('side-lamp', 'black', box(s * (dash.half - 0.01), s * (q.x - e + 0.01), y0 + 0.03, y0 + 0.05, q.z - 0.01, dash.back + 0.01));
    }
  }
  if (d < 2) {
    put('head-lamp', 'black', tube([-1, 1].map((e) => V(e * (h.x - h.radius * 0.7), h.y - 0.02, mid - 0.03)), 0.009, 5));
    put('tail-lamp', 'black', new THREE.CylinderGeometry(0.045, 0.045, 0.08, 8), [t.x, t.y, t.z], FORWARD);
    put('tail-lamp', 'red', new THREE.CircleGeometry(0.034, 8), [t.x, t.y, t.z - 0.042], [0, Math.PI, 0]);
    put('tail-lamp', 'black', box(t.x - 0.02, t.x + 0.02, t.y - 0.02, t.y + 0.02, t.z + 0.03, t.z + 0.16));
  }

  // Windscreen: two panes in nickel tube, braced to the dash.
  const sides = d ? 4 : 6;
  const frame = [V(-w.half, w.foot, w.z), V(-w.half, w.top, w.z), V(w.half, w.top, w.z), V(w.half, w.foot, w.z)];
  put('screen', 'nickel', tube(d ? frame : rounded(frame, 0.05, 3), w.tube, d > 1 ? 3 : sides));
  if (d < 3) for (const y of [w.foot + 0.004, w.bar]) put('screen', 'nickel', tube([V(-w.half, y, w.z), V(w.half, y, w.z)], y === w.bar ? 0.008 : 0.012, 4));
  if (d < 3) for (const s of SIDES) put('screen', 'nickel', tube([V(s * w.half, w.bar + 0.02, w.z), V(s * w.stay[0], w.stay[1], w.stay[2])], 0.008, 4));
  for (const [y0, y1] of [[w.foot, w.bar], [w.bar, w.top]]) glass(new THREE.PlaneGeometry(2 * w.half - 0.02, y1 - y0 - 0.02), [0, (y0 + y1) / 2, w.z]);
}

/** Pedals, levers at his right hand, inside the body as the catalogue has them. */
function putControls(put: Put<Stuff>, d: Detail) {
  if (d > 1) return;
  const { up, ahead, apart, slope } = RIVAL_CAR.pedals;
  for (const s of SIDES) {
    const x = RIVAL_CAR.seat[0] + (s * apart) / 2;
    put('pedals', 'iron', new THREE.BoxGeometry(0.075, 0.012, 0.1), [x, up - 0.008, ahead + 0.006], [-slope, 0, 0]);
    put('pedals', 'iron', tube([V(x, up - 0.01, ahead + 0.01), V(x, BUICK.floor, ahead + 0.12)], 0.009, 4));
  }
  for (const [z, top] of [[0.2, 1.24], [0.12, 1.3]]) {
    put('levers', 'iron', tube([V(-0.485, BUICK.floor, z + 0.06), V(-0.485, top, z)], 0.009, 4));
    put('levers', 'nickel', new THREE.SphereGeometry(0.02, 5, 4), [-0.485, top, z]);
  }
}

function putHoodDown(put: Put<Stuff>, d: Detail) {
  const { front, rear, bottom, top, half, pivot } = BUICK.hoodDown;
  // A bag of cloth over bows and folds, a little lower and slacker behind; its side view, then the same section across the car.
  const h = top - bottom;
  const side: [number, number][] = [[front, bottom + 0.05], [front + 0.005, top - 0.05], [front - 0.06, top - 0.004], [lerp(front, rear, 0.5), top], [rear + 0.03, top - 0.012], [rear, top - 0.05], [rear + 0.005, bottom - 0.01], [rear + 0.06, bottom - 0.03], [lerp(front, rear, 0.4), bottom - 0.005]];
  const outline = d < 2 ? side : [side[0], side[2], side[4], side[6], side[8]];
  const stations = d === 0 ? [1, 0.985, 0.8, 0.4, 0, -0.4, -0.8, -0.985, -1] : [1, 0.97, 0, -0.97, -1];
  const middle = outline.reduce(([a, b], [z, y]) => [a + z / outline.length, b + y / outline.length], [0, 0]);
  put('hood', 'cloth', skin(stations.map((x) => outline.map(([z, y]) => {
    const end = Math.abs(x) === 1 ? 0.9 : 1;
    const sag = 0.018 * Math.cos(x * 7) * (y > bottom + h / 2 ? 1 : 0.4);
    return V(x * half, lerp(middle[1], y, end) - sag, lerp(middle[0], z, end));
  })), { wrap: true, caps: true, crease: 55 }));
  if (d > 2) return;
  for (const s of SIDES) for (let i = 0; i < (d ? 2 : 4); i++) {
    const y = bottom + 0.09 + i * (d ? 0.12 : 0.058);
    put('hood-irons', i % 2 ? 'wheel' : 'black', tube([V(s * 0.578, pivot[1] - 0.02 + i * 0.012, pivot[0] - i * 0.02), V(s * 0.585, y, front - 0.03)], 0.011, 4));
  }
}

function putHoodUp(put: Put<Stuff>, d: Detail) {
  const { half, drop, line, foot } = BUICK.hoodUp;
  const shape: [number, number][] = d === 0
    ? [[1, -drop], [1.004, -0.1], [0.985, -0.045], [0.9, -0.012], [0.5, 0.012], [0, 0.018]]
    : [[1, -drop], [0.98, -0.04], [0.5, 0.01], [0, 0.018]];
  const row = ([z, y]: readonly [number, number], i: number, all: number) =>
    across(shape.map(([x, dy]) => [x * half * (i === all - 1 ? 0.97 : 1), y + dy, z] as Vec3));
  put('hood', 'hood', skin(line.map((p, i) => row(p, i, line.length)), { facing: V(0, 1, 0), crease: 50 }));
  // The back curtain falls from the last bow to the body, with a small pane; its sides wrap round to the last bow's ends.
  const top = row(line[line.length - 1], line.length - 1, line.length);
  const fall = (t: number) => top.map((p) => V(p.x * lerp(1, 0.85, t), lerp(p.y, foot[1], t), lerp(p.z, foot[0], t) + (0.17 * (Math.abs(p.x) / half) ** 6) * t));
  put('hood', 'cloth', skin([0, 0.5, 1].map(fall), { facing: V(0, 0, -1), crease: 60 }));
  if (d > 2) return;
  if (d < 2) put('hood', 'nickel', new THREE.PlaneGeometry(0.46, 0.17), [0, 1.72, lerp(line[4][0], foot[0], 0.37) - 0.008], [0, Math.PI, 0]);
  for (const s of SIDES) {
    for (const i of [1, 2, 3]) put('hood-irons', 'black', tube([V(s * 0.6, i === 1 ? 1.2 : 1.25, i === 1 ? -0.72 : -1.23), V(s * (half - 0.02), line[i][1] - 0.05, line[i][0])], 0.011, 4));
    // The strap from the front bow to the frame.
    put('hood-irons', 'leatherPlain', tube([V(s * (half - 0.03), line[0][1] - 0.06, line[0][0]), V(s * 0.46, 1.0, 1.2), V(s * 0.38, 0.66, 1.36)], 0.009, 3));
  }
}

function putWheel(put: Put<Stuff>, d: Detail) {
  const { radius, tyre: t, felloe, hub, spokes } = BUICK.wheel;
  const round = [22, 14, 10, 8][d];
  const inTyre = radius - 2 * t;
  const n = d ? 3 : 5; // odd, so that one ring is the tread's crown
  put('tyre', 'tyre', turned(Array.from({ length: n }, (_, i) => {
    const a = -2.35 + (4.7 * i) / (n - 1);
    return [radius - t + t * Math.cos(a), t * Math.sin(a)] as const;
  }), round), [0, 0, 0], AXLE);
  // The steel rim, black, on the wooden felloe; the face is to +X.
  put('rim', 'rim', turned([[inTyre + 0.018, -0.034], [inTyre - 0.01, -0.034]], round), [0, 0, 0], AXLE);
  put('rim', 'wheel', turned([[inTyre - 0.01, -0.034], [felloe, -0.019], [felloe, 0.02], [inTyre, 0.034]], round), [0, 0, 0], AXLE);
  if (d < 3) for (let i = 0; i < spokes; i++) put('spokes', 'wheel', turned([[0.02, hub * 0.8], [0.0135, felloe + 0.004]], [4, 3, 3][d]), [0, 0, 0], [(i * 2 * Math.PI) / spokes, 0, 0]);
  else put('spokes', 'wheel', new THREE.CircleGeometry(felloe * 0.55, 6), [0, 0, 0], [0, Math.PI / 2, 0]);
  put('hub', 'rim', turned([[0.034, -0.05], [hub, -0.036], [hub, 0.034], [0, 0.036]], [12, 8, 6, 5][d]), [0, 0, 0], AXLE);
  put('hub', 'hubCap', turned([[0.034, -0.05], [0.032, -0.082], [0.022, -0.1], [0, -0.102]], d ? 5 : 8), [0, 0, 0], AXLE);
  if (d === 0) for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * Math.PI) / 3;
    put('hub', 'rim', new THREE.ConeGeometry(0.011, 0.014, 4, 1, true).rotateX(Math.PI).translate(0, -0.045, 0), [0, Math.cos(a) * hub * 0.76, Math.sin(a) * hub * 0.76], AXLE);
  }
}

/** The shadow is thrown by a shape whose corners lie this near to the drawn one's: twice what the player's own car has. */
const SHADOW_ERROR_M = 2 * DRAW_RULES.carShadowErrorM;

/** The lamps' bowls: polished by day, alight at night (the traffic sets emissiveIntensity). */
export const BUICK_LENS = { color: 0xcfcabb, emissive: 0xffd578, metalness: 0.75, roughness: 0.24, side: THREE.DoubleSide } as const;

export type HoodState = 'down' | 'up';
export interface BuickCar {
  group: THREE.Group;
  /** Front left, front right, rear left, rear right; they turn about their own X. */
  wheels: THREE.Object3D[];
}
export interface BuickModel {
  car: (coat: BuickCoat, hood: HoodState) => BuickCar;
  /** Where every named part of the near shape lies. */
  partBounds: Record<string, THREE.Box3>;
  /** Triangles of a whole car near by and at each of DRAW_RULES.tiers. */
  triangles: (hood: HoodState) => number[];
}

/** `lens`: the lamps' own material (BUICK_LENS), which the traffic lights at night. */
export function createBuickModel(track: Track, lens: THREE.Material, isSoftwareGl = false): BuickModel {
  const map = track(new THREE.CanvasTexture(paintBuickPicture()));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = isSoftwareGl ? 1 : 4;
  const dressed = (coat: Coat, color = 0xffffff) =>
    track(new THREE.MeshStandardMaterial({ map, color, vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide, ...COAT_FINISH[coat] }));
  const layer = (coat: Coat): Layer => ({ name: `buick-${coat}`, castShadow: coat !== 'metal', material: dressed(coat) });
  const layers: Record<Coat, Layer> = { coach: layer('coach'), satin: layer('satin'), soft: layer('soft'), metal: layer('metal') };
  const panes: Layer = { name: 'buick-glass', renderOrder: 2, material: track(new THREE.MeshStandardMaterial({ color: 0xcfdde2, roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.16, depthWrite: false })) };
  const lenses: Layer = { name: 'buick-lens', material: lens };
  const intoBin = dresser(STUFF, layers, intoCell);
  const dust = { color: new THREE.Color(BUICK_PAINT.dust), foot: 0.42, top: 1.0, level: 0.05 };

  /** One set of meshes for near and far: the near ones, with the shapes for each distance attached. */
  const inTiers = (fill: (bin: PartBin, d: Detail) => void, shade: { cell: number; reach: number; depth: number; foot?: number; level?: number }, openSkins = true) => {
    const bins = ([0, 1, 2, 3] as const).map((d) => {
      const bin = new PartBin();
      fill(bin, d);
      const meshes = bin.meshes(track);
      shadeBody(meshes.filter((m) => m.geometry.attributes.color), { ...shade, dust: { ...dust, foot: shade.foot ?? dust.foot, level: shade.level ?? dust.level } });
      return { bin, meshes };
    });
    const near = bins[0].meshes;
    for (const m of near) if (m.castShadow) {
      simplifyShadows(m, SHADOW_ERROR_M);
      // The body is open skins, lit from either side; a tyre is as good as closed.
      if (openSkins) shadowFromBothSides(m.geometry);
    }
    for (const m of near) setFarShapes(m.geometry, bins.slice(1).map(({ meshes }) => meshes.find((f) => f.name === m.name)?.geometry ?? null));
    return { near, bounds: bins[0].bin.bounds, counts: bins.map(({ meshes }) => meshes.reduce((n, m) => n + (m.geometry.userData.seenIndices ?? m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0)) };
  };

  const body = inTiers((bin, d) => {
    const put = intoBin(bin);
    putBody(put, d);
    putSeat(put, BUICK.seats.front, true, d);
    putSeat(put, BUICK.seats.rear, false, d);
    putEngineAndNose(put, d);
    putGuards(put, d);
    putLampsAndScreen(put, (g, at) => bin.add('screen-glass', panes, g, at), (g, at) => bin.add('lens', lenses, g, at), d);
    putControls(put, d);
  }, { cell: 0.045, reach: 8, depth: 0.74 });
  const hoods = {
    down: inTiers((bin, d) => putHoodDown(intoBin(bin), d), { cell: 0.045, reach: 6, depth: 0.5 }),
    up: inTiers((bin, d) => putHoodUp(intoBin(bin), d), { cell: 0.045, reach: 9, depth: 0.8 }),
  };
  const wheel = inTiers((bin, d) => putWheel(intoBin(bin), d), { cell: 0.02, reach: 5, depth: 0.5, foot: 0, level: 0 }, false);

  const coats = Object.fromEntries(Object.entries(BUICK_COATS).map(([name, color]) => [name, dressed('coach', color)])) as unknown as Record<BuickCoat, THREE.Material>;
  const copies = (meshes: THREE.Mesh[], coat: BuickCoat) => meshes.map((m) => {
    const mesh = new THREE.Mesh(m.geometry, m.name === 'buick-coach' ? coats[coat] : m.material);
    mesh.name = m.name;
    mesh.renderOrder = m.renderOrder;
    if (m.castShadow) {
      throwSimpleShadow(mesh);
      shadowWithoutPicture(mesh);
    }
    return mesh;
  });
  return {
    car: (coat, hood) => {
      const group = new THREE.Group();
      group.name = 'buick-25';
      group.add(...copies(body.near, coat), ...copies(hoods[hood].near, coat));
      const wheels = [1, -1].flatMap((end) => SIDES.map((s) => {
        const hub = new THREE.Group();
        hub.position.set(s * BUICK.trackHalf, BUICK.wheel.radius, (end * BUICK.wheelbase) / 2);
        const face = new THREE.Group();
        if (s === -1) face.rotation.y = Math.PI;
        face.add(...copies(wheel.near, coat));
        hub.add(face);
        group.add(hub);
        return hub;
      }));
      return { group, wheels };
    },
    partBounds: { ...body.bounds, ...hoods.down.bounds },
    triangles: (hood) => body.counts.map((n, i) => n + hoods[hood].counts[i] + 4 * wheel.counts[i]),
  };
}
