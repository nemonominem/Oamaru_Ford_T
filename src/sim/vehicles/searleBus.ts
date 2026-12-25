// The body of Searle's town bus (U-077; HISTORY.md H-092, APPLICATIONS.md A-039), built from one photograph.
//
//   BUS (sizes)  ->  part builders  ->  PartBin (one merged mesh per material)  ->  chassis group and four wheels
//
// BUS holds what was read off the glass negative by solving its camera (scale from 34 in tyres on a 56 in track, both
// assumed); entries marked `guess` are not in the picture: the rear axle and the near rear corner stand behind the man on the
// motorcycle, and the benches are in shadow. To change a shape, change BUS. Colours are guesses too, in BUS_PAINT.
// Frame as everywhere: metres from the middle between the axles, +X the vehicle's left, +Y up, +Z forward.
import * as THREE from 'three';
import { PartBin, type Layer } from '../modelTFittings';
import { loft } from '../modelTPanels';
import { STEERING_MOUNT, columnAxis } from '../steeringWheel';
import { VEHICLE_SPECS } from './vehicleSpecs';

type Vec3 = readonly [number, number, number];
type Track = <T extends { dispose: () => void }>(item: T) => T;

export const BUS = {
  /** Lower body beside the driver, to the kick-up in front of the rear wheel. */
  tub: { halfWidth: 0.6, sill: 0.54, top: 1.09, front: 0.49, rear: -0.86, sheet: 0.035 },
  /** Behind it the body widens over the wheels: a shallow box with the canvas sides standing on it. */
  back: { halfWidth: 0.7, bottom: 0.94, top: 1.09, front: -0.8, rear: -2.6, innerHalfWidth: 0.46, floor: 0.53 },
  door: { front: 0.27, rear: -0.26, bottom: 0.65, corner: 0.09 },
  /** Canvas roof on wooden hoops: [z, height of the edge]; it is highest at the back. */
  roof: { halfWidth: 0.72, crown: 0.075, sheet: 0.03, line: [[0.55, 1.93], [-0.3, 1.985], [-1.4, 2.02], [-2.66, 2.02]] },
  /** Rolled side curtains under the roof's edge, tied up at these places. */
  curtain: { radius: 0.038, ties: [0.0, -1.0, -2.0], from: 0.5, to: -2.5 },
  posts: [-1.13],
  /** Hanging canvas: the bunched curtain behind the driver and the closed rear corner. */
  drape: { front: -0.74, rear: -0.95, corner: -2.4 },
  /** Fare boards along both edges of the roof. */
  board: { front: 0.31, rear: -2.51, bottom: 2.03, top: 2.225, thickness: 0.022 },
  rack: { halfWidth: 0.6, height: 0.2, radius: 0.009, loops: [[0.5, -0.12], [-1.0, -2.52]] },
  roll: { z: -0.17, radius: 0.075, halfLength: 0.5 },
  valance: { drop: 0.13, teeth: 7 },
  screen: { z: 0.48, halfWidth: 0.53, foot: 1.17, bar: 1.49, top: 1.86, tube: 0.013, stayFoot: [0.33, 0.98, 1.0] },
  /** Bonnet sections [z, half width, shoulder, crown]: a cowl as wide as the body draws in to a straight bonnet at `waist`. */
  bonnet: {
    foot: 0.6,
    waist: 4,
    sections: [[0.47, 0.6, 1.0, 1.15], [0.52, 0.53, 0.995, 1.145], [0.58, 0.465, 0.985, 1.135], [0.67, 0.41, 0.975, 1.125], [0.8, 0.375, 0.965, 1.113], [1.3, 0.31, 0.93, 1.07]],
  },
  /** A painted shell round a core of upright tubes; the badge is a plain oval, its lettering can't be read. */
  radiator: { z: 1.3, depth: 0.08, halfWidth: 0.33, foot: 0.52, shoulder: 0.97, crown: 1.1, frame: 0.03, tubes: 19, bars: 3, badge: { halfWidth: 0.07, halfHeight: 0.028, y: 1.015 } },
  /** Measured against the front wheel in the picture: 0.33 m over the rim. */
  headLamp: { x: 0.41, y: 0.85, z: 1.5, radius: 0.15, rim: 0.017, length: 0.2 },
  sideLamp: { x: 0.66, y: 0.98, z: 0.6, size: 0.13 },
  generator: { x: 0.7, z: 0.42, foot: 0.44, height: 0.36, radius: 0.055 },
  horn: { x: 0.63, y: 1.3, z: -0.62 },
  runningBoard: { inner: 0.58, outer: 0.82, top: 0.39, front: 0.3, rear: -0.86, apron: 0.13 },
  mudguard: {
    inner: 0.57,
    outer: 0.83,
    lip: 0.03,
    front: [[0.27, 0.385], [0.6, 0.55], [0.93, 0.83], [1.22, 0.965], [1.5, 0.925], [1.78, 0.765]],
    /** guess: only its front half shows. */
    rear: [[-0.88, 0.385], [-0.95, 0.62], [-1.12, 0.85], [-1.37, 0.925], [-1.64, 0.85], [-1.88, 0.6]],
  },
  frame: { halfWidth: 0.36, y: 0.5, front: 1.84, rear: -2.55, height: 0.09 },
  /** The chase camera, higher and further back than behind the Ford: the roof would hide the road. */
  chase: { up: 1.15, back: 1.3 },
  crank: { y: 0.46, z: 1.5 },
  wheel: { radius: 0.432, tyre: 0.05, felloe: 0.3, spokes: 12, hub: 0.105 },
  /** guess: a bench for the driver and one friend, and two along the sides, as in other small buses of the time (H-096). */
  benches: { driver: { z: -0.42, y: 0.9, depth: 0.44, floor: 0.7 }, side: { front: -0.98, rear: -2.55, y: 1.0, depth: 0.4 } },
} as const;

/** All guesses: the plate is black and white. A light body and pale wheels, as in the picture. */
export const BUS_PAINT = {
  body: 0x5d6f78,
  wheels: 0x5c615f,
  canvas: 0xa79f8c,
  leather: 0x2a211c,
  wood: 0x6b4a2c,
  steel: 0x24262a,
  tyre: 0x716c63, // pale rubber without carbon black, with the road on it
} as const;

export interface SearleBusBody {
  chassis: THREE.Group;
  /** One wheel about its own centre, axle along X; the same for all four. */
  wheel: () => THREE.Group;
  partBounds: Record<string, THREE.Box3>;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SIDES = [1, -1] as const;
const CREASE = 38;

/** Drops a lofted skin's missing uv into line with the boxes and cylinders it is merged with. */
const withUv = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
};

function rod(a: THREE.Vector3, b: THREE.Vector3, radius: number, sides = 6): THREE.BufferGeometry {
  const dir = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(radius, radius, dir.length(), sides, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

/** A pipe through `points`, straight from each to the next. */
const pipe = (bin: PartBin, part: string, layer: Layer, radius: number, points: THREE.Vector3[]) => {
  for (let i = 1; i < points.length; i++) bin.add(part, layer, rod(points[i - 1], points[i], radius));
};

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): THREE.BufferGeometry => {
  const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
};

/** Half an arch from the shoulder to the crown and down the other side, `n` steps a side. */
function arch(w: number, shoulder: number, crown: number, n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= 2 * n; i++) {
    const a = (i / (2 * n)) * Math.PI;
    out.push([w * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.62, shoulder + (crown - shoulder) * Math.sin(a) ** 0.8]);
  }
  return out;
}

/** The boards' lettering, as on the plate: two stops with their fares either side of the Post Office. */
function paintBoard(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1b1d1c';
  g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#e9e3d0';
  g.strokeStyle = '#e9e3d0';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const write = (text: string, x: number, y: number, size: number, width: number) => {
    g.font = `bold ${size}px "Arial Narrow", Arial, sans-serif`;
    g.fillText(text, x, y, width);
  };
  write('SOUTH HILL', 112, 40, 40, 170);
  write('3D.', 112, 90, 44, 80);
  write('POST OFFICE.', 480, 44, 68, 460);
  write('THAMES ST SECTION   3D.', 480, 102, 32, 440);
  write('NORTH ROAD', 880, 40, 40, 190);
  write('6D.', 880, 90, 48, 90);
  g.lineWidth = 3;
  for (const x of [222, 742]) {
    g.beginPath();
    g.moveTo(x, 8);
    g.lineTo(x, 120);
    g.stroke();
  }
  return c;
}

/** A board with its ends rounded; the lettering reads forwards from outside on both sides. */
function boardFace(side: 1 | -1): THREE.BufferGeometry {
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
  const g = new THREE.ShapeGeometry(shape, 5);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / len, uv.getY(i) / h);
  // Seen from the right (-X) the back of the bus is on the left: South Hill comes first, as in the picture.
  g.rotateY(side === -1 ? -Math.PI / 2 : Math.PI / 2);
  g.translate(side * (BUS.roof.halfWidth + 0.02), bottom, side === -1 ? rear : front);
  return g;
}

function mudguard(path: readonly (readonly [number, number])[], side: 1 | -1, steps: number): THREE.BufferGeometry {
  const { inner, outer, lip } = BUS.mudguard;
  const curve = new THREE.SplineCurve(path.map(([z, y]) => new THREE.Vector2(z, y)));
  const mid = (inner + outer) / 2;
  const w = (outer - inner) / 2;
  const section: [number, number][] = [[-w, -0.006], [0, 0], [w, -0.006], [w + 0.002, -lip], [w - 0.012, -lip], [w - 0.014, -0.02], [-w, -0.018]];
  const rings = Array.from({ length: steps + 1 }, (_, i) => {
    const p = curve.getPointAt(i / steps);
    const t = curve.getTangentAt(i / steps);
    const [nz, ny] = t.x > 0 ? [-t.y, t.x] : [t.y, -t.x]; // square to the path, upwards
    return section.map(([a, d]) => V(side * (mid + a), p.y + d * ny, p.x + d * nz));
  });
  return withUv(loft(rings, CREASE));
}

function roofSkin(): THREE.BufferGeometry {
  const { halfWidth: w, crown, sheet, line } = BUS.roof;
  const curve = new THREE.SplineCurve(line.map(([z, y]) => new THREE.Vector2(z, y)));
  const rings = Array.from({ length: 9 }, (_, i) => {
    const p = curve.getPoint(i / 8);
    const top = Array.from({ length: 11 }, (_, k) => {
      const u = 1 - k / 5;
      return V(u * w, p.y + crown * (1 - u * u), p.x);
    });
    return [...top, ...[-1, 0, 1].map((u) => V(u * (w - 0.01), p.y - sheet + crown * 0.9 * (1 - u * u), p.x))];
  });
  return withUv(loft(rings, CREASE));
}

/** Height of the roof's edge at z. */
export function roofEdgeAt(z: number): number {
  const l = BUS.roof.line;
  for (let i = 1; i < l.length; i++)
    if (z >= l[i][0]) return THREE.MathUtils.mapLinear(z, l[i - 1][0], l[i][0], l[i - 1][1], l[i][1]);
  return l[l.length - 1][1];
}

/** Canvas hanging in folds from the roof's edge to the body, gathered to `gather` of its width at the foot. */
function drape(x: number, z0: number, z1: number, foot: number, gather: number): THREE.BufferGeometry {
  const cols = 10;
  const rows = 4;
  const g = new THREE.PlaneGeometry(1, 1, cols, rows);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5;
    const v = 0.5 - p.getY(i); // 0 at the top
    const width = THREE.MathUtils.lerp(1, gather, v * v);
    const z = z0 + (z1 - z0) * (1 - width + width * u);
    p.setXYZ(i, x + Math.sin(u * Math.PI * 5) * 0.016 * (0.5 + v), THREE.MathUtils.lerp(roofEdgeAt(z) - 0.02, foot, v), z);
  }
  g.computeVertexNormals();
  return g;
}

export function buildSearleBusBody(track: Track, isSoftwareGl = false): SearleBusBody {
  const paint = (color: number) =>
    track(new THREE.MeshPhysicalMaterial({ color, roughness: 0.36, metalness: 0.08, clearcoat: isSoftwareGl ? 0 : 0.5, clearcoatRoughness: 0.28 }));
  const plain = (color: number, roughness: number, metalness = 0.03, side: THREE.Side = THREE.FrontSide) =>
    track(new THREE.MeshStandardMaterial({ color, roughness, metalness, side }));
  const boardTex = track(new THREE.CanvasTexture(paintBoard()));
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.anisotropy = 4;
  const L = {
    body: { name: 'bus-body', material: paint(BUS_PAINT.body), castShadow: true },
    /** The same paint on thin sheet that is seen from both sides. */
    apron: { name: 'bus-aprons', material: plain(BUS_PAINT.body, 0.45, 0.05, THREE.DoubleSide) },
    canvas: { name: 'bus-canvas', material: plain(BUS_PAINT.canvas, 0.94, 0.0, THREE.DoubleSide), castShadow: true },
    leather: { name: 'bus-benches', material: plain(BUS_PAINT.leather, 0.72) },
    wood: { name: 'bus-wood', material: plain(BUS_PAINT.wood, 0.65), castShadow: true },
    steel: { name: 'bus-steel', material: plain(BUS_PAINT.steel, 0.5, 0.4), castShadow: true },
    brass: { name: 'bus-brass', material: plain(0xc9a35a, 0.26, 0.88) },
    seam: { name: 'bus-seams', material: plain(0x0c0d0e, 0.9) },
    board: { name: 'bus-boards', material: track(new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.7, metalness: 0 })) },
    glass: {
      name: 'bus-glass', renderOrder: 2,
      material: track(new THREE.MeshPhysicalMaterial({ color: 0xdbe7ee, roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.2, depthWrite: false })),
    },
  } satisfies Record<string, Layer>;
  const bin = new PartBin();
  const { tub, back, door, screen: ws, roof } = BUS;

  // --- Frame, springs' horns and floor ---
  const f = BUS.frame;
  for (const s of SIDES) {
    bin.add('frame', L.steel, box(s * (f.halfWidth - 0.03), s * (f.halfWidth + 0.03), f.y - f.height / 2, f.y + f.height / 2, f.rear, f.front - 0.25));
    pipe(bin, 'spring-horn', L.steel, 0.03, [V(s * f.halfWidth, f.y, f.front - 0.3), V(s * f.halfWidth, f.y + 0.02, f.front - 0.14), V(s * f.halfWidth, f.y - 0.03, f.front)]);
  }
  // Half-elliptic springs along the frame, fore and aft of each axle.
  for (const s of SIDES)
    for (const [z, half] of [[1.37, 0.46], [-1.37, 0.56]]) pipe(bin, 'spring', L.steel, 0.022, [V(s * f.halfWidth, f.y - 0.04, z + half), V(s * f.halfWidth, f.y - 0.075, z), V(s * f.halfWidth, f.y - 0.04, z - half)]);
  bin.add('floor', L.wood, box(-tub.halfWidth + 0.05, tub.halfWidth - 0.05, 0.5, 0.53, tub.front - 0.02, tub.rear));
  bin.add('floor', L.wood, box(-back.innerHalfWidth, back.innerHalfWidth, 0.5, back.floor, tub.rear, back.rear));

  // --- Body: tub, wide back, tail ---
  for (const s of SIDES) {
    const w = tub.halfWidth;
    bin.add('tub', L.body, box(s * (w - tub.sheet), s * w, tub.sill, tub.top, tub.front, tub.rear));
    bin.add('tub', L.steel, box(s * (w - tub.sheet - 0.01), s * (w + 0.012), tub.top, tub.top + 0.022, tub.front, tub.rear));
    bin.add('back', L.body, box(s * (back.halfWidth - 0.03), s * back.halfWidth, back.bottom, back.top, back.front, back.rear));
    bin.add('back', L.body, box(s * back.innerHalfWidth, s * back.halfWidth, back.bottom - 0.012, back.bottom, back.front, back.rear));
    bin.add('back', L.body, box(s * (back.innerHalfWidth - 0.02), s * back.innerHalfWidth, back.floor - 0.03, back.bottom, tub.rear, back.rear));
    bin.add('back', L.body, box(s * (w - tub.sheet), s * back.halfWidth, back.bottom, back.top, back.front, back.front + 0.02));
    bin.add('back', L.steel, box(s * (back.halfWidth - 0.045), s * (back.halfWidth + 0.01), back.top, back.top + 0.022, back.front, back.rear));
    // The tail: a doorway in the middle with a step below it (guess).
    bin.add('tail', L.body, box(s * 0.28, s * back.halfWidth, back.bottom, back.top + 0.22, back.rear, back.rear - 0.03));
    bin.add('tail', L.body, box(s * 0.28, s * back.innerHalfWidth, back.floor - 0.03, back.bottom, back.rear, back.rear - 0.03));
  }
  bin.add('step', L.wood, box(-0.26, 0.26, 0.3, 0.33, back.rear - 0.02, back.rear - 0.2));
  for (const s of SIDES) pipe(bin, 'step', L.steel, 0.011, [V(s * 0.24, 0.5, back.rear + 0.05), V(s * 0.24, 0.3, back.rear - 0.17)]);

  // The dash closes the tub in front; from it a splash apron fills the gap between frame and mudguard on each side.
  bin.add('dash', L.wood, box(-tub.halfWidth + tub.sheet, tub.halfWidth - tub.sheet, 0.5, tub.top, tub.front - 0.065, tub.front - 0.045));
  bin.add('dash', L.body, box(-tub.halfWidth, tub.halfWidth, 0.5, 1.02, tub.front - 0.045, tub.front - 0.01));
  for (const s of SIDES) {
    const edge = BUS.mudguard.front.slice(0, 5);
    const skin = new THREE.BufferGeometry();
    const at: number[] = [];
    for (let i = 1; i < edge.length; i++) {
      const [[z0, y0], [z1, y1]] = [edge[i - 1], edge[i]];
      const x0 = s * (f.halfWidth + 0.03);
      const x1 = s * (BUS.mudguard.inner + 0.005);
      const quad = [[x0, f.y, z0], [x1, y0 - 0.012, z0], [x1, y1 - 0.012, z1], [x0, f.y, z0], [x1, y1 - 0.012, z1], [x0, f.y, z1]];
      for (const v of s === 1 ? quad : quad.map((_, k) => quad[[0, 2, 1, 3, 5, 4][k]])) at.push(...v);
    }
    skin.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    skin.computeVertexNormals();
    bin.add('apron', L.apron, withUv(skin));
  }

  // Doors by their seams, on both sides, with two hinges at the rear edge.
  for (const s of SIDES) {
    const x = s * (tub.halfWidth + 0.001);
    const d = door;
    const outline = [V(x, tub.top, d.front), V(x, d.bottom + d.corner, d.front), V(x, d.bottom + 0.025, d.front - 0.025), V(x, d.bottom, d.front - d.corner),
      V(x, d.bottom, d.rear + d.corner), V(x, d.bottom + 0.025, d.rear + 0.025), V(x, d.bottom + d.corner, d.rear), V(x, tub.top, d.rear)];
    pipe(bin, 'door', L.seam, 0.005, outline);
    for (const y of [0.77, 1.0]) bin.add('door', L.steel, box(x, x + s * 0.012, y, y + 0.03, d.rear - 0.05, d.rear + 0.05));
    pipe(bin, 'door', L.seam, 0.004, [V(s * tub.halfWidth, tub.top, back.front + 0.001), V(s * tub.halfWidth, tub.sill, tub.rear + 0.01)]);
  }

  // --- Scuttle, bonnet, radiator ---
  const b = BUS.bonnet;
  const bonnetRing = ([z, w, shoulder, crown]: readonly [number, number, number, number]) =>
    [V(w, b.foot, z), ...arch(w, shoulder, crown, 7).map(([x, y]) => V(x, y, z)), V(-w, b.foot, z)];
  bin.add('bonnet', L.body, withUv(loft(b.sections.map(bonnetRing), CREASE)));
  const waist = b.sections[b.waist];
  const nose = b.sections[b.sections.length - 1];
  for (const s of SIDES) pipe(bin, 'bonnet-hinge', L.steel, 0.006, [V(s * waist[1], waist[2], waist[0]), V(s * nose[1], nose[2], nose[0])]);
  pipe(bin, 'bonnet-hinge', L.steel, 0.006, [V(0, waist[3], waist[0]), V(0, nose[3], nose[0])]);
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
  bin.add('radiator', L.body, shellGeo, [0, 0, r.z]);
  const core = { w: r.halfWidth - r.frame, y0: r.foot + r.frame, y1: r.shoulder - 0.01, z: r.z + r.depth - 0.03 };
  bin.add('radiator', L.seam, box(-core.w - 0.01, core.w + 0.01, core.y0 - 0.01, core.y1 + 0.01, core.z - 0.03, core.z));
  // Tubes and bars are strips that lie in front of the dark core.
  const pitch = (2 * core.w) / r.tubes;
  for (let i = 0; i < r.tubes; i++) bin.add('radiator', L.steel, new THREE.PlaneGeometry(pitch * 0.55, core.y1 - core.y0), [-core.w + pitch * (i + 0.5), (core.y0 + core.y1) / 2, core.z + 0.006]);
  for (let i = 1; i <= r.bars; i++) bin.add('radiator', L.steel, new THREE.PlaneGeometry(2 * core.w, 0.01), [0, THREE.MathUtils.lerp(core.y0, core.y1, i / (r.bars + 1)), core.z + 0.009]);
  const badge = (grow: number) => new THREE.CircleGeometry(1, 20).scale(r.badge.halfWidth + grow, r.badge.halfHeight + grow, 1);
  bin.add('radiator', L.brass, badge(0.007), [0, r.badge.y, r.z + r.depth + 0.013]);
  bin.add('radiator', L.seam, badge(0), [0, r.badge.y, r.z + r.depth + 0.016]);
  bin.add('radiator', L.steel, new THREE.CylinderGeometry(0.035, 0.03, 0.05, 10), [0, r.crown + 0.03, r.z + 0.04]);

  // --- Mudguards, running boards ---
  const rb = BUS.runningBoard;
  for (const s of SIDES) {
    bin.add('mudguard-front', L.body, mudguard(BUS.mudguard.front, s, 14));
    bin.add('mudguard-rear', L.body, mudguard(BUS.mudguard.rear, s, 14));
    bin.add('running-board', L.wood, box(s * rb.inner, s * rb.outer, rb.top - 0.03, rb.top, rb.front, rb.rear));
    bin.add('running-board', L.steel, box(s * rb.outer, s * (rb.outer + 0.006), rb.top - 0.032, rb.top + 0.004, rb.front, rb.rear));
    bin.add('running-board', L.body, box(s * (rb.inner - 0.01), s * rb.inner, rb.top - 0.03, tub.sill, rb.front, rb.rear));
  }

  // --- Roof, boards, curtains ---
  bin.add('roof', L.canvas, roofSkin());
  const c = BUS.curtain;
  for (const s of SIDES) {
    const at = (z: number) => V(s * (roof.halfWidth - 0.012), roofEdgeAt(z) - 0.05, z);
    const stops = [c.from, ...c.ties, c.to];
    for (let i = 1; i < stops.length; i++) {
      const [a, e] = [at(stops[i - 1]), at(stops[i])];
      const m = a.clone().lerp(e, 0.5);
      m.y -= 0.018; // the roll sags between its ties
      bin.add('curtain-roll', L.canvas, rod(a, m, c.radius, 7));
      bin.add('curtain-roll', L.canvas, rod(m, e, c.radius, 7));
    }
    for (const z of c.ties) bin.add('curtain-roll', L.canvas, new THREE.SphereGeometry(c.radius * 1.3, 7, 5), [s * (roof.halfWidth - 0.01), roofEdgeAt(z) - 0.06, z]);
    bin.add('drape', L.canvas, drape(s * (back.halfWidth - 0.05), BUS.drape.rear, BUS.drape.front, tub.top + 0.02, 0.3));
    bin.add('drape', L.canvas, drape(s * (back.halfWidth + 0.022), BUS.drape.corner, back.rear - 0.04, back.bottom + 0.06, 0.9));
    for (const z of BUS.posts) pipe(bin, 'post', L.wood, 0.017, [V(s * (back.halfWidth - 0.03), back.top, z), V(s * (back.halfWidth - 0.03), roofEdgeAt(z), z)]);
    pipe(bin, 'post', L.wood, 0.017, [V(s * (back.halfWidth - 0.04), back.top, back.rear + 0.02), V(s * (back.halfWidth - 0.04), roofEdgeAt(back.rear), back.rear + 0.02)]);
    bin.add('board', L.board, boardFace(s));
    // Its wooden back, a little smaller, seen from across the roof.
    bin.add('board-back', L.wood, box(s * (roof.halfWidth - 0.002), s * (roof.halfWidth + 0.018), BUS.board.bottom + 0.012, BUS.board.top - 0.012, BUS.board.front - 0.12, BUS.board.rear + 0.12));
  }
  // Rear curtain either side of the doorway.
  for (const s of SIDES) {
    const g = new THREE.PlaneGeometry(roof.halfWidth - 0.3, roofEdgeAt(back.rear) - back.top - 0.18);
    bin.add('drape', L.canvas, g, [s * (roof.halfWidth + 0.26) / 2, (roofEdgeAt(back.rear) + back.top + 0.2) / 2, back.rear - 0.035]);
  }
  // Front edge: a scalloped valance over the windscreen.
  const v = BUS.valance;
  const teeth = new THREE.Shape();
  teeth.moveTo(-roof.halfWidth, 0);
  for (let i = 0; i < v.teeth; i++) {
    const x0 = -roof.halfWidth + (i * 2 * roof.halfWidth) / v.teeth;
    const w = (2 * roof.halfWidth) / v.teeth;
    teeth.lineTo(x0, -v.drop * 0.6);
    teeth.lineTo(x0 + w / 2, -v.drop);
  }
  teeth.lineTo(roof.halfWidth, -v.drop * 0.6);
  teeth.lineTo(roof.halfWidth, 0);
  for (let i = 8; i >= 1; i--) {
    const u = -1 + (i * 2) / 9;
    teeth.lineTo(u * roof.halfWidth, roof.crown * (1 - u * u));
  }
  bin.add('valance', L.canvas, new THREE.ShapeGeometry(teeth), [0, roof.line[0][1] - 0.012, roof.line[0][0] + 0.002]);

  // Parcel rails and the rolled canvas between them.
  const k = BUS.rack;
  const roofTop = (x: number, z: number) => roofEdgeAt(z) + roof.crown * (1 - (x / roof.halfWidth) ** 2);
  for (const [a, e] of k.loops) {
    const y = (z: number) => roofTop(k.halfWidth, z) + k.height;
    const inset = 0.09;
    const loop = [V(-k.halfWidth, y(a) - 0.04, a - inset), V(-k.halfWidth + inset, y(a) - 0.05, a), V(k.halfWidth - inset, y(a) - 0.05, a), V(k.halfWidth, y(a) - 0.04, a - inset),
      V(k.halfWidth, y(e) - 0.01, e + inset), V(k.halfWidth - inset, y(e) - 0.02, e), V(-k.halfWidth + inset, y(e) - 0.02, e), V(-k.halfWidth, y(e) - 0.01, e + inset)];
    pipe(bin, 'rack', L.canvas, k.radius, [...loop, loop[0]]);
    for (const s of SIDES)
      for (const z of [a - inset, (a + e) / 2, e + inset]) {
        const t = THREE.MathUtils.mapLinear(z, a - inset, e + inset, y(a) - 0.04, y(e) - 0.01);
        pipe(bin, 'rack', L.canvas, k.radius * 0.85, [V(s * k.halfWidth, roofTop(k.halfWidth, z) - 0.02, z), V(s * k.halfWidth, t, z)]);
      }
  }
  const roll = BUS.roll;
  bin.add('roll', L.canvas, new THREE.CapsuleGeometry(roll.radius, roll.halfLength * 2, 3, 9), [0, roofTop(0, roll.z) + roll.radius * 0.8, roll.z], [0, 0, Math.PI / 2]);

  // --- Windscreen: two panes in a tube frame, braced to the bonnet ---
  for (const s of SIDES) {
    pipe(bin, 'screen', L.brass, ws.tube, [V(s * (ws.halfWidth - 0.05), ws.foot, ws.z), V(s * ws.halfWidth, ws.foot + 0.05, ws.z), V(s * ws.halfWidth, ws.top, ws.z)]);
    pipe(bin, 'screen', L.brass, 0.008, [V(s * ws.halfWidth, ws.bar, ws.z), V(s * ws.stayFoot[0], ws.stayFoot[1], ws.stayFoot[2])]);
    pipe(bin, 'screen', L.steel, 0.012, [V(s * 0.4, 1.0, ws.z - 0.01), V(s * 0.46, ws.foot, ws.z)]);
  }
  for (const y of [ws.foot, ws.bar, ws.top]) pipe(bin, 'screen', L.brass, y === ws.bar ? 0.008 : ws.tube, [V(-ws.halfWidth + 0.04, y, ws.z), V(ws.halfWidth - 0.04, y, ws.z)]);
  for (const [y0, y1] of [[ws.foot, ws.bar], [ws.bar, ws.top]]) bin.add('screen-glass', L.glass, new THREE.PlaneGeometry(2 * ws.halfWidth, y1 - y0), [0, (y0 + y1) / 2, ws.z]);

  // --- Lamps, generator, horn ---
  const FORWARD: Vec3 = [Math.PI / 2, 0, 0];
  const h = BUS.headLamp;
  for (const s of SIDES) {
    bin.add('head-lamp', L.steel, new THREE.CylinderGeometry(h.radius * 0.96, h.radius * 0.66, h.length, 18), [s * h.x, h.y, h.z], FORWARD);
    bin.add('head-lamp', L.brass, new THREE.TorusGeometry(h.radius, h.rim, 6, 24), [s * h.x, h.y, h.z + h.length / 2]);
    bin.add('head-lamp', L.steel, new THREE.CylinderGeometry(0.04, 0.05, 0.05, 10), [s * h.x, h.y + h.radius, h.z - 0.02]);
    // The polished reflector behind the glass, as a pale disc.
    bin.add('head-lamp', L.canvas, new THREE.CircleGeometry(h.radius * 0.95, 18), [s * h.x, h.y, h.z + h.length / 2 + 0.001]);
    bin.add('head-lamp', L.glass, new THREE.CircleGeometry(h.radius, 18), [s * h.x, h.y, h.z + h.length / 2 + 0.006]);
    pipe(bin, 'head-lamp', L.steel, 0.012, [V(s * h.x, h.y - h.radius, h.z), V(s * f.halfWidth, f.y + 0.03, h.z - 0.02)]);
    const q = BUS.sideLamp;
    bin.add('side-lamp', L.steel, box(s * (q.x - q.size / 2), s * (q.x + q.size / 2), q.y - q.size / 2, q.y + q.size / 2, q.z - q.size / 2, q.z + q.size / 2));
    bin.add('side-lamp', L.brass, new THREE.TorusGeometry(q.size * 0.36, 0.008, 5, 14), [s * q.x, q.y, q.z + q.size / 2]);
    for (let i = 0; i < 3; i++) bin.add('side-lamp', L.steel, new THREE.CylinderGeometry(0.045 - i * 0.008, 0.05 - i * 0.008, 0.014, 10), [s * q.x, q.y + q.size / 2 + 0.012 + i * 0.02, q.z]);
    bin.add('side-lamp', L.steel, box(s * (tub.halfWidth - 0.1), s * q.x, q.y - 0.08, q.y - 0.06, q.z - 0.13, q.z));
  }
  const g = BUS.generator;
  bin.add('generator', L.brass, new THREE.CylinderGeometry(g.radius * 0.82, g.radius, g.height, 14), [-g.x, g.foot + g.height / 2, g.z]);
  for (const t of [0.02, 0.45, 0.97]) bin.add('generator', L.steel, new THREE.CylinderGeometry(g.radius * 1.1, g.radius * 1.1, 0.014, 14), [-g.x, g.foot + g.height * t, g.z]);
  bin.add('generator', L.steel, box(-g.x - 0.08, -g.x + 0.1, g.foot - 0.05, g.foot, g.z - 0.08, g.z + 0.08));
  // Bulb horn on the driver's side, its two trumpets hanging against the panel.
  const n = BUS.horn;
  bin.add('horn', L.seam, new THREE.SphereGeometry(0.048, 10, 8), [-n.x, n.y, n.z]);
  pipe(bin, 'horn', L.brass, 0.011, [V(-n.x, n.y - 0.04, n.z), V(-n.x, n.y - 0.22, n.z + 0.03)]);
  for (const [dz, len] of [[0.02, 0.3], [0.13, 0.24]]) {
    const cone = new THREE.CylinderGeometry(0.009, 0.034, len, 10, 1, true);
    cone.translate(0, -len / 2, 0);
    bin.add('horn', L.brass, cone, [-n.x - 0.005, n.y - 0.2, n.z + 0.03], [-dz * 2.4, 0, 0]);
  }

  // --- Benches ---
  const { driver: db, side: sb } = BUS.benches;
  const inside = tub.halfWidth - tub.sheet - 0.01;
  // The driver's floor lies above the frame; the column of the shared cab (modelTGeometry.ts) goes through it.
  bin.add('driver-floor', L.wood, box(-inside, inside, db.floor - 0.03, db.floor, tub.front - 0.03, db.z - db.depth / 2));
  const foot = STEERING_MOUNT.columnFoot.clone().add(V(...VEHICLE_SPECS['searle-bus'].cab));
  pipe(bin, 'column', L.steel, STEERING_MOUNT.columnRadius, [foot, foot.clone().addScaledVector(columnAxis(), (db.floor - foot.y) / columnAxis().y)]);
  bin.add('driver-bench', L.leather, box(-inside, inside, db.y - 0.13, db.y, db.z - db.depth / 2, db.z + db.depth / 2));
  bin.add('driver-bench', L.wood, box(-inside, inside, back.floor, db.y - 0.13, db.z - db.depth / 2, db.z + db.depth / 2 - 0.05));
  bin.add('driver-bench', L.leather, box(-inside, inside, db.y, db.y + 0.42, db.z - db.depth / 2 - 0.09, db.z - db.depth / 2));
  for (const s of SIDES) {
    const wall = back.halfWidth - 0.05;
    bin.add('side-bench', L.leather, box(s * (wall - sb.depth), s * wall, back.bottom, sb.y, sb.front, sb.rear));
    bin.add('side-bench', L.wood, box(s * (wall - sb.depth + 0.03), s * (wall - sb.depth + 0.06), back.floor, back.bottom, sb.front, sb.rear));
    bin.add('side-bench', L.leather, box(s * (wall - 0.05), s * wall, sb.y + 0.12, sb.y + 0.36, sb.front, sb.rear));
  }

  const chassis = new THREE.Group();
  chassis.name = 'searle-bus';
  chassis.add(...bin.meshes(track));

  // --- Wheels: wooden, twelve spokes, one merged mesh per material, shared by all four ---
  const wheelBin = new PartBin();
  const W = BUS.wheel;
  const spokes: Layer = { name: 'bus-wheel', material: paint(BUS_PAINT.wheels), castShadow: true };
  const tyre: Layer = { name: 'bus-tyre', material: plain(BUS_PAINT.tyre, 0.9), castShadow: true };
  const ACROSS: Vec3 = [0, Math.PI / 2, 0];
  wheelBin.add('tyre', tyre, new THREE.TorusGeometry(W.radius - W.tyre, W.tyre, 9, 32), [0, 0, 0], ACROSS);
  const felloe = [[W.felloe - 0.02, 0.028], [W.felloe + 0.035, 0.028], [W.felloe + 0.035, -0.028], [W.felloe - 0.02, -0.028], [W.felloe - 0.02, 0.028]];
  wheelBin.add('rim', spokes, new THREE.LatheGeometry(felloe.map(([x, y]) => new THREE.Vector2(x, y)), 28), [0, 0, 0], [0, 0, Math.PI / 2]);
  for (let i = 0; i < W.spokes; i++) {
    const spoke = new THREE.CylinderGeometry(0.013, 0.018, W.felloe - 0.05, 6, 1, true);
    spoke.translate(0, 0.05 + (W.felloe - 0.05) / 2, 0);
    wheelBin.add('spokes', spokes, spoke, [0, 0, 0], [(i * 2 * Math.PI) / W.spokes, 0, 0]);
  }
  wheelBin.add('hub', spokes, new THREE.CylinderGeometry(W.hub, W.hub, 0.09, 16), [0, 0, 0], [0, 0, Math.PI / 2]);
  wheelBin.add('hub', tyre, new THREE.CylinderGeometry(0.032, 0.036, 0.2, 12), [0, 0, 0], [0, 0, Math.PI / 2]);
  const wheelMeshes = wheelBin.meshes(track);
  const wheel = () => {
    const g = new THREE.Group();
    g.add(...wheelMeshes.map((m) => m.clone()));
    return g;
  };
  return { chassis, wheel, partBounds: bin.bounds };
}
