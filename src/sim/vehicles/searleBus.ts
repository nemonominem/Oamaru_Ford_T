// The body of Searle's town bus (U-077; HISTORY.md H-092, APPLICATIONS.md A-039), built from one photograph.
//
//   searleBusTable.ts (sizes, colours)  ->  part builders (searleBusCoach.ts: panels, canvas, benches; here: chassis, bonnet,
//   mudguards, lamps, wheels)  ->  STUFF (material, cell of the picture, colour)  ->  PartBin (one mesh per material)  ->
//   shadeBody (dust, and shade where the shape hides the light)
//
// Every material has the same picture (busPicture.ts) and colours in its corners, so the bus takes one shader program and one
// texture whatever it is made of. What is new on the bus is a row in STUFF or in the table, not another material.
import * as THREE from 'three';
import { PartBin, type Layer } from '../modelTFittings';
import { shadeBody } from '../render/bodyShade';
import { STEERING_MOUNT, columnAxis } from '../steeringWheel';
import { intoCell, paintBusPicture, type CellName } from './busPicture';
import { putBenches, putCanvas, putPanels, putRoof, type Stuff as CoachStuff } from './searleBusCoach';
import { BUS, BUS_PAINT, roofEdgeAt } from './searleBusTable';
import { V, box, rounded, skin, tube, type Vec3 } from './skins';
import { VEHICLE_SPECS } from './vehicleSpecs';

export { BUS, BUS_PAINT, roofEdgeAt };

type Track = <T extends { dispose: () => void }>(item: T) => T;

export interface SearleBusBody {
  chassis: THREE.Group;
  /** One wheel about its own centre, axle along X, its face to the side `s` (1 the left); the same for all four. */
  wheel: (s: 1 | -1) => THREE.Group;
  partBounds: Record<string, THREE.Box3>;
}

type Finish = 'matte' | 'worn' | 'satin' | 'metal';
type Stuff = CoachStuff | 'board' | 'planks' | 'wheel' | 'tyre' | 'brass' | 'silver';
/** What each thing is made of. `turn` lays the cell's width along the part's v. */
const STUFF: Record<Stuff, { finish: Finish; cell: CellName; color: number; turn?: boolean }> = {
  paint: { finish: 'satin', cell: 'paint', color: BUS_PAINT.body },
  guard: { finish: 'satin', cell: 'guard', color: BUS_PAINT.body },
  wheel: { finish: 'satin', cell: 'plain', color: BUS_PAINT.wheels },
  steel: { finish: 'satin', cell: 'plain', color: BUS_PAINT.steel },
  dark: { finish: 'worn', cell: 'plain', color: BUS_PAINT.dark },
  tyre: { finish: 'matte', cell: 'paint', color: BUS_PAINT.tyre },
  canvasRoof: { finish: 'matte', cell: 'roof', color: BUS_PAINT.canvas },
  canvas: { finish: 'matte', cell: 'curtain', color: BUS_PAINT.canvas },
  canvasRoll: { finish: 'matte', cell: 'roll', color: BUS_PAINT.canvas },
  canvasFlap: { finish: 'matte', cell: 'flap', color: BUS_PAINT.canvas },
  canvasPlain: { finish: 'matte', cell: 'plain', color: BUS_PAINT.canvas },
  leather: { finish: 'worn', cell: 'leather', color: BUS_PAINT.leather, turn: true },
  leatherPlain: { finish: 'worn', cell: 'paint', color: BUS_PAINT.leather },
  wood: { finish: 'matte', cell: 'paint', color: BUS_PAINT.wood },
  planks: { finish: 'matte', cell: 'wood', color: BUS_PAINT.wood, turn: true },
  board: { finish: 'matte', cell: 'board', color: 0xffffff },
  brass: { finish: 'metal', cell: 'plain', color: BUS_PAINT.brass },
  silver: { finish: 'metal', cell: 'plain', color: BUS_PAINT.silver },
};
const FINISH: Record<Finish, { roughness: number; metalness: number }> = {
  matte: { roughness: 0.9, metalness: 0 },
  worn: { roughness: 0.68, metalness: 0 },
  satin: { roughness: 0.42, metalness: 0.06 },
  metal: { roughness: 0.28, metalness: 0.85 },
};

const SIDES = [1, -1] as const;
const CREASE = 38;
const FORWARD: Vec3 = [Math.PI / 2, 0, 0];

/** Half an arch from the shoulder to the crown and down the other side, `n` steps a side. */
function arch(w: number, shoulder: number, crown: number, n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= 2 * n; i++) {
    const a = (i / (2 * n)) * Math.PI;
    out.push([w * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.62, shoulder + (crown - shoulder) * Math.sin(a) ** 0.8]);
  }
  return out;
}

/** A fare board's outline from one end to the other, its ends rounded. */
function boardShape(): THREE.Shape {
  const { front, rear, bottom, top } = BUS.board;
  const len = front - rear;
  const h = top - bottom;
  const shape = new THREE.Shape();
  const r = h * 0.95;
  shape.moveTo(r, 0);
  shape.lineTo(len - r, 0);
  shape.quadraticCurveTo(len, 0, len, h * 0.5);
  shape.quadraticCurveTo(len, h, len - r, h);
  shape.lineTo(r, h);
  shape.quadraticCurveTo(0, h, 0, h * 0.5);
  shape.quadraticCurveTo(0, 0, r, 0);
  return shape;
}

/** A board's painted face, and the wood it is painted on, a little behind it. */
function fareBoard(side: 1 | -1): { face: THREE.BufferGeometry; wood: THREE.BufferGeometry } {
  const { front, rear, bottom, top, thickness } = BUS.board;
  const wood = new THREE.ExtrudeGeometry(boardShape(), { depth: thickness, bevelEnabled: false, curveSegments: 4 });
  const face = new THREE.ShapeGeometry(boardShape(), 4);
  for (const g of [wood, face]) {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, THREE.MathUtils.clamp(uv.getX(i) / (front - rear), 0, 1), THREE.MathUtils.clamp(1 - uv.getY(i) / (top - bottom), 0, 1));
  }
  wood.translate(0, 0, -thickness - 0.0015);
  for (const g of [wood, face]) {
    // Seen from the right (-X) the back of the bus is on the left: South Hill comes first, as in the picture.
    g.rotateY((side * Math.PI) / 2);
    g.translate(side * (BUS.roof.halfWidth + 0.02), bottom, side === -1 ? rear : front);
  }
  return { face, wood };
}

/** A mudguard along `path`: crowned, its edges turned down, its free end (`tip`) rounded off. */
function mudguard(path: readonly (readonly [number, number])[], side: 1 | -1, steps: number): THREE.BufferGeometry {
  const { inner, outer, lip } = BUS.mudguard;
  const curve = new THREE.SplineCurve(path.map(([z, y]) => new THREE.Vector2(z, y)));
  const mid = (inner + outer) / 2;
  const w = (outer - inner) / 2;
  const section: [number, number][] = [[-1, -0.016], [-0.5, -0.002], [0.5, -0.002], [0.97, -0.016], [1.004, -lip]];
  return skin(Array.from({ length: steps + 1 }, (_, i) => {
    const s = i / steps;
    const p = curve.getPointAt(s);
    const t = curve.getTangentAt(s);
    const [nz, ny] = t.x > 0 ? [-t.y, t.x] : [t.y, -t.x]; // square to the path, upwards
    const round = s > 0.9 ? Math.sqrt(Math.max(0.12, 1 - ((s - 0.9) / 0.1) ** 2)) : 1;
    return section.map(([a, d]) => V(side * (mid + a * w * round), p.y + d * ny, p.x + d * nz));
  }), { crease: 50, facing: V(0, 1, 0) });
}

export function buildSearleBusBody(track: Track, isSoftwareGl = false): SearleBusBody {
  const map = track(new THREE.CanvasTexture(paintBusPicture()));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = isSoftwareGl ? 1 : 4;
  const layer = (finish: Finish): Layer => ({
    name: `bus-${finish}`, castShadow: finish !== 'metal',
    material: track(new THREE.MeshStandardMaterial({ map, vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide, ...FINISH[finish] })),
  });
  const layers: Record<Finish, Layer> = { matte: layer('matte'), worn: layer('worn'), satin: layer('satin'), metal: layer('metal') };
  const glass: Layer = {
    name: 'bus-glass', renderOrder: 2,
    material: track(new THREE.MeshPhysicalMaterial({ color: 0xdbe7ee, roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.2, depthWrite: false })),
  };
  const intoBin = (bin: PartBin) => (part: string, stuff: Stuff, g: THREE.BufferGeometry, at?: Vec3, rot?: Vec3) => {
    const { finish, cell, color, turn } = STUFF[stuff];
    intoCell(g, cell, turn);
    const c = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    bin.add(part, layers[finish], g, at, rot);
  };
  const bin = new PartBin();
  const put = intoBin(bin);
  const pipe = (part: string, stuff: Stuff, radius: number, points: THREE.Vector3[], bend = 0) =>
    put(part, stuff, tube(bend ? rounded(points, bend, 2) : points, radius, radius < 0.01 ? 4 : 6));
  const { tub, back, screen: ws, roof } = BUS;

  // --- Frame, springs' horns and floor ---
  const f = BUS.frame;
  for (const s of SIDES) {
    put('frame', 'steel', box(s * (f.halfWidth - 0.03), s * (f.halfWidth + 0.03), f.y - f.height / 2, f.y + f.height / 2, f.rear, f.front - 0.25));
    const horn = new THREE.QuadraticBezierCurve3(V(s * f.halfWidth, f.y, f.front - 0.32), V(s * f.halfWidth, f.y + 0.05, f.front - 0.06), V(s * f.halfWidth, f.y - 0.045, f.front - 0.012)).getPoints(5);
    put('spring-horn', 'steel', tube(horn, (t) => 0.036 - 0.013 * t, 5));
    put('spring-horn', 'steel', new THREE.CylinderGeometry(0.02, 0.02, 0.075, 6), [s * f.halfWidth, f.y - 0.05, f.front - 0.022], [0, 0, Math.PI / 2]);
    // Half-elliptic springs along the frame, fore and aft of each axle: two bundles of leaves, the longer on top.
    for (const [z, half] of [[1.37, 0.44], [-1.37, 0.56]])
      for (let leaf = 0; leaf < 2; leaf++) {
        const l = half * (1 - 0.4 * leaf);
        const y = (dz: number) => f.y - 0.085 - 0.014 * leaf + 0.06 * (dz / half) ** 2;
        put('spring', 'steel', skin([-1, -0.4, 0.4, 1].map((t) => [[-0.024, 0.006], [0.024, 0.006], [0.024, -0.006], [-0.024, -0.006]].map(([x, dy]) => V(s * f.halfWidth + x, y(t * l) + dy, z + t * l))), { wrap: true, caps: true }));
      }
  }
  put('floor', 'planks', box(-tub.halfWidth + 0.05, tub.halfWidth - 0.05, 0.5, 0.53, tub.front - 0.02, tub.rear));
  put('floor', 'planks', box(-back.innerHalfWidth + 0.008, back.innerHalfWidth - 0.008, 0.503, back.floor, tub.rear, back.rear));

  // --- Coachwork ---
  putPanels(put);
  putRoof(put);
  putCanvas(put);
  putBenches(put);
  put('step', 'planks', box(-0.26, 0.26, 0.3, 0.33, back.rear - 0.02, back.rear - 0.2));
  for (const s of SIDES) pipe('step', 'steel', 0.011, [V(s * 0.24, 0.5, back.rear + 0.05), V(s * 0.24, 0.315, back.rear - 0.02), V(s * 0.24, 0.315, back.rear - 0.19)], 0.06);

  // The dash closes the tub in front; from it a splash apron fills the gap between frame and mudguard on each side.
  put('dash', 'wood', box(-tub.halfWidth + tub.sheet, tub.halfWidth - tub.sheet, 0.5, tub.top, tub.front - 0.065, tub.front - 0.045));
  put('dash', 'paint', box(-tub.halfWidth + 0.026, tub.halfWidth - 0.026, 0.5, 1.02, tub.front - 0.045, tub.front - 0.01));
  for (const s of SIDES) {
    const edge = BUS.mudguard.front.slice(0, 5);
    put('apron', 'paint', skin([edge.map(([z, y]) => V(s * (BUS.mudguard.inner + 0.005), y - 0.02, z)), edge.map(([z, y]) => V(s * (f.halfWidth + 0.09), (y + f.y) / 2 - 0.02, z)), edge.map(([z]) => V(s * (f.halfWidth + 0.03), f.y, z))], { facing: V(s, 0, 0) }));
  }

  // --- Scuttle, bonnet, radiator ---
  const b = BUS.bonnet;
  const bonnetRing = ([z, w, shoulder, crown]: readonly [number, number, number, number]) =>
    [V(w, b.foot, z), ...arch(w, shoulder, crown, 7).map(([x, y]) => V(x, y, z)), V(-w, b.foot, z)];
  put('bonnet', 'paint', skin(b.sections.map(bonnetRing), { wrap: true, caps: true, crease: CREASE }));
  const waist = b.sections[b.waist];
  const nose = b.sections[b.sections.length - 1];
  for (const s of SIDES) pipe('bonnet-hinge', 'steel', 0.006, [V(s * waist[1], waist[2], waist[0]), V(s * nose[1], nose[2], nose[0])]);
  pipe('bonnet-hinge', 'steel', 0.006, [V(0, waist[3], waist[0]), V(0, nose[3], nose[0])]);
  const r = BUS.radiator;
  const shell = new THREE.Shape();
  const trace = (path: THREE.Path, w: number, foot: number, shoulder: number, crown: number) => {
    path.moveTo(-w, foot);
    path.lineTo(w, foot);
    for (const [x, y] of arch(w, shoulder, crown, 7)) path.lineTo(x, y);
    path.closePath();
  };
  trace(shell, r.halfWidth, r.foot, r.shoulder, r.crown);
  const window_ = new THREE.Path();
  // The top tank is a deep plain band with the maker's badge; the core below has a level top edge.
  window_.moveTo(-r.halfWidth + r.frame, r.foot + r.frame);
  window_.lineTo(r.halfWidth - r.frame, r.foot + r.frame);
  window_.lineTo(r.halfWidth - r.frame, r.shoulder - 0.01);
  window_.lineTo(-r.halfWidth + r.frame, r.shoulder - 0.01);
  window_.closePath();
  shell.holes.push(window_);
  const shellGeo = new THREE.ExtrudeGeometry(shell, { depth: r.depth, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 });
  put('radiator', 'paint', shellGeo, [0, 0, r.z]);
  const core = { w: r.halfWidth - r.frame, y0: r.foot + r.frame, y1: r.shoulder - 0.01, z: r.z + r.depth - 0.03 };
  put('radiator', 'dark', box(-core.w - 0.01, core.w + 0.01, core.y0 - 0.01, core.y1 + 0.01, core.z - 0.03, core.z));
  // Tubes and bars are strips that lie in front of the dark core.
  const pitch = (2 * core.w) / r.tubes;
  for (let i = 0; i < r.tubes; i++) put('radiator', 'steel', new THREE.PlaneGeometry(pitch * 0.55, core.y1 - core.y0), [-core.w + pitch * (i + 0.5), (core.y0 + core.y1) / 2, core.z + 0.006]);
  for (let i = 1; i <= r.bars; i++) put('radiator', 'steel', new THREE.PlaneGeometry(2 * core.w, 0.01), [0, THREE.MathUtils.lerp(core.y0, core.y1, i / (r.bars + 1)), core.z + 0.009]);
  const badge = (grow: number) => new THREE.CircleGeometry(1, 20).scale(r.badge.halfWidth + grow, r.badge.halfHeight + grow, 1);
  put('radiator', 'brass', badge(0.007), [0, r.badge.y, r.z + r.depth + 0.013]);
  put('radiator', 'dark', badge(0), [0, r.badge.y, r.z + r.depth + 0.016]);
  put('radiator', 'steel', new THREE.CylinderGeometry(0.035, 0.03, 0.05, 10), [0, r.crown + 0.03, r.z + 0.04]);

  // --- Mudguards, running boards ---
  const rb = BUS.runningBoard;
  for (const s of SIDES) {
    put('mudguard-front', 'guard', mudguard(BUS.mudguard.front, s, 15));
    put('mudguard-rear', 'guard', mudguard(BUS.mudguard.rear, s, 15));
    put('running-board', 'planks', box(s * rb.inner, s * rb.outer, rb.top - 0.03, rb.top, rb.front, rb.rear));
    put('running-board', 'steel', box(s * rb.outer, s * (rb.outer + 0.006), rb.top - 0.032, rb.top + 0.004, rb.front, rb.rear));
    put('running-board', 'paint', box(s * (rb.inner - 0.01), s * rb.inner, rb.top - 0.03, tub.sill, rb.front, rb.rear));
  }

  // --- Fare boards, each on two brackets from the roof's edge ---
  for (const s of SIDES) {
    const { face, wood } = fareBoard(s);
    put('board', 'board', face);
    put('board', 'dark', wood);
    const x = roof.halfWidth - 0.012;
    for (const z of [-0.1, -2.1]) pipe('board', 'steel', 0.007, [V(s * (x - 0.1), roofEdgeAt(z) + 0.015, z), V(s * x, roofEdgeAt(z) + 0.02, z), V(s * x, BUS.board.top - 0.04, z)], 0.02);
  }

  // --- Windscreen: two panes in a tube frame, braced to the bonnet ---
  for (const s of SIDES) {
    pipe('screen', 'brass', ws.tube, [V(s * (ws.halfWidth - 0.05), ws.foot, ws.z), V(s * ws.halfWidth, ws.foot + 0.05, ws.z), V(s * ws.halfWidth, ws.top, ws.z)]);
    pipe('screen', 'brass', 0.008, [V(s * ws.halfWidth, ws.bar, ws.z), V(s * ws.stayFoot[0], ws.stayFoot[1], ws.stayFoot[2])]);
    pipe('screen', 'steel', 0.012, [V(s * 0.4, 1.0, ws.z - 0.01), V(s * 0.46, ws.foot, ws.z)]);
  }
  for (const y of [ws.foot, ws.bar, ws.top]) pipe('screen', 'brass', y === ws.bar ? 0.008 : ws.tube, [V(-ws.halfWidth + 0.04, y, ws.z), V(ws.halfWidth - 0.04, y, ws.z)]);
  for (const [y0, y1] of [[ws.foot, ws.bar], [ws.bar, ws.top]]) bin.add('screen-glass', glass, new THREE.PlaneGeometry(2 * ws.halfWidth, y1 - y0), [0, (y0 + y1) / 2, ws.z]);

  // --- Lamps, generator, horn ---
  const turned = (profile: readonly (readonly [number, number])[], segments: number) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
  const h = BUS.headLamp;
  for (const s of SIDES) {
    const [R, l] = [h.radius, h.length];
    put('head-lamp', 'steel', turned([[0, -l / 2 - 0.03], [R * 0.3, -l / 2 - 0.022], [R * 0.66, -l * 0.42], [R * 0.93, -l * 0.08], [R * 0.96, l / 2]], 11), [s * h.x, h.y, h.z], FORWARD);
    put('head-lamp', 'brass', new THREE.TorusGeometry(R, h.rim, 3, 18), [s * h.x, h.y, h.z + l / 2]);
    // The polished bowl behind the glass, with the burner in the middle.
    put('head-lamp', 'silver', turned([[R * 0.95, l / 2 - 0.004], [R * 0.62, l * 0.0], [0, -l * 0.34]], 10), [s * h.x, h.y, h.z], FORWARD);
    put('head-lamp', 'brass', new THREE.CylinderGeometry(0.012, 0.016, 0.07, 5, 1, true), [s * h.x, h.y - 0.02, h.z]);
    bin.add('head-lamp', glass, new THREE.CircleGeometry(R, 18), [s * h.x, h.y, h.z + l / 2 + 0.006]);
    put('head-lamp', 'steel', turned([[0.05, 0], [0.05, 0.03], [0.032, 0.05], [0, 0.062]], 6), [s * h.x, h.y + R - 0.01, h.z - 0.02]);
    pipe('head-lamp', 'steel', 0.012, [V(s * h.x, h.y - R * 0.9, h.z), V(s * h.x, h.y - R - 0.06, h.z), V(s * f.halfWidth, f.y + 0.03, h.z - 0.02)], 0.04);
    const q = BUS.sideLamp;
    const e = q.size / 2;
    put('side-lamp', 'steel', box(s * (q.x - e), s * (q.x + e), q.y - e, q.y + e, q.z - e, q.z + e));
    put('side-lamp', 'brass', new THREE.TorusGeometry(q.size * 0.36, 0.008, 3, 12), [s * q.x, q.y, q.z + e + 0.002]);
    put('side-lamp', 'silver', new THREE.CircleGeometry(q.size * 0.35, 10), [s * q.x, q.y, q.z + e + 0.001]);
    put('side-lamp', 'brass', new THREE.TorusGeometry(q.size * 0.28, 0.006, 3, 10), [s * (q.x + e), q.y, q.z], [0, Math.PI / 2, 0]);
    // Its chimney: three caps, one over the other.
    put('side-lamp', 'steel', turned([[0.058, 0], [0.05, 0.016], [0.034, 0.018], [0.05, 0.028], [0.03, 0.042], [0.04, 0.05], [0, 0.07]], 6), [s * q.x, q.y + e, q.z]);
    put('side-lamp', 'steel', box(s * (tub.halfWidth - 0.1), s * q.x, q.y - 0.08, q.y - 0.06, q.z - 0.13, q.z));
  }
  const g = BUS.generator;
  put('generator', 'brass', turned([[g.radius, 0], [g.radius, g.height * 0.44], [g.radius * 1.09, g.height * 0.45], [g.radius * 1.09, g.height * 0.5], [g.radius * 0.88, g.height * 0.52], [g.radius * 0.88, g.height * 0.93], [g.radius * 0.5, g.height], [0, g.height * 1.02]], 9), [-g.x, g.foot, g.z]);
  pipe('generator', 'brass', 0.006, [V(-g.x, g.foot + g.height, g.z), V(-g.x, g.foot + g.height + 0.05, g.z), V(-g.x + 0.05, g.foot + g.height + 0.05, g.z + 0.08), V(-g.x + 0.12, g.foot + g.height - 0.03, g.z + 0.18)], 0.03);
  put('generator', 'steel', box(-g.x - 0.08, -g.x + 0.1, g.foot - 0.05, g.foot, g.z - 0.08, g.z + 0.08));
  // Bulb horn on the driver's side, its two trumpets hanging against the panel.
  const n = BUS.horn;
  put('horn', 'dark', turned([[0, 0.055], [0.028, 0.047], [0.045, 0.02], [0.046, -0.008], [0.036, -0.034], [0.013, -0.06]], 10), [-n.x, n.y, n.z]);
  pipe('horn', 'brass', 0.011, [V(-n.x, n.y - 0.05, n.z), V(-n.x, n.y - 0.22, n.z + 0.03)]);
  for (const [dz, len] of [[0.02, 0.3], [0.13, 0.24]])
    put('horn', 'brass', turned([[0.009, 0], [0.014, -len * 0.5], [0.022, -len * 0.82], [0.036, -len]], 7), [-n.x - 0.005, n.y - 0.2, n.z + 0.03], [-dz * 2.4, 0, 0]);

  // --- The driver's floor lies above the frame; the column of the shared cab (modelTGeometry.ts) goes through it ---
  const { driver: db } = BUS.benches;
  const inside = tub.halfWidth - tub.sheet - 0.01;
  put('driver-floor', 'planks', box(-inside, inside, db.floor - 0.03, db.floor, tub.front - 0.03, db.z - db.depth / 2));
  const foot = STEERING_MOUNT.columnFoot.clone().add(V(...VEHICLE_SPECS['searle-bus'].cab));
  pipe('column', 'steel', STEERING_MOUNT.columnRadius, [foot, foot.clone().addScaledVector(columnAxis(), (db.floor - foot.y) / columnAxis().y)]);

  const dust = { color: new THREE.Color(BUS_PAINT.dust), foot: 0.5, top: 1.15, level: 0.06 };
  const chassis = new THREE.Group();
  chassis.name = 'searle-bus';
  const meshes = bin.meshes(track);
  shadeBody(meshes.filter((m) => m.geometry.attributes.color), { cell: 0.045, reach: 9, depth: 0.78, dust });
  chassis.add(...meshes);

  // --- Wheels: wooden, twelve spokes, shared by all four. Rim and tyre have the same number of flats, or one shows through the other ---
  const wheelBin = new PartBin();
  const putWheel = intoBin(wheelBin);
  const W = BUS.wheel;
  const AXLE: Vec3 = [0, 0, Math.PI / 2];
  const ROUND = 25;
  const inTyre = W.radius - 2 * W.tyre;
  // Half round where it meets the road, narrower at the rim.
  const tyre = Array.from({ length: 6 }, (_, i) => {
    const a = -2.4 + (4.8 * i) / 5;
    return [W.radius - W.tyre + W.tyre * Math.cos(a), W.tyre * Math.sin(a)] as const;
  });
  putWheel('tyre', 'tyre', turned(tyre, ROUND), [0, 0, 0], AXLE);
  // The face, with the steel rim's edge, bolts and cap, is to +X; behind it nothing is seen but wood.
  putWheel('rim', 'dark', turned([[inTyre + 0.016, -0.03], [inTyre - 0.004, -0.032]], ROUND), [0, 0, 0], AXLE);
  putWheel('rim', 'wheel', turned([[inTyre + 0.01, 0.03], [W.felloe - 0.02, 0.02], [W.felloe - 0.02, -0.02], [inTyre - 0.003, -0.03]], ROUND), [0, 0, 0], AXLE);
  for (let i = 0; i < W.spokes; i++) putWheel('spokes', 'wheel', turned([[0.0195, W.hub * 0.85], [0.0145, W.felloe - 0.018]], 5), [0, 0, 0], [(i * 2 * Math.PI) / W.spokes, 0, 0]);
  putWheel('hub', 'wheel', turned([[0, 0.036], [W.hub, 0.036], [W.hub, -0.036], [0.03, -0.04]], 14), [0, 0, 0], AXLE);
  putWheel('hub', 'steel', turned([[0.046, -0.038], [0.036, -0.06], [0.03, -0.1], [0, -0.105]], 9), [0, 0, 0], AXLE);
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * Math.PI) / 3;
    putWheel('hub', 'dark', turned([[0.011, -0.036], [0.01, -0.047], [0, -0.048]], 5), [0, Math.cos(a) * W.hub * 0.72, Math.sin(a) * W.hub * 0.72], AXLE);
  }
  const wheelMeshes = wheelBin.meshes(track);
  shadeBody(wheelMeshes, { cell: 0.02, reach: 5, depth: 0.5, dust: { ...dust, foot: 0, level: 0 } });
  const wheel = (s: 1 | -1) => {
    const group = new THREE.Group();
    group.add(...wheelMeshes.map((m) => m.clone()));
    if (s === -1) group.rotation.y = Math.PI;
    return group;
  };
  return { chassis, wheel, partBounds: bin.bounds };
}
