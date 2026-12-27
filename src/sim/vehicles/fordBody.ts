// The body of the player's Ford (C-207): frame, dash board, tub with its doors, seats, windscreen, hood up and down, horn.
//
//   FORD (fordTable.ts)  ->  one function a part  ->  PartBin (one merged mesh a material)  ->  the car's body group
//
// Bonnet and mudguards are modelTPanels.ts, lamps and running boards modelTFittings.ts, wheel, levers and people modelTGeometry.ts; all
// of them read the same table. No size stands here but the thickness of sheet and upholstery.
import * as THREE from 'three';
import { PartBin, type Layer } from '../modelTFittings';
import { collarStart, rubberBulb } from './bulbHorn';
import { FORD, halfAt, sillAt } from './fordTable';
import { V, box, rounded, skin, tube, type Vec3 } from './skins';

const { lerp } = THREE.MathUtils;
type Track = <T extends { dispose: () => void }>(item: T) => T;
const SIDES = [1, -1] as const;

export interface FordBodyMaterials {
  paint: THREE.Material;
  steel: THREE.Material;
  leather: THREE.Material;
  canvas: THREE.Material;
  wood: THREE.Material;
  brass: THREE.Material;
  glass: THREE.Material;
}

export interface FordBody {
  group: THREE.Group;
  /** Always in sight or by the weather: the hood's two shapes. */
  hoodUp: THREE.Group;
  hoodDown: THREE.Group;
  horn: THREE.Group;
  /** The upper pane. */
  pane: THREE.Mesh;
  /** The room people have, as plain blocks that are never drawn: sides, seats, floor. What must not pass through a body is measured on these. */
  room: Record<'leftSide' | 'rightSide' | 'frontSeatCushion' | 'frontSeatBack' | 'rearSeatCushion' | 'rearSeatBack' | 'floorPan', THREE.Mesh>;
  partBounds: Record<string, THREE.Box3>;
}

type Put = (part: string, layer: Layer, g: THREE.BufferGeometry, at?: Vec3, rot?: Vec3) => void;

/** `path` from one side to the other: the points given for the left, mirrored. The last one is on the middle line. */
const across = (left: readonly Vec3[]) => [...left.map(([x, y, z]) => V(x, y, z)), ...left.slice(0, -1).reverse().map(([x, y, z]) => V(-x, y, z))];

/** Every z at which the outline or the lower edge bends. */
const STATIONS = [...new Set([...FORD.plan.map(([z]) => z), ...FORD.sill.map(([z]) => z)])].sort((a, b) => b - a);
/** Thickness of the sides, from the sheet outside to the trim inside. */
const WALL = 0.035;
/** How far the side stands in from its widest, by its share of the height: a gentle swell. */
const SWELL: readonly (readonly [share: number, inset: number])[] = [[1, 0.006], [0.62, 0], [0.3, 0.006], [0, 0.03]];
const insetAt = (share: number) => {
  const i = Math.max(1, SWELL.findIndex(([s]) => s <= share));
  const [[s0, a], [s1, b]] = [SWELL[i - 1], SWELL[i]];
  return lerp(a, b, (s0 - share) / (s0 - s1));
};
/** A point of the outside of the body, `proud` metres off it. */
function onSide(side: 1 | -1, z: number, y: number, proud: number): THREE.Vector3 {
  const share = THREE.MathUtils.clamp((y - sillAt(z)) / (FORD.rail - sillAt(z)), 0, 1);
  return V(side * (halfAt(z) - insetAt(share) + proud), y, z);
}

function putFrame(put: Put, steel: Layer) {
  const { x, y, height, front, rear } = FORD.frame;
  for (const s of SIDES) put('frame', steel, box(s * (x - 0.03), s * (x + 0.03), y - height / 2, y + height / 2, rear, front));
  // Crossways springs over both axles, bowed; the engine's pan; what closes the body below, so that no road shows through it.
  for (const axle of [1, -1]) {
    const z = (axle * FORD.wheel.base) / 2;
    put('spring', steel, tube([-0.54, -0.3, 0, 0.3, 0.54].map((sx) => V(sx, 0.5 - 0.28 * sx * sx, z)), 0.027, 4));
  }
  put('pan', steel, new THREE.BoxGeometry(0.4, 0.2, 0.86).translate(0, 0.5, 0.74));
  put('pan', steel, new THREE.BoxGeometry(2 * FORD.frame.x + 0.2, 0.2, 0.7).translate(0, 0.83, -1.06));
}

function putDash(put: Put, wood: Layer, brass: Layer, steel: Layer) {
  const { front, back, half, foot, top } = FORD.dash;
  const outline = rounded([V(half, foot, 0), V(half, top, 0), V(-half, top, 0), V(-half, foot, 0)], 0.045, 3);
  const board = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, p.y))), { depth: front - back, bevelEnabled: false });
  put('dash', wood, board, [0, 0, back]);
  put('dash-edge', brass, tube(outline.map((p) => V(p.x, p.y, (front + back) / 2)), 0.009, 4));
  // The floor boards rise to it before the pedals.
  put('toe-board', wood, skin([[V(-0.5, FORD.floor, 0.28), V(0.5, FORD.floor, 0.28)], [V(-0.46, 0.99, back), V(0.46, 0.99, back)]], { facing: V(0, 1, -1) }));
  put('floor', steel, box(-0.535, 0.535, FORD.floor - 0.03, FORD.floor, 0.5, FORD.seats.rear.front - 0.05));
}

function putTub(put: Put, paint: Layer, leather: Layer, seam: Layer) {
  for (const s of SIDES) {
    const wall = (inset: number, top: number) => SWELL.map(([share, swell]) => STATIONS.map((z) => {
      const half = halfAt(z);
      // Round the back the swell goes along the car, not across it.
      const tail = THREE.MathUtils.smoothstep(-z, 1.45, 1.65);
      const y = lerp(sillAt(z), top, share);
      return V(s * Math.max(0, half - (half ? swell * (1 - tail) + inset : 0)), y, z + (swell * 1.4 + inset) * tail);
    }));
    put('body', paint, skin(wall(0, FORD.rail), { facing: V(s, 0, -0.4), crease: 45 }));
    // Inside it is straight and goes down behind the floor boards, or the road shows beside them where the sill rises.
    const [edge] = wall(WALL, FORD.rail);
    put('trim', leather, skin([edge, edge.map((p, i) => V(p.x, STATIONS[i] > -1.15 ? Math.min(sillAt(STATIONS[i]), FORD.floor - 0.03) : sillAt(STATIONS[i]), p.z))], { facing: V(-s, 0, 0.4), crease: 45 }));
    put('rail', leather, tube(STATIONS.map((z) => V(s * Math.max(0, halfAt(z) - (halfAt(z) ? WALL / 2 : 0)), FORD.rail + 0.003, z + (halfAt(z) ? 0 : WALL / 2))), 0.02, 4));
    // From the sill a plate goes down to the running board.
    const { inner, top, front, rear } = FORD.runningBoard;
    // Behind the board it fills the corner between the sill and the rear mudguard.
    const guard = FORD.mudguard.rear;
    const plate = [[0.6, front - 0.01, top], [-0.7, rear, top], [-0.765, guard[1][0], guard[1][1]], [-0.812, guard[2][0], guard[2][1] - 0.01]];
    put('splash-plate', paint, skin([plate.map(([z]) => onSide(s, z, sillAt(z), 0)), plate.map(([, z, y]) => V(s * (inner + 0.005), y, z))], { facing: V(s, 0, 0) }));

    for (const { front: f, rear: r, bottom, corner, cut } of FORD.doors) {
      const top = FORD.rail - 0.004;
      const corners = [[f, top], [f, bottom], [r, bottom], [r, top]] as const;
      const round = (i: number, size: number) => {
        const [z, y] = corners[i];
        const from = corners[i - 1], to = corners[i + 1];
        const near = ([qz, qy]: readonly [number, number]) => { const d = Math.hypot(qz - z, qy - y); return [z + ((qz - z) * size) / d, y + ((qy - y) * size) / d] as const; };
        const [a, b] = [near(from), near(to)];
        return [0, 0.33, 0.67, 1].map((t) => [a[0] * (1 - t) ** 2 + 2 * z * t * (1 - t) + b[0] * t * t, a[1] * (1 - t) ** 2 + 2 * y * t * (1 - t) + b[1] * t * t] as const);
      };
      const path = [corners[0], [f, lerp(top, bottom, 0.5)] as const, ...round(1, corner), ...round(2, cut), [r, lerp(top, bottom, 0.4)] as const, corners[3]];
      put('door', seam, tube(path.map(([z, y]) => onSide(s, z, y, 0.0005)), 0.0035, 3));
      for (const y of [bottom + 0.09, top - 0.06]) put('hinge', seam, tube([onSide(s, f, y - 0.022, 0.003), onSide(s, f, y + 0.022, 0.003)], 0.0075, 5));
    }
  }
}

/** A seat: its pad, the board under it, and the pleated back that runs round into the arms. */
function putSeat(put: Put, leather: Layer, paint: Layer | null, seat: (typeof FORD.seats)['front' | 'rear']) {
  const { top, front, rear, half, back } = seat;
  const pad = [[rear, top - 0.012], [(rear + front) / 2, top + 0.008], [front - 0.06, top], [front - 0.012, top - 0.022], [front, top - 0.065], [front - 0.02, top - 0.15]] as const;
  put('seat', leather, skin(pad.map(([z, y]) => [half, half * 0.6, 0.02, -0.02, -half * 0.6, -half].map((x) => V(x, y - (Math.abs(x) < 0.03 ? 0.008 : 0), z))), { facing: V(0, 1, 0.3), crease: 60 }));
  put('seat', leather, skin([[V(-half, top - 0.14, front - 0.025), V(half, top - 0.14, front - 0.025)], [V(-half, FORD.floor, front - 0.025), V(half, FORD.floor, front - 0.025)]], { facing: V(0, 0, 1) }));
  // The pleats: the way round cut into even steps, every other one drawn in.
  const curve = new THREE.CatmullRomCurve3(across(back.map(([z, x, y]) => [x, y, z])), false, 'centripetal');
  const steps = 24;
  const path = Array.from({ length: steps + 1 }, (_, i) => curve.getPointAt(i / steps));
  // [in from the outline, height as a share of the way from the pad to the roll at the top, how much of the pleat shows].
  const section = [[0.17, 0, 0.4], [0.145, 0.45, 1], [0.12, 0.85, 1], [0.065, 1, 0.3], [0.012, 0.95, 0], [0, 0.82, 0], [0, 0, 0]] as const;
  const rows = section.map(([inset, share, pleat]) => path.map((p, i) => {
    const t = curve.getTangentAt(i / steps).setY(0).normalize();
    const [nx, nz] = [t.z, -t.x];
    const inward = nx * -p.x + nz * (front - p.z) > 0 ? 1 : -1;
    // Thinner along the arms than across the back.
    const thick = lerp(0.42, 1, Math.abs(nz) ** 1.5) * (inset + (i % 2 ? -0.011 : 0) * pleat);
    const foot = inset > 0.1 ? top - 0.03 : FORD.rail - 0.02;
    return V(p.x + inward * nx * thick, lerp(foot, p.y, share), p.z + inward * nz * thick);
  }));
  put('seat-back', leather, skin(rows.slice(0, 5), { facing: V(0, 1, 0.6), crease: 75 }));
  // The outside needs no pleats: every fourth column will do.
  const few = (row: THREE.Vector3[]) => row.filter((_, i) => i % 4 === 0);
  put('seat-back', leather, skin(rows.slice(4).map(few), { facing: V(0, 0.2, -1), crease: 75 }));
  for (const c of [0, steps]) put('seat-back', leather, skin([rows.slice(0, 4).map((r) => r[c]), rows.slice(3).reverse().map((r) => r[c])], { facing: V(0, 0, 1) }));
  if (paint) put('seat-back', paint, skin([[V(-half - 0.03, FORD.rail, rear - 0.13), V(half + 0.03, FORD.rail, rear - 0.13)], [V(-half - 0.03, FORD.floor, rear - 0.1), V(half + 0.03, FORD.floor, rear - 0.1)]], { facing: V(0, 0, -1) }));
}

function putScreen(put: Put, frame: Layer, glass: THREE.Material, group: THREE.Group, track: Track): THREE.Mesh {
  const { half, foot, bar, top, tube: r, post } = FORD.screen;
  // Each pane in its own hoop: the lower leans back from the dash, the upper stands on the bar.
  const hoop = (low: readonly [number, number], high: readonly [number, number], roundLow: boolean) => {
    const at = (x: number, [z, y]: readonly [number, number]) => V(x, y, z);
    const pts = roundLow ? [at(-half, high), at(-half, low), at(half, low), at(half, high)] : [at(-half, low), at(-half, high), at(half, high), at(half, low)];
    return rounded(pts, 0.05, 3);
  };
  const upper: readonly [number, number] = [bar[0], top - r];
  put('screen', frame, tube(hoop(foot, bar, true), r, 6));
  put('screen', frame, tube(hoop(bar, upper, false), r, 6));
  put('screen', frame, tube([V(-half, bar[1], bar[0]), V(half, bar[1], bar[0])], 0.009, 5));
  for (const s of SIDES) {
    put('screen', frame, tube([V(s * (half + 0.012), FORD.rail, post), V(s * (half + 0.012), bar[1] + 0.05, bar[0] - 0.012)], 0.009, 5));
    put('screen', frame, tube([V(s * (half + 0.012), 1.36, post + 0.03), V(s * (half - 0.02), FORD.dash.top, FORD.dash.back)], 0.008, 4));
  }
  const pane = (from: readonly [number, number], to: readonly [number, number]) => {
    const [dz, dy] = [to[0] - from[0], to[1] - from[1]];
    const mesh = new THREE.Mesh(track(new THREE.PlaneGeometry(2 * half - 0.02, Math.hypot(dz, dy) - 0.02)), glass);
    mesh.position.set(0, (from[1] + to[1]) / 2, (from[0] + to[0]) / 2);
    mesh.rotation.x = Math.atan2(dz, dy);
    mesh.renderOrder = 2;
    group.add(mesh);
    return mesh;
  };
  pane(foot, bar);
  return pane(bar, upper);
}

function putHoodDown(put: Put, canvas: Layer, steel: Layer) {
  const { half, roll, frontBow, rearBow, sockets } = FORD.hoodDown;
  // Cloth over bows: drawn in at the ends, where the bows turn into their sockets, and slack between them.
  const cloth = (outline: readonly (readonly [number, number])[], width: number, across: readonly number[], drawn: number, slack: number) => {
    const [mz, my] = outline.reduce(([a, b], [z, y]) => [a + z / outline.length, b + y / outline.length], [0, 0]);
    put('hood', canvas, skin(across.map((x) => outline.map(([z, y], i) => {
      const k = 1 - (Math.abs(x) === 1 ? drawn : slack * (1 - x * x) * (1 + 0.4 * Math.sin(x * 11 + i * 2)));
      return V(x * width, lerp(my, y, k), lerp(mz, z, k));
    })), { wrap: true, caps: true, crease: 55 }));
  };
  cloth(roll, half - 0.035, [1, 0.94, 0.55, 0.18, -0.18, -0.55, -0.94, -1], 0.2, 0.09);
  cloth(frontBow, half, [1, 0.95, 0.35, -0.35, -0.95, -1], 0.16, 0.05);
  cloth(rearBow, half, [1, 0.95, 0.35, -0.35, -0.95, -1], 0.16, 0.1);
  // The sockets lie along the side, from the body out to the ends of the bows, and a strap ties them.
  const [first, last] = [sockets[0][0][0], sockets[0].at(-1)![0]];
  const out = (z: number) => lerp(halfAt(first) + 0.02, half - 0.01, (z - first) / (last - first));
  for (const s of SIDES) {
    for (const path of sockets) put('hood-irons', steel, tube(path.map(([z, y]) => V(s * out(z), y, z)), 0.014, 5));
    const at = (y: number, inwards = 0) => V(s * (half + 0.004 - inwards), y, last + 0.012);
    const [low, high] = [sockets[0].at(-1)![1], sockets.at(-1)!.at(-1)![1]];
    put('hood-irons', steel, tube([at(high + 0.022, 0.05), at(high + 0.012), at(low - 0.012), at(low - 0.05, 0.05)], 0.009, 4));
  }
}

function putHoodUp(put: Put, canvas: Layer, steel: Layer, glass: Layer) {
  const { half, drop, line, foot } = FORD.hoodUp;
  const shape = [[1, -drop], [1.004, -0.08], [0.985, -0.04], [0.9, -0.01], [0.5, 0.012], [0, 0.018]] as const;
  const row = ([z, y]: readonly [number, number], i: number) => across(shape.map(([x, dy]) => [x * half * (i === line.length - 1 ? 0.97 : 1), y + dy, z] as Vec3));
  put('hood', canvas, skin(line.map(row), { facing: V(0, 1, 0), crease: 50 }));
  const top = row(line[line.length - 1], line.length - 1);
  const fall = (t: number) => top.map((p) => V(p.x * lerp(1, 0.92, t), lerp(p.y, foot[1], t), lerp(p.z, foot[0], t) + 0.17 * (Math.abs(p.x) / half) ** 6 * t));
  put('hood', canvas, skin([0, 0.5, 1].map(fall), { facing: V(0, 0, -1), crease: 60 }));
  put('hood', glass, new THREE.PlaneGeometry(0.42, 0.16), [0, 1.66, lerp(line[4][0], foot[0], 0.4) - 0.012], [0, Math.PI, 0]);
  for (const s of SIDES) {
    for (const i of [1, 2, 3]) put('hood-irons', steel, tube([V(s * (halfAt(-0.98) + 0.004), FORD.rail + 0.02, i === 1 ? -0.52 : -0.98), V(s * (half - 0.02), line[i][1] - 0.05, line[i][0])], 0.011, 4));
    put('hood-irons', steel, tube([V(s * (half - 0.03), line[0][1] - 0.06, line[0][0]), V(s * FORD.screen.half, FORD.screen.top - 0.02, FORD.screen.bar[0])], 0.008, 4));
  }
}

/** The bulb horn on the driver's side: the tube comes through the dash, turns over and ends in its bell; the bulb is by his hand. */
function putHorn(put: Put, brass: Layer, dark: Layer) {
  const { x, coil, bell, bellX, radius, bulbRadius, tube: r } = FORD.horn;
  const curve = new THREE.CatmullRomCurve3(coil.map(([z, y], i) => V(-lerp(x, bellX, i / (coil.length - 1)), y, z)));
  put('horn', brass, tube(curve.getPoints(15), (t) => 0.0125 + 0.006 * t, 6));
  const flare = [[0.018, -0.05], [0.022, -0.03], [0.034, -0.012], [radius, 0], [radius - 0.004, 0.004], [0.03, -0.01], [0.004, -0.03]].map(([r, y]) => new THREE.Vector2(r, y));
  put('horn', brass, new THREE.LatheGeometry(flare, 12), [-bellX, bell[1], bell[0]], [Math.PI / 2 + 0.05, 0, 0.12]);
  const [bend, middle] = [FORD.horn.bend, FORD.horn.bulb].map(([right, y, z]) => V(-right, y, z));
  const { rubber, collar } = rubberBulb(bend, middle, bulbRadius, r);
  put('horn', brass, tube([V(-x, coil[0][1], coil[0][0]), bend, bend.clone().lerp(middle, 1 - collarStart(bulbRadius) / bend.distanceTo(middle))], r, 8));
  put('horn', brass, collar);
  put('horn', dark, rubber);
}

const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
  ({ size: [Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)] as const, at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] as const, lean: 0 });

/** The front of a seat's back, where people lean: the pads of putSeat() as one block. */
const leaning = ({ rear, half }: (typeof FORD.seats)['front' | 'rear']) => ({ size: [2 * half - 0.08, 0.42, 0.14] as const, at: [0, 1.12, rear - 0.03] as const, lean: -0.14 });

export function buildFordBody(m: FordBodyMaterials, track: Track): FordBody {
  const layer = (name: string, material: THREE.Material, rest: Partial<Layer> = {}): Layer => ({ name: `ford-${name}`, material, castShadow: true, ...rest });
  const steel = layer('steel', m.steel);
  const leather = layer('leather', m.leather);
  /** Too thin for a shadow anybody would miss. */
  const irons = layer('irons', m.steel, { castShadow: false });
  const canvas = layer('canvas', m.canvas);
  const brass = layer('brass', m.brass, { castShadow: false });
  // 1914: black screen frame (F-9), rubber and gaps in the same dull black; no other material, it would cost a shader program.
  const black = layer('black', track(new THREE.MeshStandardMaterial({ color: 0x0e0e0e, roughness: 0.55, metalness: 0.1 })));

  const group = new THREE.Group();
  const partBounds: Record<string, THREE.Box3> = {};
  /** One bin, and with it one set of meshes, for what is shown together. */
  const built = (into: THREE.Group, build: (put: Put) => void) => {
    const bin = new PartBin();
    build((part, l, g, at, rot) => bin.add(part, l, g, at, rot));
    into.add(...bin.meshes(track));
    Object.assign(partBounds, bin.bounds);
  };
  let pane!: THREE.Mesh;
  built(group, (put) => {
    putFrame(put, steel);
    putDash(put, layer('wood', m.wood), brass, steel);
    putTub(put, layer('paint', m.paint), leather, layer('seams', black.material, { castShadow: false }));
    putSeat(put, leather, layer('paint-behind', m.paint, { castShadow: false }), FORD.seats.front);
    putSeat(put, leather, null, FORD.seats.rear);
    pane = putScreen(put, black, m.glass, group, track);
  });
  const part = (name: string, build: (put: Put) => void) => {
    const g = new THREE.Group();
    g.name = name;
    built(g, build);
    group.add(g);
    return g;
  };
  const hoodDown = part('folded-top', (put) => putHoodDown(put, canvas, irons));
  const hoodUp = part('raised-top', (put) => putHoodUp(put, canvas, steel, layer('mica', m.glass, { castShadow: false, renderOrder: 2 })));
  const horn = part('bulb-horn', (put) => putHorn(put, brass, black));

  const { front, rear } = FORD.seats;
  const side = (s: 1 | -1) => block(s * (halfAt(0) - WALL), s * halfAt(0), sillAt(0), FORD.rail, 0.5, -1.2);
  const blocks = {
    leftSide: side(1),
    rightSide: side(-1),
    frontSeatCushion: block(-front.half, front.half, front.top - 0.16, front.top, front.front, front.rear),
    frontSeatBack: leaning(front),
    rearSeatCushion: block(-rear.half, rear.half, rear.top - 0.16, rear.top, rear.front, rear.rear),
    rearSeatBack: leaning(rear),
    floorPan: block(-0.52, 0.52, FORD.floor - 0.06, FORD.floor, 0.5, rear.rear),
  };
  const unseen = new THREE.Group();
  unseen.name = 'room';
  unseen.visible = false;
  const room = Object.fromEntries(Object.entries(blocks).map(([name, b]) => {
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(b.size[0], b.size[1], b.size[2])), m.leather);
    mesh.name = name;
    mesh.position.set(b.at[0], b.at[1], b.at[2]);
    mesh.rotation.x = b.lean;
    mesh.updateMatrix();
    unseen.add(mesh);
    return [name, mesh];
  })) as unknown as FordBody['room'];
  group.add(unseen);
  return { group, hoodUp, hoodDown, horn, pane, room, partBounds };
}
